import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ExternalLink, KeyRound, Monitor, Play, RefreshCw, ShieldCheck, Square, Trash2 } from "lucide-react";

const LOCAL_AGENT_URL = "http://127.0.0.1:43127";
const TOKEN_KEY_PREFIX = "mrsa-local-assistant-token:";

export default function LocalChromeAssistant({ workspace, currentUser }) {
  const storageKey = TOKEN_KEY_PREFIX + (workspace?.id || "default");
  const [token, setToken] = useState("");
  const [saved, setSaved] = useState(false);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isAdmin = ["admin", "super_admin"].includes(currentUser?.role);

  useEffect(() => {
    setToken("");
    setSaved(false);
    setStatus(null);
    setError("");
    setNotice("");
    try {
      const existing = window.sessionStorage.getItem(storageKey) || "";
      if (existing) {
        setToken(existing);
        setSaved(true);
      }
    } catch {
      setError("This browser does not allow session storage. Enable site storage to configure the local assistant.");
    }
  }, [storageKey]);

  function saveToken() {
    const value = token.trim();
    if (value.length < 32) {
      setError("Enter the local assistant token (at least 32 characters).");
      setNotice("");
      return;
    }
    try {
      window.sessionStorage.setItem(storageKey, value);
      setToken(value);
      setSaved(true);
      setError("");
      setNotice("Token saved for this browser tab session only.");
    } catch {
      setError("The token could not be saved in this browser tab. Check browser storage settings.");
      setNotice("");
    }
  }

  function clearToken() {
    try { window.sessionStorage.removeItem(storageKey); } catch {}
    setToken("");
    setSaved(false);
    setStatus(null);
    setError("");
    setNotice("Local token cleared from this tab.");
  }

  async function request(path, method = "GET") {
    const activeToken = saved ? token.trim() : "";
    if (activeToken.length < 32) throw new Error("Save your local assistant token before connecting.");
    let response;
    try {
      response = await fetch(LOCAL_AGENT_URL + path, {
        method,
        mode: "cors",
        cache: "no-store",
        credentials: "omit",
        headers: { "X-Mrsa-Local-Token": activeToken, Accept: "application/json" },
        signal: AbortSignal.timeout(15000)
      });
    } catch (fetchError) {
      if (fetchError?.name === "TimeoutError") throw new Error("The local assistant did not respond. Check that npm start is running on this PC.");
      throw new Error("Could not reach the local assistant. Keep its PowerShell window open, confirm port 43127, and allow this site to access your local network if Chrome asks.");
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) throw new Error("Token rejected (401). The dashboard token must exactly match MRSA_LOCAL_TOKEN in the agent's PowerShell window.");
      if (response.status === 403) throw new Error("This website origin is not allowed by the local agent. Add the exact dashboard origin to MRSA_ALLOWED_ORIGINS and restart the agent.");
      throw new Error(payload.error || "Local assistant request failed (" + response.status + ").");
    }
    return payload;
  }

  async function runAction(action) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = action === "launch"
        ? await request("/launch", "POST")
        : action === "close"
          ? await request("/close", "POST")
          : await request("/health");
      setStatus(result);
      setNotice(action === "launch"
        ? "Chrome opened. Complete WhatsApp Web sign-in and any actions manually."
        : action === "close"
          ? "The assistant-managed Chrome browser was closed."
          : "Local assistant connection verified.");
    } catch (requestError) {
      setError(requestError.message || "Local assistant request failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) {
    return <div className="panel" style={{ padding: 24 }}><h2>Workspace Admin access required</h2><p>Only workspace administrators can manage the local Chrome assistant.</p></div>;
  }

  const panel = { background: "var(--panel, #fff)", border: "1px solid var(--border, #e5e7eb)", borderRadius: 14, padding: 20 };
  const button = { border: 0, borderRadius: 9, padding: "10px 14px", display: "inline-flex", alignItems: "center", gap: 8, cursor: busy ? "wait" : "pointer", fontWeight: 600, opacity: busy ? .6 : 1 };

  return <div style={{ maxWidth: 920, margin: "0 auto", display: "grid", gap: 18 }}>
    <div>
      <div style={{ color: "#64748b", fontSize: 12, fontWeight: 700, letterSpacing: 1 }}>WINDOWS LOCAL BROWSER</div>
      <h1 style={{ margin: "6px 0" }}>Local Chrome Assistant</h1>
      <p style={{ color: "#64748b", margin: 0 }}>Connect this dashboard to the MrSa assistant running on your Windows PC. The existing Cloudflare Browser Service remains separate and unchanged.</p>
    </div>

    <section style={panel}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}><KeyRound size={21}/><h2 style={{ fontSize: 18, margin: 0 }}>Local authentication</h2></div>
      <p style={{ color: "#64748b", fontSize: 14 }}>Paste the MRSA_LOCAL_TOKEN generated in the same PowerShell session that runs <code>npm.cmd start</code>. This token is kept in session storage for this tab only; it is not sent to Supabase or Cloudflare.</p>
      <label htmlFor="mrsa-local-token" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 7 }}>Local assistant token</label>
      <input id="mrsa-local-token" type="password" autoComplete="off" spellCheck="false" value={token} onChange={event => { setToken(event.target.value); setSaved(false); setError(""); setNotice(""); }} placeholder="Paste your 32+ character local token" style={{ width: "100%", boxSizing: "border-box", padding: "11px 12px", border: "1px solid var(--border, #cbd5e1)", borderRadius: 9, fontFamily: "monospace" }}/>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
        <button style={{ ...button, background: "#2563eb", color: "white" }} onClick={saveToken} disabled={busy}><ShieldCheck size={16}/> Save for this tab</button>
        <button style={{ ...button, background: "#e2e8f0", color: "#0f172a" }} onClick={clearToken} disabled={busy}><Trash2 size={16}/> Clear token</button>
      </div>
      {saved && <p style={{ color: "#166534", fontSize: 13, marginBottom: 0 }}>A token is configured for this tab session.</p>}
    </section>

    <section style={panel}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}><Monitor size={22}/><h2 style={{ fontSize: 18, margin: 0 }}>Connection and browser controls</h2></div>
      <p style={{ color: "#64748b", fontSize: 14 }}>Local endpoint: <code>127.0.0.1:43127</code>. Start the local agent on the Windows PC before testing the connection.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <button style={{ ...button, background: "#2563eb", color: "white" }} disabled={busy || !saved} onClick={() => runAction("status")}><RefreshCw size={16}/> Test / refresh status</button>
        <button style={{ ...button, background: "#0f766e", color: "white" }} disabled={busy || !saved} onClick={() => runAction("launch")}><Play size={16}/> Launch Chrome</button>
        <button style={{ ...button, background: "#fee2e2", color: "#991b1b" }} disabled={busy || !saved} onClick={() => runAction("close")}><Square size={16}/> Close browser</button>
      </div>
      {status && <p style={{ marginBottom: 0, fontSize: 14 }}>Assistant: <strong>Connected</strong> · Browser: <strong>{status.browserConnected ? "Running" : "Stopped"}</strong> · Mode: <strong>{status.mode || "manual-browser-assistance-only"}</strong></p>}
      {error && <p role="alert" style={{ color: "#b91c1c", marginBottom: 0, display: "flex", alignItems: "flex-start", gap: 7 }}><AlertCircle size={17}/>{error}</p>}
      {notice && <p role="status" style={{ color: "#166534", marginBottom: 0, display: "flex", alignItems: "flex-start", gap: 7 }}><CheckCircle2 size={17}/>{notice}</p>}
    </section>

    <section style={{ ...panel, background: "#fffbeb", borderColor: "#fcd34d" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}><AlertCircle size={20} color="#92400e"/><strong style={{ color: "#92400e" }}>Manual browser assistance only</strong></div>
      <ul style={{ color: "#78350f", fontSize: 14, paddingLeft: 20, lineHeight: 1.7 }}>
        <li>This assistant can check status, open WhatsApp Web in its dedicated Chrome profile, and close that browser.</li>
        <li>It does not read chats, click Send, send bulk messages, or bypass WhatsApp controls.</li>
        <li>Message delivery remains subject to the existing approved integration, consent checks and ₹0 default spending lock.</li>
        <li>The token is held in this tab's session storage and is cleared when the tab's session ends. Do not share it or paste it into GitHub.</li>
      </ul>
      <a href="https://github.com/madhankumar12v/mrsa-whatsapp-blaster/tree/main/local-agent" target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}><ExternalLink size={14}/> Local agent setup instructions</a>
    </section>
  </div>;
}
