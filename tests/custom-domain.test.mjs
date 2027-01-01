import assert from 'node:assert/strict';
import test from 'node:test';
import dns from 'node:dns/promises';
import https from 'node:https';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate as settle} from 'node:timers/promises';
import {createSession, sessionCookie} from '../netlify/functions/_session.mjs';
import {supabaseStatus} from '../netlify/functions/_shared.mjs';
import domains from '../netlify/functions/custom-domains.mjs';

const marker = '<meta name="cs-page" content="client-login">';
const hostname = 'planner.example.com';
const lookupPath = '/.netlify/functions/tenant-domain-resolve?check=1';
const match = {tenant:{id:'one', slug:'studio'}, domain:{hostname, status:'verified'}};

function fixture(t) {
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = {SESSION_SECRET:'fixture', SUPABASE_SECRET_KEY:'fixture'};
  process.env.SUPABASE_URL = `https://${supabaseStatus().project_ref}.invalid`;
  const cookie = sessionCookie(createSession({tenant_id:'one', user_id:'owner'})).split(';')[0];
  const row = {
    id:'saved', tenant_id:'one', hostname, status:'verified', verification_token:'proof',
    dns_verified_at:'2025-01-01T00:00:00Z', last_diagnostic_at:null, last_error:null, dns_target:null, https_ok:null
  };
  const user = {id:'owner', role:'owner', status:'active'};
  const license = {status:'active'};
  const records = {cname:['my-portal.netlify.app'], a:['93.184.216.34'], aaaa:[], txt:[['cs-verification=', 'proof']]};
  t.mock.method(dns, 'resolveTxt', async () => records.txt);
  t.mock.method(dns.Resolver.prototype, 'resolveCname', async () => records.cname);
  t.mock.method(dns.Resolver.prototype, 'resolve4', async () => records.a);
  t.mock.method(dns.Resolver.prototype, 'resolve6', async () => records.aaaa);
  const page = {statusCode:200, type:'text/html; charset=utf-8', body:['<html><head>', marker.slice(0,10), marker.slice(10), '</head>']};
  const mapping = {statusCode:200, type:'application/json; charset=utf-8', body:[JSON.stringify(match)]};
  const probes = [];
  t.mock.method(https, 'get', (options, respond) => {
    probes.push(options);
    const req = new EventEmitter();
    queueMicrotask(() => {
      const data = options.path === lookupPath ? mapping : page;
      if (data.error) return req.emit('error', data.error);
      const response = Readable.from(data.body.map(s => Buffer.from(s)));
      respond(Object.assign(response, {statusCode:data.statusCode, headers:{'content-type':data.type}}));
    });
    return req;
  });
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (url, {method, body}) => {
    const {origin, pathname, searchParams:params} = new URL(url);
    if (origin === 'https://api.netlify.com') return new Response('private hosting details', {status:500});
    assert.equal(origin, process.env.SUPABASE_URL);
    const table = pathname.split('/').at(-1);
    if (table === 'tenants') return Response.json([{id:'one', slug:'studio', status:'active'}]);
    if (table === 'tenant_users') return Response.json([user]);
    if (table === 'licenses') return Response.json([license]);
    assert.equal(table, 'tenant_domains');
    if (params.get('hostname')) return Response.json([row]);
    assert.equal(params.get('tenant_id'), 'eq.one');
    if (params.has('id') && params.get('id') !== 'eq.saved') return Response.json([]);
    if (method === 'GET') return Response.json([row]);
    assert.equal(method, 'PATCH');
    assert.equal(params.get('id'), 'eq.saved');
    writes.push(JSON.parse(body));
    Object.assign(row, writes.at(-1));
    return new Response(null, {status:204});
  });
  async function call(data, {auth = cookie, method = data ? 'PATCH' : 'GET', id = 'saved', context} = {}) {
    const response = await domains(new Request('https://app.invalid/.netlify/functions/custom-domains?id=' + id, {
      method, headers:{cookie:auth, 'content-type':'application/json'}, body:JSON.stringify(data)
    }), context);
    return {statusCode:response.status, ...await response.json()};
  }
  const testRoot = () => call({action:'diagnose', hostname:'ignored.invalid', url:'https://ignored.invalid/'});
  return {call, testRoot, page, mapping, probes, user, license, row, writes, records};
}

