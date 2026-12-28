import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createSession,sessionCookie} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';
import inventory from '../netlify/functions/inventory.mjs';
import sync from '../netlify/functions/floorplan-inventory-sync.mjs';

const hook=Module.registerHooks?.({
  resolve(name,context,next){
    if(name==='./_mailer.mjs')return {shortCircuit:true,url:'data:text/javascript,export async function sendTenantEmail(){}'};
    return next(name,context);
  }
});
const {default:workspace}=await import('../netlify/functions/event-workspace.mjs');
hook?.deregister();

function fixture(t){
  const env=process.env;
  t.after(()=>{process.env=env});
  process.env={SESSION_SECRET:'inventory-test-only',SUPABASE_SECRET_KEY:'fixture-only'};
  process.env.SUPABASE_URL=`https://${supabaseStatus().project_ref}.invalid`;
  const cookie=sessionCookie(createSession({tenant_id:'tenant',user_id:'owner'})).split(';')[0];
  const shared={tenant_id:'tenant',event_id:'event'};
  const item={id:'chair',tenant_id:'tenant',name:'Chair',quantity:12,is_active:true,auto_reserve:true,floor_plan_type:'seat',floor_plan_multiplier:1};
  const row={...shared,id:'hold',inventory_item_id:'chair',quantity:7,manual_quantity:2,design_quantity:5,
    board_quantity:3,design_item_ids:['pin'],floor_plan_type:'seat',source:'manual+board+floorplan',reservation_status:'packed'};
  const plan={...shared,objects:[{type:'seat'},{catalog_key:'seat'},{type:'seat'}]};
  const tables={
    tenant_users:[{id:'owner',tenant_id:'tenant',role:'owner',status:'active'}],tenants:[{id:'tenant',status:'active'}],
    licenses:[{tenant_id:'tenant',status:'active',plan_type:'professional'}],
    tenant_events:['event','other'].map(id=>({id,tenant_id:'tenant',event_date:'2030-05-01'})),
    tenant_inventory_items:[item],tenant_floorplans:[plan],
    tenant_inventory_reservations:[row,{...shared,id:'other-hold',event_id:'other',inventory_item_id:'chair',quantity:3}]
  };
  const writes=[];
  let beforeWrite;
  t.mock.method(globalThis,'fetch',async (url,{method,body})=>{
    const {pathname,hostname,searchParams}=new URL(url);
    assert.ok(hostname.endsWith('.invalid'));
    const table=pathname.split('/').at(-1);
    assert.ok(tables[table],table);
    if(method!=='GET'){
      assert.equal(table,'tenant_inventory_reservations');
      if(method!=='POST'){
        assert.equal(searchParams.get('tenant_id'),'eq.tenant');
        assert.equal(searchParams.get('event_id'),'eq.event');
      }
      writes.push(method);
      beforeWrite?.();
    }
    const found=tables[table].filter(r=>[...searchParams].every(([key,val])=>{
      if(val.startsWith('eq.'))return String(r[key])===val.slice(3);
      if(val.startsWith('neq.'))return String(r[key])!==val.slice(4);
      if(val.startsWith('in.('))return val.slice(4,-1).split(',').includes(r[key]);
      return true;
    }));
    if(method==='PATCH')for(const r of found)Object.assign(r,JSON.parse(body));
    if(method==='DELETE')tables[table]=tables[table].filter(r=>!found.includes(r));
    if(method==='POST'){
      const inserted={id:'new',board_quantity:0,design_item_ids:[],...JSON.parse(body)};
      tables[table].push(inserted);
      return Response.json([inserted]);
    }
    return Response.json(found);
  });
  const call=(handler,query,data,method='POST')=>handler(new Request('https://app.invalid/?'+query,{
    method,headers:{cookie,'content-type':'application/json'},body:JSON.stringify(data)
  }));
  return {tables,row,plan,writes,race:fn=>{beforeWrite=fn},
    sync:()=>call(sync,'',{event_id:'event'}),
    save:(quantity,fromWorkspace=false)=>call(fromWorkspace?workspace:inventory,
      fromWorkspace?'action=inventory-manual-save':'action=reserve',{event_id:'event',inventory_item_id:'chair',quantity}),
    release:(fromWorkspace=false,id='hold')=>fromWorkspace
      ?call(workspace,'action=inventory-reservation-release',{event_id:'event',id})
      :call(inventory,'action=reserve&id='+id,undefined,'DELETE')
  };
}

