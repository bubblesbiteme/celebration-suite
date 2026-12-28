# Celebration Suite v1.10.0

## Find the guest tools

- Single Event hosts can open **Invites**, **Guest photo QR** and **AI Assistant** directly below their event name. The same shortcuts appear in the guided DIY workspace and the client portal when permitted.
- **Invites** opens the invitation editor for this event. Select **Choose design**, choose a collection and a design, apply it, then save the invitation settings. Use the guest list to send invitations.
- The host overview displays the actual guest photo QR code. Download it as a PNG, copy the upload link or open the gallery to print a sign. Check the upload status before sharing. If uploads are off, choose **Turn on uploads**. A printed code keeps working when uploads resume.
- **Guest photo QR** in the client portal opens the code above the gallery. The planner controls whether guest uploads are on.
- Planners can control client access to the guest photo gallery and AI Assistant from the event’s portal permissions. Client navigation respects hidden sections on desktop and mobile.

## Connect an AI provider

1. Sign in and open **AI Assistant**. Expand **Connect an AI provider** if it is closed.
2. Choose OpenAI, Anthropic Claude, Google Gemini or Grok. Follow the link for a provider API key. API usage may cost extra. Never paste your chat password.
3. Paste the key. Leave the model field blank unless you want to specify a supported text model. Select **Test & connect**. The test sends a short request without event data. A failed test keeps the previous connection.
4. Verify the provider and model before asking a question. **Disconnect my key** removes the personal connection for this login across the workspace. Revoke the key with your provider if you also want to stop other uses.

Keys are encrypted on the server and scoped to one login, role and workspace. Client accounts use their own keys. Planner preview cannot connect or use a client’s key. A client can ask a question by itself or opt to include basic event details and visible checklist and timeline items when permitted. Client answers are temporary. Planner and Single Event workspaces retain their existing AI controls, event history and review tools. Review AI drafts before sharing.

## Deployment and verification

This release uses the existing integration and event AI tables. No database migration is required. Keep the existing server encryption secret stable (`INTEGRATION_ENCRYPTION_KEY`, falling back to `SESSION_SECRET`). Existing planner workspace AI remains available if configured. The service worker cache is `celebration-suite-v1100`.

Local verification included account routing, responsive Chromium checks, invitation design selection and persistence, QR decoding for the on-screen code, download and printable sign, and mocked provider and access tests. Live customer data and billable provider calls were excluded.
