import assert from 'node:assert/strict';
import test from 'node:test';
import Module from 'node:module';
import {createSession,sessionCookie,createClientSession,clientSessionCookie} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';
import {invitationSettings,invitationEmail} from '../netlify/functions/_invitation.mjs';
import {categories,getTemplate,templatesFor} from '../assets/invitation-catalog.js';
import admin from '../netlify/functions/guest-admin.mjs';
import rsvp from '../netlify/functions/rsvp-public.mjs';

// Keep delivery out of the integration tests, even on a configured machine.
const hook = Module.registerHooks?.({
  resolve(name,context,next) {
    if (name === './_mailer.mjs') return {shortCircuit:true,url:'data:text/javascript,export async function sendTenantEmail(){throw Error("Unexpected delivery")}'};
    return next(name,context);
  }
});
const {default:guests} = await import('../netlify/functions/guests.mjs');
const {default:client} = await import('../netlify/functions/client-data.mjs');
hook?.deregister();

const template = 'wedding-arch';
function fixture(t,settings={},missingRow=false) {
  const env = process.env;
  t.after(()=>{process.env=env;});
  process.env = {SESSION_SECRET:'invitation-test-only', SUPABASE_SECRET_KEY:'fixture-only'};
  process.env.SUPABASE_URL = `https://${supabaseStatus().project_ref}.invalid`;
  const host = sessionCookie(createSession({tenant_id:'tenant',user_id:'owner'})).split(';')[0];
  const attendee = clientSessionCookie(createClientSession({tenant_id:'tenant',client_user_id:'client'})).split(';')[0];
  const event = {tenant_id:'tenant',id:'event',title:'Dinner',event_type:'wedding',event_date:'2027-06-01',
    venue:'Greenhouse',client_portal_token:'legacy',invitation_settings:settings};
  const tables = {
    tenant_users:[{id:'owner',role:'owner',status:'active'}],tenants:[{id:'tenant',status:'active'}],
    licenses:[{plan_type:'single_event',event_id:event.id,status:'active'}],tenant_events:[event],
    tenant_client_event_access:[{id:'access'}],tenant_event_photo_galleries:[{id:'gallery'}]
  };
  const writes=[];
  t.mock.method(globalThis,'fetch',async (url,{method,body,headers})=>{
    const {pathname,searchParams,hostname}=new URL(url);
    assert.ok(hostname.endsWith('.invalid'));
    const table=pathname.split('/').at(-1);
    if(method==='GET')return Response.json(tables[table]||[]);
    if(table==='tenant_audit_log')return Response.json([]);
    writes.push(table);
    assert.equal(table,'tenant_events');
    assert.equal(searchParams.get('tenant_id'),'eq.tenant');
    assert.equal(searchParams.get('id'),'eq.event');
    assert.equal(method,'PATCH');
    assert.equal(headers.prefer,'return=representation');
    if(missingRow)return Response.json([]);
    Object.assign(event,JSON.parse(body));
    return Response.json([{invitation_settings:event.invitation_settings}]);
  });
  const call=async (handler,query='',body) => {
    const cookie=handler===client ? attendee : handler===rsvp ? '' : host;
    const response=await handler(new Request('https://app.invalid/?'+query,{
      method:!body?'GET':handler===guests?'PATCH':'POST',
      headers:{cookie,'content-type':'application/json'},body:JSON.stringify(body)
    }));
    return {status:response.status,...await response.json()};
  };
  return {event,writes,call,
    saveGuests:settings=>call(guests,'action=settings',{event_id:event.id,settings}),
    saveAdmin:settings=>call(admin,'action=updateEvent',{booking_id:event.id,...settings}),
    saveClient:settings=>call(client,'',{bookingId:event.id,action:'update-rsvp-settings',...settings})
  };
}

test('the same invitation survives edits through all three hosts and legacy RSVP links',async t=>{
  const {call,event,saveGuests,saveAdmin,saveClient}=fixture(t,{
    primary_color:'#233421',faq_info:'Parking in back',custom:{seating:'open'},meal_options:['Soup']
  });
  const result=await saveGuests({invitation_template:template,title:'Our wedding',event_start_time:'16:30',rsvp_open:false});
  assert.equal(result.status,200,result.error);
  assert.equal(result.settings.invitation_template,template);
  const adminView=await call(admin);
  assert.equal(adminView.bookings[0].event_type,'wedding');
  assert.equal(adminView.events[0].invitation_template,template);
  assert.equal(adminView.events[0].event_title,'Our wedding');
  assert.equal(adminView.events[0].is_open,false);
  const update=await saveAdmin({event_title:'Celebration',event_location:'Orchard',collect_dietary:false});
  assert.equal(update.event.invitation_template,template);
  const portal=await saveClient({event_start_time:'18:00',is_open:true});
  assert.equal(portal.status,200,portal.error);
  assert.equal(portal.portal.guestEvent.event_type,'wedding');
  assert.equal(portal.portal.guestEvent.invitation_template,template);
  assert.equal(portal.portal.guestEvent.event_start_time,'18:00');
  assert.equal(portal.portal.guestEvent.event_location,'Orchard');
  const reopened=(await call(guests,'event_id=event')).event;
  assert.deepEqual(reopened.invitation_settings.meal_options,['Soup']);
  for(const query of ['event=event','token=legacy']) {
    const {settings}=await call(rsvp,query);
    assert.equal(settings.invitation_template,template);
    assert.equal(settings.title,'Celebration');
    assert.equal(settings.event_start_time,'18:00');
    assert.equal(settings.event_location,'Orchard');
    assert.equal(settings.ask_dietary,false);
    assert.equal(settings.rsvp_open,true);
  }
  assert.equal((await saveClient({invitation_template:''})).portal.guestEvent.invitation_template,'');
  assert.equal((await saveAdmin({invitation_template:template})).event.invitation_template,template);
  assert.equal((await saveGuests({invitation_template:''})).settings.invitation_template,'');
  assert.equal(event.invitation_settings.primary_color,'#233421');
  assert.equal(event.invitation_settings.custom.seating,'open');
  assert.equal(event.invitation_settings.faq_info,'Parking in back');
});

