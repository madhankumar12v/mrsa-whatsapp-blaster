import http from "node:http";
import os from "node:os";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import puppeteer from "puppeteer";

const HOST = "127.0.0.1";
const PORT = Number(process.env.MRSA_LOCAL_PORT || 43127);
const TOKEN = process.env.MRSA_LOCAL_TOKEN || "";
const ALLOWED_ORIGINS = new Set(
  (process.env.MRSA_ALLOWED_ORIGINS || "https://mrsa-whatsapp-blaster.pages.dev,http://localhost:5173")
    .split(",").map((value) => value.trim()).filter(Boolean)
);
const PROFILE_DIR = process.env.MRSA_CHROME_PROFILE || path.join(os.homedir(), ".mrsa-local-chrome");
let browser = null;

if (TOKEN.length < 32) {
  console.error("Set MRSA_LOCAL_TOKEN to a random secret of at least 32 characters.");
  process.exit(1);
}

function authorized(req) {
  const supplied = Buffer.from(req.headers["x-mrsa-local-token"] || "");
  const expected = Buffer.from(TOKEN);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function send(res, status, data, origin) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...(origin && ALLOWED_ORIGINS.has(origin) ? {
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin"
    } : {})
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return send(res, 403, { ok: false, error: "Origin not allowed." });
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": origin || "null",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Mrsa-Local-Token",
      "Access-Control-Allow-Private-Network": "true",
      "Access-Control-Max-Age": "600",
      "Vary": "Origin"
    });
    return res.end();
  }
  if (!authorized(req)) return send(res, 401, { ok: false, error: "Local assistant authentication required." }, origin);

  try {
    if (req.method === "GET" && req.url === "/health") {
      return send(res, 200, { ok: true, service: "MrSa Local Chrome Assistant", browserConnected: Boolean(browser?.connected), mode: "manual-browser-assistance-only" }, origin);
    }

    if (req.method === "POST" && req.url === "/launch") {
      if (!browser?.connected) {
        browser = await puppeteer.launch({
          headless: false,
          userDataDir: PROFILE_DIR,
          ...(process.env.MRSA_CHROME_EXECUTABLE ? { executablePath: process.env.MRSA_CHROME_EXECUTABLE } : {}),
          defaultViewport: null
        });
        browser.on("disconnected", () => { browser = null; });
      }
      const pages = await browser.pages();
      const page = pages[0] || await browser.newPage();
      await page.goto("https://web.whatsapp.com/", { waitUntil: "domcontentloaded", timeout: 60000 });
      return send(res, 200, { ok: true, browserConnected: true, pageOpened: true, message: "Chrome opened WhatsApp Web. Complete sign-in and any actions manually." }, origin);
    }

    if (req.method === "POST" && req.url === "/close") {
      if (browser?.connected) await browser.close();
      browser = null;
      return send(res, 200, { ok: true, browserConnected: false }, origin);
    }

    return send(res, 404, { ok: false, error: "Route not found." }, origin);
  } catch (error) {
    return send(res, 500, { ok: false, error: error?.message || "Local browser operation failed." }, origin);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`MrSa Local Chrome Assistant listening at http://${HOST}:${PORT}`);
  console.log("Browser actions are limited to launch, status, and close. No messages are sent.");
});

function shutdown() {
  server.close();
  if (browser?.connected) browser.close().catch(() => {});
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
