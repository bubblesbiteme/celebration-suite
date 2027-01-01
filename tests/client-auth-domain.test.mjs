import assert from 'node:assert/strict';
import test from 'node:test';
import info from '../netlify/functions/client-auth-info.mjs';
import login from '../netlify/functions/client-auth-login.mjs';
import session from '../netlify/functions/client-auth-session.mjs';
import setup from '../netlify/functions/client-auth-setup.mjs';
import {encrypt} from '../netlify/functions/_crypto.mjs';
import {clientSessionCookie, createClientSession, hashPassword, readClientSession} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';

const email = 'client@example.test', password = 'test passphrase';
const credentials = hashPassword(password);
const custom = 'clients.willow.test';
const official = 'planner.sageandcelebration.com';
const placeholder = {
  status:'active', auth_provider:'password', password_hash:null, password_salt:null,
  google_subject:null, totp_enabled:false, last_login_at:null
};

function fixture(t) {
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = {SESSION_SECRET:'fixture', SUPABASE_SECRET_KEY:'fixture', SITE_URL:'https://shared.example.test/'};
  process.env.SUPABASE_URL = 'https://' + supabaseStatus().project_ref + '.invalid';

  const tenants = ['willow','orchid'].map(slug => ({
    id:'id-' + slug, slug, status:'active', business_name:slug + ' events', branding:{primary:'#234567'}
  }));
  const users = tenants.map(({id, slug}) => ({
    id:'user-' + slug, tenant_id:id, email, ...placeholder,
    password_hash:credentials.hash, password_salt:credentials.salt
  }));
  const events = tenants.map(({id, slug}) => ({
    id:'event-' + slug, tenant_id:id, title:slug + ' gala', client_portal_token:'invite-' + slug,
    client_email:email, client_name:'Test Client'
  }));
  const access = users.map(({tenant_id,id}, i) => ({
    id:'access-' + i, tenant_id, client_user_id:id, event_id:events[i].id
  }));
  const domains = tenants.map((tenant, i) => ({
    tenant_id:tenant.id, hostname:'clients.' + tenant.slug + '.test',
    status:i ? 'provisioned' : 'verified', tenants:tenant
  }));
  const db = {tenants, tenant_client_users:users, tenant_events:events, tenant_domains:domains, tenant_client_event_access:access};
  const reads = [], writes = [], hooks = {};
  t.mock.method(globalThis, 'fetch', async (url, {method,body,headers}) => {
    const {origin,pathname,searchParams} = new URL(url);
    assert.equal(origin, process.env.SUPABASE_URL);
    const table = pathname.split('/').at(-1);
    const rows = db[table];
    assert.ok(rows, table);
    const matches = row => [...searchParams].every(([key,filter]) => {
      if (key === 'select' || key === 'limit') return true;
      if (filter === 'is.null') return row[key] === null;
      if (filter.startsWith('in.(')) return filter.slice(4,-1).split(',').includes(row[key]);
      if (filter.startsWith('ilike.')) return row[key].toLowerCase() === filter.slice(6).toLowerCase();
      return filter === 'eq.' + row[key];
    });
    if (method !== 'GET') {
      const data = JSON.parse(body);
      writes.push({table,method,data});
      hooks.beforeWrite?.();
      if (method === 'POST') {
        const keys = searchParams.get('on_conflict')?.split(',');
        if (keys && headers.prefer.includes('resolution=ignore-duplicates') &&
            rows.some(row => keys.every(key => row[key] === data[key]))) return Response.json([]);
        const created = {...data, id:'new-' + table};
        rows.push(created);
        return Response.json([created]);
      }
      const updated = rows.filter(matches).map(row => Object.assign(row,data));
      if (headers.prefer === 'return=representation') return Response.json(updated);
      return new Response(null, {status:204});
    }
    reads.push({table,searchParams});
    return Response.json(rows.filter(matches).slice(0,1));
  });
  const cookie = (i = 0) => clientSessionCookie(createClientSession({
    tenant_id:users[i].tenant_id, client_user_id:users[i].id, email
  })).split(';')[0];
  const call = async (handler, {host = custom, query = {}, data, auth = '', headers = {}} = {}) => {
    const url = 'https://' + host + '/.netlify/functions/client-auth?' + new URLSearchParams(query);
    const response = await handler(new Request(url, {
      method:data ? 'POST' : 'GET', headers:{cookie:auth, ...headers}, body:JSON.stringify(data)
    }));
    const setCookie = response.headers.get('set-cookie');
    const identity = setCookie ? readClientSession(new Request(url, {headers:{cookie:setCookie.split(';')[0]}})) : null;
    return {status:response.status, json:await response.json(), identity};
  };
  return {call, cookie, domains, tenants, users, events, access, reads, writes, hooks};
}

