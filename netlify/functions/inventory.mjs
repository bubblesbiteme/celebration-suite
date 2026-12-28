import {inventoryCatalog} from './_inventory-catalog.mjs';
import {json,supabase,clean} from './_shared.mjs';
import {tenantContext,requireActive,requirePermission,assertEventAccess} from './_tenant.mjs';
import crypto from 'node:crypto';
async function eventDate(ctx,eventId){const ev=(await supabase(`tenant_events?id=eq.${encodeURIComponent(eventId)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&select=id,event_date&limit=1`))?.[0];if(!ev)throw new Error('Event not found.');return ev.event_date||null}
const qr=()=>`INV-${crypto.randomUUID().replace(/-/g,'').slice(0,16).toUpperCase()}`;
const autoSku=()=>`CS-${crypto.randomUUID().replace(/-/g,'').slice(0,8).toUpperCase()}`;
const num=v=>Math.max(0,Number(v)||0);
const norm=v=>String(v||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'');
const enc=encodeURIComponent;
const conflict=message=>Object.assign(new Error(message),{status:409});

// design_quantity is the combined board and floor-plan allocation.
export function reservationParts(row){
  const design=num(row?.design_quantity);
  const legacyBoard=row?.design_item_ids?.length&&!String(row.source||'').includes('floorplan')?design:0;
  const board=num(row?.board_quantity??legacyBoard);
  const floor=Math.max(0,design-board);
  return {manual:num(row?.manual_quantity??(num(row?.quantity)-design)),board,floor};
}
export function reservationSource(manual,board,floor){
  return [manual&&'manual',board&&'board',floor&&'floorplan'].filter(Boolean).join('+');
}

export async function otherReservationTotals(tenantId,eventId,date,itemId){
  const totals=new Map();
  if(!date)return totals;
  const events=await supabase(`tenant_events?tenant_id=eq.${enc(tenantId)}&event_date=eq.${enc(date)}&id=neq.${enc(eventId)}&select=id`);
  const ids=(events||[]).map(x=>enc(x.id));
  if(!ids.length)return totals;
  const filter=itemId?`&inventory_item_id=eq.${enc(itemId)}`:'';
  const rows=await supabase(`tenant_inventory_reservations?tenant_id=eq.${enc(tenantId)}&event_id=in.(${ids.join(',')})${filter}&select=inventory_item_id,quantity`);
  for(const row of rows||[]){
    const id=row.inventory_item_id??itemId;
    totals.set(id,(totals.get(id)||0)+num(row.quantity));
  }
  return totals;
}

// Never release or replace quantities another editor changed after the read.
export async function updateReservation(tenantId,row,patch){
  const matches=['quantity','manual_quantity','design_quantity','board_quantity']
    .filter(key=>row[key]!=null).map(key=>`&${key}=eq.${enc(row[key])}`).join('');
  const path=`tenant_inventory_reservations?id=eq.${enc(row.id)}&tenant_id=eq.${enc(tenantId)}&event_id=eq.${enc(row.event_id)}${matches}`;
  const changed=await supabase(path,{method:patch?'PATCH':'DELETE',body:patch,prefer:'return=representation'});
  if(!changed?.length)throw conflict('This reservation changed in another session. Reload and try again.');
}

