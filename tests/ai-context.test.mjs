import test from 'node:test';
import assert from 'node:assert/strict';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';
import {clientContext, contextFor, redactText} from '../netlify/functions/_ai-context.mjs';

const ctx = {tenant:{id:'space'}};
function fixture(t) {
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = {SUPABASE_SECRET_KEY:'test-only'};
  process.env.SUPABASE_URL = `https://${supabaseStatus().project_ref}.invalid`;
  const event = {
    id:'one', title:'Launch', venue:'Pool', event_date:'2030-07-14', client_name:'Customer',
    client_email:'owner@example.com', client_portal_token:'private-token', contract_total:7000,
    workspace_data:{
      guest_count:100, notes:[{body:'Private note',author:'never-export'}],
      budget:{overall_budget:1000,items:[{amount:60,notes:'Private note',financial_id:'never-export'}]},
      checklist:[{title:'Buy flowers',dueDate:'2030-05-14',description:'Private note',owner:'never-export'}],
      timeline:[{title:'Dinner',notes:'Private note',milestone_date:'2030-07-14',nested:{token:'never-export'}}]
    }
  };
  const rows = {
    events:[event],
    vendors:[{category:'Music',contracted_amount:500,notes:'Private note',contact_name:'never-export'}],
    invoices:[{id:'invoice1',amount:90,stripe_payment_url:'never-export'}],
    payments:[{invoice_id:'invoice1',amount:20},{invoice_id:'invoice2',amount:100000}],
    approvals:[{title:'Tasting',client_note:'Loved it',public_token:'never-export'}],
    documents:[{title:'Design',notes:'Private note',file_url:'never-export'}],
    event_incidents:[{title:'Private note'}],
    messages:[{body:'Talk to owner@example.com or (702) 555-0102. Link https://example.com/?token=x'}],
    questionnaires:[
      {status:'submitted',draft_answers:{one:'never-export'},public_token:'never-export',
        questions:[{id:'one',label:'Color'},{id:'two',label:'Phone'},{id:'three',label:'Budget'}],
        answers:{one:'Blue',two:'702-555-0103',three:'6500',extra:'never-export'}},
      {status:'draft',answers:{one:'never-export'},questions:[{id:'one',label:'Color'}]}
    ]
  };
  const queries = {};
  t.mock.method(globalThis,'fetch',async raw => {
    const url = new URL(raw);
    const table = url.pathname.split('/').at(-1).slice('tenant_'.length);
    queries[table] = url.searchParams;
    return Response.json(rows[table] || []);
  });
  return {event,rows,queries};
}

test('planner AI excludes disabled data categories from both outbound data and queries', async t => {
  const {queries} = fixture(t);
  const result = await contextFor(ctx,'one',{
    allow_client_data:false, allow_financial_data:false, allow_internal_notes:false
  });
  assert.equal(result.tasks[0].title,'Buy flowers');
  assert.equal(result.timeline[0].title,'Dinner');
  assert.equal(result.event.guest_count,100);
  assert.equal(result.vendors[0].category,'Music');
  assert.doesNotMatch(JSON.stringify(result),/Private note|never-export|contract|client_|private-token|Loved it|Blue|budget|@|Customer/);
  for (const key of ['messages','invoices','payments','change_orders','event_expenses','event_incidents']) {
    assert.equal(queries[key],undefined);
  }
  assert.doesNotMatch(queries.events.get('select'),/client_|contract_total/);
  assert.doesNotMatch(queries.questionnaires.get('select'),/answers/);
});

test('planner AI scopes queries and payments, redacts contacts and never forwards raw records', async t => {
  const {queries} = fixture(t);
  const result = await contextFor(ctx,'one',{
    allow_client_data:true,allow_financial_data:true,allow_internal_notes:true
  });
  assert.equal(result.event.contract_total,7000);
  assert.equal(result.notes[0].body,'Private note');
  assert.equal(result.budget.items[0].amount,60);
  assert.equal(result.vendors[0].contracted_amount,500);
  assert.deepEqual(result.payments,[{amount:20}]);
  assert.equal(result.approvals[0].client_note,'Loved it');
  assert.equal(result.questionnaires[0].responses[0].answer,'Blue');
  assert.doesNotMatch(JSON.stringify(result),/never-export|private-token|@|702|example\.com/);
  for (const [name, params] of Object.entries(queries)) {
    assert.equal(params.get('tenant_id'),'eq.space');
    assert.doesNotMatch(params.get('select'),/\*|token|url|draft_answers/);
    if (name==='payments') assert.equal(params.get('invoice_id'),'in.(invoice1)');
    else assert.equal(params.get(name==='events' ? 'id' : 'event_id'),'eq.one');
  }
});

test('contact preference cannot enable financial data or include access links', async t => {
  fixture(t);
  const result = await contextFor(ctx,'one',{
    allow_client_data:true,allow_financial_data:false,redact_contact_details:false
  });
  assert.equal(result.event.client_email,'owner@example.com');
  assert.match(result.messages[0].body,/\(702\)/);
  assert.doesNotMatch(JSON.stringify(result),/https:|never-export|private-token|6500|Private note/);
  assert.equal(redactText('Dinner on 2030-07-14 at 18:30'),'Dinner on 2030-07-14 at 18:30');
});

test('missing event fails before retrieving any supporting data', async t => {
  const {rows,queries} = fixture(t);
  rows.events = [];
  await assert.rejects(contextFor(ctx,'one',{}),{status:404});
  assert.deepEqual(Object.keys(queries),['events']);
});

test('client AI only receives visible titles and dates and public event details', t => {
  const {event} = fixture(t);
  event.workspace_data.checklist.push({title:'Hidden',client_visible:false},{title:'Locked',locked:true});
  event.workspace_data.timeline.push({title:'Hidden',visibility:'internal'},{title:'Call +1 702 555 0123',notes:'Private note'});
  assert.deepEqual(clientContext(event),{
    event:{title:'Launch',venue:'Pool',event_date:'2030-07-14'},
    tasks:[{title:'Buy flowers',due_date:'2030-05-14'}],
    timeline:[{title:'Dinner',date:'2030-07-14'},{title:'Call [phone]'}]
  });
  event.workspace_data.portal_permissions = {visible_sections:{timeline:false}};
  assert.deepEqual(Object.keys(clientContext(event,{checklist:false,timeline:true})),['event']);
  for (const access of [{locked:true},{lock_date:'2000-01-01'},{visible_sections:{ai:false}}]) {
    event.workspace_data.client_access = access;
    assert.deepEqual(Object.keys(clientContext(event)),['event']);
  }
});

