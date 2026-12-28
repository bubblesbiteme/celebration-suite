import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {brandedEmail, platformEmailConfigured, sendPlatformEmail} from '../netlify/functions/_platform_mailer.mjs';

const company = 'Sage & Celebration Ltd.';
const escaped = 'Sage &amp; Celebration Ltd.';

test('platform messages show the product name and credit its operator once', () => {
  for (const footer of [undefined, 'Celebration Suite security']) {
    const html = brandedEmail({heading:'Welcome', body:'<p>Hello</p>', footer});
    assert.ok(html.includes('>Celebration Suite</div>'));
    assert.ok(html.includes((footer || 'Celebration Suite') + ' · by ' + escaped));
    assert.equal(html.split(escaped).length, 2);
    assert.ok(!html.includes('Ltd..'));
  }
});

test('plain text mail and its HTML fallback retain the configured sender and support address', async t => {
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = {SUPPORT_EMAIL:'support@example.com', PLATFORM_FROM_EMAIL:'accounts@example.com'};
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (_,options) => {
    calls.push(JSON.parse(options.body));
    return Response.json({id:'example'});
  });
  const message = {to:'owner@example.com',subject:'Account',text:'Update <details>'};
  assert.equal(platformEmailConfigured(),false);
  await assert.rejects(sendPlatformEmail(message), /not configured/);
  assert.equal(calls.length,0);
  process.env.RESEND_API_KEY = 'test-only';
  for (const name of ['Celebration Suite','Support team']) {
    await sendPlatformEmail(message);
    const payload = calls.at(-1);
    assert.equal(payload.from, name + ' <accounts@example.com>');
    assert.equal(payload.reply_to, 'support@example.com');
    assert.equal(payload.text, message.text + '\n\nCelebration Suite · by ' + company);
    assert.ok(payload.html.includes('Update &lt;details&gt;<br><br>Celebration Suite · by ' + escaped));
    process.env.PLATFORM_FROM_NAME = 'Support team';
  }
});

test('printed event packets use the planner’s name and escape it as text', () => {
  const source = readFileSync(new URL('../event-workspace.html',import.meta.url),'utf8');
  const fn = source.slice(source.indexOf('function eventBookHtml'), source.indexOf('function openEventBook'));
  const escape = source.match(/esc=s=>String\(s\?\?''\)\.replace\(.*?(?=,money=)/)?.[0];
  assert.ok(escape);
  for (const [business_name, label] of [['Orchid & <Rose>', 'Orchid &amp; &lt;Rose&gt;'],['','Event planning']]) {
    const html = runInNewContext('const ' + escape + ';\n' + fn + '\neventBookHtml("client",{})',{
      data:{tenant:{business_name}}, packetGuestStats:()=>({}), packetVendorRows:()=>[],
      totals:()=>({}), dateOf:()=>'', fmt:()=>'', eventLocation:()=>'', labelize:String, money:String
    });
    assert.ok(html.includes('<div class="brand">' + label + '</div>'));
    assert.doesNotMatch(html,/Sage &(?:amp;)? Celebration/i);
  }
});