export async function reserveManual(ctx,d,event){
  const eventId=event?.id||d.event_id,tenantId=ctx.tenant.id;
  if(!eventId||!d.inventory_item_id)throw Object.assign(new Error('Event and inventory item are required.'),{status:400});
  const qty=Number(d.quantity??1);
  if(!Number.isSafeInteger(qty)||qty<1)throw Object.assign(new Error('Enter a positive whole number for quantity.'),{status:400});
  if(!event)await assertEventAccess(ctx,eventId);
  const date=event?event.event_date:await eventDate(ctx,eventId);
  const item=(await supabase(`tenant_inventory_items?id=eq.${enc(d.inventory_item_id)}&tenant_id=eq.${enc(tenantId)}&select=id,quantity&limit=1`))?.[0];
  if(!item)throw Object.assign(new Error('Inventory item not found.'),{status:404});
  const [other,rows]=await Promise.all([
    otherReservationTotals(tenantId,eventId,date,item.id),
    supabase(`tenant_inventory_reservations?tenant_id=eq.${enc(tenantId)}&event_id=eq.${enc(eventId)}&inventory_item_id=eq.${enc(item.id)}&select=*&limit=1`)
  ]);
  const existing=rows?.[0],used=other.get(item.id)||0;
  const {board,floor}=reservationParts(existing),designQty=board+floor;
  if(used+qty+designQty>Number(item.quantity||0))throw conflict(`Only ${Math.max(0,Number(item.quantity||0)-used-designQty)} available for manual reservation on that event date.`);
  const now=new Date().toISOString();
  const patch={manual_quantity:qty,quantity:qty+designQty,source:reservationSource(qty,board,floor),last_reconciled_at:now,updated_at:now};
  if('notes' in d)patch.notes=clean(d.notes,2000)||null;
  if(existing)await updateReservation(tenantId,existing,patch);
  else await supabase('tenant_inventory_reservations',{method:'POST',body:{tenant_id:tenantId,event_id:eventId,inventory_item_id:item.id,design_quantity:0,reservation_status:'reserved',...patch},prefer:'return=minimal'});
}

