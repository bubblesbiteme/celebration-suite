import test from 'node:test';
import assert from 'node:assert/strict';
import planner from '../netlify/functions/event-ai-assistant.mjs';
import portal from '../netlify/functions/client-ai-assistant.mjs';
import tenantSettings from '../netlify/functions/tenant-settings.mjs';
import {createSession,sessionCookie,createClientSession,clientSessionCookie} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';
import {decrypt} from '../netlify/functions/_crypto.mjs';

const platformKey='fixture-platform-secret', key='fixture-personal-secret', replacement='fixture-replacement-secret';
const connect={action:'connect',provider:'anthropic',apiKey:key};
const ask={action:'ask',prompt:'Plan a toast for friend@example.com'};
const status={action:'connection'};
const disconnect={action:'disconnect'};
const clean = data => {
  for (const value of [platformKey,key,replacement]) assert.ok(!JSON.stringify(data).includes(value));
};

function fixture(t) {
  const env=process.env;
  t.after(()=>{process.env=env});
  process.env={SESSION_SECRET:'test-only',INTEGRATION_ENCRYPTION_KEY:'integration-test-only',
    SUPABASE_SECRET_KEY:'fixture-only',OPENAI_API_KEY:platformKey,OPENAI_MODEL:'example-platform'};
  process.env.SUPABASE_URL='https://'+supabaseStatus().project_ref+'.invalid';
  const event={id:'one',tenant_id:'tenant',title:'Garden supper',client_name:'Private host',service_fee:55001,
    workspace_data:{client_access:{visible_sections:{timeline:false}},notes:['Internal note'],
      timeline:[{title:'Hidden timeline'}],checklist:[{title:'Order cake'},{title:'Hidden item',internal_only:true}]}};
  const license={tenant_id:'tenant',plan_type:'single_event',status:'active',event_id:'one'};
  const settings={tenant_id:'tenant',event_id:'one',is_enabled:true,allow_client_data:false,
    allow_financial_data:false,allow_internal_notes:false,redact_contact_details:true};
  const db={
    tenants:[{id:'tenant',status:'active'}],licenses:[license],
    tenant_users:[{tenant_id:'tenant',id:'same',role:'owner',status:'active'}],
    tenant_client_users:['same','other'].map(id=>({id,tenant_id:'tenant',status:'active'})),
    tenant_client_event_access:['same','other'].map(id=>({tenant_id:'tenant',client_user_id:id,event_id:'one'})),
    tenant_events:[event,{id:'two',tenant_id:'tenant',title:'Second event'}],
    tenant_event_ai_settings:[settings],tenant_event_ai_conversations:[],tenant_event_ai_audit_log:[],tenant_integrations:[]
  };
  const state={calls:[],failure:false,db,event,license,settings};
  const payloads=[];
  t.after(()=>clean(payloads));
  // Use the real session, license, encryption, HTTP and provider code with a
  // local Supabase fixture. Match filters from each request, including deletes.
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const {origin,pathname,searchParams}=new URL(url);
    const body=options.body && JSON.parse(options.body);
    payloads.push({url,body});
    if(origin!==process.env.SUPABASE_URL){
      state.calls.push({origin,body,headers:options.headers});
      if(state.failure)return Response.json({error:{message:replacement}},{status:401});
      const text='Draft only';
      if(origin==='https://api.anthropic.com')return Response.json({content:[{type:'text',text}]});
      if(origin==='https://generativelanguage.googleapis.com')return Response.json({candidates:[{content:{parts:[{text}]}}]});
      if(origin==='https://api.openai.com')return Response.json({output_text:text,usage:{input_tokens:7,output_tokens:2}});
      throw Error('Unexpected destination');
    }
    const table=pathname.split('/').pop();
    const rows=db[table] || [];
    const matches=row=>[...searchParams].every(([field,value])=>{
      if(value.startsWith('eq.'))return row[field]===value.slice(3);
      if(value==='not.like.ai-private-*')return !row[field].startsWith('ai-private-');
      return true;
    });
    if(options.method==='POST'){
      if(table==='tenant_integrations' && searchParams.get('on_conflict')==='tenant_id,kind'){
        db[table]=rows.filter(r=>r.tenant_id!==body.tenant_id || r.kind!==body.kind);
      }
      const row={id:'record-'+rows.length,...body};
      db[table].push(row);
      return Response.json([row]);
    }
    if(options.method==='DELETE'){
      db[table]=rows.filter(row=>!matches(row));
      return new Response(null,{status:204});
    }
    return Response.json(rows.filter(matches));
  });

  const owner=sessionCookie(createSession({tenant_id:'tenant',user_id:'same'})).split(';')[0];
  const client=(id='same')=>clientSessionCookie(createClientSession({tenant_id:'tenant',client_user_id:id})).split(';')[0];
  async function call(handler,body,expected=200,cookie=handler===planner?owner:client(),query='') {
    const result=await handler(new Request('https://app.invalid/assistant'+query,{
      method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({event_id:'one',...body})
    }));
    const data=await result.json();
    clean(data);
    assert.ok(!JSON.stringify(data).includes('config_encrypted'));
    assert.equal(result.status,expected,JSON.stringify(data));
    return data;
  }
  return Object.assign(state,{call,owner,client});
}

