import {json, supabase, clean} from './_shared.mjs';
import {verifyPassword, createClientSession, clientSessionCookie} from './_session.mjs';
import {decrypt} from './_crypto.mjs';
import {verifyTotp} from './_totp.mjs';
import {clientDomainTenant} from './_client-domain.mjs';
import {clientHasAccess, clientInvitation} from './_client-access.mjs';

const enc = encodeURIComponent;

export default async request => {
  try {
    if (request.method !== 'POST') return json({error:'Method not allowed'}, 405);
    const d = await request.json();
    const token = clean(d.token, 100), tenantSlug = clean(d.tenant, 120);
    const email = clean(d.email, 180).toLowerCase();
    const domain = await clientDomainTenant(request, tenantSlug);
    let tenantId = domain?.id, eventId = null;
    if (token) {
      const ev = await clientInvitation(token, tenantId);
      if (!ev) throw new Error('Client portal invitation not found.');
      tenantId = ev.tenant_id;
      eventId = ev.id;
    } else if (!domain) {
      if (!tenantSlug) throw new Error('Client login link is incomplete.');
      const [tenant] = await supabase('tenants?slug=eq.' + enc(tenantSlug) + '&status=eq.active&select=id&limit=1');
      if (!tenant) throw new Error('Client login is unavailable.');
      tenantId = tenant.id;
    }

    const [user] = await supabase('tenant_client_users?tenant_id=eq.' + enc(tenantId) +
      '&email=ilike.' + enc(email) + '&status=eq.active&select=*&limit=1');
    if (!user || user.tenant_id !== tenantId || user.email.toLowerCase() !== email ||
        !verifyPassword(d.password, user.password_salt, user.password_hash)) {
      throw new Error('Invalid email or password.');
    }
    if (user.totp_enabled) {
      if (!d.otp) return json({error:'Authenticator code required.', requires_2fa:true}, 401);
      const secret = decrypt(user.totp_secret_encrypted || '');
      if (!verifyTotp(secret, d.otp)) throw new Error('Authenticator code is invalid.');
    }
    if (!await clientHasAccess(tenantId, user.id, eventId)) {
      throw new Error(eventId ? 'This account does not have access to this event.' :
        'No client events are connected to this account yet.');
    }
    await supabase('tenant_client_users?id=eq.' + enc(user.id) + '&tenant_id=eq.' + enc(tenantId), {
      method:'PATCH', body:{last_login_at:new Date().toISOString()}, prefer:'return=minimal'
    });
    const session = createClientSession({client_user_id:user.id, tenant_id:tenantId, email:user.email});
    return json({ok:true, event_id:eventId}, 200, {'set-cookie':clientSessionCookie(session)});
  } catch (e) {
    return json({error:e.message}, 401);
  }
};
