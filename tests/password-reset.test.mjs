import test from 'node:test';
import assert from 'node:assert/strict';
import requestReset from '../netlify/functions/password-reset-request.mjs';
import complete from '../netlify/functions/password-reset-complete.mjs';
import {handler} from '../netlify/functions/platform-observability.mjs';
import {resetHash} from '../netlify/functions/_password-reset.mjs';
import {createPlatformSession,platformSessionCookie,verifyPassword} from '../netlify/functions/_session.mjs';

const email='owner@example.test', password='Test passphrase 123';
const post=body=>new Request('https://custom.example.test/',{method:'POST',body:JSON.stringify(body)});
const tokenOf=link=>new URLSearchParams(new URL(link).hash.slice(1)).get('token');
function setup(t){
  const old=process.env;
  t.after(()=>{process.env=old});
  process.env={SESSION_SECRET:'fixture',SUPABASE_SECRET_KEY:'sb_secret_fixture',RESEND_API_KEY:'fake',SITE_URL:'https://planner.example.test/',
    PLATFORM_FROM_EMAIL:'"Celebration Suite <sender@example.test>"'};
  const db={tokens:[],mail:[],audit:[],updates:[],unexpected:[],active:true,access:true,delivery:'delivered'};
  t.after(()=>assert.deepEqual(db.unexpected,[]));
  const account={id:'test-user',tenant_id:'test-tenant',email,status:'active'};
  const cookie=platformSessionCookie(createPlatformSession({admin_id:'admin'})).split(';')[0];
  db.admin=(action,session=cookie)=>handler({httpMethod:'POST',headers:{cookie:session},body:JSON.stringify({kind:'user',id:account.id,action})});
  t.mock.method(globalThis,'fetch',async(url,init={})=>{
    const u=new URL(url), path=u.pathname, q=u.searchParams, method=init.method||'GET', body=JSON.parse(init.body||'null');
    const reply=data=>Response.json(data);
    if(u.hostname==='api.resend.com'&&path==='/emails'&&method==='POST'){
      db.mail.push(body);
      if(db.fail)return Response.json({message:'private provider failure'},{status:db.fail});
      return reply({id:'msg-1'});
    }
    if(u.hostname==='api.resend.com'&&path==='/emails/msg-1')return reply({last_event:db.delivery,html:'sensitive message'});
    if(path==='/rest/v1/platform_admin_actions'){
      if(method==='POST')db.audit.unshift(body);
      return reply(db.audit.filter(a=>a.action_type==='password_reset_email'));
    }
    if(path==='/rest/v1/tenant_events')return reply([{id:'e',tenant_id:'test-tenant',client_email:email}]);
    if(path==='/rest/v1/tenants')return reply([{id:'test-tenant'}]);
    if(path==='/rest/v1/tenant_client_event_access')return reply(db.access?[{id:'access'}]:[]);
    if(path==='/rest/v1/password_reset_tokens'){
      if(method==='POST'){db.tokens.push(body);return reply([])}
      if(method==='PATCH'){
        const matching=db.tokens.filter(x=>!x.used_at && (q.has('token_hash')?q.get('token_hash')==='eq.'+x.token_hash &&
          (!q.has('expires_at')||Date.parse(x.expires_at)>Date.parse(q.get('expires_at').slice(3))):q.get('user_id')==='eq.'+x.user_id));
        for(const x of matching)Object.assign(x,body);
        return reply(matching);
      }
    }
    if(['/rest/v1/tenant_users','/rest/v1/tenant_client_users','/rest/v1/platform_admins'].includes(path)){
      if(q.get('id')==='eq.admin')return reply([{id:'admin'}]);
      if(method==='PATCH'){
        if(!db.active || q.get('email')!=='eq.'+email || q.get('status')!=='eq.active')return reply([]);
        db.updates.push({path,body});return reply([{id:account.id}]);
      }
      if(q.has('email') && q.get('email')!=='ilike.'+email)return reply([]);
      return reply([{...account,status:db.active?'active':'disabled',tenant_id:path.endsWith('platform_admins')?undefined:account.tenant_id}]);
    }
    db.unexpected.push(path);throw Error('Unexpected endpoint');
  });
  return db;
}