test('personal connections are verified without event data, encrypted, reloaded and safely replaced',async t=>{
  const state=fixture(t);
  const {call,db,calls}=state;
  const {active}=await call(planner,connect);
  assert.equal(active.provider,'anthropic');
  assert.equal(active.personal,true);
  assert.equal(calls.length,1);
  assert.doesNotMatch(JSON.stringify(calls[0].body),/Garden supper|Private host|Internal note/);
  const saved=db.tenant_integrations[0];
  assert.equal(JSON.parse(decrypt(saved.config_encrypted)).apiKey,key);
  clean(saved);
  assert.deepEqual((await call(planner,status)).active,active);
  state.failure=true;
  const swap={action:'connect',provider:'gemini',model:'gemini-test',apiKey:replacement};
  await call(planner,swap,422);
  assert.deepEqual(db.tenant_integrations,[saved]);
  assert.deepEqual((await call(planner,status)).active,active);
  state.failure=false;
  const next=(await call(planner,swap)).active;
  assert.notEqual(next.version,active.version);
  assert.equal(next.model,'gemini-test');
  assert.equal(db.tenant_integrations.length,1);
  await call(planner,{...ask,connectionVersion:active.version},409);
  await call(planner,ask,409);
  assert.equal(calls.length,3);
  const result=await call(planner,{...ask,connectionVersion:next.version});
  assert.equal(result.answer,'Draft only');
  assert.equal(calls.at(-1).headers['x-goog-api-key'],replacement);
  const input=JSON.stringify(calls.at(-1).body);
  assert.match(input,/Garden supper/);
  assert.doesNotMatch(input,/Private host|55001|friend@example|Internal note/);
  assert.equal(db.tenant_event_ai_conversations[0].context_flags.provider,'gemini');
  clean(db);
});

test('same ID in different roles and clients in the same business cannot share or delete keys',async t=>{
  const {call,client,owner,db,calls}=fixture(t);
  const host=(await call(planner,connect)).active;
  const initial=await call(portal,status);
  assert.equal(initial.platform,false);
  assert.equal(initial.active,null);
  await call(portal,{...ask,connectionVersion:host.version},409);
  const own=(await call(portal,{...connect,apiKey:replacement})).active;
  assert.equal(db.tenant_integrations.length,2);
  const settings=await tenantSettings(new Request('https://app.invalid/settings?details=1',{headers:{cookie:owner}}));
  assert.deepEqual((await settings.json()).integrations,[]);
  assert.equal((await call(portal,status,200,client('other'))).active,null);
  await call(portal,{...ask,connectionVersion:own.version},409,client('other'));
  await call(portal,disconnect,200,client('other'));
  assert.equal(db.tenant_integrations.length,2);
  await call(portal,{...ask,connectionVersion:own.version});
  assert.equal(calls.at(-1).headers['x-api-key'],replacement);
  await call(portal,disconnect);
  assert.equal(db.tenant_integrations.length,1);
  await call(portal,{...ask,connectionVersion:own.version},409);
  await call(planner,{...ask,connectionVersion:host.version});
  assert.equal(calls.at(-1).headers['x-api-key'],key);
});

