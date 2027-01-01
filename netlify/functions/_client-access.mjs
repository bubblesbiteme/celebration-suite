import {supabase} from './_shared.mjs';

const enc = encodeURIComponent;

export async function clientInvitation(token, tenantId, {details = false} = {}) {
  if (!token) return null;
  const scope = tenantId ? '&tenant_id=eq.' + enc(tenantId) : '';
  const fields = details ? 'id,tenant_id,title,client_email,client_name' : 'id,tenant_id';
  const [event] = await supabase('tenant_events?client_portal_token=eq.' + enc(token) +
    scope + '&select=' + fields + '&limit=1');
  if (!event?.id || !event.tenant_id || (tenantId && event.tenant_id !== tenantId)) return null;
  return event;
}

export async function clientHasAccess(tenantId, clientId, eventId) {
  const event = eventId ? '&event_id=eq.' + enc(eventId) : '';
  const [access] = await supabase('tenant_client_event_access?tenant_id=eq.' + enc(tenantId) +
    '&client_user_id=eq.' + enc(clientId) + event + '&select=id&limit=1');
  return !!access;
}

// Legacy imports can create active password accounts before the client has
// chosen credentials. Use the same conditions for the UI and the atomic write.
const placeholder = {
  status:'active', auth_provider:'password', password_hash:null, password_salt:null,
  google_subject:null, totp_enabled:false, last_login_at:null
};

export async function invitedClient(event) {
  const email = String(event.client_email || '').trim().toLowerCase();
  if (!/^[^@*\s]+@[^@*\s]+$/.test(email)) return {canSetup:false};
  const scope = 'tenant_id=eq.' + enc(event.tenant_id);
  const pattern = email.replace(/[_%\\]/g, '\\$&');
  const keys = Object.keys(placeholder);
  const [user] = await supabase('tenant_client_users?' + scope + '&email=ilike.' + enc(pattern) +
    '&select=id,email,' + keys.join(',') + '&limit=1');
  if (!user) return {email, canSetup:true};
  if (!user.id || user.email.toLowerCase() !== email || !keys.every(k => user[k] === placeholder[k])) {
    return {email, exists:true, canSetup:false};
  }
  const guard = keys.map(k => k + '=' + (placeholder[k] === null ? 'is.null' : 'eq.' + placeholder[k])).join('&');
  const claimPath = 'tenant_client_users?' + scope + '&id=eq.' + enc(user.id) +
    '&email=eq.' + enc(user.email) + '&' + guard + '&select=id';
  return {email, exists:true, canSetup:true, claimPath};
}