test('verified and provisioned hosts select their own tenant even when the email is shared', async t => {
  const {call, cookie, domains, tenants, reads} = fixture(t);
  for (const [i,domain] of domains.entries()) {
    const host = domain.hostname.toUpperCase() + '.:8443';
    const query = {host:official};
    const headers = {'x-forwarded-host':official, host:official};
    const result = await call(info, {host, query, headers});
    assert.equal(result.status, 200);
    assert.equal(result.json.mode, 'tenant_login');
    assert.deepEqual(result.json.tenant, tenants[i]);
    const signedIn = await call(login, {host, data:{email:email.toUpperCase(), password}, headers});
    assert.equal(signedIn.status, 200);
    assert.equal(signedIn.identity.tenant_id, tenants[i].id);
    assert.equal(signedIn.identity.client_user_id, 'user-' + tenants[i].slug);
    assert.equal((await call(session, {host, auth:cookie(i)})).json.authenticated, true);
    assert.equal((await call(session, {host, auth:cookie(1-i)})).status, 401);
  }
  assert.ok(!reads.some(r => r.table === 'tenants'));
});

test('unverified domains and inactive tenants never fall through to a supplied slug', async t => {
  const {call, domains, tenants, cookie, reads, writes} = fixture(t);
  for (const [host,status,active] of [
    ['unknown.test','verified',true], ['notlocalhost','verified',true],
    ['fake.netlify.app.willow.test','verified',true], [custom,'pending',true],
    [custom,'failed',true], [custom,'verified',false]
  ]) {
    domains[0].status = status;
    tenants[0].status = active ? 'active' : 'disabled';
    const query = {tenant:'willow'};
    assert.equal((await call(info, {host, query})).status, 404);
    assert.equal((await call(login, {host, data:{...query,email,password}})).status, 401);
    assert.equal((await call(session, {host, query, auth:cookie()})).status, 401);
    assert.equal((await call(setup, {host, data:{token:'invite-willow',password}})).status, 400);
  }
  assert.ok(reads.every(r => r.table === 'tenant_domains'));
  assert.deepEqual(writes, []);
});

test('a foreign slug, invitation or session cannot change the domain tenant', async t => {
  const {call,cookie,reads,writes} = fixture(t);
  for (const query of [{tenant:'orchid'}, {token:'invite-orchid'}, {tenant:'orchid',token:'invite-willow'}]) {
    const result = await call(info, {query});
    assert.equal(result.status, 404);
    assert.equal(result.json.tenant, undefined);
    assert.equal(result.json.event, undefined);
    assert.equal((await call(login, {data:{...query,email,password}})).status, 401);
    assert.equal((await call(session, {query,auth:cookie()})).json.authenticated, false);
    assert.equal((await call(setup, {data:{token:'invite-orchid',...query,password}})).status, 400);
  }
  assert.equal((await call(session, {query:{token:'invite-orchid'}, auth:cookie(1)})).status, 401);
  assert.ok(reads.every(({table,searchParams}) => table === 'tenant_domains' ||
    (table === 'tenant_events' && searchParams.get('tenant_id') === 'eq.id-willow')));
  assert.deepEqual(writes, []);
});

test('an unavailable domain lookup fails closed and hides backend errors', async t => {
  const {call,cookie,writes} = fixture(t);
  globalThis.fetch.mock.mockImplementation(async () => { throw new Error('private backend error'); });
  const query = {tenant:'willow'};
  const result = await call(info, {query});
  assert.equal(result.status, 503);
  assert.doesNotMatch(result.json.error, /private backend/);
  assert.equal((await call(login, {data:{...query,email,password}})).status, 401);
  assert.equal((await call(session, {query,auth:cookie()})).status, 401);
  assert.equal((await call(setup, {data:{token:'invite-willow',password}})).status, 400);
  assert.deepEqual(writes, []);
});