test('only active platform sessions can generate a tenant recovery link, even without mail',async t=>{
  const db=setup(t);
  delete process.env.RESEND_API_KEY;
  assert.equal((await db.admin('password_reset','')).statusCode,401);
  const response=await db.admin('password_reset');
  assert.equal(response.statusCode,200);
  const link=JSON.parse(response.body).action_link;
  assert.equal(new URL(link).origin,'https://planner.example.test');
  const token=tokenOf(link);
  assert.equal(db.tokens[0].token_hash,resetHash(token));
  assert.equal(JSON.stringify([db.tokens,db.audit]).includes(token),false);
  assert.equal(db.mail.length,0);
  assert.equal((await complete(post({token,password}))).status,200);
  assert.equal(db.updates[0].path,'/rest/v1/tenant_users');
  db.active=false;
  assert.equal((await db.admin('password_reset')).statusCode,409);
});

test('admin email and status do not return or log reset links or message bodies',async t=>{
  const db=setup(t);
  const res=await db.admin('send_password_reset');
  assert.deepEqual(JSON.parse(res.body),{ok:true,result:'accepted'});
  assert.equal(db.mail[0].from,'Celebration Suite <sender@example.test>');
  assert.deepEqual(db.mail[0].to,[email]);
  assert.equal(db.mail[0].reply_to,'sender@example.test');
  for(const event of ['delivered','bounced','suppressed']){
    db.delivery=event;
    assert.deepEqual(JSON.parse((await db.admin('reset_delivery')).body),{result:event});
  }
  assert.doesNotMatch(JSON.stringify(db.audit),/reset-password|token|private provider/);
});

for(const [type,extra,table] of [
  ['tenant',{},'tenant_users'],['platform',{},'platform_admins'],
  ['client',{portal_token:'invite'},'tenant_client_users'],['client',{tenant:'orchid'},'tenant_client_users']
]){
  test(type+' reset '+Object.keys(extra)+' reaches the right account exactly once',async t=>{
    const db=setup(t);
    const res=await requestReset(post({email,account_type:type,...extra}));
    const message=await res.json();
    assert.equal(message.ok,true);
    assert.equal(db.tokens[0].account_type,type);
    const link=db.mail[0].text.split('\n')[1];
    assert.ok(db.mail[0].html.includes(link.replaceAll('&','&amp;')));
    const token=tokenOf(link);
    assert.ok(token && !JSON.stringify(message).includes(token));
    assert.equal((await complete(post({token,password:'short'}))).status,400);
    const responses=await Promise.all([1,2].map(()=>complete(post({token,password}))));
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,400]);
    const success=await responses.find(r=>r.ok).json();
    for(const k in extra)assert.equal(success.context[k],extra[k]);
    assert.equal(db.updates.length,1);
    assert.equal(db.updates[0].path,'/rest/v1/'+table);
    const {password_salt,password_hash}=db.updates[0].body;
    assert.ok(verifyPassword(password,password_salt,password_hash));
  });
}
test('unknown addresses and clients without access stay private',async t=>{
  const db=setup(t);db.access=false;
  const unknown=await requestReset(post({email:'unknown@example.test'}));
  const denied=await requestReset(post({email,account_type:'client',tenant:'orchid'}));
  assert.deepEqual(await unknown.json(),await denied.json());
  assert.equal(db.tokens.length+db.mail.length,0);
});
test('failed sends retire the token and hide provider details',async t=>{
  const db=setup(t);db.fail=403;
  const res=await requestReset(post({email}));
  assert.equal(res.status,503);
  assert.doesNotMatch(await res.text(),/private provider|token|owner@/);
  assert.ok(db.tokens[0].used_at);
  assert.equal(db.audit[0].metadata.result,'authorization');
  assert.equal((await db.admin('password_reset')).statusCode,200);
});
test('expired tokens, inactive accounts and sibling links cannot change passwords',async t=>{
  const db=setup(t);
  const issue=async()=>tokenOf(JSON.parse((await db.admin('password_reset')).body).action_link);
  const expired=await issue();
  db.tokens[0].expires_at=new Date(0).toISOString();
  assert.equal((await complete(post({token:expired,password}))).status,400);
  const beforeDisable=await issue();
  db.active=false;
  assert.equal((await complete(post({token:beforeDisable,password}))).status,400);
  db.active=true;
  const older=await issue(),current=await issue();
  assert.equal((await complete(post({token:current,password}))).status,200);
  assert.equal((await complete(post({token:older,password}))).status,400);
  assert.equal(db.updates.length,1);
});
