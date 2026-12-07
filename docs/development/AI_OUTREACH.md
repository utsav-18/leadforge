# AI Outreach

Open **Outreach**, find a lead, and generate an email or WhatsApp draft for one recipient. The deterministic mock selects a service from verified Intelligence citations when available. A neutral introduction is provided when there is no current supported score. The draft can be edited and reviewed before approval. Edits create a new version and clear the generated citations and approval.

## Manual contact

1. Record how the recipient granted permission for this channel and address.
2. Review the exact recipient, channel, and message, then approve the version.
3. Use **Prepare approved copy**. The server rechecks consent and the shared do-not-contact registry and records one handoff for this version. Copy the approved text and send it yourself from your existing email or WhatsApp app.
4. Use **Mark sent** after sending. Repeating this action records one outcome. A prepared copy alone does not count as sent.
5. Add a follow-up date for review at 9 am IST. Record replies and opt-outs in Outreach. Replies stop lead reminders. Opt-outs block the recipient in the shared registry, revoke recorded consent, and clear the recipient's reminders. Update the lead's outcome through the existing CRM. The dashboard counts distinct replied leads and won leads with recorded outreach.

LeadForge cannot recall text copied into another app. Recheck the recipient and stop if they opted out before you send.

## Database and release

[`20261207000200_ai_outreach.sql`](../../supabase/migrations/20261207000200_ai_outreach.sql) adds private drafts, versions, consent and contact records behind active-member RPCs. The shared suppression registry and trusted events are reused. No worker, scheduler, external delivery, or AI credentials are required.

Utsav reviews the PR and performs an explicit-target dry run before applying the sole pending migration. Deploy the corresponding web app after the migration. Develop and exercise the contact flow using synthetic fixtures on isolated Supabase. No tests require real delivery.