test('invitation setup, sign-in and session keep the correct event on a custom host', async t => {
  const {call, events, writes} = fixture(t);
  const query = {token:'invite-willow'};
  events[0].client_email = 'new@example.test';
  const invitation = await call(info, {query});
  assert.equal(invitation.json.mode, 'event_invite');
  assert.equal(invitation.json.account_exists, false);
  assert.equal(invitation.json.can_setup, true);
  assert.equal(invitation.json.event.title, 'willow gala');
  const result = await call(setup, {data:{...query,password}});
  assert.equal(result.identity.tenant_id, 'id-willow');
  assert.deepEqual(writes[1].data, {tenant_id:'id-willow',client_user_id:result.identity.client_user_id,event_id:'event-willow'});
  const signedIn = await call(login, {data:{...query,password,email:events[0].client_email}});
  assert.equal(signedIn.json.event_id, 'event-willow');
  const auth = clientSessionCookie(createClientSession(signedIn.identity));
  assert.deepEqual((await call(session, {query,auth})).json, {authenticated:true,event_id:'event-willow'});
});

test('an old invitation never replaces credentials, enables a disabled user or grants access', async t => {
  const {call,users,writes,access} = fixture(t);
  const query = {token:'invite-willow'};
  access.length = 0;
  for (const state of [
    {password_hash:credentials.hash,password_salt:credentials.salt},
    {status:'disabled'}, {auth_provider:'google'}, {google_subject:'google-user'},
    {totp_enabled:true}, {last_login_at:'2026-01-01T00:00:00Z'}
  ]) {
    Object.assign(users[0], placeholder, state);
    for (const host of [custom,official]) {
      const invitation = await call(info, {host,query});
      assert.equal(invitation.json.account_exists, true);
      assert.equal(invitation.json.can_setup, false);
      assert.doesNotMatch(JSON.stringify(invitation.json), /password_hash|password_salt|google_subject|totp_enabled/);
      const denied = await call(setup, {host,data:{...query,password:'other passphrase'}});
      assert.equal(denied.status, 409);
      assert.equal(denied.identity, null);
    }
  }
  assert.deepEqual(access, []);
  assert.deepEqual(writes, []);
});

test('a migrated password placeholder can be claimed once and still sign in with the invitation', async t => {
  const {call,users,writes,access} = fixture(t);
  Object.assign(users[0], placeholder);
  const query = {token:'invite-willow'};
  const invitation = await call(info, {query});
  assert.equal(invitation.json.account_exists, true);
  assert.equal(invitation.json.can_setup, true);
  const result = await call(setup, {data:{...query,password}});
  assert.equal(result.identity.client_user_id, 'user-willow');
  assert.equal(writes[0].method, 'PATCH');
  assert.equal(writes[0].data.status, undefined);
  assert.equal(access.length, 2);
  assert.equal((await call(info, {query})).json.can_setup, false);
  assert.equal((await call(setup, {data:{...query,password:'other passphrase'}})).status, 409);
  assert.equal((await call(login, {data:{...query,email,password}})).json.event_id, 'event-willow');
});

test('setup cannot win a race against an account change or concurrent registration', async t => {
  const {call,users,writes,hooks,events} = fixture(t);
  const data = {token:'invite-willow',password};
  for (const change of [{status:'disabled'},{password_hash:'chosen'},{totp_enabled:true},{google_subject:'linked'}]) {
    Object.assign(users[0], placeholder);
    hooks.beforeWrite = () => Object.assign(users[0],change);
    const result = await call(setup, {data});
    assert.equal(result.status, 409);
    assert.equal(result.identity, null);
    assert.equal(users[0].password_salt, null);
  }
  events[0].client_email = 'new@example.test';
  hooks.beforeWrite = () => users.push({tenant_id:'id-willow',email:events[0].client_email,status:'disabled'});
  const result = await call(setup, {data});
  assert.equal(result.status, 409);
  assert.equal(result.identity, null);
  assert.ok(writes.every(write => write.table === 'tenant_client_users'));
});

test('a matching hostname alone never grants event access', async t => {
  const {call,cookie,access,writes} = fixture(t);
  access.length = 0;
  for (const query of [{}, {tenant:'willow'}, {token:'invite-willow'}]) {
    assert.equal((await call(session, {query,auth:cookie()})).status, 401);
    assert.equal((await call(login, {data:{...query,email,password}})).status, 401);
  }
  assert.deepEqual(writes, []);
});

