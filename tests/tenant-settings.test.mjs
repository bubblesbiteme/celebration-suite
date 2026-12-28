import assert from 'node:assert/strict';
import test from 'node:test';
import {createSession, sessionCookie} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';
import {decrypt, encrypt} from '../netlify/functions/_crypto.mjs';
import settings from '../netlify/functions/tenant-settings.mjs';

function fixture(t) {
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = {SESSION_SECRET:'fixture-only', SUPABASE_SECRET_KEY:'fixture-only', INTEGRATION_ENCRYPTION_KEY:'integration-tests'};
  process.env.SUPABASE_URL = `https://${supabaseStatus().project_ref}.invalid`;
  const cookie = sessionCookie(createSession({tenant_id:'one', user_id:'owner'})).split(';')[0];
  const user = {id:'owner', role:'owner', status:'active'};
  const tenant = {
    id:'one', business_name:'Old Name', from_name:'Team', reply_to_email:'team@example.com',
    branding:{primary:'#123456', logo_url:'/logo.png', logo:'/legacy.png', extra:{font:'serif'}}
  };
  const integrations = new Map();
  function seed(kind, provider, config) {
    integrations.set(kind, {tenant_id:'one', kind, provider, status:'configured', config_encrypted:encrypt(JSON.stringify(config))});
  }
  const read = kind => JSON.parse(decrypt(integrations.get(kind).config_encrypted));
  const writes = [];
  const reads = [];
  t.mock.method(globalThis, 'fetch', async (url, {method, body, headers}) => {
    const {origin, pathname, searchParams:params} = new URL(url);
    assert.equal(origin, process.env.SUPABASE_URL);
    const table = pathname.split('/').at(-1);
    if (method === 'GET') {
      if (table === 'tenants') {
        assert.equal(params.get('id'), 'eq.one');
        return Response.json([tenant]);
      }
      assert.equal(params.get('tenant_id'), 'eq.one');
      if (table === 'tenant_users') return Response.json([user]);
      if (table === 'licenses') return Response.json([{status:'active'}]);
      assert.equal(table, 'tenant_integrations');
      reads.push(params);
      const kind = params.get('kind');
      const rows = [...integrations.values()].filter(row => kind === 'not.like.ai-private-*' ? !row.kind.startsWith('ai-private-') : !kind || kind === 'eq.' + row.kind);
      // Even an overly broad response must never reach the browser.
      return Response.json(rows);
    }
    const data = JSON.parse(body);
    writes.push({table, data});
    if (table === 'tenants') {
      assert.equal(method, 'PATCH');
      assert.equal(params.get('id'), 'eq.one');
      Object.assign(tenant, data);
    } else {
      assert.equal(table, 'tenant_integrations');
      assert.equal(method, 'POST');
      assert.equal(params.get('on_conflict'), 'tenant_id,kind');
      assert.equal(headers.prefer, 'resolution=merge-duplicates,return=minimal');
      for (const row of data) {
        assert.equal(row.tenant_id, 'one');
        integrations.set(row.kind, row);
      }
    }
    return new Response(null, {status:204});
  });

  async function call(data, {method = data === undefined ? 'GET' : 'POST', details = false, auth = cookie} = {}) {
    const url = 'https://app.invalid/.netlify/functions/tenant-settings' + (details ? '?details=1' : '');
    const response = await settings(new Request(url, {
      method, headers:{cookie:auth,'content-type':'application/json'},
      body:typeof data === 'string' ? data : JSON.stringify(data)
    }));
    return {status:response.status, ...await response.json()};
  }
  return {user, tenant, seed, read, integrations, reads, writes, call};
}

test('planner authentication and tenant scope are preserved', async t => {
  const {user, tenant, writes, call} = fixture(t);
  assert.equal((await call(undefined, {auth:'', details:true})).status, 401);
  assert.equal((await call({business_name:'No'}, {auth:'bad-cookie'})).status, 401);
  assert.equal((await call(undefined, {method:'DELETE'})).status, 405);
  user.status = 'disabled';
  assert.equal((await call({business_name:'No'})).status, 401);
  assert.equal(writes.length, 0);
  user.status = 'active';
  assert.equal((await call({tenant_id:'other', business_name:'  Studio  '})).status, 200);
  assert.equal(tenant.business_name, 'Studio');
});

test('brand edits preserve omitted values and legacy fields, explicit removal clears both logo aliases', async t => {
  const {tenant, reads, writes, call} = fixture(t);
  const original = structuredClone(tenant.branding);
  assert.deepEqual(await call({accent:'#00cc44', business_name:'Juniper'}), {status:200, ok:true});
  assert.deepEqual(tenant.branding, {...original, accent:'#00cc44'});
  assert.equal(tenant.reply_to_email, 'team@example.com');
  assert.equal(tenant.from_name, 'Team');
  assert.equal((await call({logo_url:''})).status, 200);
  assert.equal(tenant.branding.logo_url, null);
  assert.ok(!('logo' in tenant.branding));
  assert.equal((await call({logo_url:'https://media.example.com/new.png'})).status, 200);
  assert.equal(tenant.branding.logo_url, 'https://media.example.com/new.png');
  assert.ok(writes.every(({table}) => table === 'tenants'));
  assert.equal(reads.length, 0);
});

