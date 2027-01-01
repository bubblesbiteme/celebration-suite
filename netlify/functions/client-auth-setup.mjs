import {json, supabase, clean} from './_shared.mjs';
import {hashPassword, createClientSession, clientSessionCookie} from './_session.mjs';
import {clientDomainTenant} from './_client-domain.mjs';
import {clientInvitation, invitedClient} from './_client-access.mjs';

const existing = () => json({error:'Use your existing sign-in or choose Forgot password to recover access.'}, 409);

export default async request => {
  try {
    if (request.method !== 'POST') return json({error:'Method not allowed'}, 405);
    const d = await request.json();
    const token = clean(d.token, 100), password = String(d.password || '');
    if (password.length < 10) throw new Error('Password must be at least 10 characters.');
    const domain = await clientDomainTenant(request, clean(d.tenant, 120));
    const ev = await clientInvitation(token, domain?.id, {details:true});
    if (!ev?.client_email) throw new Error('This client invitation is unavailable.');

    const {email, canSetup, claimPath} = await invitedClient(ev);
    if (!email) throw new Error('This client invitation is unavailable.');
    if (!canSetup) return existing();
    const p = hashPassword(password);
    const credentials = {
      password_hash:p.hash, password_salt:p.salt, last_login_at:new Date().toISOString()
    };
    // A competing sign-in, account change or setup must win over this stale
    // read. Neither a skipped insert nor an unmatched PATCH creates a session.
    const [user] = claimPath
      ? await supabase(claimPath, {method:'PATCH', body:credentials, prefer:'return=representation'})
      : await supabase('tenant_client_users?on_conflict=tenant_id,email&select=id', {
        method:'POST', prefer:'resolution=ignore-duplicates,return=representation',
        body:{tenant_id:ev.tenant_id, email, full_name:clean(d.full_name,160) || ev.client_name || email,
          auth_provider:'password', status:'active', ...credentials}
      });
    if (!user?.id) return existing();
    await supabase('tenant_client_event_access?on_conflict=client_user_id,event_id', {method:'POST',
      body:{tenant_id:ev.tenant_id, client_user_id:user.id, event_id:ev.id},
      prefer:'resolution=ignore-duplicates,return=minimal'});
    const session = createClientSession({client_user_id:user.id, tenant_id:ev.tenant_id, email});
    return json({ok:true}, 200, {'set-cookie':clientSessionCookie(session)});
  } catch (e) {
    return json({error:e.message}, 400);
  }
};
