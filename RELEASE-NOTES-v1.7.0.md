# Celebration Suite 1.7.0 — Invitation designs

Hosts can choose from 12 designs in each of 16 collections. The app suggests a collection from the event type. Custom events start in Other celebrations and can use any collection.

1. Open **Guest Manager** or **Invitations & Guests** in your portal.
2. In invitation settings, select **Choose design**. Browse the collection and preview your event details.
3. Select **Use design** and then save the settings. The public RSVP link shows the saved design. To return to the original page choose **Classic**, confirm and save.

Previously shared links continue to work. New invitation emails use a simplified matching palette and heading, with the complete design on the RSVP page. Changing a design does not send invitations or change earlier emails.

The selection uses the event’s existing invitation settings. No database migration is required. The service worker uses cache v170.

## Regression checks

Run `node --test tests/invitation*.test.mjs tests/inspiration*.test.mjs tests/single-event-routing.test.mjs`. Invitation handler tests use a simulated database and no outbound mail. Browser checks should include a narrow phone, a desktop, long titles, an invitation with an individual code, a legacy link, closed RSVPs, switching events, saving, reloading and returning to Classic.