for(const fromWorkspace of [false,true]){
  const route=fromWorkspace?'workspace':'inventory';
  test(route+' replaces or removes only the manual share after checking same-date stock',async t=>{
    const {save,release,row,writes}=fixture(t);
    const tooMany=await save(5,fromWorkspace);
    assert.equal(tooMany.status,409);
    assert.match((await tooMany.json()).error,/Only 4 available/);
    assert.equal((await save(-1,fromWorkspace)).status,400);
    assert.deepEqual(writes,[]);
    assert.equal((await save('4',fromWorkspace)).status,200);
    assert.equal(row.quantity,9);
    assert.equal(row.manual_quantity,4);
    assert.equal(row.reservation_status,'packed');
    assert.equal((await release(fromWorkspace)).status,200);
    assert.equal(row.manual_quantity,0);
    assert.equal(row.quantity,5);
    assert.equal(row.design_quantity,5);
    assert.equal(row.board_quantity,3);
    assert.deepEqual(row.design_item_ids,['pin']);
    assert.equal(row.source,'board+floorplan');
    assert.deepEqual(writes,['PATCH','PATCH']);
  });
}
test('floor plan sync updates its share once and leaves the board and manual shares on removal',async t=>{
  const {sync,row,plan,writes}=fixture(t);
  assert.equal((await sync()).status,200);
  assert.equal(row.quantity,8);
  assert.equal(row.design_quantity,6);
  assert.equal(row.source,'manual+board+floorplan');
  assert.equal((await sync()).status,200);
  assert.deepEqual(writes,['PATCH']);
  plan.objects=[];
  assert.equal((await sync()).status,200);
  assert.equal(row.quantity,5);
  assert.equal(row.design_quantity,3);
  assert.equal(row.board_quantity,3);
  assert.deepEqual(row.design_item_ids,['pin']);
  assert.equal(row.source,'manual+board');
  assert.equal(row.reservation_status,'packed');
});
test('a floor plan shortage on a later item blocks all writes',async t=>{
  const {sync,tables,plan,writes}=fixture(t);
  tables.tenant_inventory_items.push({...tables.tenant_inventory_items[0],id:'table',quantity:0,floor_plan_type:'table'});
  plan.objects.push({type:'table'});
  assert.equal((await sync()).status,409);
  assert.deepEqual(writes,[]);
});
test('floor plan capacity includes other events and the board',async t=>{
  const {sync,plan,writes}=fixture(t);
  plan.objects.push({type:'seat'},{type:'seat'});
  const response=await sync();
  assert.equal(response.status,409);
  assert.match((await response.json()).error,/only 4 are available/);
  assert.deepEqual(writes,[]);
});
test('manual release never deletes another event or a concurrent board allocation',async t=>{
  const {row,release,writes,race,tables}=fixture(t);
  assert.equal((await release(true,'other-hold')).status,404);
  assert.deepEqual(writes,[]);
  Object.assign(row,{quantity:2,design_quantity:0,board_quantity:0,design_item_ids:[]});
  race(()=>Object.assign(row,{quantity:3,design_quantity:1,board_quantity:1,design_item_ids:['new-pin']}));
  assert.equal((await release()).status,409);
  assert.ok(tables.tenant_inventory_reservations.includes(row));
  assert.deepEqual(row.design_item_ids,['new-pin']);
});
test('pure manual and pure floor plan reservations are deleted when their last units are removed',async t=>{
  const {tables,release,save,plan,sync,writes}=fixture(t);
  tables.tenant_inventory_reservations.shift();
  assert.equal((await save(1,true)).status,200);
  assert.equal((await release(true,'new')).status,200);
  assert.equal((await sync()).status,200);
  plan.objects=[];
  assert.equal((await sync()).status,200);
  assert.deepEqual(writes,['POST','DELETE','POST','DELETE']);
  assert.deepEqual(tables.tenant_inventory_reservations.map(r=>r.id),['other-hold']);
});

test('workspace inventory displays correct source totals, shortages and manual controls',()=>{
  const html=readFileSync(new URL('../event-workspace.html',import.meta.url),'utf8');
  const src=html.slice(html.indexOf('function inventoryPanel()'),html.indexOf('function questionnairesPanel()'));
  const data={
    inventoryEventDate:'2030-05-01',
    inventoryItems:[{id:'chair',name:'Chair',quantity:12},{id:'desk',name:'Desk',quantity:2}],
    eventInventoryReservations:[
      {id:'mixed',inventory_item_id:'chair',quantity:7,manual_quantity:2,design_quantity:5,board_quantity:3},
      {id:'board-only',inventory_item_id:'desk',quantity:2,manual_quantity:0,design_quantity:2,board_quantity:2}
    ],
    otherInventoryReservations:[{inventory_item_id:'chair',quantity:3},{inventory_item_id:'desk',quantity:1}]
  };
  const result=vm.runInNewContext(src+'\ninventoryPanel()',{data,id:'event',esc:String,fmt:String,money:String});
  assert.match(result,/Units reserved<\/span><strong>9<\/strong>/);
  assert.match(result,/Short units<\/span><strong>1<\/strong>/);
  assert.match(result,/Manual 2 · Inspiration board 3 · Floor plan 2/);
  assert.match(result,/12 owned · 3 reserved elsewhere · 9 available for this event · 2 left/);
  assert.match(result,/Manual 0 · Inspiration board 2 · Floor plan 0/);
  assert.match(result,/2 owned · 1 reserved elsewhere · 1 available for this event · <b>1 short/);
  assert.match(result,/data-release-inventory="mixed"/);
  assert.doesNotMatch(result,/data-release-inventory="board-only"|undefined|NaN/);
  assert.match(result,/value="chair" data-manual="2" data-limit="4"/);
  assert.match(result,/value="desk" data-manual="0" data-limit="0" disabled/);
});
