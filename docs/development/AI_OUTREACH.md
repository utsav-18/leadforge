# AI Outreach

Open **Outreach**, find a lead, and generate an email or WhatsApp draft for one recipient. The deterministic mock selects a service from verified Intelligence citations when available. A neutral introduction is provided when there is no current supported score. The draft can be edited and reviewed before approval. Edits create a new version and clear the generated citations and approval.

## Manual contact

1. Record how the recipient granted permission for this channel and address.
2. Review the exact recipient, channel, and message, then approve the version.
3. Use **Claim handoff**. One member owns the approved version. Only that owner can use **Copy approved message** or **Mark sent**. The server rechecks consent and suppression for each action. Send the copied text yourself from your email or WhatsApp app.
4. Use **Mark sent** after sending. Repeated requests record a single outcome. If nothing was sent, the owner can explicitly release the handoff and give a reason. Another member can then claim it. An unresolved handoff blocks edits, regeneration and new claims. It stays with its owner until explicitly resolved.
5. Add a follow-up date for review at 9 am IST. Record replies and opt-outs in Outreach. Replies stop lead reminders. Opt-outs block the recipient in the shared registry, revoke recorded consent, and clear the recipient's reminders. Update the lead's outcome through the existing CRM. The Outreach page counts messages sent, distinct replied leads, and won leads with a recorded send.

### Uncertain outcomes and late opt-out

The owner can report uncertainty to suspend copying and normal completion. An opt-out during a claim also requires reconciliation and immediately blocks new sending. The owner verifies the outcome outside LeadForge, then records the reason and, for a historical send, the original send time in IST. LeadForge retains the original version, recipient, consent and suppression context, and both timestamps. History labels reconciled sends as user-reported. Reconciliation leaves suppression in force and creates no reminder or new handoff.

LeadForge cannot recall text copied into another app. Recheck the recipient before sending. If an owner loses access, hold the handoff for review.

## Database and release

[`20261207000200_ai_outreach.sql`](../../supabase/migrations/20261207000200_ai_outreach.sql) adds private drafts, versions, consent and contact records behind active-member RPCs. The shared suppression registry and trusted events are reused. No worker, scheduler, external delivery, or AI credentials are required.

Utsav reviews the PR and performs an explicit-target dry run before applying the sole pending migration. Deploy the corresponding web app after the migration. Develop and exercise the contact flow using synthetic fixtures on isolated Supabase. No tests require real delivery.
