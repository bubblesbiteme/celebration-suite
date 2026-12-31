# Celebration Suite 1.11.2

## Password recovery

Platform Admin now uses Celebration Suite’s own account records for recovery. The old admin action called a separate Supabase Auth endpoint that could return 404 for active users. Planner, platform and client sign-ins now share one recovery flow. Each link works once and expires in 24 hours. Existing unexpired Celebration Suite links still work.

In **Platform Admin → Users**, choose an active user and select **Email reset link**. Use **Check latest email status** to check a new request. Provider acceptance alone does not confirm inbox delivery. If the receiving server accepted the email, ask the user to check spam. A bounce or suppression needs attention in Resend.

If necessary, verify the user's identity, then open **Email didn’t arrive? → Generate private link**. Copy and share it only with that person through a trusted private channel. This action does not send an email. Never paste the link in a support ticket or public chat.

## Deployment

Check the production Netlify function settings. Set `SITE_URL` to the HTTPS application origin, `PLATFORM_FROM_EMAIL` to an address on a verified sender domain, and `RESEND_API_KEY` to a key authorized to send from that domain. Keep the key server-side. Deploy the functions and pages together. Email status only covers new requests for tenant users. A send-only key can send email but may only show provider acceptance. No database migration is required for this patch.

## Layout

Client logos and mobile view controls now fit the shared header. Printed pages omit footer navigation and header actions. The service worker cache is `celebration-suite-v1112`.