test('CNAME targets only use a valid Netlify site name, never the requested address or site URL', async t => {
  const {call} = fixture(t);
  const context = {site:{name:'Suite-123', url:'https://custom.example.com'}};
  assert.equal((await call(undefined, {context})).cname_target, 'suite-123.netlify.app');
  assert.equal((await call()).cname_target, null);
  for (const name of [null, '', 'https://attacker.example', 'app.netlify.app', '-invalid', 'bad-', 'x'.repeat(64)]) {
    context.site.name = name;
    assert.equal((await call(undefined, {context})).cname_target, null);
  }
});

test('manual aliases can pass a root-page check with a split marker and a pinned TLS address', async t => {
  const {call, testRoot, row, probes, records} = fixture(t);
  const result = await testRoot();
  assert.equal(result.statusCode, 200);
  assert.equal(result.dns_ok, true);
  assert.equal(result.https_ok, true);
  assert.equal(result.http_status, 200);
  assert.equal(result.https_error, null);
  assert.deepEqual(probes.map(p => p.path), ['/', lookupPath]);
  assert.equal(probes[0].signal, probes[1].signal);
  for (const options of probes) {
    assert.equal(options.hostname, records.a[0]);
    assert.equal(options.servername, hostname);
    assert.equal(options.headers.host, hostname);
    assert.equal(options.agent, false);
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.headers.cookie, undefined);
    assert.equal(options.headers.authorization, undefined);
  }
  const listed = (await call()).domains[0];
  assert.deepEqual(Object.keys(listed), Object.keys(row));
  assert.equal(listed.last_diagnostic_at, result.checked_at);
  assert.equal(listed.https_ok, true);
  assert.equal(listed.dns_target, records.cname[0]);
  assert.equal((await call({hostname}, {method:'POST'})).domain.dns_target, records.cname[0]);
});

test('old successful HTTP tests stay hidden until a root-page check passes, and re-verification clears it', async t => {
  const {call, testRoot, row} = fixture(t);
  Object.assign(row, {dns_target:'old.example.com', https_ok:true, last_diagnostic_at:new Date().toISOString()});
  assert.equal((await call()).domains[0].https_ok, null);
  assert.equal((await call()).domains[0].last_diagnostic_at, null);
  row.dns_target = 'portal-v1:old.example.com';
  const legacy = (await call()).domains[0];
  assert.equal(legacy.https_ok, null);
  assert.equal(legacy.dns_target, 'old.example.com');
  assert.equal((await testRoot()).https_ok, true);
  const verify = await call({action:'verify'});
  assert.equal(verify.status, 'verified');
  assert.equal(verify.netlify_automation_configured, false);
  assert.equal((await call()).domains[0].https_ok, null);
});

test('a login shell requires a bounded, matching public tenant lookup before enabling the link', async t => {
  const {call, testRoot, mapping, probes} = fixture(t);
  const good = JSON.stringify(match);
  mapping.body = [good.slice(0,10), good.slice(10)];
  assert.equal((await testRoot()).https_ok, true);
  for (const [body, statusCode = 200, type = 'application/json'] of [
    [good, 302], [good, 404], [good, 503], [good, 200, 'text/html'],
    [good + ' '.repeat(4096)], ['private invalid data'], ['null'], ['{"platform":true}'],
    [JSON.stringify({...match, tenant:{...match.tenant, id:'private-other'}})],
    [JSON.stringify({...match, tenant:{...match.tenant, slug:'private-other'}})],
    [JSON.stringify({...match, domain:{...match.domain, hostname:'private-other.example.com'}})],
    [JSON.stringify({...match, domain:{...match.domain, status:'pending'}})]
  ]) {
    Object.assign(mapping, {body:[body], statusCode, type});
    const count = probes.length;
    const result = await testRoot();
    assert.equal(probes.length, count + 2);
    assert.equal(result.http_status, 200);
    assert.equal(result.https_ok, false);
    assert.match(result.https_error, /confirm your business/);
    assert.doesNotMatch(JSON.stringify(result), /private/);
    assert.equal((await call()).domains[0].https_ok, false);
  }
});

