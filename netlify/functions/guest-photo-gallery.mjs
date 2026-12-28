import {json,supabase,clean,origin} from './_shared.mjs';
import {tenantContext,requireActive,requirePermission} from './_tenant.mjs';
import {assertEventAccess} from './_guest-access.mjs';
const enc=encodeURIComponent;
function uploadLink(request,gallery){
  return gallery?.public_token
    ? new URL('/guest-photo-upload.html?token='+enc(gallery.public_token),origin(request)).href
    : null;
}

async function ensureGallery(ctx,eventId){
  const tenant=ctx.tenant.id;
  const get=async()=> (await supabase(`tenant_event_photo_galleries?tenant_id=eq.${enc(tenant)}&event_id=eq.${enc(eventId)}&select=*&limit=1`))?.[0];
  const existing=await get();
  if(existing)return existing;

  const e=(await supabase(`tenant_events?id=eq.${enc(eventId)}&tenant_id=eq.${enc(tenant)}&select=title&limit=1`))?.[0];
  if(!e)throw Object.assign(new Error('Event not found.'),{status:404});
  // The host and client can open the gallery at the same time. Reuse the
  // winner's stable token without changing the title or upload preferences.
  const rows=await supabase('tenant_event_photo_galleries?on_conflict=tenant_id,event_id',{
    method:'POST',prefer:'resolution=ignore-duplicates,return=representation',
    body:{tenant_id:tenant,event_id:eventId,title:`${e.title||'Event'} Guest Photos`}
  });
  const gallery=rows?.[0]||await get();
  if(!gallery)throw new Error('The guest gallery is unavailable. Please refresh the page.');
  return gallery;
}

export default async request=>{try{const ctx=await tenantContext(request);requireActive(ctx);requirePermission(ctx,'manage_events');const u=new URL(request.url),eventId=clean(u.searchParams.get('event_id'),100);
 if(request.method==='GET'&&!eventId){
  if(ctx.license?.plan_type==='single_event')return json({error:'Choose your event.'},403);
  const [events,galleries,photos]=await Promise.all([
   supabase(`tenant_events?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&select=id,title,event_date,client_name,client_email,status&order=event_date.asc.nullslast,created_at.desc&limit=1000`),
   supabase(`tenant_event_photo_galleries?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&select=*&order=created_at.desc&limit=1000`).catch(()=>[]),
   supabase(`tenant_event_guest_photos?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&select=id,event_id,status,created_at&order=created_at.desc&limit=10000`).catch(()=>[])
  ]);
  const gm=new Map((galleries||[]).map(x=>[String(x.event_id),x]));
  const counts={};for(const p of photos||[]){const k=String(p.event_id);counts[k]??={total:0,pending:0,approved:0,hidden:0};counts[k].total++;if(counts[k][p.status]!=null)counts[k][p.status]++;}
  const albums=(events||[]).map(e=>{const g=gm.get(String(e.id))||null,c=counts[String(e.id)]||{total:0,pending:0,approved:0,hidden:0};return {event:e,gallery:g,counts:c,public_url:uploadLink(request,g)}});
  return json({albums});
 }
 if(!eventId)throw new Error('Event ID required.');await assertEventAccess(ctx,eventId);let g=await ensureGallery(ctx,eventId);
 if(request.method==='GET'&&u.searchParams.get('qr_only')==='1'){
  return json({gallery:g,public_url:uploadLink(request,g)});
 }
 if(request.method==='GET'){const photos=await supabase(`tenant_event_guest_photos?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}&select=*&order=created_at.desc&limit=5000`).catch(()=>[]);return json({gallery:g,photos,public_url:uploadLink(request,g)});}
 const d=await request.json().catch(()=>({}));
 if(request.method==='PATCH'&&d.action==='settings'){const patch={updated_at:new Date().toISOString()};if('enabled'in d)patch.enabled=!!d.enabled;if('title'in d)patch.title=clean(d.title,200)||null;if('welcome_message'in d)patch.welcome_message=clean(d.welcome_message,1200)||null;if('allow_guest_captions'in d)patch.allow_guest_captions=!!d.allow_guest_captions;if('moderation_required'in d)patch.moderation_required=!!d.moderation_required;if('client_can_download'in d)patch.client_can_download=!!d.client_can_download;if('client_can_print'in d)patch.client_can_print=!!d.client_can_print;const rows=await supabase(`tenant_event_photo_galleries?id=eq.${enc(g.id)}&tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}`,{method:'PATCH',body:patch});if(!rows?.[0])throw new Error('Unable to save gallery settings.');g=rows[0];return json({ok:true,gallery:g,public_url:uploadLink(request,g)});}
 if(request.method==='PATCH'&&d.action==='photo-status'){const id=clean(d.id,100),status=['pending','approved','hidden'].includes(d.status)?d.status:null;if(!id||!status)throw new Error('Photo and status are required.');await supabase(`tenant_event_guest_photos?id=eq.${encodeURIComponent(id)}&tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&event_id=eq.${encodeURIComponent(eventId)}`,{method:'PATCH',body:{status,updated_at:new Date().toISOString()},prefer:'return=minimal'});return json({ok:true});}
 return json({error:'Method not allowed'},405);
}catch(e){return json({error:e.message},e.status||400)}};
