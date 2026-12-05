# MrSa Chrome Assistant

Manifest V3 extension for consent-aware, read-only contact preparation.

## Phase 2: Supabase workspace connection

1. Open `chrome://extensions`, enable Developer mode, and click **Load unpacked**.
2. Select this `chrome-extension/` folder.
3. Enter the existing MrSa Supabase project URL and its **publishable/anon key**. Save.
4. Sign in with the same Supabase Auth account used by MrSa.
5. Select a workspace and click **Load up to 500 contacts**.

The extension calls Supabase Auth and PostgREST directly using the signed-in user's access token. It reads that user's workspace memberships, then reads contacts filtered to the selected workspace. Supabase Row Level Security remains the authorization boundary.

## Security boundaries

- Only a Supabase publishable/anon key is used. Never enter a service-role key, Meta token, or server secret.
- Password is sent only to the configured Supabase Auth endpoint and cleared after sign-in.
- Access/refresh tokens are stored in `chrome.storage.session` and cleared on sign-out or browser session end.
- Contacts are read-only. No insert, update, delete, WhatsApp Web, browser automation, Meta API, billing, or sending endpoint is called.
- Marketing eligibility requires `consent_status=opted_in` and `consent_scope` in `marketing|all|both`. Missing scope fails closed.
- Supabase RLS must remain enabled. Do not weaken workspace policies for this extension.
- Contact loading is capped at 500 rows per request.

## Prerequisite

Before using this extension, apply `supabase/migrations/202612050001_contacts_consent_metadata.sql` to the existing Supabase project. It adds the consent metadata columns used by the Contacts page and this extension without deleting or changing existing contact rows. Legacy contacts keep a NULL consent scope and remain excluded from marketing drafts until verifiable consent is recorded through MrSa.

Existing Supabase RLS policies must remain enabled and permit the authenticated member to select contacts in their own workspace. If the migration has not been applied or workspace access is inactive, the extension reports the error and does not include contacts.

No paid service or outbound messaging is enabled. The application's ₹0 sending lock is untouched.