test('redirects, errors, wrong pages, non-HTML and a marker beyond the read limit all revoke a good test', async t => {
  const {call, testRoot, page, probes} = fixture(t);
  assert.equal((await testRoot()).https_ok, true);
  for (const [statusCode, html, type = 'text/html'] of [
    [301, marker], [302, marker], [404, marker], [403, marker], [500, marker],
    [200, '<html>Planner login</html>'], [200, marker, 'text/plain'], [200, 'x'.repeat(16384) + marker]
  ]) {
    Object.assign(page, {statusCode, body:[html], type});
    const count = probes.length;
    const result = await testRoot();
    assert.equal(probes.length, count + 1);
    assert.equal(result.http_status, statusCode);
    assert.equal(result.https_ok, false);
    assert.match(result.https_error, /Netlify/);
    const saved = (await call()).domains[0];
    assert.equal(saved.https_ok, false);
    assert.equal(saved.last_error, result.https_error);
  }
});

test('HTTPS, Netlify and database failures never expose internal messages', async t => {
  const {call, testRoot, page, row} = fixture(t);
  row.last_error = 'private legacy details';
  assert.doesNotMatch(JSON.stringify(await call()), /private/);
  page.error = new Error('private TLS details');
  const failure = await testRoot();
  assert.equal(failure.https_ok, false);
  assert.match(failure.https_error, /certificate/);
  assert.doesNotMatch(JSON.stringify(failure), /private/);
  process.env.NETLIFY_AUTH_TOKEN = 'test';
  process.env.NETLIFY_SITE_ID = 'test';
  const result = await call({action:'verify'});
  assert.equal(result.status, 'verified');
  assert.match(result.last_error, /alias/);
  assert.doesNotMatch(JSON.stringify(result), /private/);
  globalThis.fetch.mock.mockImplementation(async () => new Response('private database details', {status:500}));
  assert.doesNotMatch(JSON.stringify(await call()), /private/);
});

test('one timeout covers a successful page and a stalled domain lookup', async t => {
  const {testRoot} = fixture(t);
  const timeout = new AbortController();
  const timer = t.mock.method(AbortSignal, 'timeout', () => timeout.signal);
  https.get.mock.mockImplementation((options, respond) => {
    if (options.path === '/') {
      const page = Readable.from([Buffer.from(marker)]);
      respond(Object.assign(page, {statusCode:200, headers:{'content-type':'text/html'}}));
    } else {
      const mapping = new Readable({read() {}});
      respond(Object.assign(mapping, {statusCode:200, headers:{'content-type':'application/json'}}));
      options.signal.addEventListener('abort', () => mapping.destroy(new Error('interrupted reading')));
      setImmediate(() => timeout.abort());
    }
    return new EventEmitter();
  });
  const result = await testRoot();
  assert.equal(timer.mock.callCount(), 1);
  assert.equal(result.https_ok, false);
  assert.match(result.https_error, /timed out/);
});

test('timeout during the response body cannot certify a slow page', async t => {
  const {testRoot} = fixture(t);
  const timeout = new AbortController();
  const timer = t.mock.method(AbortSignal, 'timeout', () => timeout.signal);
  https.get.mock.mockImplementation((options, respond) => {
    const response = new Readable({read() {}});
    respond(Object.assign(response, {statusCode:200, headers:{'content-type':'text/html'}}));
    options.signal.addEventListener('abort', () => response.destroy(new Error('interrupted reading')));
    setImmediate(() => timeout.abort());
    return new EventEmitter();
  });
  const result = await testRoot();
  assert.equal(timer.mock.calls[0].arguments[0], 8000);
  assert.equal(result.http_status, 200);
  assert.equal(result.https_ok, false);
  assert.match(result.https_error, /timed out/);
});