test('client context requires opt-in and honors portal visibility and planner restrictions',async t=>{
  const {call,settings,calls,db}=fixture(t);
  const request={...ask,connectionVersion:(await call(portal,connect)).active.version};
  const input=()=>JSON.stringify(calls.at(-1).body);
  await call(portal,{...request,includeEvent:true});
  assert.doesNotMatch(input(),/Garden supper|friend@example/);
  settings.allow_client_data=true;
  await call(portal,request);
  assert.doesNotMatch(input(),/Garden supper/);
  await call(portal,{...request,includeEvent:true});
  assert.match(input(),/Garden supper/);
  assert.match(input(),/Order cake/);
  assert.doesNotMatch(input(),/Hidden|Internal note|Private host|55001|friend@example/);
  assert.equal(db.tenant_event_ai_conversations.length,0);
  assert.equal(db.tenant_event_ai_audit_log.length,0);
});

test('preview, access revocation, client locks and single event license boundaries prevent provider calls',async t=>{
  const {call,calls,owner,client,db,event,license,settings}=fixture(t);
  await call(portal,connect,401,owner);
  await call(portal,connect,401,client(),'?preview=1');
  await call(portal,connect,401,'','?token=public');
  await call(planner,connect,401,client());
  await call(portal,{...connect,event_id:'two'},403);
  db.tenant_client_event_access.push({tenant_id:'tenant',event_id:'two',client_user_id:'same'});
  for(const handler of [planner,portal])await call(handler,{...connect,event_id:'two'},403);
  db.tenant_client_users[0].status='inactive';
  await call(portal,status,403);
  db.tenant_client_users[0].status='active';
  for(const access of [{locked:true},{lock_date:'2000-01-01'},{visible_sections:{ai:false}}]){
    event.workspace_data.client_access=access;
    assert.equal((await call(portal,status)).enabled,false);
    await call(portal,connect,403);
    await call(portal,ask,403);
  }
  event.workspace_data.client_access={};
  settings.is_enabled=false;
  for(const handler of [planner,portal]){
    assert.equal((await call(handler,status)).enabled,false);
    await call(handler,connect,403);
    await call(handler,ask,403);
  }
  settings.is_enabled=true;
  license.expires_at='2000-01-01T00:00:00Z';
  for(const handler of [planner,portal])await call(handler,connect,402);
  assert.equal(calls.length,0);
});

test('legacy planner default remains available but a changed or unreadable key never falls back silently',async t=>{
  const {call,calls,db}=fixture(t);
  const first=await call(planner,ask);
  assert.equal(first.model,'example-platform');
  assert.equal(calls[0].headers.authorization,'Bearer '+platformKey);
  assert.equal(db.tenant_event_ai_conversations[0].input_tokens,7);
  const {version}=(await call(planner,connect)).active;
  db.tenant_integrations[0].config_encrypted='unreadable';
  assert.equal((await call(planner,status)).broken,true);
  await call(planner,{...ask,connectionVersion:version},409);
  assert.equal((await call(planner,disconnect)).active.version,'platform');
  await call(planner,{...ask,connectionVersion:version},409);
  assert.equal(calls.length,2);
  delete process.env.OPENAI_API_KEY;
  assert.equal((await call(planner,status)).active,null);
  await call(planner,ask,409);
  assert.equal(calls.length,2);
});

test('plain form submissions cannot replace or remove personal keys', async t => {
  const {owner,client,calls}=fixture(t);
  for(const [handler,cookie] of [[planner,owner],[portal,client()]]){
    const request=new Request('https://app.invalid/assistant',{
      method:'POST',headers:{cookie,'content-type':'text/plain'},
      body:JSON.stringify({event_id:'one',action:'disconnect'})
    });
    assert.equal((await handler(request)).status,415);
  }
  assert.equal(calls.length,0);
});
