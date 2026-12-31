import {createHash, randomBytes} from 'node:crypto';
import {supabase} from './_shared.mjs';
import {brandedEmail, platformEmailConfigured, sendPlatformEmail, emailDelivery} from './_platform_mailer.mjs';

export const resetHash = token => createHash('sha256').update(token).digest('hex');
const lifetime = 24*60*60*1000;
const enc = encodeURIComponent;
export const mailUnavailable = 'We couldn’t send a reset email. Please try again later or contact support for a private reset link.';
const cleanOrigin = () => {
  // Never construct an account recovery URL from a caller's Host header.
  const url = new URL((process.env.SITE_URL || 'https://planner.sageandcelebration.com').trim().replace(/^['"]|['"]$/g,''));
  if (url.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(url.hostname)) throw new Error('Invalid site URL');
  return url.origin;
};

async function record(user, result, source, messageId) {
  const metadata = {result, source, message_id:messageId};
  await supabase('platform_admin_actions', {method:'POST', prefer:'return=minimal', body:{
    tenant_id:user.tenant_id ?? null, target_type:'user', target_id:user.id,
    action_type:'password_reset_' + (result === 'manual' ? 'link' : 'email'),
    summary:result === 'manual' ? 'Generated a private password reset link' :
      result === 'accepted' ? 'Reset email accepted by provider' : 'Reset email could not be confirmed',
    metadata
  }}).catch(() => console.warn('Password reset audit unavailable'));
}

export async function issueReset({user, type, context={}, ip='', manual=false, source='self'}) {
  if (!user?.email || user.status !== 'active') throw new Error('Inactive account');
  const audit = (result,id) => type === 'tenant' ? record(user,result,source,id) : Promise.resolve();
  if (!manual && !platformEmailConfigured()) {
    await audit('configuration');
    return {ok:false, error:mailUnavailable};
  }
  const raw = randomBytes(32).toString('hex');
  const token_hash = resetHash(raw);
  // Keep the bearer secret out of server access logs. Old query links still work.
  const link = cleanOrigin() + '/reset-password.html#' + new URLSearchParams({token:raw,type});
  await supabase('password_reset_tokens', {method:'POST', prefer:'return=minimal', body:{
    account_type:type, user_id:user.id, tenant_id:user.tenant_id ?? null, email:user.email,
    token_hash, context, expires_at:new Date(Date.now()+lifetime).toISOString(), request_ip:ip.slice(0,100)
  }});
  if (manual) {
    await audit('manual');
    return {ok:true, action_link:link};
  }
  const html = brandedEmail({
    heading:'Reset your password',
    body:'<p>Use the button below to choose your new Celebration Suite password. This link works once and expires in 24 hours.</p><p>If you didn’t request a reset, you can ignore this email.</p>',
    buttonLabel:'Choose a new password', buttonUrl:link, footer:'Celebration Suite security'
  });
  let message;
  try {
    message = await sendPlatformEmail({to:user.email,subject:'Reset your Celebration Suite password',html,
      text:'Choose a new password for Celebration Suite:\n' + link + '\n\nThis link works once and expires in 24 hours. If you didn’t request it, ignore this email.'});
    if (!message?.id) throw new Error('No receipt');
  } catch (err) {
    // A rejected message must not leave a usable, untracked reset link.
    await supabase('password_reset_tokens?token_hash=eq.'+token_hash+'&used_at=is.null',
      {method:'PATCH',body:{used_at:new Date().toISOString()},prefer:'return=minimal'})
      .catch(()=>console.error('Failed to retire an unsent password reset'));
    const result = err.mailReason || 'unconfirmed';
    await audit(result);
    console.warn('Reset mail failure',result);
    return {ok:false, error:mailUnavailable, result};
  }
  await audit('accepted',message.id);
  return {ok:true, result:'accepted'};
}

export async function lastResetEmail(user) {
  const [row] = await supabase('platform_admin_actions?target_type=eq.user&target_id=eq.'+enc(user.id)+
    '&tenant_id=eq.'+enc(user.tenant_id)+'&action_type=eq.password_reset_email&select=metadata,created_at&order=created_at.desc&limit=1');
  if (!row) return {result:'unknown'};
  const {result,message_id} = row.metadata || {};
  return {result:message_id ? await emailDelivery(message_id) : result, at:row.created_at};
}
