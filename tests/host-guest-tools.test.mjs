import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'node:module';
import '../assets/single-event.js';
import '../assets/host-guest-tools.js';
import '../assets/guest-qr.js';
import {createSession,sessionCookie,createClientSession,clientSessionCookie} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';
import gallery from '../netlify/functions/guest-photo-gallery.mjs';
import openPhoto from '../netlify/functions/guest-photo-open.mjs';

const hook=Module.registerHooks?.({
  resolve(name,context,next) {
    if(name==='./_mailer.mjs')return {shortCircuit:true,url:'data:text/javascript,export async function sendTenantEmail(tenant,message){globalThis.captureGuestInvitation(message)}'};
    return next(name,context);
  }
});
const {default:guests}=await import('../netlify/functions/guests.mjs');
hook?.deregister();

const event={id:'one',event_date:'2027-06-01',title:'Dinner',tenant_id:'tenant'};
const license={status:'active',plan_type:'single_event',event_id:event.id};

test('Host links resolve only eligible events. Professional accounts retain their event selector.',()=>{
  const boot={events:[event,{...event,id:'two'}],license,license_active:true};
  const resolve=HostGuestTools.resolve;
  assert.equal(resolve(boot),event);
  assert.equal(resolve(boot,'two'),false);
  assert.equal(resolve({...boot,license_active:false},'one'),false);
  assert.equal(resolve({...boot,events:[]},'one'),false);
  assert.equal(resolve({...boot,license:{plan_type:'professional'}}),null);
  const legacy={...boot,license:{...license,event_id:null}};
  assert.equal(resolve(legacy),false);
  assert.equal(resolve(legacy,'one'),event);
});

function fixture(t,{race=false}={}) {
  const env=process.env;
  t.after(()=>{process.env=env});
  process.env={SESSION_SECRET:'guest-test-only',SUPABASE_SECRET_KEY:'fixture-only'};
  process.env.SUPABASE_URL=`https://${supabaseStatus().project_ref}.invalid`;
  const owner=sessionCookie(createSession({tenant_id:'tenant',user_id:'owner'})).split(';')[0];
  const client=clientSessionCookie(createClientSession({tenant_id:'tenant',client_user_id:'client'})).split(';')[0];
  const tables={
    tenant_users:[{id:'owner',role:'owner',status:'active'}],tenants:[{id:'tenant',status:'active'}],
    licenses:[{...license}],tenant_events:[{...event}],tenant_client_event_access:[{id:'access'}],
    tenant_event_photo_galleries:[{id:'gallery',event_id:'one',public_token:'public-code',enabled:false}],
    tenant_event_guest_photos:[{id:'photo',event_id:'one',status:'approved',storage_path:'fixture.png'}]
  };
  const writes=[],reads=[];
  t.mock.method(globalThis,'fetch',async (url,{method,body,headers})=>{
    const {pathname,hostname,searchParams}=new URL(url);
    assert.ok(hostname.endsWith('.invalid'));
    if(pathname.startsWith('/storage/'))return Response.json({signedURL:'/object/sign/fixture.png'});
    const table=pathname.split('/').at(-1);
    if(method==='GET'){
      reads.push(table);
      return Response.json(tables[table]||[]);
    }
    writes.push({table,method,searchParams,prefer:headers.prefer});
    if(table==='tenant_event_photo_galleries'&&method==='POST'){
      tables[table]=[race
        ?{id:'gallery',event_id:'one',title:'Saved title',enabled:true,public_token:'winner'}
        :{id:'gallery',enabled:false,public_token:'new-code',...JSON.parse(body)}];
      return Response.json(race?[]:tables[table]);
    }
    if(table==='tenant_event_photo_galleries')Object.assign(tables[table][0],JSON.parse(body));
    return Response.json(tables[table]||[]);
  });
  const call=(handler,query='',body,cookie=owner)=>handler(new Request('https://app.invalid/?'+query,{
    method:query.startsWith('action=send-')?'POST':body?'PATCH':'GET',headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)
  }));
  return {client,call,tables,writes,reads};
}

test('A first visit shows the event QR without enabling uploads or loading guest photos',async t=>{
  const {call,tables,writes,reads}=fixture(t);
  tables.tenant_event_photo_galleries=[];
  process.env.SITE_URL='https://app.invalid/';
  assert.equal((await call(gallery,'event_id=two&qr_only=1')).status,403);
  assert.equal(writes.length,0);
  const qr=await (await call(gallery,'event_id=one&qr_only=1')).json();
  assert.equal(qr.gallery.enabled,false);
  assert.equal(qr.public_url,'https://app.invalid/guest-photo-upload.html?token=new-code');
  assert.equal('photos' in qr,false);
  assert.ok(!reads.includes('tenant_event_guest_photos'));
  const full=await (await call(gallery,'event_id=one')).json();
  assert.equal(full.public_url,qr.public_url);
  assert.equal(full.photos.length,1);
  assert.equal(writes.length,1);
});

