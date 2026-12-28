-- Use a disposable PostgreSQL database. This test makes temporary copies
-- of the installed trigger functions and never reads or changes event data.
begin;
create temp table tenant_inventory_items (id uuid primary key,tenant_id uuid,quantity integer,is_active boolean default true);
create temp table tenant_events (id uuid primary key,tenant_id uuid,event_date date);
create temp table tenant_inspiration_items (id uuid primary key,tenant_id uuid,event_id uuid,inventory_item_id uuid references tenant_inventory_items on delete set null,status text,requested_quantity integer,auto_reserve boolean default false,x integer);
create temp table tenant_inventory_reservations (
  id uuid primary key default gen_random_uuid(),tenant_id uuid,event_id uuid,inventory_item_id uuid references tenant_inventory_items on delete cascade,
  quantity integer check(quantity>0),manual_quantity integer,design_quantity integer default 0,board_quantity integer default 0,design_item_ids jsonb default '[]',
  source text,checked_out_at timestamptz,packed_at timestamptz,packed_quantity integer,loaded_quantity integer,
  last_reconciled_at timestamptz,updated_at timestamptz,unique(event_id,inventory_item_id));
do $$
begin
  execute replace(pg_get_functiondef('public.sync_board_reservation()'::regprocedure),'public.','pg_temp.');
  execute replace(pg_get_functiondef('public.check_reservation_capacity()'::regprocedure),'public.','pg_temp.');
end $$;
create trigger cs_check_capacity before insert or update of quantity,design_quantity,board_quantity,manual_quantity
  on pg_temp.tenant_inventory_reservations for each row execute function pg_temp.check_reservation_capacity();
create trigger cs_board_reservation after insert or delete or update of inventory_item_id,auto_reserve,status,requested_quantity
  on pg_temp.tenant_inspiration_items for each row execute function pg_temp.sync_board_reservation();
do $$
declare
  t uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  pin uuid:=gen_random_uuid(); pin2 uuid:=gen_random_uuid();
  chair uuid:=gen_random_uuid(); linen uuid:=gen_random_uuid(); foreign_item uuid:=gen_random_uuid();
begin
  insert into tenant_events values (a,t,current_date),(b,t,current_date);
  insert into tenant_inventory_items values (chair,t,10,true),(linen,t,8,true),(foreign_item,gen_random_uuid(),8,true);
  insert into tenant_inspiration_items(id,tenant_id,event_id,inventory_item_id,status,requested_quantity) values (pin,t,a,chair,'approved',4);
  assert not exists (select from tenant_inventory_reservations);
  insert into tenant_inventory_reservations(tenant_id,event_id,inventory_item_id,quantity,manual_quantity,design_quantity,source)
     values(t,a,chair,4,2,2,'manual+floorplan'),(t,b,chair,2,2,0,'manual');
  update tenant_inspiration_items set auto_reserve=true where id=pin;
  assert exists (select from tenant_inventory_reservations where event_id=a and quantity=8 and board_quantity=4 and design_item_ids ? pin::text);
  update tenant_inspiration_items set x=20 where id=pin;
  begin
    update tenant_inspiration_items set requested_quantity=5 where id=pin;
    raise exception 'stock check failed';
  exception when raise_exception then if sqlerrm not like 'Only 8 available%' then raise; end if; end;
  assert (select requested_quantity=4 and x=20 from tenant_inspiration_items where id=pin);
  update tenant_inspiration_items set inventory_item_id=linen where id=pin;
  assert exists (select from tenant_inventory_reservations where event_id=a and inventory_item_id=chair and quantity=4 and manual_quantity=2 and design_quantity=2 and board_quantity=0);
  insert into tenant_inspiration_items(id,tenant_id,event_id,inventory_item_id,status,requested_quantity,auto_reserve)
    values (pin2,t,a,linen,'idea',2,true);
  assert (select quantity=4 from tenant_inventory_reservations where inventory_item_id=linen);
  update tenant_inspiration_items set status='approved' where id=pin2;
  assert (select quantity=6 and jsonb_array_length(design_item_ids)=2 from tenant_inventory_reservations where inventory_item_id=linen);
  update tenant_inspiration_items set auto_reserve=false where id=pin;
  assert (select quantity=2 from tenant_inventory_reservations where inventory_item_id=linen);
  update tenant_inspiration_items set status='rejected' where id=pin2;
  assert not exists (select from tenant_inventory_reservations where inventory_item_id=linen);
  update tenant_inspiration_items set status='approved' where id=pin2;
  delete from tenant_inspiration_items where id=pin2;
  assert not exists (select from tenant_inventory_reservations where inventory_item_id=linen);
  begin
    update tenant_inspiration_items set inventory_item_id=foreign_item where id=pin;
    raise exception 'tenant check failed';
  exception when raise_exception then if sqlerrm not like 'Choose an active inventory%' then raise; end if; end;
  update tenant_inspiration_items set auto_reserve=true where id=pin;
  delete from tenant_inventory_items where id=linen;
  assert (select inventory_item_id is null from tenant_inspiration_items where id=pin);
end $$;
select 'Passed board reservation checks' as result;
rollback;
