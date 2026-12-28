# Celebration Suite 1.9.0

## Branding & white label

Open **Settings** from the dashboard. Save a business name with the current look or add a logo and choose a starter palette. Customize individual colors if needed. The portal and email samples update as you work. Choose **Check your saved brand** to open or copy the returning-client sign-in link. Keep event invitations private.

The dashboard checklist now links directly to the relevant section. Sender and reply details, email delivery, text messaging and invoice payments each save separately. Setup includes field examples, provider-specific help, readable error messages and instructions to check delivery. A saved connection still needs a test. The custom address guide shows the DNS record, verification status and hosting steps. Confirm the sign-in page in a private browser window before sharing it.

## Compatibility and checks

- Deploy the page, assets and tenant settings function together. No new database migration is required. The service worker cache is now v190.
- Existing combined forms remain supported. The API preserves omitted settings, masks stored credentials and uses a tenant and service pair when updating a connection.
- Local checks used simulated accounts, file uploads, connection responses and DNS. No live credentials, payments, messages or domains were changed.
- Regression checks include `node --test tests/*.test.mjs`, `node tools/audit-branding.mjs`, `node tools/audit-native-branding.mjs` and `node scripts/audit-v125-custom-domain.mjs`.
