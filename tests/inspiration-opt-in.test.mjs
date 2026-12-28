import assert from 'node:assert/strict';
import test from 'node:test';
import inspiration from '../netlify/functions/inspiration.mjs';
import {createSession, sessionCookie} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';

// Exercise real handler requests against isolated PostgREST responses. The
// database trigger owns the stock update, so no second REST write is expected.
function fixture(t) {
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
  const calls=[];
  let row={id:'pin',tenant_id:'tenant',event_id:'event',status:'approved',image_url:'/reference.jpg',
    inventory_item_id:'chair',auto_reserve:true,requested_quantity:3,lock_version:2};
  t.mock.method(globalThis,'fetch',async (url,{method,body})=>{
    const {pathname,searchParams:q}=new URL(url);
    const table=pathname.split('/').at(-1);
    if(method==='GET'&&fixtures[table])return Response.json(fixtures[table]);
    const data=body?JSON.parse(body):null;
    calls.push({table,method,q,data});
    if(table==='tenant_inventory_items'){
      const active=q.get('tenant_id')==='eq.tenant'&&q.get('is_active')==='eq.true';
      const id=q.get('id')?.slice(3);
      return Response.json(active&&['chair','vase'].includes(id)?[{id}]:[]);
    }
    if(table!=='tenant_inspiration_items')return Response.json({message:'Unexpected table'},{status:400});
    if(method==='GET')return Response.json([row]);
    if(method==='PATCH'&&q.get('lock_version')!=='eq.'+row.lock_version)return Response.json([]);
    if(data?.auto_reserve&&data.requested_quantity===99){
      return Response.json({code:'P0001',message:'Only two available.'},{status:400});
    }
    if(method==='DELETE')return new Response(null,{status:204});
    row=method==='POST'?{id:'pin',lock_version:1,...data}:{...row,...data};
    return Response.json([row]);
  });
  async function send(method,data={}){
    const response=await inspiration(new Request('https://app.invalid/inspiration?event_id=event&id=pin',{
      method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(data)
    }));
    const result=await response.json();
    return {status:response.status,...result};
  }
  return {send,calls};
}

test('photo-free inventory can be linked and approved without reserving stock',async t=>{
  const {send,calls}=fixture(t);
  for(const value of [undefined,'true',1,false,true]){
    const result=await send('POST',{inventory_item_id:'vase',auto_reserve:value,status:'approved',requested_quantity:7});
    assert.equal(result.status,200,result.error);
    assert.equal(result.item.auto_reserve,value===true);
    assert.equal(result.item.image_url,'');
    assert.equal(result.item.requested_quantity,7);
  }
  assert.equal(calls.filter(c=>c.method==='POST').length,5);
  assert.ok(calls.every(c=>c.table!=='tenant_inventory_reservations'));
});

test('relinking resets consent, opt-in is explicit, and unlinking keeps the original photo',async t=>{
  const {send,calls}=fixture(t);
  let result=await send('PATCH',{inventory_item_id:'vase',lock_version:2});
  assert.equal(result.item.inventory_item_id,'vase');
  assert.equal(result.item.auto_reserve,false);
  result=await send('PATCH',{auto_reserve:true,requested_quantity:5,lock_version:3});
  assert.equal(result.item.auto_reserve,true);
  assert.equal(result.item.requested_quantity,5);
  result=await send('PATCH',{inventory_item_id:null,auto_reserve:true,lock_version:4});
  assert.equal(result.item.inventory_item_id,null);
  assert.equal(result.item.auto_reserve,false);
  assert.equal(result.item.image_url,'/reference.jpg');
  assert.equal(result.item.lock_version,5);
  assert.equal((await send('DELETE')).status,200);
  assert.ok(calls.every(c=>c.table!=='tenant_inventory_reservations'));
});

test('invalid links and nonpositive or fractional quantities fail before writing',async t=>{
  const {send,calls}=fixture(t);
  for(const method of ['POST','PATCH']){
    assert.equal((await send(method,{inventory_item_id:'inactive'})).status,400);
    for(const qty of [0,-3,1.5,'NaN',true,null]){
      assert.equal((await send(method,{requested_quantity:qty})).status,400);
    }
  }
  assert.ok(calls.every(c=>c.method==='GET'));
});

test('a reservation conflict returns a clear error and leaves the saved link unchanged',async t=>{
  const {send,calls}=fixture(t);
  const result=await send('PATCH',{requested_quantity:99,auto_reserve:true,lock_version:2});
  assert.equal(result.status,409);
  assert.equal(result.error,'Only two available.');
  calls.length=0;
  const moved=await send('PATCH',{x:0,y:9,lock_version:2});
  assert.equal(moved.item.requested_quantity,3);
  assert.equal(moved.item.auto_reserve,true);
  assert.ok(calls.every(c=>c.table==='tenant_inspiration_items'));
  assert.equal('auto_reserve' in calls.at(-1).data,false);
});
