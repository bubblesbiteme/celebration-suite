import {json,supabase,clean} from './_shared.mjs';
import {tenantContext,requireActive,requirePermission} from './_tenant.mjs';
import {assertEventAccess} from './_guest-access.mjs';
import {connectionAction,connectionFor} from './_ai-connection.mjs';
import {generate} from './_ai-providers.mjs';
import {contextFor,redactText} from './_ai-context.mjs';

const enc=encodeURIComponent;
const one=async path=>(await supabase(path))?.[0]||null;
const trim=(v,n=4000)=>String(v??'').slice(0,n);
const validReview=new Set(['unreviewed','approved','discarded']);
async function audit(ctx,eventId,action,details={},conversationId=null){
  await supabase('tenant_event_ai_audit_log',{method:'POST',body:{tenant_id:ctx.tenant.id,event_id:eventId,conversation_id:conversationId,action,actor_user_id:ctx.user.id,details},prefer:'return=minimal'}).catch(()=>{});
}
function instructions(mode){return `You are the Celebration Suite Event Assistant supporting the person planning this event. Use only the event data supplied in this request. Never claim an external action was completed. Never send messages, modify records, approve expenses, or make commitments. Clearly label assumptions and missing information. Protect client privacy. Give practical, concise planning output. Any client or vendor communication must be a reviewable draft only. Current mode: ${mode}.`;}

