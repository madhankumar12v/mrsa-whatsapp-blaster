# MrSa Chrome Assistant (MVP)

A Manifest V3 Chrome extension scaffold for consent-aware campaign preparation.

## Install locally

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose this `chrome-extension/` directory.

## CSV format

Required fields for a contact to be included in a draft:
- `phone` (or `mobile`, `whatsapp`, `number`): valid 10-digit Indian mobile number, optionally with +91.
- `consent_status` (or `opt_in`): an explicit positive value such as `opted_in`, `yes`, or `true`.
- `consent_scope` (or `scope`): `marketing`, `all`, or `both`.

Optional fields: `name`, `opted_out`.

Contacts with missing/unclear consent, pending status, opt-out status, unsupported scope, or invalid numbers are excluded. If a normalized phone number appears more than once in the same import, every matching row is excluded rather than choosing one record.

## Safety and current limitations

- This MVP processes the selected CSV locally in the extension popup. Duplicate column headings and unfinished quoted CSV fields are rejected.
- It does not upload contact data to Supabase.
- It does not access WhatsApp Web, send messages, automate browser clicks, or read WhatsApp sessions.
- Draft CSV exports are not proof of sending, delivery, or read status.
- No paid API, external service, or spending capability is included.
- Do not use this extension to send unsolicited messages. Obtain and retain valid consent and honour opt-outs.

## Next integration phase

After reviewing this isolated MVP, connect it to the existing MrSa workspace using the application's supported authentication and server-side authorization. Never embed Supabase service-role credentials or Meta tokens in the extension.
