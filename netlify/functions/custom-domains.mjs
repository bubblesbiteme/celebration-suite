import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import https from 'node:https';
import {BlockList, isIPv4, isIPv6} from 'node:net';
import {json, supabase} from './_shared.mjs';
import {tenantContext, requireActive, requirePermission} from './_tenant.mjs';

const marker = '<meta name="cs-page" content="client-login">';
const maxHeaderBytes = 16384;
const maxMappingBytes = 4096;
const portalVersion = 'portal-v2:';
const issues = {
  alias: 'Ask your administrator to add this address as a domain alias on the portal’s Netlify site and confirm the DNS target.',
  dns: 'No public DNS destination found. Confirm the CNAME target with your administrator, allow time for DNS to update and test again.',
  tls: 'Couldn’t connect securely. Check the DNS target, Netlify alias and HTTPS certificate, then test again.',
  timeout: 'The secure connection timed out. Check the DNS target and Netlify certificate, then test again.',
  redirect: 'This address redirects visitors. Remove domain forwarding and ask your administrator to check the portal’s Netlify alias.',
  page: 'This address didn’t open the client sign-in page. Check the CNAME target and ask your administrator to confirm the portal’s Netlify alias and root page.',
  mapping: 'The sign-in page opened, but we couldn’t confirm your business at this address. Ask your administrator to check the Netlify alias and portal account, then test again.'
};

function validHost(name) {
  return typeof name === 'string' && name.length <= 253 && name.includes('.') &&
    name.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) &&
    !/^(?:\d+|0x[0-9a-f]*)$/.test(name.split('.').pop());
}

// Only a test of both the login page and the tenant mapping enables sharing.
// Keep the stored version out of the public DNS value.
function domainView(row) {
  const checked = row.dns_target?.startsWith(portalVersion);
  const stale = row.https_ok && !checked;
  return {
    ...row,
    dns_target:row.dns_target?.replace(/^portal-v\d+:/, '') ?? null,
    https_ok:stale ? null : row.https_ok,
    last_diagnostic_at:stale ? null : row.last_diagnostic_at,
    last_error:row.last_error && !Object.values(issues).includes(row.last_error) ? issues.alias : row.last_error
  };
}

// Pin the TLS connection to a public DNS answer. Never perform a second lookup
// or follow a redirect supplied by the owner of a verified hostname.
const blocked = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0',8], ['10.0.0.0',8], ['100.64.0.0',10], ['127.0.0.0',8],
  ['169.254.0.0',16], ['172.16.0.0',12], ['192.0.0.0',24], ['192.0.2.0',24],
  ['192.88.99.0',24], ['192.168.0.0',16], ['198.18.0.0',15], ['198.51.100.0',24],
  ['203.0.113.0',24], ['224.0.0.0',3]
]) blocked.addSubnet(network, bits);
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
blocked.addSubnet('2001::', 23, 'ipv6');
blocked.addSubnet('2001:db8::', 32, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');
blocked.addSubnet('3fff::', 20, 'ipv6');

async function checkPortal(hostname, address, tenant) {
  const signal = AbortSignal.timeout(8000);
  const get = (path, accept) => new Promise((resolve, reject) => {
    https.get({
      hostname:address, servername:hostname, path, agent:false, signal,
      headers:{host:hostname, accept, 'user-agent':'CelebrationSuite-Domain-Diagnostic/2.0'}
    }, resolve).on('error', reject);
  });
  let response, mapping;
  try {
    response = await get('/', 'text/html');
    const http_status = response.statusCode;
    if (http_status >= 300 && http_status < 400) return {http_status, https_error:issues.redirect};
    if (http_status !== 200 || !/^text\/html(?:;|$)/i.test(response.headers['content-type'] || '')) {
      return {http_status, https_error:issues.page};
    }
    let head = '';
    for await (const chunk of response) {
      head += chunk.subarray(0, maxHeaderBytes - head.length).toString('latin1');
      if (head.includes(marker) || head.length === maxHeaderBytes) break;
    }
    if (!head.includes(marker)) return {http_status, https_error:issues.page};

    // A matching HTML shell alone cannot tell which business the browser will load.
    const failed = {http_status, https_error:issues.mapping};
    mapping = await get('/.netlify/functions/tenant-domain-resolve?check=1', 'application/json');
    if (mapping.statusCode !== 200 || !/^application\/json(?:;|$)/i.test(mapping.headers['content-type'] || '')) return failed;
    const chunks = [];
    let bytes = 0;
    for await (const chunk of mapping) {
      bytes += chunk.length;
      if (bytes > maxMappingBytes) return failed;
      chunks.push(chunk);
    }
    const match = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!tenant.slug || match?.tenant?.id !== tenant.id || match.tenant.slug !== tenant.slug ||
        match.domain?.hostname !== hostname || !['verified','provisioned'].includes(match.domain.status)) return failed;
    return {http_status, https_error:null};
  } catch {
    return {http_status:response?.statusCode ?? null, https_error:signal.aborted ? issues.timeout : mapping ? issues.mapping : issues.tls};
  } finally {
    response?.destroy();
    mapping?.destroy();
  }
}

async function diagnose(hostname, tenant) {
  const resolver = new dns.Resolver({timeout:1500, tries:2});
  const [cname, a, aaaa] = await Promise.all([
    resolver.resolveCname(hostname).catch(() => []),
    resolver.resolve4(hostname).catch(() => []),
    resolver.resolve6(hostname).catch(() => [])
  ]);
  const publicOnly = a.every(ip => isIPv4(ip) && !blocked.check(ip)) &&
    aaaa.every(ip => isIPv6(ip) && globalV6.check(ip, 'ipv6') && !blocked.check(ip, 'ipv6'));
  const address = publicOnly && (a[0] || aaaa[0]);
  const {http_status, https_error} = address ? await checkPortal(hostname, address, tenant) : {http_status:null, https_error:issues.dns};
  return {dns_ok:!!address, cname, a, aaaa, https_ok:!https_error, http_status, https_error, checked_at:new Date().toISOString()};
}