test('custom-host password sign-in continues to request and verify the authenticator code', async t => {
  const {call,users,writes} = fixture(t);
  // A fixed timestamp and the published RFC 6238 test secret keep the OTP deterministic.
  t.mock.method(Date, 'now', () => 59000);
  users[0].totp_enabled = true;
  users[0].totp_secret_encrypted = encrypt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  const data = {email,password,tenant:'willow'};
  assert.equal((await call(login, {data})).json.requires_2fa, true);
  assert.equal((await call(login, {data:{...data,otp:'000000'}})).status, 401);
  assert.deepEqual(writes, []);
  assert.equal((await call(login, {data:{...data,otp:'287082'}})).identity.tenant_id, 'id-willow');
});

test('platform, configured, local and Netlify hosts retain slug, invitation and session behavior', async t => {
  const {call,cookie,reads} = fixture(t);
  for (const host of [official,'www.planner.sageandcelebration.com','sageandcelebration.com',
    'www.sageandcelebration.com','shared.example.test','deploy-preview-4--suite.netlify.app',
    'localhost:8888','127.0.0.1:8888','[::1]:8888']) {
    assert.equal((await call(info,{host,query:{tenant:'orchid'}})).json.tenant.id, 'id-orchid');
    assert.equal((await call(info,{host,query:{token:'invite-willow'}})).json.event.title, 'willow gala');
    assert.equal((await call(session,{host,auth:cookie()})).json.authenticated, true);
    assert.equal((await call(session,{host,query:{tenant:'orchid'},auth:cookie()})).status, 401);
  }
  assert.equal((await call(info,{host:official})).status, 400);
  for (const query of [{tenant:'orchid'},{token:'invite-orchid'}]) {
    assert.equal((await call(login,{host:official,data:{...query,email,password}})).identity.tenant_id, 'id-orchid');
    assert.equal((await call(session,{host:official,auth:cookie(1),query})).json.authenticated, true);
  }
  assert.ok(!reads.some(r => r.table === 'tenant_domains'));
});

test('domain resolution takes identity from the request origin alone', async t => {
  const {default:resolve} = await import('../netlify/functions/tenant-domain-resolve.mjs');
  const {call, tenants, domains} = fixture(t);
  const foreign = domains[1].hostname;
  const result = await call(resolve, {query:{host:foreign}, headers:{'x-forwarded-host':foreign}});
  assert.equal(result.json.tenant.id, tenants[0].id);
  assert.equal(result.json.domain.hostname, custom);
  assert.equal((await call(resolve, {host:official, query:{host:foreign}})).json.platform, true);
  domains[0].status = 'pending';
  assert.equal((await call(resolve)).status, 404);
});

test('only custom domain home pages internally rewrite to client sign-in', async t => {
  const {default:route, config} = await import('../netlify/edge-functions/client-entry.js');
  const original = globalThis.Netlify;
  t.after(() => {if (original) globalThis.Netlify = original; else delete globalThis.Netlify});
  globalThis.Netlify = {env:{get:() => 'https://platform.example.test/'}};
  const visit = (host, path = '/', method = 'GET') =>
    route(new Request('https://' + host + path, {method}), {next:() => 'pass'});
  for (const host of [official,'sageandcelebration.com','www.sageandcelebration.com','platform.example.test',
    'celebration-suite.netlify.app','deploy-preview-5--suite.netlify.app','localhost','127.0.0.1','[::1]']) {
    assert.equal(await visit(host), 'pass');
  }
  for (const path of ['/','/index.html']) {
    assert.ok(config.path.includes(path));
    for (const method of ['GET','HEAD']) {
      const result = await visit(custom, path + '?token=a%2Bb&lang=en', method);
      assert.equal(result.href, 'https://' + custom + '/client-login.html?token=a%2Bb&lang=en');
    }
  }
  for (const path of ['/pricing','/client-login.html','/portal.html','/.netlify/functions/client-auth-session','/sw.js']) {
    assert.equal(await visit(custom, path), 'pass');
  }
  assert.equal(await visit(custom, '/', 'POST'), 'pass');
});