test('sender settings can be updated or cleared without rewriting branding', async t => {
  const {tenant, reads, writes, call} = fixture(t);
  assert.equal((await call({reply_to_email:'inbox+team@example.com'}, {method:'PATCH'})).status, 200);
  assert.equal(tenant.reply_to_email, 'inbox+team@example.com');
  assert.equal(tenant.from_name, 'Team');
  assert.equal((await call({from_name:'', reply_to_email:''})).status, 200);
  assert.equal(tenant.from_name, null);
  assert.equal(tenant.reply_to_email, null);
  assert.ok(writes.every(({data}) => !('branding' in data) && !('business_name' in data)));
  assert.equal(reads.length, 0);
});

test('invalid fields in a combined form block every write and identify the control', async t => {
  const {writes, call} = fixture(t);
  for (const [field, data] of [
    ['business_name', {business_name:' '}],
    ['from_name', {from_name:'Hello\nWorld'}],
    ['reply_to_email', {reply_to_email:'somewhere'}],
    ['primary', {primary:'red'}],
    ['body_text', {body_text:'#111111;background:red'}],
    ['logo_url', {logo_url:'javascript:alert(1)'}],
    ['logo_url', {logo_url:'//elsewhere.invalid/image.png'}],
    ['email_provider', {email_provider:'other'}],
    ['email_provider', {from_email:'test@example.com'}],
    ['from_email', {email_provider:'resend', email_api_key:'re_faketest'}],
    ['email_api_key', {email_provider:'resend', from_email:'a@example.com'}],
    ['smtp_host', {email_provider:'smtp', from_email:'a@example.com', smtp_host:'https://bad.example.com'}],
    ['smtp_port', {email_provider:'smtp', from_email:'a@example.com', smtp_host:'smtp.example.com', smtp_port:'65536'}],
    ['smtp_user', {email_provider:'smtp', from_email:'a@example.com', smtp_host:'smtp.example.com', smtp_pass:'secret'}],
    ['smtp_pass', {email_provider:'smtp', from_email:'a@example.com', smtp_host:'smtp.example.com', smtp_user:'user'}],
    ['sms_from_number', {sms_api_key:'key', sms_from_number:'123'}],
    ['sms_api_key', {sms_from_number:'+17025550123'}],
    ['stripe_secret_key', {sms_api_key:'test', sms_from_number:'+17025550123', stripe_secret_key:'pk_test_fake'}],
    ['stripe_secret_key', {stripe_secret_key:['sk_test_dummy']}]
  ]) {
    const result = await call({business_name:'Renamed', ...data});
    assert.equal(result.status, 400, field);
    assert.equal(result.field, field);
    assert.ok(result.error);
  }
  for (const invalid of ['{', [], null, {}]) assert.equal((await call(invalid)).status, 400);
  assert.deepEqual(writes, []);
});

test('the regular planner GET and opt-in details never return credentials', async t => {
  const {seed, reads, integrations, call} = fixture(t);
  seed('email', 'smtp', {from_email:'mail@example.com', smtp_host:'out.example.com', smtp_port:465, smtp_user:'private-login', smtp_pass:'private-password'});
  seed('sms', 'telnyx', {from_number:'+1 (702) 555-0123', api_key:'private-sms-key'});
  seed('stripe', 'stripe', {secret_key:'sk_test_private'});
  seed('quickbooks', 'intuit', {access_token:'private-token'});
  assert.deepEqual((await call()).integrations, [...integrations.values()].map(({kind,provider,status}) => ({kind,provider,status})));
  assert.equal(reads[0].get('select'), 'kind,provider,status');
  seed('ai-private-secret-id', 'gemini', {apiKey:'private-test-secret'});
  assert.equal(reads[0].get('kind'), 'not.like.ai-private-*');
  const details = await call(undefined, {details:true});
  assert.deepEqual(details.integrations, [
    {kind:'email', provider:'smtp', status:'configured', from_email:'mail@example.com', smtp_host:'out.example.com', smtp_port:'465'},
    {kind:'sms', provider:'telnyx', status:'configured', sms_from_number:'+17025550123'},
    {kind:'stripe', provider:'stripe', status:'configured', stripe_mode:'test'},
    {kind:'quickbooks', provider:'intuit', status:'configured'}
  ]);
  integrations.get('email').config_encrypted = 'unreadable';
  const broken = await call(undefined, {details:true});
  assert.deepEqual(broken.integrations[0], {kind:'email', provider:'smtp', status:'configured'});
  assert.equal(broken.integrations[1].sms_from_number, '+17025550123');
  assert.equal((await call({email_provider:'smtp', from_email:'a@example.com', smtp_host:'smtp.example.com'})).field, 'smtp_pass');
  assert.equal(integrations.get('email').config_encrypted, 'unreadable');
  assert.equal((await call({business_name:'Studio'})).status, 200);
});