async function provision(host) {
  const token = process.env.NETLIFY_AUTH_TOKEN, site = process.env.NETLIFY_SITE_ID;
  if (!token || !site) return {skipped:true};
  const headers = {authorization:`Bearer ${token}`, 'content-type':'application/json'};
  const url = `https://api.netlify.com/api/v1/sites/${encodeURIComponent(site)}`;
  const g = await fetch(url, {headers});
  if (!g.ok) throw new Error(issues.alias);
  const cur = await g.json();
  const aliases = [...new Set([...(cur.domain_aliases || []), host])];
  const r = await fetch(url, {method:'PATCH', headers, body:JSON.stringify({domain_aliases:aliases})});
  if (!r.ok) throw new Error(issues.alias);
  return {ok:true};
}

export default async (request, context) => {
  try {
    const ctx = await tenantContext(request);
    requireActive(ctx);
    requirePermission(ctx, 'manage_events');
    const scope = `tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}`;
    if (request.method === 'GET') {
      const domains = await supabase(`tenant_domains?${scope}&select=*&order=created_at.desc`);
      // Use deployment metadata, never a caller-provided Host header or URL.
      const name = context?.site?.name;
      const cname_target = typeof name === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(name)
        ? name.toLowerCase() + '.netlify.app' : null;
      return json({domains:domains.map(domainView), cname_target});
    }
    const d = await request.json().catch(() => ({}));
    const id = new URL(request.url).searchParams.get('id') || d.id || '';
    const path = `tenant_domains?id=eq.${encodeURIComponent(id)}&${scope}`;
    if (request.method === 'POST') {
      const hostname = typeof d.hostname === 'string' ? d.hostname.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '').replace(/\.$/, '') : '';
      if (!validHost(hostname)) return json({error:'Enter a valid domain such as portal.example.com.'}, 400);
      const existing = (await supabase(`tenant_domains?hostname=eq.${encodeURIComponent(hostname)}&select=*&limit=1`))?.[0];
      if (existing) {
        if (existing.tenant_id !== ctx.tenant.id) return json({error:'That domain is already connected to another Celebration Suite account.'}, 409);
        return json({ok:true, existing:true, domain:domainView(existing), dns:{type:'TXT', name:`_celebration-suite.${hostname}`, value:`cs-verification=${existing.verification_token}`}});
      }
      const token = crypto.randomBytes(18).toString('hex');
      const rows = await supabase('tenant_domains', {method:'POST', body:{tenant_id:ctx.tenant.id, hostname, verification_token:token}, prefer:'return=representation'});
      const domain = rows?.[0];
      if (!domain) return json({error:'The domain was not saved. Please try again.'}, 500);
      return json({ok:true, existing:false, domain, dns:{type:'TXT', name:`_celebration-suite.${hostname}`, value:`cs-verification=${token}`}});
    }
    if (request.method === 'PATCH') {
      const row = (await supabase(`${path}&select=*&limit=1`))?.[0];
      if (!row) return json({error:'Domain not found.'}, 404);
      if (!validHost(row.hostname)) return json({error:'Remove this invalid address and add a hostname such as portal.example.com.'}, 400);
      if (d.action === 'verify') {
        const name = `_celebration-suite.${row.hostname}`;
        const txt = await dns.resolveTxt(name).catch(() => []);
        if (!txt.some(parts => parts.join('') === `cs-verification=${row.verification_token}`)) {
          return json({error:`Verification TXT record was not found at ${name}.`}, 400);
        }
        let status = 'verified', last_error = null, provisioned_at = null;
        try {
          const p = await provision(row.hostname);
          if (!p.skipped) {
            status = 'provisioned';
            provisioned_at = new Date().toISOString();
          }
        } catch { last_error = issues.alias; }
        const now = new Date().toISOString();
        const patch = {status, dns_verified_at:now, provisioned_at, last_error, updated_at:now, https_ok:null, last_diagnostic_at:null, dns_target:null};
        await supabase(path, {method:'PATCH', body:patch, prefer:'return=minimal'});
        return json({ok:true, status, provisioned:status === 'provisioned', netlify_automation_configured:!!(process.env.NETLIFY_AUTH_TOKEN && process.env.NETLIFY_SITE_ID), last_error});
      }
      if (d.action==='diagnose') {
        if (!row.dns_verified_at || !['verified','provisioned'].includes(row.status)) {
          return json({error:'Verify domain ownership before testing the connection.'}, 400);
        }
        const diag = await diagnose(row.hostname, ctx.tenant);
        const target = diag.cname[0] || diag.a[0] || diag.aaaa[0] || null;
        const patch = {
          last_diagnostic_at:diag.checked_at, https_ok:diag.https_ok,
          dns_target:diag.https_ok ? portalVersion + target : target,
          last_error:diag.https_error, updated_at:diag.checked_at
        };
        await supabase(path, {method:'PATCH', body:patch, prefer:'return=minimal'});
        return json({ok:true, ...diag});
      }
      return json({error:'Unknown action.'}, 400);
    }
    if (request.method === 'DELETE') {
      await supabase(path, {method:'DELETE', prefer:'return=minimal'});
      return json({ok:true});
    }
    return json({error:'Method not allowed'}, 405);
  } catch (e) {
    if ([401,402,403].includes(e.status)) return json({error:e.message}, e.status);
    return json({error:'Couldn’t update the domain settings. Refresh and try again.'}, 500);
  }
};
