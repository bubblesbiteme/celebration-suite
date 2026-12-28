# Celebration Suite 1.10.2

## Guest invitations and photos

- Single Event hosts can open **Invites & RSVPs** and **Guest photo QR** even when the site shortens dashboard URLs or the return link is missing. The **My event** link uses the licensed event.
- **View guest photos** on the event overview opens the album directly. **QR code & print sign** opens the sharing controls.
- Reopening **Photos** checks for new uploads and keeps unsaved gallery settings intact.

No database or storage migration is required. This release leaves existing photos, invitation settings, access checks and moderation rules unchanged. The service worker cache is now `celebration-suite-v1102`.

## Regression checks

The browser tests follow the actual event menu links with shortened URLs, open the template picker, and exercise a guest upload through to viewing the pending image as the host. They use simulated accounts and storage.