export default async request=>{try{
  const ctx=await tenantContext(request);requireActive(ctx);requirePermission(ctx,'manage_events');
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json') return json({error:'Send a JSON request.'},415);
  const body=await request.json().catch(()=>({})),eventId=body.booking_id||body.event_id;
  if(!eventId)return json({error:'event_id is required'},400);
  if(typeof eventId!=='string' || !/^[a-z0-9_-]+$/i.test(eventId))return json({error:'Choose a valid event.'},400);
  await assertEventAccess(ctx,eventId);
  const scope=`tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}`;
  if(!await one(`tenant_events?id=eq.${enc(eventId)}&tenant_id=eq.${enc(ctx.tenant.id)}&select=id&limit=1`))return json({error:'Event not found.'},404);
  if(['connection','connect','disconnect'].includes(body.action)){
    const settings=await one(`tenant_event_ai_settings?${scope}&select=is_enabled&limit=1`);
    const enabled=settings?.is_enabled!==false;
    const result=await connectionAction(ctx,body,enabled);
    return json({...result,enabled});
  }
  if(body.action==='settings'){
    const retention=Math.min(3650,Math.max(7,Number(body.retention_days)||90));
    const row={tenant_id:ctx.tenant.id,event_id:eventId,is_enabled:body.is_enabled!==false,allow_client_data:body.allow_client_data!==false,allow_financial_data:body.allow_financial_data!==false,allow_internal_notes:body.allow_internal_notes!==false,redact_contact_details:body.redact_contact_details!==false,retention_days:retention,require_approval:true,updated_at:new Date().toISOString()};
    await supabase('tenant_event_ai_settings?on_conflict=tenant_id,event_id',{method:'POST',body:row,prefer:'resolution=merge-duplicates,return=representation'});
    await audit(ctx,eventId,'settings_updated',{allow_client_data:row.allow_client_data,allow_financial_data:row.allow_financial_data,allow_internal_notes:row.allow_internal_notes,redact_contact_details:row.redact_contact_details,retention_days:retention,is_enabled:row.is_enabled});
    return json({ok:true,settings:row});
  }
  if(body.action==='review'){
    if(!body.conversation_id)throw new Error('conversation_id is required.');
    const status=validReview.has(body.review_status)?body.review_status:'unreviewed';
    const current=await one(`tenant_event_ai_conversations?id=eq.${enc(body.conversation_id)}&tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}&select=id&limit=1`);if(!current)throw new Error('AI response not found.');
    await supabase(`tenant_event_ai_conversations?id=eq.${enc(current.id)}`,{method:'PATCH',body:{review_status:status,reviewed_at:status==='unreviewed'?null:new Date().toISOString(),reviewed_by_user_id:status==='unreviewed'?null:ctx.user.id},prefer:'return=minimal'});
    await audit(ctx,eventId,'response_reviewed',{review_status:status},current.id);return json({ok:true});
  }
  if(body.action==='delete'){
    const current=await one(`tenant_event_ai_conversations?id=eq.${enc(body.conversation_id||'')}&tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}&select=id&limit=1`);if(!current)throw new Error('AI response not found.');
    await audit(ctx,eventId,'response_deleted',{},current.id);await supabase(`tenant_event_ai_conversations?id=eq.${enc(current.id)}`,{method:'DELETE',prefer:'return=minimal'});return json({ok:true});
  }
  if(body.action==='purge'||body.action==='purge_all'){
    let settings=await one(`tenant_event_ai_settings?tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}&select=*&limit=1`);const days=Math.min(3650,Math.max(7,Number(settings?.retention_days)||90));
    const extra=body.action==='purge'?`&created_at=lt.${enc(new Date(Date.now()-days*86400000).toISOString())}`:'';
    const old=await supabase(`tenant_event_ai_conversations?tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}${extra}&select=id`).catch(()=>[]);
    await supabase(`tenant_event_ai_conversations?tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}${extra}`,{method:'DELETE',prefer:'return=minimal'});
    await audit(ctx,eventId,body.action==='purge'?'history_purged':'history_purged_all',{retention_days:days,deleted_count:old.length});return json({ok:true,deleted_count:old.length});
  }
  let settings=await one(`tenant_event_ai_settings?tenant_id=eq.${enc(ctx.tenant.id)}&event_id=eq.${enc(eventId)}&select=*&limit=1`);
  if(!settings){settings={tenant_id:ctx.tenant.id,event_id:eventId,is_enabled:true,allow_client_data:true,allow_financial_data:true,allow_internal_notes:true,redact_contact_details:true,retention_days:90,require_approval:true};await supabase('tenant_event_ai_settings',{method:'POST',body:settings,prefer:'return=minimal'}).catch(()=>{});}
  if(settings.is_enabled===false)return json({error:'AI is disabled for this event.'},403);
  const prompt=clean(body.prompt,8000);if(!prompt)return json({error:'Enter a question or instruction.'},400);
  const mode=['general','summary','risks','timeline','tasks','email','vendor','budget','event_day'].includes(body.mode)?body.mode:'general';
  const connection=await connectionFor(ctx,body.connectionVersion);
  const eventContext=await contextFor(ctx,eventId,settings),contextFlags={client_data:settings.allow_client_data!==false,financial_data:settings.allow_financial_data!==false,internal_notes:settings.allow_internal_notes!==false,contact_details_redacted:settings.redact_contact_details!==false};
  const question=settings.redact_contact_details===false?prompt:redactText(prompt);
  const {text:answer,model,usage}=await generate({...connection,instructions:instructions(mode),
    input:`PLANNING REQUEST:\n${question}\n\nEVENT DATA (JSON):\n${trim(JSON.stringify(eventContext),60000)}`});
  contextFlags.provider=connection.provider;
  const saved=await supabase('tenant_event_ai_conversations',{method:'POST',body:{tenant_id:ctx.tenant.id,event_id:eventId,mode,prompt,response:answer,model,input_tokens:usage.input_tokens||null,output_tokens:usage.output_tokens||null,created_by_user_id:ctx.user.id,review_status:'unreviewed',context_flags:contextFlags},prefer:'return=representation'});const conversation=saved?.[0]||null;
  await audit(ctx,eventId,'response_generated',{mode,model,input_tokens:usage.input_tokens||null,output_tokens:usage.output_tokens||null,context_flags:contextFlags},conversation?.id||null);
  return json({ok:true,answer,conversation,model});
}catch(e){return json({error:e.status ? e.message : 'Could not complete the AI request. Please try again.'},e.status||500)}};