test('unknown and non-string designs are rejected without writes',async t=>{
  t.mock.method(console,'error',()=>{});
  const {saveAdmin,saveGuests,saveClient,writes}=fixture(t);
  for(const save of [saveAdmin,saveGuests,saveClient]) {
    for(const invitation_template of ['no-such-template','<svg>',null,[template]]) {
      assert.equal((await save({invitation_template})).status,400);
    }
  }
  assert.deepEqual(writes,[]);
});

test('each catalog design saves and reaches the RSVP page and email by ID',async t=>{
  const {saveGuests,event,call}=fixture(t);
  for(const category of categories) {
    const designs=templatesFor(category.id);
    assert.equal(designs.length,12);
    for(const {id,paper,ink,accent} of designs) {
      const result=await saveGuests({invitation_template:id});
      assert.equal(result.status,200,result.error);
      assert.deepEqual(event.invitation_settings,{invitation_template:id});
      assert.equal((await call(rsvp,'event=event')).settings.invitation_template,id);
      const {html}=invitationEmail(event,'https://app.invalid/rsvp-public.html?event=event');
      for (const color of [paper,ink,accent]) assert.ok(html.includes(color),id);
    }
  }
});

test('a missing settings update is never acknowledged as saved',async t=>{
  t.mock.method(console,'error',()=>{});
  const {saveClient}=fixture(t,{},true);
  assert.equal((await saveClient({invitation_template:template})).status,409);
});

test('legacy fields display correctly and a closed setting wins on public GET and POST',async t=>{
  const {call,writes}=fixture(t,{title:'',event_title:'Welcome',start_time:'10:00',location:'Patio',is_open:false,rsvp_open:true});
  assert.equal(invitationSettings({rsvp_open:false,is_open:true}).is_open,false);
  assert.equal(invitationSettings({invitation_template:'unrecognized'}).invitation_template,'');
  const view=await call(rsvp,'event=event');
  assert.equal(view.settings.title,'Welcome');
  assert.equal(view.settings.event_location,'Patio');
  assert.equal(view.settings.event_start_time,'10:00');
  assert.equal(view.settings.rsvp_open,false);
  assert.equal((await call(rsvp,'token=legacy',{rsvp_status:'attending'})).status,403);
  assert.deepEqual(writes,[]);
});

test('a portal design-only save preserves existing details and immediately returns the new design',async t=>{
  const prior={title:'Dinner',start_time:'18:00',location:'Terrace',rsvp_open:false,meal_options:['One','Two'],theme_style:'gala',custom:'original'};
  const {event,saveClient}=fixture(t,prior);
  const updated=await saveClient({invitation_template:template});
  assert.equal(updated.status,200,updated.error);
  assert.deepEqual(event.invitation_settings,{...prior,invitation_template:template});
  assert.equal(updated.portal.guestEvent.invitation_template,template);
  assert.equal(updated.portal.guestEvent.is_open,false);
});

test('template email uses the catalog palette, escapes user text and retains the personal RSVP URL',()=>{
  const link='https://app.invalid/rsvp-public.html?event=event&code=guest';
  const event={title:'Dinner',invitation_settings:{event_title:'A & B',welcome_message:'<img src=x>',location:'Hall'}};
  const plain=invitationEmail(event,link);
  assert.equal(plain.html,undefined);
  assert.ok(plain.body.includes(link));
  event.invitation_settings.invitation_template=template;
  const {html,body}=invitationEmail(event,link,{client:true});
  assert.ok(html.includes(getTemplate(template).paper));
  assert.ok(html.includes('A &amp; B'));
  assert.ok(html.includes('&lt;img src=x&gt;'));
  assert.ok(html.includes('event=event&amp;code=guest'));
  assert.ok(body.includes(link));
});

test('email stationery reflects the saved theme and links to the illustrated invitation',()=>{
  const make=id=>invitationEmail({title:'An invitation',invitation_settings:{invitation_template:id}},'https://app.invalid/rsvp').html;
  assert.match(make('wedding-arch'),/font:italic 38px/);
  assert.match(make('birthday-deco'),/Trebuchet MS/);
  assert.match(make('birthday-deco'),/Blow out the candles/);
  assert.doesNotMatch(make('birthday-deco'),/undefined|<svg/);
});

test('hiding guest photos also keeps the gallery token and images out of the client response',async t=>{
  const {event,call,writes}=fixture(t);
  const shown=await call(client,'bookingId=event');
  assert.equal(shown.portal.guest_photo_gallery.id,'gallery');
  event.workspace_data={client_access:{visible_sections:{'guest-photos':false}}};
  const hidden=await call(client,'bookingId=event');
  assert.equal(hidden.portal.guest_photo_gallery,null);
  assert.deepEqual(hidden.portal.guest_photos,[]);
  assert.equal(writes.length,0);
});
