import {json,supabase,clean} from './_shared.mjs';
import {platformEmailConfigured} from './_platform_mailer.mjs';
import {issueReset,mailUnavailable} from './_password-reset.mjs';

const generic=()=>json({ok:true,message:'If this email matches an active account, check your inbox and spam folder for a link from Celebration Suite. If nothing arrives in a few minutes, contact support.'});
const enc=encodeURIComponent;
const first=async path=>(await supabase(path+'&limit=1'))?.[0];

async function account(type,email,portal,slug) {
  let table = type==='platform' ? 'platform_admins' : 'tenant_users';
  let scope = '', context = {};
  if(type==='client'){
    table='tenant_client_users';
    let tenantId;
    if(portal){
      const ev=await first('tenant_events?client_portal_token=eq.'+enc(portal)+'&select=id,tenant_id,client_email');
      if(!ev || String(ev.client_email||'').trim().toLowerCase()!==email)return;
      tenantId=ev.tenant_id;
      context={portal_token:portal,event_id:ev.id};
    }else if(slug){
      tenantId=(await first('tenants?slug=eq.'+enc(slug)+'&status=eq.active&select=id'))?.id;
      context={tenant:slug};
    }
    if(!tenantId)return;
    scope='&tenant_id=eq.'+enc(tenantId);
  }
  const fields=type==='platform'?'id,email,status':'id,email,status,tenant_id';
  const user=await first(table+'?email=ilike.'+enc(email.replace(/[_%\\]/g,'\\$&'))+scope+'&status=eq.active&select='+fields);
  if(!user || user.email.toLowerCase()!==email)return;
  if(type==='client'){
    const event=context.event_id?'&event_id=eq.'+enc(context.event_id):'';
    if(!await first('tenant_client_event_access?client_user_id=eq.'+enc(user.id)+scope+event+'&select=id'))return;
  }
  return {user,context};
}

export default async request=>{
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!platformEmailConfigured())return json({error:mailUnavailable},503);
  try{
    const d=await request.json();
    const email=clean(d.email,180).toLowerCase();
    const type=d.account_type || 'tenant';
    if(!['tenant','platform','client'].includes(type) || !/^[^@*\s]+@[^@*\s]+$/.test(email))return generic();
    const match=await account(type,email,clean(d.portal_token,120),clean(d.tenant,120));
    if(!match)return generic();
    const result=await issueReset({...match,type,ip:request.headers.get('x-nf-client-connection-ip')||''});
    if(!result.ok)return json({error:mailUnavailable},503);
    return generic();
  }catch{
    console.error('Could not process reset request');
    return json({error:mailUnavailable},503);
  }
};
