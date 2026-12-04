import { DurableObject } from "cloudflare:workers";
import puppeteer from "@cloudflare/puppeteer";

const MAX_DAILY_BROWSER_MS = 8 * 60 * 1000; // 2-minute safety margin under Cloudflare Free's 10-minute quota.
const HEARTBEAT_MS = 30 * 1000;
const QR_PREVIEW_WAIT_MS = 20 * 1000;
const QR_POLL_INTERVAL_MS = 1000;

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" }
  });
}

async function tokenMatches(expected, supplied) {
  if (!expected || !supplied) return false;
  const encode = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encode.encode(expected)),
    crypto.subtle.digest("SHA-256", encode.encode(supplied))
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "mrsa-cloudflare-browser", sendingEnabled: false });
    }

    const supplied = (request.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
    if (!(await tokenMatches(env.BROWSER_SERVICE_TOKEN, supplied))) {
      return json({ error: "Unauthorized." }, 401);
    }

    if (!["/api/status", "/api/browser/start", "/api/browser/qr", "/api/browser/stop"].includes(url.pathname)) {
      return json({ error: "Not found." }, 404);
    }
    const allowedMethod = url.pathname.endsWith("/start") || url.pathname.endsWith("/stop") ? "POST" : "GET";
    if (request.method !== allowedMethod) return json({ error: "Method not allowed." }, 405);

    const id = env.BROWSER_SESSIONS.idFromName("mrsa-whatsapp-web");
    return env.BROWSER_SESSIONS.get(id).fetch(request);
  }
};

