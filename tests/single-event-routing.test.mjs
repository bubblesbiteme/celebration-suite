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
 const c={data:{experience},experienceMode:mode,current,staffMode:()=>false,esc:String};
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
