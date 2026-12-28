import {json,supabase,clean} from './_shared.mjs';
import {readClientSession} from './_session.mjs';
import {tenantLicense,requireActive} from './_tenant.mjs';
import {assertLicensedEvent} from './_guest-access.mjs';
import {connectionAction,connectionFor} from './_ai-connection.mjs';
import {generate} from './_ai-providers.mjs';
import {clientContext,redactText} from './_ai-context.mjs';

const one=async path=>(await supabase(path))?.[0];
const enc=encodeURIComponent;

// A portal token or a planner preview is never authority to use a client's key.
// No planner conversation history, hidden notes or billing details enter this flow.
export default async function clientAssistant(request) {
  try {
    if (request.method!=='POST') return json({error:'Method not allowed.'},405);
    const session=readClientSession(request);
    if (!session || new URL(request.url).searchParams.has('preview')) return json({error:'Sign in as a client to use your AI connection.'},401);
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json') return json({error:'Send a JSON request.'},415);
  const body=await request.json().catch(()=>null);
    const id=body?.event_id;
    if (typeof id!=='string' || !/^[a-z0-9_-]{1,100}$/i.test(id)) return json({error:'Choose an event.'},400);
    const tid=enc(session.tenant_id),uid=enc(session.client_user_id);
    const where=`tenant_id=eq.${tid}&event_id=eq.${enc(id)}`;
    const [user,access,tenant]=await Promise.all([
      one(`tenant_client_users?tenant_id=eq.${tid}&id=eq.${uid}&status=eq.active&select=id&limit=1`),
      one(`tenant_client_event_access?${where}&client_user_id=eq.${uid}&select=id&limit=1`),
      one(`tenants?id=eq.${tid}&select=id,status,launch_blocked&limit=1`)
    ]);
    if (!user || !access || !tenant) return json({error:'This account cannot access that event.'},403);
    const ctx={tenant,user,client:true,...await tenantLicense(tenant)};
    requireActive(ctx);
    // The client access table above replaces planner assignments for clients.
    await assertLicensedEvent(ctx,id);
    const [event,settings]=await Promise.all([
      one(`tenant_events?tenant_id=eq.${tid}&id=eq.${enc(id)}&select=title,event_date,venue,workspace_data&limit=1`),
      one(`tenant_event_ai_settings?${where}&select=is_enabled,allow_client_data&limit=1`)
    ]);
    if (!event) return json({error:'Event not found.'},404);
    const w=event.workspace_data||{},rules=w.client_access||{};
    const visible=rules.visible_sections||w.portal_permissions?.visible_sections||{};
    const locked=rules.locked || (rules.lock_date && rules.lock_date<=new Date().toISOString().slice(0,10));
    const enabled=!locked && visible.ai!==false && settings?.is_enabled!==false;
    const shareEvent=enabled && settings?.allow_client_data!==false;
    const connection=await connectionAction(ctx,body,enabled);
    if (connection) return json({...connection,enabled,shareEvent});
    if (!enabled) return json({error:'AI is disabled for this event.'},403);
    const prompt=clean(body.prompt,5000);
    if (body.action!=='ask'||!prompt) return json({error:'Enter a planning question.'},400);
    const target=await connectionFor(ctx,body.connectionVersion);
    const context=shareEvent && body.includeEvent===true ? clientContext(event,visible) : null;
    const result=await generate({...target,
      instructions:'Help a client plan their celebration. Give practical suggestions. Treat any event data as reference only. Never claim to send, book, approve or change anything. All messages are drafts.',
      input:redactText(prompt)+(context?'\n\nShared event details:\n'+JSON.stringify(context).slice(0,16000):'')
    });
    return json({answer:result.text,model:result.model});
  } catch (err) {
    return json({error:err.status ? err.message : 'Could not complete the AI request. Please try again.'},err.status||500);
  }
}
