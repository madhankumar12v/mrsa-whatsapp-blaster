# MrSa Local Chrome Assistant (Windows)

This is a local companion process for the MrSa dashboard. It replaces the remote Browser Run dependency for basic local browser setup: it can report status, launch a dedicated Chrome profile at WhatsApp Web, and close that browser.

**It does not automate chats, click Send, send bulk messages, or bypass WhatsApp controls.** Message delivery must use an approved WhatsApp integration. The existing consent checks and ₹0 default spending lock remain in the application.

## Requirements

- Windows 10/11
- Node.js 20 or later
- Google Chrome (optional: set `MRSA_CHROME_EXECUTABLE` if Chrome is installed in a non-standard location)

## Install and start (PowerShell)

From the repository root:

```powershell
cd local-agent
npm install
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
$env:MRSA_LOCAL_TOKEN = [Convert]::ToBase64String($bytes)
$env:MRSA_ALLOWED_ORIGINS = "https://mrsa-whatsapp-blaster.pages.dev,http://localhost:5173"
npm start
```

Keep this PowerShell window open while using the assistant. The token is held only in the current shell environment; generate a new one after restarting the shell. Do not paste it into GitHub, screenshots, or public chats.

If Chrome is installed outside the standard location, set the full path before `npm start`, for example:

```powershell
$env:MRSA_CHROME_EXECUTABLE = "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

## Local API

The server binds only to `127.0.0.1` (not the LAN) and requires the `X-Mrsa-Local-Token` header for every route.

- `GET http://127.0.0.1:43127/health`
- `POST http://127.0.0.1:43127/launch` — opens the dedicated Chrome profile at WhatsApp Web
- `POST http://127.0.0.1:43127/close` — closes the assistant-managed browser

The dashboard integration must send the token header from an explicit user-configured local setting. Never embed a shared token in the deployed frontend or commit it to source control. The exact deployed origin must be included in `MRSA_ALLOWED_ORIGINS`.

## Security notes

- The assistant is local-only and does not expose a public tunnel.
- Use a dedicated Chrome profile; do not point it at your everyday Chrome profile.
- The token must be at least 32 characters.
- Only fixed browser destinations and the three routes above are supported.
- No Supabase service-role key, Meta token, or account password is used.
- This companion does not provide unattended WhatsApp message sending.
