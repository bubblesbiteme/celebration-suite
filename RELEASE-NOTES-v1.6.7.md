# Celebration Suite 1.6.7 — Single Event personal planning

- Active Single Event licenses open their assigned event directly. An unassigned legacy license can open a unique matching event; multiple matches are explicitly selected instead of guessed.
- New Single Event users see only event name, type, date and venue, with an existing licensed date prefilled. Event creation uses the existing authenticated events endpoint.
- The personal event workspace keeps checklist, timeline, guest management, RSVP/ticketing, guest photos, vendors, inspiration, floor plan, inventory, documents, agreements/approvals, reminders, messages, event book and AI. It removes staff management and client change orders from navigation, and uses a personal expense/budget view.
- Professional accounts retain their business dashboard and previous experience preference. Client portal routes are unchanged. The license, permissions and event ownership checks remain server-side.
- The service worker cache is now v167. No migration or data deletion is required.
- Verification: `node --test tests/single-event-routing.test.mjs`; browser regression: `npx playwright test tests/e2e/single-event.spec.mjs` against the existing E2E base URL. Browser assertions require installed Chromium.
