import {otherReservationTotals,reservationParts,reservationSource,updateReservation} from './inventory.mjs';
import {json,supabase} from './_shared.mjs';
import {tenantContext,requireActive,requirePermission,assertEventAccess} from './_tenant.mjs';
const enc=encodeURIComponent;
export default async request=>{try{
  const ctx=await tenantContext(request);requireActive(ctx);requirePermission(ctx,'manage_floorplans');
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  const d=await request.json().catch(()=>({})),eventId=d.event_id;
  if(!eventId)throw new Error('Event ID required.');await assertEventAccess(ctx,eventId);
  const event=(await supabase(`tenant_events?id=eq.${enc(eventId)}&tenant_id=eq.${enc(ctx.tenant.id)}&select=id,event_date&limit=1`))?.[0];
  if(!event)throw new Error('Event not found.');
  const tenantId=ctx.tenant.id;
  const [plans,items,reservations,other]=await Promise.all([
    supabase(`tenant_floorplans?tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}&select=id,objects&order=updated_at.desc&limit=1`),
    supabase(`tenant_inventory_items?tenant_id=eq.${enc(ctx.tenant.id)}&is_active=eq.true&auto_reserve=eq.true&select=id,name,quantity,floor_plan_type,floor_plan_multiplier`),
    supabase(`tenant_inventory_reservations?tenant_id=eq.${enc(tenantId)}&event_id=eq.${enc(eventId)}&select=*`),
    otherReservationTotals(tenantId,eventId,event.event_date)
  ]);
  const objects=Array.isArray(plans?.[0]?.objects)?plans[0].objects:[],counts=Object.create(null);
  for(const o of objects){const t=String(o.catalog_key||o.type||'');if(t)counts[t]=(counts[t]||0)+1}
  const byItem=new Map((reservations||[]).map(r=>[r.inventory_item_id,r]));
  const changes=[],synced=[];
  // Check every item before applying the first change so a shortage cannot leave a partially synced plan.
  for(const item of items||[]){
    const qty=Math.max(0,Math.ceil((counts[item.floor_plan_type]||0)*Number(item.floor_plan_multiplier||1)));
    const existing=byItem.get(item.id);
    const {manual,board,floor}=reservationParts(existing);
    const available=Math.max(0,Number(item.quantity||0)-(other.get(item.id)||0)-manual-board);
    if(qty>available&&qty>floor)throw Object.assign(new Error(`${item.name}: floor plan needs ${qty}, but only ${available} are available after other reservations.`),{status:409});
    if(qty>0)synced.push({inventory_item_id:item.id,name:item.name,quantity:qty,floor_plan_type:item.floor_plan_type});
    if(qty===floor&&(!qty||existing?.floor_plan_type===item.floor_plan_type))continue;
    const total=manual+board+qty;
    const patch=total?{
      design_quantity:board+qty,quantity:total,source:reservationSource(manual,board,qty),
      floor_plan_type:qty?item.floor_plan_type:null,updated_at:new Date().toISOString()
    }:undefined;
    changes.push({existing,item,patch});
  }
  for(const {existing,item,patch} of changes){
    if(existing)await updateReservation(tenantId,existing,patch);
    else await supabase('tenant_inventory_reservations',{method:'POST',body:{
      tenant_id:tenantId,event_id:eventId,inventory_item_id:item.id,manual_quantity:0,reservation_status:'reserved',...patch
    },prefer:'return=minimal'});
  }
  return json({ok:true,items:synced});
}catch(e){return json({error:e.message},e.status||500)}};
