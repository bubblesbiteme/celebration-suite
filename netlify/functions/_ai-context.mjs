import {supabase} from './_shared.mjs';

const list = value => Array.isArray(value) ? value : [];
const enc = encodeURIComponent;

// Uploaded files, payment, invitation and portal links can grant access. Even
// when a planner includes contacts, the assistant doesn't need those links.
function stripLinks(value) {
  return value.replace(/https?:\/\/[^\s<>"']+/gi,'[link]')
    .replace(/\b(?:sk-[\w-]{12,}|AIza[\w-]{20,}|xai-[\w-]{12,})/g,'[secret]')
    .replace(/\b(?:api[_ -]?key|access[_ -]?token|token|password)\s*[:=]\s*[^\s&]+/gi,'[secret]');
}

export function redactText(value) {
  return stripLinks(String(value ?? ''))
    .replace(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi,'[email]')
    .replace(/(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g,'[phone]')
    .replace(/\+\d(?:[ .()-]*\d){7,14}\b/g,'[phone]');
}

// Never pass a raw database row or nested JSON field to a provider. Apply the
// allowlist again after querying so expanded responses don't change the scope.
function select(row, fields, clean = redactText) {
  const output = {};
  for (const field of fields) {
    const value = row?.[field];
    if (typeof value === 'string') output[field] = clean(value).slice(0,1500);
    else if (typeof value === 'boolean' || Number.isFinite(value)) output[field] = value;
  }
  return output;
}

function visibleItem(item) {
  return item && typeof item === 'object' && item.client_visible !== false &&
    item.is_client_visible !== false && !item.hidden && !item.locked &&
    !item.is_locked && !item.internal_only && (!item.visibility || item.visibility === 'client');
}

// A client only gets the event summary and the titles/dates already visible in
// their portal. Additional caller restrictions cannot reopen a hidden section.
export function clientContext(event, visibleSections = {}) {
  const ws = event.workspace_data || {};
  const access = ws.client_access || ws.portal_permissions || {};
  const current = access.visible_sections || ws.portal_permissions?.visible_sections || {};
  const visible = key => current[key] !== false && visibleSections?.[key] !== false;
  const context = {event:select(event,['title','event_date','venue'])};
  const today = new Date().toISOString().slice(0,10);
  if (!visible('ai') || access.locked || (access.lock_date && access.lock_date <= today)) return context;
  if (visible('checklist')) {
    context.tasks = list(ws.checklist).filter(visibleItem).slice(0,150).map(task => select({
      title:task.title || task.task, due_date:task.due_date || task.dueDate
    },['title','due_date']));
  }
  if (visible('timeline')) {
    context.timeline = list(ws.timeline).filter(visibleItem).slice(0,150).map(item => select({
      title:item.title, date:item.date || item.milestone_date
    },['title','date']));
  }
  return context;
}

function responses(row, clean, hideContacts, financial) {
  const entries = [];
  for (const q of list(row.questions)) {
    if (typeof q?.label !== 'string' || q.internal_only || q.visibility === 'internal') continue;
    const field = [q.label, q.type, q.id].join(' ');
    if (/(password|secret|token|api[_ -]?key|credit card)/i.test(field)) continue;
    if (hideContacts && /(?:contact|e-?mail|phone|address|mobile|telephone)/i.test(field)) continue;
    if (!financial && /(?:budget|cost|payment|fee|invoice|amount|price|financial|currency|deposit)/i.test(field)) continue;
    const answer = row.answers?.[q.id];
    const values = Array.isArray(answer) ? answer.slice(0,20) : [answer];
    const text = values.filter(v => typeof v === 'string' || Number.isFinite(v) || typeof v === 'boolean').join(', ');
    if (text) entries.push(select({question:q.label,answer:text},['question','answer'],clean));
    if (entries.length >= 100) break;
  }
  return entries;
}

export async function contextFor(ctx, eventId, settings = {}) {
  const tenant = `tenant_id=eq.${enc(ctx.tenant.id)}`;
  const scope = `${tenant}&event_id=eq.${enc(eventId)}`;
  const client = settings.allow_client_data === true;
  const financial = settings.allow_financial_data === true;
  const notes = settings.allow_internal_notes === true;
  const hideContacts = settings.redact_contact_details !== false;
  const clean = hideContacts ? redactText : stripLinks;
  const pick = (row, fields) => select(row,fields,clean);
  const eventFields = ['title','event_type','event_date','venue','status'];
  if (client) eventFields.push('client_name',...(!hideContacts ? ['client_email'] : []));
  if (financial) eventFields.push('service_fee','client_decor_budget','contract_total');
  const [event] = await supabase(`tenant_events?${tenant}&id=eq.${enc(eventId)}&select=${eventFields.join(',')},workspace_data&limit=1`);
  if (!event) throw Object.assign(new Error('Event not found.'),{status:404});
  const ws = event.workspace_data || {};
  const context = {
    event:{...pick(event,eventFields), ...pick(ws,['guest_count'])},
    tasks:list(ws.checklist).slice(0,300).map(task => pick(task,[
      'title','task','status','done','due_date','dueDate','priority','category',...(notes ? ['description','notes'] : [])
    ])),
    timeline:list(ws.timeline).slice(0,300).map(item => pick(item,[
      'title','date','milestone_date','time','start_time','end_time','status','category',...(notes ? ['notes'] : [])
    ]))
  };
  if (notes) {
    context.notes = list(ws.notes).slice(0,100).map(note => pick({
      body:typeof note === 'string' ? note : note?.body || note?.text || note?.note
    },['body']));
  }
  if (financial) {
    context.budget = pick(ws.budget,['overall_budget','total','paid',...(notes ? ['notes'] : [])]);
    context.budget.items = list(ws.budget?.items).slice(0,300).map(item => pick(item,[
      'category','description','proposed','approved','committed','amount','actual','paid','status',...(notes ? ['notes'] : [])
    ]));
  }

  // Optional modules may be unavailable in older workspaces. Recover with an
  // empty list, never by retrying an unscoped query.
  async function rows(table, fields, filter = scope, extra = '') {
    const path = `tenant_${table}?${filter}&select=${fields.join(',')}${extra}&limit=200`;
    return list(await supabase(path).catch(() => []));
  }
  async function populate(name, table, fields, extra) {
    const data = await rows(table,fields,scope,extra);
    context[name] = data.map(row => pick(row, fields));
  }
  async function questionnaires() {
    const fields = ['title','status','submitted_at'];
    const data = await rows('questionnaires',client ? [...fields,'questions','answers'] : fields);
    context.questionnaires = data.map(row => {
      const summary = pick(row,fields);
      if (client && ['reviewed','submitted'].includes(row.status)) {
        summary.responses = responses(row,clean,hideContacts,financial);
      }
      return summary;
    });
  }
  async function billing() {
    // Payments do not have an event_id column. Scope by the invoice IDs from
    // this event and tenant, and discard any rows outside that set.
    const fields = ['invoice_number','amount','status','due_date','paid_at'];
    const invoices = await rows('invoices',['id',...fields]);
    context.invoices = invoices.map(row => pick(row,fields));
    const ids = invoices.map(row => row.id).filter(id => typeof id === 'string' && /^[\w-]+$/.test(id));
    context.payments = [];
    const paymentFields = ['amount','paid_at','refunded_amount','refund_status'];
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i,i+50);
      const payments = await rows('payments',['invoice_id',...paymentFields],`${tenant}&invoice_id=in.(${batch.join(',')})`);
      for (const row of payments) {
        if (batch.includes(row.invoice_id)) context.payments.push(pick(row,paymentFields));
      }
    }
  }
  const withNotes = notes ? ['notes'] : [];
  await Promise.all([
    questionnaires(),
    populate('vendors','vendors',['business_name','category','status','contract_status',...withNotes,
      ...(financial ? ['quoted_amount','contracted_amount','paid_amount'] : [])]),
    populate('documents','documents',['title','category','visibility','status','expiration_date',...withNotes]),
    populate('staff','event_assignments',['assignment_role','call_time','shift_end','is_lead',...withNotes]),
    populate('approvals','approvals',['title','status','decided_at',...(client ? ['client_note'] : [])]),
    populate('inventory_reservations','inventory_reservations',['quantity','packed_quantity','loaded_quantity','reservation_status','expected_return_at']),
    notes && populate('incidents','event_incidents',['severity','title','description','resolution','status']),
    client && populate('messages','messages',['direction','channel','body','created_at'],'&order=created_at.desc'),
    financial && billing(),
    financial && populate('expenses','event_expenses',['category','description','estimated_amount','actual_amount','paid_amount','status','due_date',...withNotes]),
    financial && populate('change_orders','change_orders',['title','amount_delta','status','decided_at',...(client ? ['client_note'] : [])])
  ]);
  return context;
}

