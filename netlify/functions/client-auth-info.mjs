import {json, supabase, clean} from './_shared.mjs';
import {clientDomainTenant} from './_client-domain.mjs';
import {clientInvitation, invitedClient} from './_client-access.mjs';

const enc = encodeURIComponent;
const fields = 'id,business_name,branding,status,slug';
function mask(email) {
  const [a,b] = String(email || '').split('@');
  return a && b ? a.slice(0,2) + '*'.repeat(Math.max(2,a.length-2)) + '@' + b : '';
}

export default async request => {
  try {
    const u = new URL(request.url);
    const token = clean(u.searchParams.get('token'), 100);
    const tenantSlug = clean(u.searchParams.get('tenant'), 120);
    const domain = await clientDomainTenant(request, tenantSlug, {branding:true});
    if (token) {
      const ev = await clientInvitation(token, domain?.id, {details:true});
      if (!ev) return json({error:'Client portal invitation not found.'}, 404);
      const tenant = domain || (await supabase('tenants?id=eq.' + enc(ev.tenant_id) + '&select=' + fields + '&limit=1'))[0];
      const client = await invitedClient(ev);
      return json({mode:'event_invite', tenant, account_exists:!!client.exists, can_setup:client.canSetup,
        event:{title:ev.title, client_name:ev.client_name, email_hint:mask(ev.client_email)}});
    }
    if (!domain && !tenantSlug) return json({error:'Client login link is incomplete.'}, 400);
    const tenant = domain || (await supabase('tenants?slug=eq.' + enc(tenantSlug) + '&select=' + fields + '&limit=1'))[0];
    if (!tenant || tenant.status === 'disabled') return json({error:'Client login is unavailable.'}, 404);
    return json({mode:'tenant_login', tenant, event:null, account_exists:true, can_setup:false});
  } catch (e) {
    return json({error:e.message}, e.status || 400);
  }
};
