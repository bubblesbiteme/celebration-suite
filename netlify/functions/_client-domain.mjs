import {supabase} from './_shared.mjs';

import {isSharedHost, normalize} from '../lib/platform-host.mjs';

export const isPlatformHost = hostname => isSharedHost(hostname, process.env.SITE_URL);

export async function findVerifiedDomain(hostname, {branding = true} = {}) {
  const host = normalize(hostname);
  if (!host || host.length > 253) return null;
  const fields = branding ? 'id,slug,business_name,branding,status' : 'id,slug,status';
  const [row] = await supabase('tenant_domains?hostname=eq.' + encodeURIComponent(host) +
    '&status=in.(verified,provisioned)&select=tenant_id,hostname,status,tenants!inner(' + fields + ')&limit=1');
  const tenant = row?.tenants;
  if (!tenant?.id || tenant.status !== 'active' || row.tenant_id !== tenant.id ||
      row.hostname !== host || !['verified', 'provisioned'].includes(row.status)) return null;
  return {tenant, domain:{hostname:row.hostname, status:row.status}};
}

// Only a shared platform host can choose a tenant by slug or invitation alone.
// Never use a browser-supplied host parameter or forwarded header for sign-in.
export async function clientDomainTenant(request, tenantSlug = '', {branding = false} = {}) {
  const host = new URL(request.url).hostname;
  if (isPlatformHost(host)) return null;
  let match;
  try {
    match = await findVerifiedDomain(host, {branding});
  } catch {
    throw Object.assign(new Error('Client login is temporarily unavailable.'), {status:503});
  }
  if (!match || (tenantSlug && tenantSlug !== match.tenant.slug)) {
    throw Object.assign(new Error('Client login is unavailable.'), {status:404});
  }
  return match.tenant;
}
