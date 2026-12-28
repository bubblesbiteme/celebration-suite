-- A card preference is independent of the inventory item's floor-plan setting.
alter table public.tenant_inspiration_items add column if not exists auto_reserve boolean not null default false;
alter table public.tenant_inventory_reservations add column if not exists board_quantity integer not null default 0;

-- Preserve fulfilled approvals. Do not place holds on historical references.
update public.tenant_inspiration_items i set auto_reserve=true
where i.status='approved' and not i.auto_reserve and exists (
  select 1 from public.tenant_inventory_reservations r
  where (r.tenant_id,r.event_id,r.inventory_item_id)=(i.tenant_id,i.event_id,i.inventory_item_id)
    and r.design_quantity>0 and r.source not like '%floorplan%' and r.design_item_ids ? i.id::text);
update public.tenant_inventory_reservations r set board_quantity=design_quantity
where r.design_quantity>0 and r.board_quantity=0 and r.source not like '%floorplan%' and exists (
  select 1 from public.tenant_inspiration_items i
  where (i.tenant_id,i.event_id,i.inventory_item_id)=(r.tenant_id,r.event_id,r.inventory_item_id)
    and i.auto_reserve and i.status='approved' and r.design_item_ids ? i.id::text);

-- Serialize stock increases even when two events share a date.
create or replace function public.check_reservation_capacity() returns trigger
language plpgsql security invoker set search_path='' as $$
declare stock integer; used bigint;
begin
  if new.board_quantity<0 or new.design_quantity<new.board_quantity or
     (new.board_quantity>0 and new.quantity<>coalesce(new.manual_quantity,0)+new.design_quantity) then
    raise exception 'Inventory changed. Refresh the event and try again.';
  end if;
  if tg_op='UPDATE' and new.quantity<=old.quantity then return new; end if;
  select quantity into stock from public.tenant_inventory_items
    where tenant_id=new.tenant_id and id=new.inventory_item_id for update;
  if not found then raise exception 'Inventory item not found.'; end if;
  select coalesce(sum(r.quantity),0) into used
    from public.tenant_inventory_reservations r join public.tenant_events e on e.id=r.event_id and e.tenant_id=r.tenant_id
    where r.inventory_item_id=new.inventory_item_id and r.tenant_id=new.tenant_id and r.event_id<>new.event_id
      and e.event_date=(select event_date from public.tenant_events where id=new.event_id and tenant_id=new.tenant_id);
  if new.quantity+used>stock then
    raise exception 'Only % available on this date. Lower the quantity or turn off automatic reservation.', greatest(0,stock-used);
  end if;
  return new;
end $$;

-- Approval, relinking and removal are atomic on all planner and client routes.
create or replace function public.sync_board_reservation() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  tid uuid := coalesce(new.tenant_id,old.tenant_id);
  eid uuid := coalesce(new.event_id,old.event_id);
  previous_id uuid; next_id uuid; item_id uuid;
  held public.tenant_inventory_reservations%rowtype;
  manual integer; floor_qty integer; board_qty integer;
  card_ids jsonb; total integer; sources text;
begin
  if tg_op<>'DELETE' then
    if new.inventory_item_id is not null and
        (tg_op='INSERT' or old.inventory_item_id is distinct from new.inventory_item_id
          or (new.auto_reserve and (not old.auto_reserve or new.requested_quantity>old.requested_quantity
             or (new.status='approved' and old.status<>'approved')))) then
      if not exists (select 1 from public.tenant_inventory_items where id=new.inventory_item_id
          and tenant_id=tid and is_active) or not exists (
          select 1 from public.tenant_events where id=eid and tenant_id=tid) then
        raise exception 'Choose an active inventory item for this event.';
      end if;
    end if;
    if new.auto_reserve and new.status='approved' then next_id:=new.inventory_item_id; end if;
  end if;
  if tg_op<>'INSERT' and old.auto_reserve and old.status='approved' then previous_id:=old.inventory_item_id; end if;
  if previous_id is null and next_id is null then return null; end if;
  if previous_id=next_id and old.requested_quantity=new.requested_quantity then return null; end if;
  if not exists (select 1 from public.tenant_events where id=eid and tenant_id=tid) then return null; end if;
  for item_id in select id from public.tenant_inventory_items
    where tenant_id=tid and id in (previous_id,next_id) order by id for update
  loop
    select * into held from public.tenant_inventory_reservations r
      where r.tenant_id=tid and r.event_id=eid and r.inventory_item_id=item_id for update;
    select coalesce(sum(greatest(1,i.requested_quantity)),0),coalesce(jsonb_agg(i.id order by i.id),'[]'::jsonb)
      into board_qty,card_ids from public.tenant_inspiration_items i
      where i.tenant_id=tid and i.event_id=eid and i.inventory_item_id=item_id
        and i.auto_reserve and i.status = 'approved';
    floor_qty:=greatest(0,held.design_quantity-held.board_quantity);
    manual:=greatest(0,coalesce(held.manual_quantity,held.quantity-held.design_quantity,0));
    total:=manual+floor_qty+board_qty;
    sources:=concat_ws('+',case when manual>0 then 'manual' end,case when board_qty>0 then 'board' end,
                          case when floor_qty>0 then 'floorplan' end);
    if total<held.quantity and (held.checked_out_at is not null or held.packed_at is not null
       or held.packed_quantity>0 or held.loaded_quantity>0) then
      raise exception 'This stock has packing or checkout records. Review event inventory before reducing the reservation.';
    end if;
    if total=0 then
      delete from public.tenant_inventory_reservations where id=held.id and board_quantity>0;
    elsif held.id is null then
      insert into public.tenant_inventory_reservations
        (tenant_id,event_id,inventory_item_id,quantity,manual_quantity,board_quantity,design_quantity,design_item_ids,source,last_reconciled_at)
        values(tid,eid,item_id,total,manual,board_qty,board_qty+floor_qty,card_ids,sources,now());
    else
      update public.tenant_inventory_reservations set quantity=total,manual_quantity=manual,
        board_quantity=board_qty,design_quantity=board_qty+floor_qty,design_item_ids=card_ids,
        source=sources,last_reconciled_at=now(),updated_at=now() where id=held.id;
    end if;
  end loop;
  return null;
end $$;

revoke all on function public.check_reservation_capacity() from public,anon,authenticated;
revoke all on function public.sync_board_reservation() from public,anon,authenticated;
drop trigger if exists cs_check_capacity on public.tenant_inventory_reservations;
create trigger cs_check_capacity before insert or update of quantity,design_quantity,board_quantity,manual_quantity
  on public.tenant_inventory_reservations for each row execute function public.check_reservation_capacity();
drop trigger if exists cs_board_reservation on public.tenant_inspiration_items;
create trigger cs_board_reservation after insert or delete or update of inventory_item_id,auto_reserve,status,requested_quantity
  on public.tenant_inspiration_items for each row execute function public.sync_board_reservation();
notify pgrst, 'reload schema';
