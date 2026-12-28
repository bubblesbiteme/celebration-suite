import {json, supabase} from './_shared.mjs';
import {tenantContext} from './_tenant.mjs';
import {decrypt, encrypt} from './_crypto.mjs';

const colors = ['primary', 'secondary', 'accent', 'heading_text', 'body_text', 'button_text'];
const emailFields = ['from_email', 'email_api_key', 'smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass'];
const phonePattern = /^\+[1-9]\d{6,14}$/;
const stripePattern = /^sk_(test|live)_[A-Za-z0-9_-]+$/;
const hostPattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

function invalid(field, message) {
  throw Object.assign(new Error(message), {status:400, field});
}

function value(data, field, limit = 180) {
  const input = data[field] ?? '';
  if (field === 'smtp_port' && typeof input === 'number') return String(input);
  const label = field.replaceAll('_', ' ');
  if (typeof input !== 'string' || /[\x00-\x1f\x7f]/.test(input)) invalid(field, `Enter the ${label} on one line.`);
  if (input.length > limit) invalid(field, `Use at most ${limit} characters for the ${label}.`);
  // Passwords can include leading or trailing spaces.
  return field === 'smtp_pass' && input.trim() ? input : input.trim();
}

function validEmail(address) {
  if (typeof address !== 'string') return false;
  const [local, domain, ...extra] = address.split('@');
  return !extra.length && local && !/^[.]|[.]$|[.]{2}|[\s<>",;:]/.test(local) && hostPattern.test(domain);
}

function phoneNumber(number) {
  return typeof number === 'string' ? number.replace(/[ ()-]/g, '') : '';
}

function validLogo(url) {
  if (/[\s"<>\\]/.test(url)) return false;
  if (/^\/(?!\/)/.test(url)) return true;
  if (!/^https:\/\//i.test(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch { return false; }
}

function tenantPatch(data, tenant) {
  const patch = {};
  if (Object.hasOwn(data, 'business_name')) {
    patch.business_name = value(data, 'business_name');
    if (!patch.business_name) invalid('business_name', 'Enter your business name.');
  }
  if (Object.hasOwn(data, 'from_name')) patch.from_name = value(data, 'from_name') || null;
  if (Object.hasOwn(data, 'reply_to_email')) {
    const address = value(data, 'reply_to_email');
    if (address && !validEmail(address)) invalid('reply_to_email', 'Enter a reply-to address such as hello@example.com or leave it blank.');
    patch.reply_to_email = address || null;
  }
  const branding = {...tenant.branding};
  for (const field of colors) {
    if (!Object.hasOwn(data, field)) continue;
    const color = value(data, field);
    if (!/^#[0-9a-f]{6}$/i.test(color)) invalid(field, `Choose a ${field.replaceAll('_', ' ')} color or enter six hex digits after #, like #A9B89A.`);
    branding[field] = color;
    patch.branding = branding;
  }
  if (Object.hasOwn(data, 'logo_url')) {
    const logo = value(data, 'logo_url', 1000);
    if (logo && !validLogo(logo)) invalid('logo_url', 'Upload your logo again or remove it to use the default logo.');
    branding.logo_url = logo || null;
    // Older tenants can also have a fallback logo in branding.logo.
    if (!logo) delete branding.logo;
    patch.branding = branding;
  }
  return patch;
}

function readConfig(row) {
  try {
    const config = JSON.parse(decrypt(row.config_encrypted));
    if (config && typeof config === 'object' && !Array.isArray(config)) return config;
  } catch { /* Keep the status visible even if one integration is unreadable. */ }
  return null;
}

function integrationSummary(row, details) {
  const {kind, provider, status} = row;
  const summary = {kind, provider, status};
  if (!details || !['email','sms','stripe'].includes(kind)) return summary;
  const config = readConfig(row);
  if (!config) return summary;
  // Explicit allowlist. Never copy credentials or encrypted data into responses.
  if (kind === 'email') {
    if (validEmail(config.from_email)) summary.from_email = config.from_email;
    if (provider === 'smtp') {
      if (typeof config.smtp_host === 'string' && hostPattern.test(config.smtp_host)) summary.smtp_host = config.smtp_host;
      if (/^\d{1,5}$/.test(config.smtp_port)) summary.smtp_port = String(config.smtp_port);
    }
  }
  if (kind === 'sms') {
    const number = phoneNumber(config.from_number);
    if (phonePattern.test(number)) summary.sms_from_number = number;
  }
  if (kind === 'stripe') {
    const mode = stripePattern.exec(config.secret_key)?.[1];
    if (mode) summary.stripe_mode = mode;
  }
  return summary;
}

async function existingConfig(tenantId, kind, provider) {
  const rows = await supabase(`tenant_integrations?tenant_id=eq.${encodeURIComponent(tenantId)}&kind=eq.${kind}&select=provider,config_encrypted&limit=1`);
  const row = rows?.[0];
  // A provider switch must never reuse secrets from the previous provider.
  return row?.provider === provider ? readConfig(row) : {};
}

function emailConfig(data, provider, previous) {
  const from_email = value(data, 'from_email') || previous?.from_email;
  if (!from_email || !validEmail(from_email)) invalid('from_email', 'Enter the From email address approved by your email provider.');
  if (provider === 'resend') {
    const api_key = value(data, 'email_api_key', 4096) || previous?.api_key;
    if (!api_key || /\s/.test(api_key)) invalid('email_api_key', 'Paste your Resend API key without spaces.');
    return {from_email, api_key};
  }

  const password = value(data, 'smtp_pass', 4096);
  if (!previous && !password) {
    invalid('smtp_pass', 'We could not read your saved SMTP login. Re-enter your credentials or contact support.');
  }
  previous ??= {};
  const savedHost = typeof previous.smtp_host === 'string' ? previous.smtp_host.toLowerCase() : '';
  const smtp_host = value(data, 'smtp_host', 253).toLowerCase() || savedHost;
  if (!hostPattern.test(smtp_host)) invalid('smtp_host', 'Enter a server name such as smtp.example.com, without a web address or port.');
  const smtp_port = value(data, 'smtp_port') || String(previous.smtp_port || 587);
  if (!/^\d{1,5}$/.test(smtp_port) || Number(smtp_port) < 1 || Number(smtp_port) > 65535) {
    invalid('smtp_port', 'Enter the SMTP port from your provider, usually 587 or 465.');
  }
  const smtp_user = value(data, 'smtp_user', 320) || (smtp_host === savedHost && previous.smtp_user) || '';
  const changedLogin = smtp_host !== savedHost ||
    Number(smtp_port) !== Number(previous.smtp_port || 587) || smtp_user !== previous.smtp_user;
  // Never forward a saved password to a new server or a different login.
  if (previous.smtp_pass && changedLogin && !password) invalid('smtp_pass', 'Re-enter your SMTP password after changing the server, port or username.');
  const smtp_pass = password || previous.smtp_pass || '';
  if (smtp_user && !smtp_pass) invalid('smtp_pass', 'Enter the password or app password for your SMTP username.');
  if (smtp_pass && !smtp_user) invalid('smtp_user', 'Enter the username that goes with your SMTP password.');
  return {from_email, smtp_host, smtp_port, smtp_user, smtp_pass};
}

async function integrationChanges(data, tenantId) {
  const rows = [];
  function add(kind, provider, config) {
    rows.push({
      tenant_id:tenantId, kind, provider, config_encrypted:encrypt(JSON.stringify(config)),
      status:'configured', updated_at:new Date().toISOString(),
      needs_reconnect:false, last_error:null, last_checked_at:null, last_success_at:null
    });
  }

  const provider = value(data, 'email_provider');
  if (provider) {
    if (!['resend','smtp'].includes(provider)) invalid('email_provider', 'Choose Resend or SMTP as your email provider.');
    const previous = await existingConfig(tenantId, 'email', provider);
    add('email', provider, emailConfig(data, provider, previous));
  } else if (emailFields.some(field => data[field])) {
    invalid('email_provider', 'Choose Resend or SMTP before saving your email settings.');
  }

  const number = value(data, 'sms_from_number');
  const key = value(data, 'sms_api_key', 4096);
  if (key || number) {
    const previous = await existingConfig(tenantId, 'sms', 'telnyx') || {};
    const api_key = key || previous.api_key;
    if (!api_key || /\s/.test(api_key)) invalid('sms_api_key', 'Paste your Telnyx API key without spaces.');
    const from_number = phoneNumber(number || previous.from_number);
    if (!phonePattern.test(from_number)) invalid('sms_from_number', 'Include + and the country code for your Telnyx number, for example +17025550123.');
    add('sms', 'telnyx', {api_key, from_number});
  }

  const secret_key = value(data, 'stripe_secret_key', 4096);
  if (secret_key) {
    if (!stripePattern.test(secret_key)) invalid('stripe_secret_key', 'Use the Stripe secret key beginning with sk_test_ or sk_live_.');
    add('stripe', 'stripe', {secret_key});
  }
  return rows;
}

export default async request => {
  try {
    const {tenant} = await tenantContext(request);
    const id = encodeURIComponent(tenant.id);
    if (request.method === 'GET') {
      const details = new URL(request.url).searchParams.get('details') === '1';
      const fields = details ? 'kind,provider,status,config_encrypted' : 'kind,provider,status';
      const rows = await supabase(`tenant_integrations?tenant_id=eq.${id}&kind=not.like.ai-private-*&select=${fields}`);
      return json({tenant, integrations:(rows || []).filter(row => !row.kind?.startsWith('ai-private-')).map(row => integrationSummary(row, details))});
    }
    if (!['POST', 'PATCH'].includes(request.method)) return json({error:'Method not allowed.'}, 405);
    const data = await request.json().catch(() => null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return json({error:'Reload the settings page and try saving again.'}, 400);

    // Validate the entire submission first, including older combined forms.
    const patch = tenantPatch(data, tenant);
    const changes = await integrationChanges(data, tenant.id);
    if (!changes.length && !Object.keys(patch).length) {
      if ('stripe_secret_key' in data) invalid('stripe_secret_key', 'Enter a Stripe secret key to save it.');
      if ('sms_api_key' in data || 'sms_from_number' in data) invalid('sms_api_key', 'Enter your Telnyx API key or sending number.');
      if ('email_provider' in data) invalid('email_provider', 'Choose Resend or SMTP.');
      return json({error:'Choose a setting to change before saving.'}, 400);
    }
    if (changes.length) {
      await supabase('tenant_integrations?on_conflict=tenant_id,kind', {
        method:'POST', body:changes, prefer:'resolution=merge-duplicates,return=minimal'
      });
    }
    if (Object.keys(patch).length) {
      patch.updated_at = new Date().toISOString();
      await supabase(`tenants?id=eq.${id}`, {method:'PATCH', body:patch, prefer:'return=minimal'});
    }
    return json({ok:true});
  } catch (error) {
    if (error.status) return json({error:error.message, field:error.field}, error.status);
    // Provider, database and encryption diagnostics can contain sensitive data.
    return json({error:'Could not access your settings. Refresh and try again. If the problem continues, contact support.'}, 500);
  }
};
