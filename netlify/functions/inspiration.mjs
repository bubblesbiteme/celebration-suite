import {json,supabase,clean} from './_shared.mjs';
import {tenantContext,requireActive,requirePermission,assertEventAccess} from './_tenant.mjs';
import {inventoryCatalog} from './_inventory-catalog.mjs';

const invalid=message=>Object.assign(new Error(message),{status:400});

function requestedQuantity(value){
  if(typeof value==='string'&&/^\d+$/.test(value.trim()))value=Number(value);
  if(!Number.isInteger(value)||value<1||value>2147483647)throw invalid('Quantity must be a positive whole number.');
  return value;
}

// Only the planner can choose to reserve. The database reconciles approved
// links in the same transaction as the design write (migration 0036).
async function inventoryChanges(d,tenantId,before=null){
  const changes={};
  if(!before||'requested_quantity' in d){
    changes.requested_quantity=requestedQuantity('requested_quantity' in d?d.requested_quantity:1);
  }
  const previous=before?.inventory_item_id||null;
  let id=previous;
  if(!before||'inventory_item_id' in d){
    if(d.inventory_item_id!=null&&typeof d.inventory_item_id!=='string')throw invalid('Invalid inventory item.');
    id=d.inventory_item_id?.trim()||null;
    changes.inventory_item_id=id;
  }
  if(id&&(id!==previous||('auto_reserve' in d&&d.auto_reserve===true&&!before?.auto_reserve))){
    const item=(await supabase(`tenant_inventory_items?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(tenantId)}&is_active=eq.true&select=id&limit=1`))?.[0];
    if(!item)throw invalid('Choose an active inventory item from this workspace.');
  }
  if(!before||id!==previous||'auto_reserve' in d||(!id&&'inventory_item_id' in d)){
    changes.auto_reserve=!!id&&d.auto_reserve===true;
  }
  return changes;
}

export default async request=>{try{const ctx=await tenantContext(request);requireActive(ctx);requirePermission(ctx,'view_events');const u=new URL(request.url),eventId=u.searchParams.get('event_id'),id=u.searchParams.get('id'),action=u.searchParams.get('action');if(!eventId)throw new Error('Event is required.');await assertEventAccess(ctx,eventId);
 if(request.method==='GET'){const [items,inventory,board,reservations]=await Promise.all([supabase(`tenant_inspiration_items?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}&select=*&order=z_index.asc,created_at.asc`),inventoryCatalog(supabase,ctx.tenant.id,{activeOnly:true,fields:'id,name,image_url,category,quantity,storage_location,sku,unit'}),supabase(`tenant_inspiration_boards?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}&select=*&limit=1`),supabase(`tenant_inventory_reservations?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}&select=*`)]);return json({items,inventory,board:board?.[0]||null,reservations});}
 requirePermission(ctx,'manage_events');const d=await request.json().catch(()=>({}));
 if(request.method==='POST'&&action==='board'){const body={tenant_id:ctx.tenant.id,event_id:eventId,title:clean(d.title,180)||'Event Design Board',board_notes:clean(d.board_notes,2000)||null,background:['paper','grid','white','dark'].includes(d.background)?d.background:'paper',canvas_height:Math.max(520,Math.min(1800,Number(d.canvas_height)||820)),client_can_arrange:d.client_can_arrange!==false,updated_at:new Date().toISOString()};const rows=await supabase('tenant_inspiration_boards?on_conflict=tenant_id,event_id',{method:'POST',body,prefer:'resolution=merge-duplicates,return=representation'});return json({ok:true,board:rows?.[0]});}
 if(request.method==='POST'){const maxZ=Number(d.z_index)||1;const rows=await supabase('tenant_inspiration_items',{method:'POST',body:{tenant_id:ctx.tenant.id,event_id:eventId,...await inventoryChanges(d,ctx.tenant.id),image_url:clean(d.image_url,4000),source_url:clean(d.source_url,4000)||null,title:clean(d.title,180)||null,notes:clean(d.notes,1200)||null,category:clean(d.category,80)||'overall',status:['idea','shortlisted','approved','rejected'].includes(d.status)?d.status:'idea',is_client_visible:d.is_client_visible!==false,x:Number.isFinite(Number(d.x))?Number(d.x):8,y:Number.isFinite(Number(d.y))?Number(d.y):8,width:Math.min(90,Math.max(8,Number(d.width)||26)),height:Math.min(90,Math.max(8,Number(d.height)||26)),rotation:Number(d.rotation)||0,z_index:maxZ,locked:!!d.locked,approved_at:d.status==='approved'?new Date().toISOString():null,added_by_type:'planner',added_by_id:ctx.user.id}});return json({ok:true,item:rows?.[0]});}
 if(request.method==='PATCH'){if(!id)throw new Error('Item ID required.');const before=(await supabase(`tenant_inspiration_items?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}&select=*&limit=1`))?.[0];if(!before)throw new Error('Inspiration item not found.');const expected=Number(d.lock_version||before.lock_version||1);if(Number(before.lock_version||1)!==expected)return json({error:'This design item changed in another session. Reload before saving again.',code:'EDIT_CONFLICT',current:before},409);const patch={updated_at:new Date().toISOString(),lock_version:expected+1,...await inventoryChanges(d,ctx.tenant.id,before)};if('image_url'in d)patch.image_url=clean(d.image_url,4000);for(const k of ['title','notes','source_url','category','client_note'])if(k in d)patch[k]=clean(d[k],k==='notes'||k==='client_note'?1200:4000)||null;for(const k of ['x','y','width','height','rotation','z_index'])if(k in d)patch[k]=Number(d[k])||0;if('is_client_visible'in d)patch.is_client_visible=!!d.is_client_visible;if('locked'in d)patch.locked=!!d.locked;if('status'in d){if(!['idea','shortlisted','approved','rejected'].includes(d.status))throw new Error('Invalid design status.');patch.status=d.status;patch.approved_at=d.status==='approved'?(before.approved_at||new Date().toISOString()):null}
 const saved=await supabase(`tenant_inspiration_items?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}&lock_version=eq.${encodeURIComponent(expected)}`,{method:'PATCH',body:patch,prefer:'return=representation'});if(!saved?.length){const latest=(await supabase(`tenant_inspiration_items?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}&select=*&limit=1`))?.[0];return json({error:'This design item changed in another session. Reload before saving again.',code:'EDIT_CONFLICT',current:latest},409)}
 return json({ok:true,item:saved[0]});}
 if(request.method==='DELETE'){
   if(!id)throw invalid('Item ID required.');
   await supabase(`tenant_inspiration_items?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}`,{method:'DELETE',prefer:'return=minimal'});
   return json({ok:true});
 }
 return json({error:'Method not allowed'},405)}catch(e){
  let detail;
  try{detail=JSON.parse(e.message)}catch{}
  if(detail?.code==='P0001')return json({error:detail.message||'Inventory is unavailable for this event.',code:detail.code},409);
  return json({error:e.message},e.status||500)
}};
