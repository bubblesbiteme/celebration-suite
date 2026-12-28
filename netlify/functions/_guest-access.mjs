import {assertEventAccess as assertAssignment} from './_tenant.mjs';
import {supabase} from './_shared.mjs';

// Guest tools accept both planner and host sessions. Apply the license's
// event boundary in addition to the normal role and assignment checks.
export async function assertEventAccess(ctx, id) {
  await assertAssignment(ctx,id);
  return assertLicensedEvent(ctx,id);
}

export async function assertLicensedEvent(ctx,id) {
  const license=ctx.license;
  if (license?.plan_type!=='single_event') return;
  const denied=()=>Object.assign(new Error('Choose the event covered by your license.'),{status:403});
  if (!id || typeof id!=='string') throw denied();
  if (license.event_id) {
    if (id!==license.event_id) throw denied();
    return;
  }

  // Older single-event licenses may be tied to a date only. Match the
  // same non-canceled candidates shown by the event picker.
  const rows=await supabase(`tenant_events?tenant_id=eq.${encodeURIComponent(ctx.tenant.id)}&id=eq.${encodeURIComponent(id)}&select=id,status,event_date&limit=1`);
  const event=rows?.[0];
  if (event?.id!==id || event.status==='canceled' ||
      (license.event_date && event.event_date!==license.event_date)) throw denied();
}