test('changing a From address keeps the saved Resend key and does not touch another service', async t => {
  const {seed, read, writes, integrations, call} = fixture(t);
  seed('email', 'resend', {from_email:'old@example.com', api_key:'re_oldkey'});
  seed('stripe', 'stripe', {secret_key:'sk_live_old'});
  const original = integrations.get('stripe');
  const result = await call({email_provider:'resend', from_email:'new@example.com', email_api_key:''});
  assert.deepEqual(result, {status:200, ok:true});
  assert.deepEqual(read('email'), {from_email:'new@example.com', api_key:'re_oldkey'});
  assert.deepEqual(integrations.get('stripe'), original);
  assert.equal((await call({email_provider:'resend', email_api_key:'re_newkey'})).status, 200);
  assert.deepEqual(read('email'), {from_email:'new@example.com', api_key:'re_newkey'});
  assert.equal(writes.length, 2);
  assert.ok(writes.every(({table}) => table === 'tenant_integrations'));
  assert.doesNotMatch(JSON.stringify(writes), /re_oldkey|re_newkey|@example.com/);
});

test('SMTP password is preserved for the same login only, and switching providers cannot reuse a prior key', async t => {
  const {seed, read, call} = fixture(t);
  seed('email', 'resend', {from_email:'old@example.com', api_key:'re_oldkey'});
  const smtp = {email_provider:'smtp', from_email:'from@example.com', smtp_host:'smtp.example.com'};
  assert.equal((await call(smtp)).status, 200);
  assert.equal(read('email').smtp_port, '587');
  assert.ok(!('api_key' in read('email')));
  assert.equal((await call({...smtp, smtp_user:'user', smtp_pass:' abc ', smtp_port:465})).status, 200);
  assert.equal((await call({email_provider:'smtp', from_email:'new@example.com', smtp_pass:'', smtp_user:''})).status, 200);
  assert.equal(read('email').smtp_pass, ' abc ');
  for (const change of [{smtp_host:'new.example.com'}, {smtp_port:'587'}, {smtp_user:'changed'}]) {
    assert.equal((await call({email_provider:'smtp', ...change})).field, 'smtp_pass');
  }
  assert.equal((await call({email_provider:'smtp', smtp_host:'new.example.com', smtp_pass:'different'})).field, 'smtp_user');
  assert.equal(read('email').smtp_host, 'smtp.example.com');
  assert.equal((await call({email_provider:'resend', from_email:'new@example.com'})).field, 'email_api_key');
  assert.equal((await call({email_provider:'resend', from_email:'new@example.com', email_api_key:'re_fresh'})).status, 200);
  assert.deepEqual(read('email'), {from_email:'new@example.com', api_key:'re_fresh'});
});

test('SMS number and key rotate independently, and Stripe replaces the previous encrypted key', async t => {
  const {call, read, writes, integrations} = fixture(t);
  assert.equal((await call({sms_from_number:'+1 (702) 555-0123', sms_api_key:'fixtureKey', stripe_secret_key:'sk_test_fake'})).status, 200);
  assert.equal(read('sms').from_number, '+17025550123');
  assert.equal((await call({sms_from_number:'+17025550125', sms_api_key:''})).status, 200);
  assert.deepEqual(read('sms'), {from_number:'+17025550125', api_key:'fixtureKey'});
  assert.equal((await call({sms_api_key:'updatedKey'})).status, 200);
  assert.deepEqual(read('sms'), {from_number:'+17025550125', api_key:'updatedKey'});
  assert.equal((await call({stripe_secret_key:'sk_live_fake'})).status, 200);
  assert.deepEqual(read('stripe'), {secret_key:'sk_live_fake'});
  assert.equal(integrations.get('stripe').last_checked_at, null);
  assert.doesNotMatch(JSON.stringify(writes), /fixtureKey|updatedKey|sk_test_|sk_live_/);
  assert.equal((await call({stripe_secret_key:''})).field, 'stripe_secret_key');
  assert.equal((await call({sms_api_key:'', sms_from_number:''})).field, 'sms_api_key');
  assert.equal(writes.length, 4);
});

test('a legacy combined brand submission leaves blank integrations untouched', async t => {
  const {call, writes, read, seed} = fixture(t);
  seed('stripe', 'stripe', {secret_key:'sk_test_example'});
  const response = await call({business_name:'My studio', primary:'#123abc', from_name:'Team', email_provider:'',
    email_api_key:'', smtp_host:'', smtp_user:'', smtp_pass:'', smtp_port:'', from_email:'', stripe_secret_key:'', sms_api_key:'', sms_from_number:''});
  assert.equal(response.status, 200);
  assert.deepEqual(writes.map(x => x.table), ['tenants']);
  assert.equal(read('stripe').secret_key, 'sk_test_example');
});

test('storage failures do not expose raw diagnostics to the browser', async t => {
  const {call} = fixture(t);
  globalThis.fetch.mock.mockImplementation(async () => new Response('sensitive database details', {status:500}));
  const result = await call({business_name:'My studio'});
  assert.equal(result.status, 500);
  assert.doesNotMatch(result.error, /sensitive/);
});
