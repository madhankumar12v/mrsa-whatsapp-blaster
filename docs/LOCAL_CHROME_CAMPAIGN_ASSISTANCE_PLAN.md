# Local Chrome Campaign Assistance — Implementation Plan

## Decision

Implement the **local Windows Chrome-assisted workflow** for MrSa WhatsApp Blaster with **campaign review required**. The local companion remains a localhost-only browser launcher. The first release is an operator-assisted workflow, not an unattended WhatsApp Web bulk sender.

WhatsApp Web UI automation must not click Send, dispatch batches, bypass platform controls, evade rate limits, scrape session data, or automate account sign-in. The operator reviews each recipient/message and performs the final Send action manually. This keeps the local-only choice distinct from the existing official Cloud API delivery path.

## Goals

- Reuse the existing Cloudflare Pages + Supabase + GitHub application.
- Keep the Windows Local Chrome Assistant separate from the Cloudflare Browser Service.
- Make campaign preparation and recipient review efficient in the local Chrome session.
- Require explicit campaign approval and a human final-send action for every recipient.
- Preserve contact consent, opt-out suppression, workspace isolation, and auditability.
- Keep the default spending budget at **₹0**. No paid API or paid service is activated by this plan.

## Non-goals / hard boundaries

- No unattended or bulk auto-send through WhatsApp Web/Puppeteer.
- No automatic clicking of the WhatsApp Send button.
- No scraping WhatsApp contacts, chats, QR codes, cookies, local storage, or authentication tokens.
- No anti-ban, rate-limit, account-limit, or platform-control bypass.
- No Meta/Cloud API send fallback in this local-only workflow.
- No changes to the existing Cloudflare Browser Service or its `BROWSER_SERVICE_TOKEN`.

## Proposed user workflow

1. **Prepare draft** — Select a saved campaign draft and message content in the MrSa dashboard.
2. **Build eligible audience** — Query only contacts in the active workspace that are explicitly opted in, have valid consent evidence/source and scope, have a valid normalized phone number, and are not opted out or suppressed.
3. **Show exclusions** — Display counts and reasons for excluded contacts (opt-out, pending/unknown consent, missing evidence, invalid number, duplicate, wrong workspace/scope).
4. **Review campaign** — Show campaign name, message, category, recipient count, and representative recipient preview. Require an explicit Approve Campaign action. Approval records the approving user and timestamp.
5. **Connect local browser** — Verify the local assistant with its existing token and health endpoint; launch the dedicated Chrome profile at WhatsApp Web. If the local agent is unavailable, stop and show recovery instructions; do not silently switch to Cloudflare.
6. **Recipient-by-recipient assistance** — Present one approved recipient at a time. The dashboard may open that recipient's WhatsApp Web chat with a prefilled draft, where supported, but must not submit/send it. The operator verifies the chat and content and manually clicks Send in WhatsApp.
7. **Record operator result** — After the operator returns to the dashboard, allow an explicit status entry such as sent-by-operator, skipped, or failed. Do not label a message delivered/read without authoritative delivery receipts.
8. **Finish and audit** — Show reviewed, sent-by-operator, skipped, and failed counts. Preserve an immutable campaign activity trail and allow export subject to workspace permissions.

## Consent and safety gates

- Fail closed: missing, unknown, pending, expired (if expiry is introduced), or ambiguous consent is ineligible.
- Opted-out contacts are always suppressed and cannot be re-added by campaign selection.
- Require consent evidence/source and scope to match the campaign's permitted purpose/category.
- Re-check consent and suppression immediately before opening each recipient; do not rely only on the initial audience snapshot.
- Deduplicate normalized phone numbers within the workspace and campaign.
- Enforce workspace/role authorization on every server-side read/write; never trust client-provided workspace IDs or recipient eligibility.
- Require campaign approval by an authorized workspace role before entering the assisted queue.
- Provide Pause and Stop controls; closing the local browser or losing local-agent health stops the assisted workflow.
- No automatic retry of a failed or skipped recipient. The operator must review and explicitly retry.
- Keep the existing marketing-only policy wherever that is the active product rule; do not broaden categories as part of this feature.

## Local-agent contract

Keep the existing local service bound to `127.0.0.1` and authenticated with `MRSA_LOCAL_TOKEN`:

- `GET /health` — connection and browser status.
- `POST /launch` — launch the dedicated local Chrome profile.
- `POST /close` — close the assistant-managed browser.

Do not add arbitrary URL, shell, filesystem, or generic browser-evaluation endpoints. If a future fixed-purpose route is required, validate inputs strictly and document it. Keep the token in the current tab session only; never send it to Supabase, Cloudflare, logs, analytics, or GitHub. Keep the exact allowed-origin list and local-network permission behavior explicit.

## Budget and infrastructure

- Keep the campaign budget lock at **₹0 by default**.
- This local-assisted workflow must not invoke paid messaging APIs or create billing charges.
- Do not add Render or another hosting provider.
- Do not change Cloudflare Pages, the existing Cloudflare Browser Service, Supabase project configuration, or existing secrets as part of the planning phase.
- The local agent runs on the user's Windows PC; no public tunnel or inbound internet listener.

## Suggested implementation phases

### Phase 1 — Read-only audience preview
- Add a server-authorized audience eligibility query.
- Add exclusion counts and recipient preview.
- Add tests for opt-in, opt-out, pending, missing evidence, invalid number, duplicate, category/scope mismatch, and cross-workspace isolation.

### Phase 2 — Campaign approval and immutable snapshot
- Add approval metadata and an immutable recipient snapshot for the approved campaign.
- Revalidate consent before each recipient is opened.
- Add audit events for approve, pause, resume, skip, and stop.

### Phase 3 — Local assisted recipient queue
- Add dashboard connection diagnostics using the existing `/health`, `/launch`, and `/close` routes.
- Add one-recipient-at-a-time review, chat opening/prefill only, and manual Send instruction.
- Do not automate the Send action or report delivery without verified receipts.

### Phase 4 — Results and recovery
- Add explicit operator outcome entry and campaign summary.
- Add safe pause/stop/recovery when the local agent disconnects or Chrome closes.
- Add tests for duplicate action prevention, consent revocation mid-campaign, and stop behavior.

## Acceptance criteria

- No recipient with opted-out, pending, unknown, missing, or mismatched consent can enter the eligible queue.
- Campaign approval is mandatory and auditable.
- Consent is checked again immediately before a recipient is opened.
- Only one recipient is presented at a time.
- The system never clicks Send or sends messages automatically through WhatsApp Web.
- A local-agent disconnect pauses the queue and does not fall back to Cloudflare.
- The local token never appears in Supabase, Cloudflare, logs, analytics, or repository files.
- The existing Cloudflare Browser Service and `BROWSER_SERVICE_TOKEN` remain unchanged.
- The ₹0 budget lock remains enforced and no paid messaging endpoint is called.
- Workspace isolation and role checks are covered by tests.

## Release checklist

- Review the plan and approve the scope before implementation.
- Implement in small PRs, starting with read-only audience preview.
- Run repository lint/build/test commands and local-agent syntax checks.
- Review database migrations and RLS policies before applying any migration.
- Verify the deployed dashboard still supports the existing Cloudflare Browser Service independently.
- Perform an end-to-end test with a small, explicitly opted-in internal test contact; keep the final WhatsApp Send action manual.
