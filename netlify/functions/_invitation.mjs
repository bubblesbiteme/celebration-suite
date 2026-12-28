import {getTemplate} from '../../assets/invitation-catalog.js';
import {clean, supabase} from './_shared.mjs';

const isTrue = value => [true, 'true', 'on', 1, '1'].includes(value);
const isClosed = value => [false, 'false', 0, '0'].includes(value);
const fields = {
  title:300, event_start_time:300, event_location:300, rsvp_deadline:300, welcome_message:3000,
  dress_code:1000, parking_info:2000, transportation_info:2000, accommodations_info:2500,
  registry_url:1200, schedule_info:4000, faq_info:5000, guest_contact_info:1200
};
const styleFields = {style:300, primary_color:300, secondary_color:300, accent_color:300};
const aliases = {
  title:'event_title', event_start_time:'start_time', event_location:'location',
  style:'theme_style', ask_dietary:'collect_dietary', ask_song:'collect_song_request', rsvp_open:'is_open'
};

function templateId(id) {
  if (typeof id !== 'string' || !id) return '';
  return getTemplate(id)?.id === id ? id : '';
}

// Older forms used different names for the same fields. A closed flag from
// either form must be honored until a host explicitly reopens the invitation.
export function invitationSettings(raw) {
  const settings = {...raw, invitation_template:templateId(raw?.invitation_template)};
  for (const [field, alias] of Object.entries(aliases)) {
    const preferred = settings[field];
    const value = preferred === '' ? settings[alias] || '' : preferred ?? settings[alias];
    if (value != null) settings[field] = settings[alias] = value;
  }
  settings.rsvp_open = settings.is_open = !isClosed(raw?.rsvp_open) && !isClosed(raw?.is_open);
  return settings;
}

export async function saveInvitation(event, patch, {client=false}={}) {
  if (!event) throw Object.assign(new Error('Event not found.'), {status:404});
  const settings = {...event.invitation_settings};
  if (Object.hasOwn(patch, 'invitation_template')) {
    const id = patch.invitation_template;
    if (id !== '' && !templateId(id)) {
      throw Object.assign(new Error('Choose a valid invitation design.'), {status:400});
    }
    settings.invitation_template = id;
  }

  // Only change explicitly submitted fields. A design-only edit must not
  // reset RSVP options, custom colors, or the client's event information.
  const limits = client ? fields : {...fields,...styleFields};
  for (const field of [...Object.keys(limits), 'allow_plus_one', 'collect_meal', 'ask_dietary', 'ask_song', 'rsvp_open']) {
    const alias = aliases[field];
    const key = Object.hasOwn(patch, field) ? field : alias;
    if (!key || !Object.hasOwn(patch, key)) continue;
    let value = limits[field] ? clean(patch[key], limits[field]) : isTrue(patch[key]);
    if (field === 'rsvp_open' && (isClosed(patch.rsvp_open) || isClosed(patch.is_open))) value = false;
    settings[field] = value;
    if (alias) settings[alias] = value;
  }
  if (Array.isArray(patch.meal_options) || typeof patch.meal_options === 'string') {
    const meals = Array.isArray(patch.meal_options) ? patch.meal_options : patch.meal_options.split(/\n|,/);
    settings.meal_options = meals.map(x=>clean(x,160)).filter(Boolean).slice(0,30);
  }
  const rows = await supabase(
    `tenant_events?id=eq.${encodeURIComponent(event.id)}&tenant_id=eq.${encodeURIComponent(event.tenant_id)}&select=invitation_settings`,
    {method:'PATCH', body:{invitation_settings:settings,updated_at:new Date().toISOString()}, prefer:'return=representation'}
  );
  const saved = rows?.[0]?.invitation_settings;
  if (!saved || saved.invitation_template !== settings.invitation_template) {
    throw Object.assign(new Error('Invitation settings could not be saved. Refresh and try again.'), {status:409});
  }
  return saved;
}

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c=>({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);

// sendTenantEmail wraps the inner HTML in the existing tenant's branding.
export function invitationEmail(event, link, {client=false}={}) {
  const s = invitationSettings(event.invitation_settings);
  const design = getTemplate(s.invitation_template);
  const title = s.title || event.title;
  const subject = String(s.title || `You're invited: ${event.title}`).replace(/[\r\n]+/g, ' ');
  const welcome = s.welcome_message || '';
  const date = (event.event_date || 'TBD') + (s.event_start_time ? ' at ' + s.event_start_time : '');
  const venue = s.event_location || event.venue || 'TBD';
  const details = client && !design ? '' : `Date: ${date}\nLocation: ${venue}\n\n`;
  const body = `You're invited to ${design ? title : event.title}.\n\n${welcome}\n\n${details}RSVP: ${link}`;
  if (!design) return {subject,body};

  const {paper,ink,accent,heading} = design;
  const html = `<div style="padding:28px 18px;text-align:center;background:${paper};color:${ink};border:2px solid ${accent}">
    <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase">${escapeHtml(heading)}</p>
    <h1 style="font:normal 32px/1.25 Georgia,serif;color:${ink}">${escapeHtml(title)}</h1>
    ${welcome ? `<p>${escapeHtml(welcome).replaceAll('\n','<br>')}</p>` : ''}
    <p><strong>${escapeHtml(date)}</strong><br>${escapeHtml(venue)}</p>
    ${s.rsvp_deadline ? `<p>RSVP by ${escapeHtml(s.rsvp_deadline)}</p>` : ''}
    <a style="display:inline-block;padding:12px 26px;text-decoration:none;background:${ink};color:${paper}" href="${escapeHtml(link)}">View invitation &amp; RSVP</a>
  </div>`;
  return {subject,body,html};
}