test('Concurrent first visits reuse the saved QR, title and upload settings',async t=>{
  const {call,tables,writes}=fixture(t,{race:true});
  tables.tenant_event_photo_galleries=[];
  const qr=await (await call(gallery,'event_id=one&qr_only=1')).json();
  assert.equal(qr.gallery.title,'Saved title');
  assert.equal(qr.gallery.enabled,true);
  assert.ok(qr.public_url.endsWith('?token=winner'));
  assert.equal(writes.length,1);
  assert.equal(writes[0].searchParams.get('on_conflict'),'tenant_id,event_id');
  assert.ok(writes[0].prefer.includes('resolution=ignore-duplicates'));
});

test('Owner can enable a persistent guest upload QR and open their photo without a client session',async t=>{
  const {call,writes}=fixture(t);
  assert.equal((await call(guests,'event_id=one')).status,200);
  const saved=await call(gallery,'event_id=one',{action:'settings',enabled:true});
  assert.equal(saved.status,200);
  const result=await (await call(gallery,'event_id=one')).json();
  assert.equal(result.gallery.enabled,true);
  assert.ok(result.public_url.endsWith('/guest-photo-upload.html?token=public-code'));
  assert.equal(writes.length,1);
  assert.equal((await call(openPhoto,'id=photo')).status,302);
});

test('Host guest tools enforce licenses, assignments and event limits for reads, writes and photos',async t=>{
  const {call,tables,writes}=fixture(t);
  assert.equal((await call(gallery)).status,403);
  assert.equal((await call(gallery,'event_id=two',{action:'settings',enabled:true})).status,403);
  assert.equal((await call(guests,'event_id=two')).status,403);
  tables.tenant_event_guest_photos[0].event_id='two';
  assert.equal((await call(openPhoto,'id=photo')).status,403);
  tables.tenant_users[0].role='planner';
  assert.equal((await call(gallery,'event_id=one')).status,403);
  tables.licenses[0].expires_at='2000-01-01';
  for(const fn of [gallery,guests,openPhoto])assert.equal((await call(fn,'event_id=one&id=photo')).status,402);
  assert.equal(writes.length,0);
});

test('Bulk guest changes stay within the selected event',async t=>{
  const {call,writes}=fixture(t);
  const patch={ids:['guest'],vip:true};
  assert.equal((await call(guests,'action=bulk-status',patch)).status,403);
  assert.equal((await call(guests,'action=bulk-status',{...patch,event_id:'one'})).status,200);
  assert.equal(writes[0].searchParams.get('event_id'),'eq.one');
});

test('Legacy date licenses, professional galleries and approved client photos preserve their access rules',async t=>{
  const {client,call,tables}=fixture(t);
  const l=tables.licenses[0];l.event_id=null;l.event_date=event.event_date;
  assert.equal((await call(gallery,'event_id=one')).status,200);
  l.event_date='2027-07-07';
  assert.equal((await call(gallery,'event_id=one')).status,403);
  assert.equal((await call(openPhoto,'id=photo',undefined,client)).status,302);
  l.plan_type='professional';
  assert.equal((await call(gallery)).status,200);
});

test('The guest QR encoder draws a high-resolution square with a four-module white margin locally',t=>{
  const doc=globalThis.document;
  t.after(()=>{globalThis.document=doc});
  const rects=[];
  globalThis.document={createElement:()=>({getContext:()=>({fillRect:(...args)=>rects.push(args)})})};
  const canvas=CSGuestQR.canvas('https://app.invalid/guest-photo-upload.html?token=public-code');
  assert.equal(canvas.width,canvas.height);
  assert.ok(canvas.width>=1000);
  assert.ok(rects.length>100);
  assert.equal(rects[1][0],4*rects[1][2]);
});

test('An owner can send saved invitations only to guests of the licensed event',{skip:!hook},async t=>{
  const {call,tables}=fixture(t);
  const deliveries=[];
  globalThis.captureGuestInvitation=message=>deliveries.push(message);
  t.after(()=>{delete globalThis.captureGuestInvitation});
  tables.tenant_guests=[{id:'guest',event_id:'one',email:'guest@example.invalid',invitation_code:'unique'}];
  tables.tenant_events[0].invitation_settings={invitation_template:'wedding-arch',title:'Dinner'};
  const response=await call(guests,'action=send-all',{event_id:'one'});
  assert.equal((await response.json()).sent,1);
  assert.equal(deliveries[0].to,'guest@example.invalid');
  assert.match(deliveries[0].html,/rsvp-public.html\?event=one.*code=unique/);
  tables.tenant_guests[0].event_id='two';
  assert.equal((await call(guests,'action=send-invite',{id:'guest'})).status,403);
  assert.equal((await call(guests,'action=send-all',{event_id:'two'})).status,403);
  assert.equal(deliveries.length,1);
});
