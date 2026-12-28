import assert from 'node:assert/strict';
import test from 'node:test';
import inspiration from '../netlify/functions/inspiration.mjs';
import {createSession, sessionCookie} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';

const geometry = {x:0, y:12.375, width:38.5, height:23, rotation:-10, z_index:0};

async function patch(t, {version=2, race=false}={}) {
  const env = process.env;
  t.after(()=>{ process.env = env; });
  process.env = {SESSION_SECRET:'inspiration-test-only', SUPABASE_SECRET_KEY:'fixture-only'};
  process.env.SUPABASE_URL = `https://${supabaseStatus().project_ref}.invalid`;
  const session = {tenant_id:'tenant',user_id:'owner'};
  const cookie = sessionCookie(createSession(session)).split(';')[0];
  const fixtures = {
    tenant_users:[{id:'owner',role:'owner',status:'active'}],
    tenants:[{id:'tenant',status:'active'}],
    licenses:[{plan_type:'single_event',event_id:'event',status:'active'}]
  };
  const row = {id:'pin',tenant_id:'tenant',event_id:'event',inventory_item_id:'chair',
    status:'approved',requested_quantity:5,lock_version:2,x:5,y:5,width:22,height:28};
  const calls = [];
  t.mock.method(globalThis,'fetch',async (url,{method,body,headers})=>{
    const {pathname,searchParams} = new URL(url);
    const table = pathname.split('/').at(-1);
    calls.push(method + ' ' + table);
    if (method==='GET' && fixtures[table]) return Response.json(fixtures[table]);
    assert.equal(table,'tenant_inspiration_items');
    for (const key of ['id','tenant_id','event_id']) assert.equal(searchParams.get(key),'eq.' + row[key]);
    if (method==='PATCH') {
      assert.equal(headers.prefer,'return=representation');
      assert.equal(searchParams.get('lock_version'),'eq.2');
      // Another session can win between the initial read and conditional write.
      if (race) { row.x=60; row.lock_version++; return Response.json([]); }
      Object.assign(row,JSON.parse(body));
    }
    return Response.json([row]);
  });
  const response = await inspiration(new Request('https://app.invalid/inspiration?event_id=event&id=pin',{
    method:'PATCH',headers:{cookie,'content-type':'application/json'},
    body:JSON.stringify({...geometry,lock_version:version})
  }));
  const result = await response.json();
  assert.doesNotMatch(calls.join(' '),/inventory|reservations/);
  return {status:response.status,result,writes:calls.filter(x=>x.startsWith('PATCH')).length};
}

test('moving and resizing an approved inventory image saves only the design item', async t=>{
  const {status,result,writes} = await patch(t);
  assert.equal(status,200,result.error);
  assert.equal(result.ok,true);
  assert.equal(writes,1);
  const expected = {...geometry,id:'pin',lock_version:3,inventory_item_id:'chair',requested_quantity:5,status:'approved'};
  for (const [key,value] of Object.entries(expected)) assert.equal(result.item[key],value,key);
});

test('a stale image version is rejected before writing', async t=>{
  const {status,result,writes} = await patch(t,{version:1});
  assert.equal(status,409);
  assert.equal(result.code,'EDIT_CONFLICT');
  assert.equal(writes,0);
});

test('a conditional image update returning no rows reports a conflict', async t=>{
  const {status,result,writes} = await patch(t,{race:true});
  assert.equal(status,409);
  assert.equal(result.code,'EDIT_CONFLICT');
  assert.equal(result.current.x,60);
  assert.equal(writes,1);
});
