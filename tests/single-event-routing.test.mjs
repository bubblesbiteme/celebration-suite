import test from 'node:test';
import assert from 'node:assert/strict';
import '../assets/single-event.js';
const {destination}=globalThis.CSSingleEvent;
const e={id:'event-1',event_date:'2027-02-14',status:'active'};
const boot=(license,events=[],extra={})=>({license_active:true,license:{plan_type:'single_event',...license},events,can_create_event:true,...extra});
test('assigned event wins over other event and date, even after archive',()=>assert.deepEqual(destination(boot({event_id:e.id,event_date:'2027-01-01'},[{...e,status:'archived'},{id:'other'}])),{kind:'event',url:'/event-workspace.html?id=event-1'}));
test('legacy same-date event opens directly',()=>assert.equal(destination(boot({event_date:e.event_date},[e])).url,'/event-workspace.html?id=event-1'));
test('empty account creates; inaccessible assignment never creates',()=>{assert.equal(destination(boot({})).kind,'create');assert.equal(destination(boot({event_id:'missing'})).kind,'unavailable');assert.equal(destination(boot({},[],{can_create_event:false})).kind,'unavailable')});
test('multiple legacy matches require selection, never guess',()=>assert.equal(destination(boot({},[e,{...e,id:'other'}])).kind,'choose'));
test('monthly, annual, inactive and absent licenses never receive DIY access',()=>{for(const plan_type of ['monthly_unlimited','annual_unlimited'])assert.equal(destination(boot({plan_type})).kind,'professional');assert.equal(destination(boot({},[],{license_active:false})).kind,'professional');assert.equal(destination({}).kind,'professional')});

import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const workspace=readFileSync(new URL('../event-workspace.html',import.meta.url),'utf8');
const navCode=workspace.slice(workspace.indexOf('const tabs=['),workspace.indexOf("document.addEventListener('click',e=>{document.querySelectorAll('.workspace-more"));
const experienceCode=workspace.slice(workspace.indexOf('function singleEventMode()'),workspace.indexOf('function calDate('));
function menu(experience,mode='professional',current='overview'){
 const c={id:"event-1",CSSingleEvent:globalThis.CSSingleEvent,data:{experience},experienceMode:mode,current,staffMode:()=>false,esc:String};
 vm.createContext(c);vm.runInContext(experienceCode+'\n'+navCode+'\nresult=workspaceNavHtml(tabsForExperience(tabs.map(x=>x[0])));',c);
 return c.result;
}
test('Single Event nav retains all personal planning tools regardless of old preference',()=>{
 const html=menu('single_event','professional');
 for(const key of ['overview','planning','guests','financials','timeline','design','ai','appointments','questionnaires','reminders','notes','vendors','documents','floorplan','inventory','guest-photos','registration','approvals','eventbook','messages','activity','settings']){
  assert.match(html,new RegExp('data-tab="'+key+'"'));
 }
 assert.doesNotMatch(html,/data-tab="(?:team|change-orders)"/);
 assert.match(html,/>Budget</);assert.match(html,/>Event details</);
 assert.equal((html.match(/data-tab="design"/g)||[]).length,1);
});
test('professional navigation still exposes staff, change orders and financials',()=>{
 const html=menu('professional');
 for(const key of ['team','change-orders','financials'])assert.match(html,new RegExp('data-tab="'+key+'"'));
});

test('the host overview and sections link directly to the signed-in event’s invites and photo QR',()=>{
 const {overview,hostLinks}=globalThis.CSSingleEvent;
 const nav=menu('single_event');
 assert.match(nav,/aria-controls="hostTools" aria-expanded="false"/);
 const home=overview({booking:{client_portal_token:'private'},guests:[
   {response:'attending',party_size:4,attending_count:2},{rsvp_status:'attending',party_size:3},{response:'declined',party_size:2}
 ],tasks:[{title:'Decor',status:'completed'},{title:'Book music',due_date:'2027-09-01'},{title:'Send invitations',due_date:'2027-05-01'}]},e.id,33,String,String);
 for(const part of [nav,home]){
   assert.ok(part.includes('href="/guests.html?event_id=event-1#invitations"'));
   assert.ok(part.includes('href="/guest-photos.html?event_id=event-1#qr"'));
   assert.doesNotMatch(part,/private|portal\.html|token=|[Pp]review as|[Cc]ontract|change-orders/);
 }
 const quick=home.match(/<nav class="event-shortcuts"[^]*?<\/nav>/)?.[0]||'';
 assert.ok(quick.includes('event-1#invitations')&&quick.includes('event-1#qr')&&quick.includes('event-1&amp;tab=ai'));
 assert.ok(home.indexOf('data-event-qr')>0 && home.indexOf('data-event-qr')<home.indexOf('host-stats'));
 assert.match(home,/<strong>5<\/strong>Attending/);
 assert.match(home,/<h3>Send invitations<\/h3>/);
 assert.equal(hostLinks('a/b &?').photos,'/guest-photos.html?event_id=a%2Fb%20%26%3F#qr');
 assert.doesNotMatch(menu('professional'),/hostTools|host-sections/);
 const details=workspace.slice(workspace.indexOf('function hostDetails'),workspace.indexOf('function render(){'));
 assert.match(details,/id="eventDetailsForm"/);
 assert.doesNotMatch(details,/service_fee|contract_total|portalAccessForm|client_portal_token/);
});

test('host countdown follows local calendar days across the spring clock change',()=>{
 const {countdown}=globalThis.CSSingleEvent;
 const now=new Date(2027,2,14,23,59);
 assert.equal(countdown('',now),'');
 assert.equal(countdown('invalid',now),'');
 assert.match(countdown('2027-03-14',now),/Today/);
 assert.match(countdown('2027-03-15',now),/1<\/strong><span>day to go/);
 assert.match(countdown('2027-03-12',now),/2<\/strong><span>days ago/);
});


test('DIY view is independent for each event and does not change the professional preference',t=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 t.after(()=>{
   if(original)Object.defineProperty(globalThis,'localStorage',original);
   else delete globalThis.localStorage;
 });
 const plannerKey='celebration_suite_experience_mode';
 const prefs=new Map([[plannerKey,'professional']]);
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
   getItem:key=>prefs.get(key),setItem:(key,value)=>prefs.set(key,value)
 }});
 const {hostPreference}=globalThis.CSSingleEvent;
 const first=hostPreference('one');
 assert.equal(first.guided,true);
 assert.equal(first.toggle(),true);
 assert.equal(hostPreference('one').guided,false);
 assert.equal(hostPreference('two').guided,true);
 assert.equal(prefs.get(plannerKey),'professional');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('Storage unavailable')}});
 const temporary=hostPreference('one');
 assert.equal(temporary.guided,true);
 assert.equal(temporary.toggle(),false);
 assert.equal(temporary.guided,false);
});