export async function releaseManual(ctx,id,eventId){
  if(!id)throw Object.assign(new Error('Reservation ID is required.'),{status:400});
  const tenantId=ctx.tenant.id,filter=eventId?`&event_id=eq.${enc(eventId)}`:'';
  const row=(await supabase(`tenant_inventory_reservations?id=eq.${enc(id)}&tenant_id=eq.${enc(tenantId)}${filter}&select=*&limit=1`))?.[0];
  if(!row)throw Object.assign(new Error('Reservation not found.'),{status:404});
  await assertEventAccess(ctx,row.event_id);
  const {board,floor}=reservationParts(row),designQty=board+floor;
  const now=new Date().toISOString();
  if(designQty)await updateReservation(tenantId,row,{manual_quantity:0,quantity:designQty,source:reservationSource(0,board,floor),last_reconciled_at:now,updated_at:now});
  else await updateReservation(tenantId,row);
}
async function inventoryPayload(ctx,queryEvent){
  if(queryEvent)await assertEventAccess(ctx,queryEvent);
  const [items,images]=await Promise.all([
    inventoryCatalog(supabase,ctx.tenant.id),
    inventoryCatalog(supabase,ctx.tenant.id,{images:true}).catch(()=>[])
  ]);
  const imageMap={};for(const im of images||[])(imageMap[im.inventory_item_id]??=[]).push(im);
  for(const item of items||[])item.images=imageMap[item.id]||[];
  let reservations=[],conflicts=[];
  if(queryEvent){
    const [rows,date]=await Promise.all([
      supabase(`tenant_inventory_reservations?tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(queryEvent)}&select=*`),
      eventDate(ctx,queryEvent)
    ]);
    reservations=rows||[];
    const totals=await otherReservationTotals(ctx.tenant.id,queryEvent,date);
    conflicts=Array.from(totals,([inventory_item_id,other_reserved])=>({inventory_item_id,other_reserved}));
  }
  return {items,reservations,conflicts};
}
export default async request=>{try{
 const ctx=await tenantContext(request);requireActive(ctx);requirePermission(ctx,'manage_inventory');const u=new URL(request.url),action=u.searchParams.get('action'),id=u.searchParams.get('id'),queryEvent=u.searchParams.get('event_id');
 if(request.method==='GET'&&action==='lookup'){const code=clean(u.searchParams.get('code'),240);if(!code)return json({item:null});const raw=code.replace(/^CSINV:/i,'').replace(/^INV:/i,'');const rows=await inventoryCatalog(supabase,ctx.tenant.id);const found=(rows||[]).find(x=>[x.qr_code,x.barcode,x.sku,x.id].some(v=>String(v||'').toLowerCase()===raw.toLowerCase()));if(!found)return json({item:null});const [images,reservations]=await Promise.all([supabase(`tenant_inventory_images?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&inventory_item_id=eq.${encodeURIComponent(found.id)}&select=*&order=sort_order.asc,created_at.asc`).catch(()=>[]),supabase(`tenant_inventory_reservations?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&inventory_item_id=eq.${encodeURIComponent(found.id)}&select=*,tenant_events(title,event_date)&order=created_at.desc&limit=100`).catch(()=>[])]);return json({item:{...found,images:images||[]},reservations});}
 if(request.method==='GET')return json(await inventoryPayload(ctx,queryEvent));
 const d=await request.json().catch(()=>({}));
 if(request.method==='POST'&&action==='bulk-import'){
   const rows=Array.isArray(d.rows)?d.rows:[];if(!rows.length)throw new Error('No inventory rows were supplied.');if(rows.length>5000)throw new Error('Bulk import is limited to 5,000 rows at a time.');
   const existing=await inventoryCatalog(supabase,ctx.tenant.id);let created=0,updated=0;const errors=[];
   for(let i=0;i<rows.length;i++){try{const r=rows[i]||{},name=clean(r.name||r.item_name||r.item,180);if(!name)throw new Error('Missing item name');const sku=clean(r.sku||r.code,120)||null,barcode=clean(r.barcode,180)||null;const match=(existing||[]).find(x=>(sku&&String(x.sku||'').toLowerCase()===sku.toLowerCase())||(barcode&&String(x.barcode||'').toLowerCase()===barcode.toLowerCase())||(!sku&&!barcode&&norm(x.name)===norm(name)));const truthy=v=>v===true||['true','1','yes','y'].includes(String(v||'').trim().toLowerCase());const body={name,category:clean(r.category,120)||null,sku,barcode,quantity:num(r.quantity??r.qty??r.count),replacement_value:num(r.replacement_value??r.replacement_cost??r.value),rental_price:num(r.rental_price),rentable:truthy(r.rentable),notes:clean(r.notes,1500)||null,storage_location:clean(r.storage_location||r.location,300)||null,condition:clean(r.condition,60)||'good',image_url:clean(r.image_url||r.photo_url||r.image,1500)||null,unit:clean(r.unit,40)||'each',floor_plan_type:clean(r.floor_plan_type,80)||null,floor_plan_multiplier:Math.max(.01,Number(r.floor_plan_multiplier)||1),auto_reserve:truthy(r.auto_reserve),is_active:r.is_active===''||r.is_active==null?true:truthy(r.is_active),import_source:clean(d.file_name||'bulk upload',180),updated_at:new Date().toISOString()};if(match){await supabase(`tenant_inventory_items?id=eq.${encodeURIComponent(match.id)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}`,{method:'PATCH',body,prefer:'return=minimal'});Object.assign(match,body);updated++;}else{const inserted=await supabase('tenant_inventory_items',{method:'POST',body:{tenant_id:ctx.tenant.id,qr_code:qr(),...body}});if(inserted?.[0])existing.push(inserted[0]);created++;}}catch(e){errors.push({row:i+2,error:e.message})}}
   await supabase('tenant_inventory_import_batches',{method:'POST',body:{tenant_id:ctx.tenant.id,file_name:clean(d.file_name,220)||null,row_count:rows.length,created_count:created,updated_count:updated,error_count:errors.length,errors,created_by:ctx.user.id},prefer:'return=minimal'}).catch(()=>null);
   return json({ok:true,created,updated,errors});
 }
 if(request.method==='POST'&&action==='match-photo'){const file=clean(d.file_name,220);if(!file)throw new Error('File name required.');const stem=norm(file.replace(/\.[^.]+$/,''));const items=await inventoryCatalog(supabase,ctx.tenant.id,{fields:'id,name,sku,barcode,qr_code'});const scored=(items||[]).map(x=>{const vals=[x.sku,x.barcode,x.qr_code,x.name].filter(Boolean).map(norm);let score=0;for(const v of vals){if(v===stem)score=Math.max(score,100);else if(v&&stem.includes(v))score=Math.max(score,80);else if(v&&v.includes(stem))score=Math.max(score,65)}return{x,score}}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);return json({match:scored[0]?.x||null,score:scored[0]?.score||0});}
 if(request.method==='POST'&&action==='reserve'){await reserveManual(ctx,d);return json({ok:true});}
 if(request.method==='POST'&&action==='pack'){const r=(await supabase(`tenant_inventory_reservations?id=eq.${encodeURIComponent(d.reservation_id||'')}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&select=*&limit=1`))?.[0];if(!r)throw new Error('Reservation not found.');await assertEventAccess(ctx,r.event_id);await supabase(`tenant_inventory_reservations?id=eq.${encodeURIComponent(r.id)}`,{method:'PATCH',body:{packed_at:d.packed===false?null:new Date().toISOString(),packing_notes:clean(d.notes,500)||null,reservation_status:d.packed===false?'reserved':'packed'},prefer:'return=minimal'});return json({ok:true});}
 if(request.method==='POST'&&action==='checkout'){const r=(await supabase(`tenant_inventory_reservations?id=eq.${encodeURIComponent(d.reservation_id||'')}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&select=*&limit=1`))?.[0];if(!r)throw new Error('Reservation not found.');await assertEventAccess(ctx,r.event_id);await supabase(`tenant_inventory_reservations?id=eq.${encodeURIComponent(r.id)}`,{method:'PATCH',body:{checked_out_at:new Date().toISOString(),checked_out_by:ctx.user.id,checkout_notes:clean(d.notes,500)||null,checked_in_at:null,checked_in_by:null,reservation_status:'checked_out'},prefer:'return=minimal'});return json({ok:true});}
 if(request.method==='POST'&&action==='checkin'){const r=(await supabase(`tenant_inventory_reservations?id=eq.${encodeURIComponent(d.reservation_id||'')}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&select=*&limit=1`))?.[0];if(!r)throw new Error('Reservation not found.');await assertEventAccess(ctx,r.event_id);await supabase(`tenant_inventory_reservations?id=eq.${encodeURIComponent(r.id)}`,{method:'PATCH',body:{checked_in_at:new Date().toISOString(),checked_in_by:ctx.user.id,return_condition:clean(d.return_condition,80)||'good',reservation_status:'returned'},prefer:'return=minimal'});return json({ok:true});}
 if(request.method==='DELETE'&&action==='reserve'){await releaseManual(ctx,id,queryEvent);return json({ok:true});}
 if(request.method==='POST'){const name=clean(d.name,180);if(!name)throw new Error('Item name required.');const qrcode=qr(),skuValue=clean(d.sku,120)||autoSku();const rows=await supabase('tenant_inventory_items',{method:'POST',body:{tenant_id:ctx.tenant.id,qr_code:qrcode,name,category:clean(d.category,120)||null,sku:skuValue,quantity:num(d.quantity),replacement_value:num(d.replacement_value),notes:clean(d.notes,1500)||null,image_url:clean(d.image_url,1500)||null,storage_location:clean(d.storage_location,300)||null,condition:clean(d.condition,60)||'good',rentable:d.rentable===true||d.rentable==='true',rental_price:num(d.rental_price),barcode:clean(d.barcode,180)||null,unit:clean(d.unit,40)||'each',floor_plan_type:clean(d.floor_plan_type,80)||null,floor_plan_multiplier:Math.max(.01,Number(d.floor_plan_multiplier)||1),auto_reserve:d.auto_reserve===true||d.auto_reserve==='true',is_active:d.is_active!==false&&d.is_active!=='false'}});return json({ok:true,item:rows?.[0]});}
 if(request.method==='PATCH'){if(!d.id)throw new Error('Inventory item ID required.');const patch={updated_at:new Date().toISOString()};for(const k of ['name','category','sku','notes','image_url','storage_location','condition','barcode','qr_code','unit','floor_plan_type'])if(k in d)patch[k]=clean(d[k],k==='notes'?1500:300)||null;for(const k of ['quantity','replacement_value','rental_price'])if(k in d)patch[k]=num(d[k]);if('floor_plan_multiplier'in d)patch.floor_plan_multiplier=Math.max(.01,Number(d.floor_plan_multiplier)||1);if('rentable'in d)patch.rentable=d.rentable===true||d.rentable==='true';if('auto_reserve'in d)patch.auto_reserve=d.auto_reserve===true||d.auto_reserve==='true';if('is_active'in d)patch.is_active=d.is_active===true||d.is_active==='true';await supabase(`tenant_inventory_items?id=eq.${encodeURIComponent(d.id)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}`,{method:'PATCH',body:patch,prefer:'return=minimal'});return json({ok:true});}
 if(request.method==='DELETE'){await supabase(`tenant_inventory_items?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}`,{method:'DELETE',prefer:'return=minimal'});return json({ok:true});}
 return json({error:'Method not allowed'},405);
}catch(e){return json({error:e.message},e.status||500)}};
