import {categories, categoryFor, getTemplate, templatesFor} from './invitation-catalog.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, ch=>({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[ch]);
const dateFormat = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
function dateLabel(date) {
  const match = /^(\d{4}-\d\d-\d\d)(?:T|$)/.exec(date);
  if (!match) return date || '';
  const day = new Date(match[1]+'T12:00:00Z');
  return Number.isNaN(day.getTime()) ? date : dateFormat.format(day);
}
function timeLabel(time) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)(?::00)?$/.exec(time);
  if (!match) return time;
  return (+match[1]%12 || 12)+':'+match[2]+(+match[1]<12?' AM':' PM');
}
// Fixed-aspect top and bottom artwork, with extendible side borders. Each
// instance owns its own SVG fragment so previews and thumbnails can coexist.
let sheetNumber=0;
function illustration(artwork,composition) {
  const id='cs-art-'+(++sheetNumber);
  const top=composition==='canopy'?235:composition==='crest'?180:160;
  const bottom=composition==='footer'?525:610;
  const slice=(index,start,end)=>`<span aria-hidden="true" class="cs-art-slice" style="grid-area:${index}/1;padding-top:${(end-start)/6}%">
    <svg class="cs-invite-art" viewBox="0 ${start} 600 ${end-start}" preserveAspectRatio="none" focusable="false">
      ${index===1?`<g id="${id}">${artwork}</g>`:`<use href="#${id}"/>`}
    </svg>
  </span>`;
  return slice(1,0,top)+slice(2,top,bottom)+slice(3,bottom,760);
}

export function invitationHTML(id, fields, mode='guest') {
  const design = getTemplate(id);
  if (!design) return '';
  const {composition,font,artwork,paper,ink,accent,detail,heading} = design;
  const mini = mode==='mini';
  // A long letter gets a separate panel so it cannot stretch the illustrations.
  const message=String(fields.message || '');
  const letter=!mini && (message.length>160 || message.split('\n').length>4);
  const titleTag = mode==='guest' ? 'h1' : 'span';
  const container = mode==='guest' ? 'div' : 'span';
  const date = [dateLabel(fields.date),timeLabel(fields.time)].filter(Boolean).join('  ·  ');
  return `<${container} class="cs-invite cs-set-${composition} cs-type-${font} cs-invite-${mode}" style="--paper:${paper};--ink:${ink};--foil:${accent};--tint:${detail}">
    ${illustration(artwork,composition)}
    <${container} class="cs-invite-copy">
      <span class="cs-invite-heading">${escape(heading)}</span>
      <${titleTag} class="cs-invite-title">${escape(fields.title || 'Our celebration')}</${titleTag}>
      ${!mini && !letter && message ? `<span class="cs-invite-message">${escape(fields.message)}</span>` : ''}
      ${date ? `<span class="cs-invite-date">${escape(date)}</span>` : ''}
      ${mini ? '' : `<span class="cs-invite-venue">${escape(fields.venue || 'Location TBD')}</span>
        ${fields.deadline ? `<span class="cs-invite-by">RSVP by ${escape(dateLabel(fields.deadline))}</span>` : ''}
        ${fields.host ? `<span class="cs-invite-host">${escape(fields.host)}</span>` : ''}`}
    </${container}>
  </${container}>${letter ? `<span class="cs-invite-letter" style="--paper:${paper};--ink:${ink}">${escape(message)}</span>` : ''}`;
}

