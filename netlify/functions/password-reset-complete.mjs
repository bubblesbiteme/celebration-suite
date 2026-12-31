import {json,supabase} from './_shared.mjs';
import {hashPassword} from './_session.mjs';
import {resetHash} from './_password-reset.mjs';

const enc=encodeURIComponent;
const tables=new Map([['tenant','tenant_users'],['client','tenant_client_users'],['platform','platform_admins']]);
const invalid=()=>json({error:'This reset link is invalid, already used or expired. Please request a new link.'},400);

export default async request=>{
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  try{
    const {token,password}=await request.json();
    if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))return invalid();
    if(typeof password!=='string'||password.length<10)return json({error:'Use at least 10 characters.'},400);
    // A single conditional update claims this link before any credential changes.
    const now=new Date().toISOString();
    const [r]=await supabase('password_reset_tokens?token_hash=eq.'+resetHash(token)+
      '&used_at=is.null&expires_at=gt.'+enc(now)+'&select=id,account_type,user_id,tenant_id,email,context',{
      method:'PATCH',body:{used_at:now},prefer:'return=representation'
    });
    if(!r || !tables.has(r.account_type))return invalid();
    const platform=r.account_type==='platform';
    if(!platform&&!r.tenant_id)return invalid();
    const scope=platform?'':'&tenant_id=eq.'+enc(r.tenant_id);
    const p=hashPassword(password);
    const patch={password_hash:p.hash,password_salt:p.salt,auth_provider:'password'};
    if(!platform)patch.updated_at=now;
    const updated=await supabase(tables.get(r.account_type)+'?id=eq.'+enc(r.user_id)+scope+
      '&status=eq.active&email=eq.'+enc(r.email)+'&select=id',{method:'PATCH',body:patch,prefer:'return=representation'});
    if(!updated?.length)return invalid();
    // Retire earlier outstanding links, including manual links for the same account.
    await supabase('password_reset_tokens?user_id=eq.'+enc(r.user_id)+'&account_type=eq.'+r.account_type+
      scope+'&used_at=is.null&created_at=lte.'+enc(now),{method:'PATCH',body:{used_at:now},prefer:'return=minimal'})
      .catch(()=>console.error('Could not retire other outstanding reset links'));
    return json({ok:true,account_type:r.account_type,context:r.account_type==='client'?r.context||{}:{}});
  }catch{
    return json({error:'Unable to update your password. Request a new link and try again.'},503);
  }
};