test('ownership, tenant, user permissions and license are required before any HTTPS call', async t => {
  const {call, testRoot, row, user, license, probes, records, writes} = fixture(t);
  assert.equal((await call({action:'diagnose'}, {auth:''})).statusCode, 401);
  assert.equal((await call({action:'diagnose'}, {id:'another'})).statusCode, 404);
  user.role = 'staff';
  assert.equal((await testRoot()).statusCode, 403);
  user.role = 'owner';
  license.status = 'expired';
  assert.equal((await testRoot()).statusCode, 402);
  license.status = 'active';
  row.status = 'failed';
  assert.equal((await testRoot()).statusCode, 400);
  row.status = 'verified';
  row.dns_verified_at = null;
  assert.equal((await testRoot()).statusCode, 400);
  records.txt = [['wrong']];
  assert.equal((await call({action:'verify'})).statusCode, 400);
  row.tenant_id = 'another';
  const conflict = await call({hostname}, {method:'POST'});
  assert.equal(conflict.statusCode, 409);
  assert.equal(conflict.domain, undefined);
  assert.equal(probes.length, 0);
  assert.equal(writes.length, 0);
});

test('invalid stored and submitted hosts, and non-public DNS answers, cannot trigger network probes', async t => {
  const {call, testRoot, row, records, probes} = fixture(t);
  for (const value of ['localhost', '127.0.0.1', '127.0x1', 'bad.com@other.example', 'a.example?query', 'a.example:443', 'a.example/path']) {
    row.hostname = value;
    assert.equal((await testRoot()).statusCode, 400);
    assert.equal((await call({hostname:value}, {method:'POST'})).statusCode, 400);
  }
  row.hostname = hostname;
  records.a = ['127.0.0.1','169.254.169.254','192.168.1.1','10.0.0.1'];
  records.aaaa = ['::1','fd00::1','fe80::abcd','::ffff:127.0.0.1'];
  assert.equal((await testRoot()).dns_ok, false);
  records.a.push('93.184.216.34');
  assert.equal((await testRoot()).dns_ok, false);
  records.a = [];
  records.aaaa = [];
  assert.equal((await testRoot()).https_ok, false);
  assert.equal(probes.length, 0);
  records.aaaa = ['2606:4700:4700::1111'];
  assert.equal((await testRoot()).https_ok, true);
  assert.equal(probes[0].hostname, records.aaaa[0]);
});

test('the setup page offers only the bare HTTPS link after a successful check and selects it if copying is blocked', async t => {
  const {call, page} = fixture(t);
  const elements = {};
  const byId = id => elements[id] ??= {
    focus() {}, select() { this.selected = true; }, querySelectorAll() { return []; },
    addEventListener(type, handler) { this[type] = handler; }
  };
  let copied;
  const navigator = {clipboard:{writeText(text) { copied = text; }}};
  const html = readFileSync(new URL('../custom-domains.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const context = {site:{name:'portal-test'}};
  const api = (path, options) => call(options.body ? JSON.parse(options.body) : undefined, {context});
  runInNewContext(script, {
    document:{getElementById:byId}, window:{WLP:{api, esc:String}}, navigator,
    AbortController, setTimeout, clearTimeout
  });
  await settle();
  const list = elements.domains;
  const click = action => list.click({target:{closest:() => ({dataset:{action}, closest:() => ({dataset:{id:'saved'}})})}});
  assert.match(list.innerHTML, /Test connection/);
  assert.doesNotMatch(list.innerHTML, /Copy link|Open sign-in page/);
  assert.match(list.innerHTML, /enter <b>planner<\/b> if your provider adds <b>\.example\.com<\/b>/);
  byId('target-saved').value = list.innerHTML.match(/id="target-saved" readonly value="([^"]+)"/)[1];
  await click('copyTarget');
  assert.equal(copied, 'portal-test.netlify.app');
  await click('diagnose');
  assert.match(list.innerHTML, /Copy link/);
  assert.ok(list.innerHTML.includes(`href="https://${hostname}"`));
  const input = byId('link-saved');
  input.value = list.innerHTML.match(/id="link-saved" readonly value="([^"]+)"/)[1];
  await click('copy');
  assert.equal(copied, 'https://' + hostname);
  delete navigator.clipboard;
  await click('copy');
  assert.ok(input.selected);
  assert.match(byId('copyLink-saved').textContent, /Copy the selected text/);
  page.statusCode = 404;
  delete context.site;
  await click('diagnose');
  assert.match(list.innerHTML, /Netlify alias/);
  assert.doesNotMatch(list.innerHTML, /Copy link|Open sign-in page|Copy target/);
});