function showGallery(host, current, choose) {
  const fields = host.invitationSettings;
  let selected = current;
  const dialog = document.createElement('dialog');
  dialog.className = 'cs-designs';
  dialog.setAttribute('aria-label','Invitation designs');
  dialog.innerHTML = `<div class="cs-designs-bar">
    <strong>Invitation designs</strong>
    <button type="button" data-cancel-design aria-label="Close without changes">✕</button>
  </div>
  <div class="cs-designs-body">
    <div class="cs-designs-list">
      <label>Collection <select data-collection>${categories.map(c=>`<option value="${c.id}">${escape(c.name)}</option>`).join('')}</select></label>
      <div class="cs-designs-grid"></div>
    </div>
    <div class="cs-designs-proof" tabindex="0" aria-label="Design preview"></div>
  </div>
  <div class="cs-designs-actions">
    <button type="button" data-classic>Classic</button>
    <button type="button" data-zoom>Preview</button>
    <button type="button" data-use-design>Use design</button>
  </div>`;
  const find = selector=>dialog.querySelector(selector);
  const collection = find('[data-collection]');
  const proof = find('.cs-designs-proof');
  const grid = find('.cs-designs-grid');
  const zoom = find('[data-zoom]');
  collection.value = getTemplate(current)?.category || categoryFor(fields.eventType);
  function preview(id) {
    selected = id;
    for (const item of grid.children) item.setAttribute('aria-pressed',String(item.dataset.designId===id));
    const design = getTemplate(id);
    find('[data-classic]').setAttribute('aria-pressed',String(!design));
    proof.innerHTML = design ? invitationHTML(id,fields,'proof') :
      `<div class="cs-designs-original"><strong>Classic invitation</strong><p>Use the original RSVP page with your existing settings.</p></div>`;
    proof.insertAdjacentHTML('beforeend',`<span class="cs-designs-name" role="status">${design ? escape(design.label+' · '+design.name) : 'Classic'}</span>`);
    proof.scrollTop = 0;
    find('[data-use-design]').textContent = design ? 'Use design' : 'Use classic';
  }
  function browse() {
    const designs = templatesFor(collection.value);
    grid.innerHTML = designs.map(d=>`<button type="button" aria-label="${escape(d.name)}" data-design-id="${d.id}">
      ${invitationHTML(d.id,fields,'mini')}<span class="cs-designs-name">${escape(d.name)}</span>
    </button>`).join('');
    grid.scrollTop = 0;
    preview(getTemplate(selected)?.category===collection.value ? selected : designs[0].id);
  }
  grid.onclick = e=>{
    const button = e.target.closest('[data-design-id]');
    if (button) preview(button.dataset.designId);
  };
  collection.onchange = browse;
  zoom.onclick = ()=>{
    const expanded = dialog.classList.toggle('cs-designs-expanded');
    zoom.textContent = expanded ? 'Browse' : 'Preview';
    if (expanded) proof.focus();
  };
  find('[data-classic]').onclick = ()=>preview('');
  find('[data-cancel-design]').onclick = ()=>dialog.close();
  find('[data-use-design]').onclick = ()=>{
    dialog.close();
    if (host.isConnected && host.invitationSettings===fields) choose(selected);
  };
  dialog.onclose = ()=>dialog.remove();
  browse();
  document.body.append(dialog);
  dialog.showModal();
  grid.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
}

function update(host, reset) {
  if (!host.matches('[data-invitation-picker]') || !host.invitationSettings) return;
  if (!host.querySelector('[data-choose-design]')) {
    host.innerHTML = `<input type="hidden" name="invitation_template">
      <div class="cs-designs-current">
        <div><strong>Invitation design</strong><span data-design-name></span></div>
        <button type="button" data-choose-design>Choose design</button>
      </div>
      <small data-design-note role="status"></small>
      <div data-current-proof></div>`;
    reset = true;
  }
  const field = host.querySelector('[name=invitation_template]');
  if (reset) field.dataset.saved = field.value = getTemplate(host.invitationSettings.id)?.id || '';
  const design = getTemplate(field.value);
  host.querySelector('[data-design-name]').textContent = design ? design.label+' · '+design.name : 'Classic';
  host.querySelector('[data-design-note]').textContent = field.dataset.saved===field.value
    ? '' : 'Save your invitation settings to show this design to guests.';
  host.querySelector('[data-current-proof]').innerHTML = invitationHTML(field.value,host.invitationSettings,'proof');
  host.querySelector('[data-choose-design]').onclick = ()=>showGallery(host,field.value,id=>{
    field.value = id;
    update(host,false);
    for (const type of ['input','change']) field.dispatchEvent(new Event(type,{bubbles:true}));
  });
}
if (typeof document !== 'undefined') {
  document.addEventListener('cs:invite-settings',e=>update(e.target,true));
  document.addEventListener('cs:invite-preview',e=>update(e.target,false));
  document.querySelectorAll('[data-invitation-picker]').forEach(host=>update(host,true));
}