export class BrowserSession extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.browser = null;
    this.page = null;
  }

  dayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  async usage() {
    const day = this.dayKey();
    let record = await this.ctx.storage.get("dailyUsage");
    if (!record || record.day !== day) {
      record = { day, usedMs: 0 };
      await this.ctx.storage.put("dailyUsage", record);
    }
    const activeSince = await this.ctx.storage.get("activeSince");
    return { ...record, activeMs: activeSince ? Math.max(0, Date.now() - activeSince) : 0 };
  }

  async connectExisting() {
    if (this.browser?.connected) return true;
    const sessionId = await this.ctx.storage.get("sessionId");
    if (!sessionId) return false;
    try {
      this.browser = await puppeteer.connect(this.env.BROWSER, sessionId);
      const pages = await this.browser.pages();
      this.page = pages.find(p => p.url().includes("web.whatsapp.com")) || null;
      if (!this.page) {
        this.page = await this.browser.newPage();
        await this.page.goto("https://web.whatsapp.com", { waitUntil: "domcontentloaded", timeout: 45000 });
      }
      return true;
    } catch {
      this.browser = null;
      this.page = null;
      // Account for elapsed browser time even if Cloudflare closed the remote session.
      await this.finishSession();
      return false;
    }
  }

  async state() {
    await this.connectExisting();
    const usage = await this.usage();
    return {
      running: Boolean(this.browser?.connected && this.page && !this.page.isClosed()),
      pageOpen: Boolean(this.page && !this.page.isClosed()),
      startedAt: await this.ctx.storage.get("startedAt") || null,
      dailyBrowserMinutesUsed: Math.ceil((usage.usedMs + usage.activeMs) / 60000),
      dailyBrowserMinutesLimit: 8,
      dailyLimitReached: usage.usedMs + usage.activeMs >= MAX_DAILY_BROWSER_MS,
      mode: "manual-whatsapp-web-session",
      messageSendingEnabled: false,
      note: "Free-tier browser sessions are temporary. QR sign-in may be required again after a browser session ends."
    };
  }

  async findVisibleQrElement() {
    if (!this.page || this.page.isClosed()) return null;

    // WhatsApp's QR markup can change. Check likely QR containers first, then
    // accept only a large, nearly square visible graphic (not tiny avatar canvases).
    const selectors = [
      '[data-testid*="qrcode"] canvas',
      '[data-testid*="qr"] canvas',
      '[aria-label*="QR" i] canvas',
      'canvas[aria-label]',
      'canvas[role="img"]',
      'canvas',
      '[data-testid*="qrcode"] svg',
      '[data-testid*="qr"] svg',
      'svg[aria-label*="QR" i]',
      'img[alt*="QR" i]'
    ];

    for (const selector of selectors) {
      const elements = await this.page.$$(selector).catch(() => []);
      for (const element of elements) {
        const box = await element.boundingBox().catch(() => null);
        if (!box || box.width < 140 || box.height < 140) continue;
        const ratio = box.width / box.height;
        if (ratio < 0.8 || ratio > 1.2) continue;
        return element;
      }
    }
    return null;
  }

  async isWhatsAppLoggedIn() {
    if (!this.page || this.page.isClosed()) return false;
    const selectors = [
      '[data-testid="chat-list"]',
      '[data-testid="chatlist-header"]',
      '#pane-side',
      '[aria-label="Chat list"]',
      '[data-testid="conversation-panel-wrapper"]'
    ];
    for (const selector of selectors) {
      const element = await this.page.$(selector).catch(() => null);
      if (element) {
        const box = await element.boundingBox().catch(() => null);
        if (box && box.width > 0 && box.height > 0) return true;
      }
    }
    return false;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/api/status") return json(await this.state());

    if (path === "/api/browser/start") {
      const usage = await this.usage();
      if (usage.usedMs + usage.activeMs >= MAX_DAILY_BROWSER_MS) {
        return json({ error: "MrSa's 8-minute daily safety cap has been reached. Try again after the UTC daily reset.", dailyLimitReached: true }, 429);
      }
      if (await this.connectExisting()) return json({ ...(await this.state()), alreadyRunning: true });

      try {
        // Start accounting before allocating a remote browser so failed launches are not free retries.
        await this.ctx.storage.put("activeSince", Date.now());
        await this.ctx.storage.put("startedAt", new Date().toISOString());
        this.browser = await puppeteer.launch(this.env.BROWSER);
        this.page = await this.browser.newPage();
        await this.page.setViewport({ width: 1280, height: 900 });
        await this.page.goto("https://web.whatsapp.com", { waitUntil: "domcontentloaded", timeout: 45000 });
        const sessionId = this.browser.sessionId();
        await this.ctx.storage.put("sessionId", sessionId);
        await this.ctx.storage.setAlarm(Date.now() + HEARTBEAT_MS);
        return json({ ...(await this.state()), note: "WhatsApp Web opened. Use Show QR preview if sign-in is required. No messages are sent." });
      } catch (error) {
        await this.finishSession();
        return json({ error: "Cloudflare Browser Run could not start the WhatsApp Web session.", detail: String(error?.message || "").slice(0, 180) }, 503);
      }
    }

    if (path === "/api/browser/qr") {
      if (!(await this.connectExisting()) || !this.page || this.page.isClosed()) {
        return json({ error: "Browser session is not active. Start it first." }, 409);
      }

      try {
        const deadline = Date.now() + QR_PREVIEW_WAIT_MS;
        let qrElement = null;
        while (Date.now() < deadline) {
          qrElement = await this.findVisibleQrElement();
          if (qrElement) break;

          if (await this.isWhatsAppLoggedIn()) {
            return json({
              error: "WhatsApp Web appears to be already signed in. A QR code is not required.",
              code: "WHATSAPP_ALREADY_AUTHENTICATED",
              qrRequired: false
            }, 409);
          }

          await new Promise(resolve => setTimeout(resolve, QR_POLL_INTERVAL_MS));
        }

        if (!qrElement) {
          return json({
            error: "WhatsApp Web is still loading or its QR code is not available yet. Wait a little and try Show QR preview again.",
            code: "WHATSAPP_QR_NOT_READY",
            retryable: true,
            waitedMs: QR_PREVIEW_WAIT_MS
          }, 409);
        }

        const png = await qrElement.screenshot({ type: "png" });
        return new Response(png, {
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "no-store, private",
            "X-Content-Type-Options": "nosniff"
          }
        });
      } catch (error) {
        return json({
          error: "QR preview could not be captured. Refresh the browser status and try again.",
          code: "QR_PREVIEW_CAPTURE_FAILED"
        }, 503);
      }
    }

    if (path === "/api/browser/stop") {
      await this.finishSession();
      return json({ running: false, pageOpen: false, stopped: true, messageSendingEnabled: false });
    }

    return json({ error: "Not found." }, 404);
  }

  async finishSession() {
    const usage = await this.usage();
    const activeSince = await this.ctx.storage.get("activeSince");
    const usedMs = Math.min(MAX_DAILY_BROWSER_MS, usage.usedMs + (activeSince ? Math.max(0, Date.now() - activeSince) : 0));
    await this.ctx.storage.put("dailyUsage", { day: this.dayKey(), usedMs });
    await this.ctx.storage.delete("activeSince");
    await this.ctx.storage.delete("startedAt");
    await this.ctx.storage.delete("sessionId");
    await this.ctx.storage.deleteAlarm();
    try { await this.browser?.close(); } catch {}
    this.browser = null;
    this.page = null;
  }

  async alarm() {
    const usage = await this.usage();
    if (usage.usedMs + usage.activeMs >= MAX_DAILY_BROWSER_MS) {
      await this.finishSession();
      return;
    }
    if (await this.connectExisting()) {
      try { await this.browser.version(); } catch {}
      await this.ctx.storage.setAlarm(Date.now() + HEARTBEAT_MS);
    } else {
      await this.finishSession();
    }
  }
}
