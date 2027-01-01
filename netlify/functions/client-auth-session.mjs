import {json, supabase, clean} from './_shared.mjs';
import {readClientSession} from './_session.mjs';
import {clientDomainTenant} from './_client-domain.mjs';
import {clientHasAccess, clientInvitation} from './_client-access.mjs';

const unauthorized = () => json({authenticated:false}, 401);
const enc = encodeURIComponent;

export default async request => {
  try {
    const s = readClientSession(request);
    if (!s) return unauthorized();
    const u = new URL(request.url);
    const token = clean(u.searchParams.get('token'), 100);
    const tenantSlug = clean(u.searchParams.get('tenant'), 120);
    const domain = await clientDomainTenant(request, tenantSlug);
    if (domain && domain.id !== s.tenant_id) return unauthorized();

    let event;
    if (token) {
      event = await clientInvitation(token, s.tenant_id);
      if (!event) return unauthorized();
    } else if (!domain && tenantSlug) {
      const [tenant] = await supabase('tenants?id=eq.' + enc(s.tenant_id) +
        '&slug=eq.' + enc(tenantSlug) + '&select=id&limit=1');
      if (!tenant) return unauthorized();
    } else if (!domain) {
      return json({authenticated:true});
    }
    if (!await clientHasAccess(s.tenant_id, s.client_user_id, event?.id)) return unauthorized();
    return json({authenticated:true, event_id:event?.id});
  } catch {
    return unauthorized();
  }
};
