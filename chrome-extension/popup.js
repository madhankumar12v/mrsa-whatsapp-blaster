const csvFile = document.getElementById("csvFile");
const fileName = document.getElementById("fileName");
const templateInput = document.getElementById("messageTemplate");
const totalCount = document.getElementById("totalCount");
const eligibleCount = document.getElementById("eligibleCount");
const excludedCount = document.getElementById("excludedCount");
const duplicateCount = document.getElementById("duplicateCount");
const status = document.getElementById("status");
const preview = document.getElementById("preview");
const downloadDrafts = document.getElementById("downloadDrafts");
const downloadExcluded = document.getElementById("downloadExcluded");

let imported = [];
let eligible = [];
let excluded = [];
let duplicates = 0;

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell.trim()); cell = ""; }
    else if (char === "\n") { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; }
    else if (char !== "\r") cell += char;
  }
  if (quoted) throw new Error("CSV contains an unfinished quoted field.");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  if (rows.length < 2) throw new Error("CSV must contain a header row and at least one contact.");
  const headers = rows.shift().map((h, i) => (i === 0 ? h.replace(/^\uFEFF/, "") : h).trim().toLowerCase());
  if (headers.some(header => !header)) throw new Error("CSV contains an empty column heading.");
  if (new Set(headers).size !== headers.length) throw new Error("CSV contains duplicate column headings.");
  return rows.map(values => Object.fromEntries(headers.map((header, i) => [header, (values[i] || "").trim()])));
}

function normalizePhone(value) {
  const raw = String(value || "").trim();
  if (!/^[+\d\s().-]+$/.test(raw)) return "";
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0091")) digits = digits.slice(2);
  if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.length === 10 && /^[6-9]/.test(digits) ? "+91" + digits : "";
}

function isEligible(contact) {
  const phone = normalizePhone(contact.phone || contact.mobile || contact.whatsapp || contact.number);
  const consent = (contact.consent_status || contact.opt_in || contact.optin || "").toLowerCase();
  const scope = (contact.consent_scope || contact.scope || "").toLowerCase();
  const optedOut = (contact.opted_out || contact.opt_out || "").toLowerCase();
  const consented = ["yes", "true", "1", "opted_in", "opt-in", "subscribed"].includes(consent);
  const marketingScope = ["marketing", "all", "both"].includes(scope);
  const explicitlyOptedOut = ["yes", "true", "1"].includes(optedOut) ||
    ["opted_out", "opt-out", "unsubscribed", "pending"].includes(consent);
  return { ok: Boolean(phone && consented && marketingScope && !explicitlyOptedOut), phone,
    reason: !phone ? "Invalid Indian mobile number" : explicitlyOptedOut ? "Opted out or pending" :
      !consented ? "Marketing opt-in not confirmed" : !marketingScope ? "No marketing consent scope" : "" };
}

function makeDraft(contact, phone) {
  const name = contact.name || contact.full_name || "there";
  return templateInput.value.replace(/\{\{\s*name\s*\}\}/gi, name)
    .replace(/\{\{\s*phone\s*\}\}/gi, phone);
}

function render() {
  totalCount.textContent = imported.length;
  eligibleCount.textContent = eligible.length;
  excludedCount.textContent = excluded.length;
  duplicateCount.textContent = duplicates;
  downloadDrafts.disabled = eligible.length === 0;
  downloadExcluded.disabled = excluded.length === 0;
  preview.replaceChildren();
  if (!eligible.length) {
    preview.className = "preview empty";
    preview.textContent = "No eligible contacts. Check valid numbers, explicit marketing opt-in and duplicate entries.";
    return;
  }
  preview.className = "preview";
  eligible.slice(0, 8).forEach(({contact, phone}) => {
    const item = document.createElement("div");
    item.className = "preview-item";
    const title = document.createElement("strong");
    title.textContent = (contact.name || contact.full_name || "Customer") + " · " + phone;
    const body = document.createElement("p");
    body.textContent = makeDraft(contact, phone);
    item.append(title, body);
    preview.append(item);
  });
  if (eligible.length > 8) {
    const more = document.createElement("p");
    more.className = "hint";
    more.textContent = "And " + (eligible.length - 8) + " more eligible drafts.";
    preview.append(more);
  }
}

function downloadCsv(filename, rows) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const quote = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const content = [headers.map(quote).join(","), ...rows.map(row => headers.map(h => quote(row[h])).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([content], {type: "text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
}

csvFile.addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    imported = parseCsv(await file.text());
    eligible = []; excluded = []; duplicates = 0;
    const grouped = new Map();
    imported.forEach((contact, index) => {
      const result = isEligible(contact);
      if (!result.phone) {
        excluded.push({name: contact.name || contact.full_name || "", phone: contact.phone || contact.mobile || "", reason: result.reason});
        return;
      }
      if (!grouped.has(result.phone)) grouped.set(result.phone, []);
      grouped.get(result.phone).push({contact, phone: result.phone, index, result});
    });
    for (const entries of grouped.values()) {
      if (entries.length > 1) {
        duplicates += entries.length;
        entries.forEach(({contact, phone}) => excluded.push({
          name: contact.name || contact.full_name || "", phone,
          reason: "Duplicate phone number in this import; all matching rows excluded"
        }));
        continue;
      }
      const entry = entries[0];
      if (entry.result.ok) eligible.push({contact: entry.contact, phone: entry.phone});
      else excluded.push({
        name: entry.contact.name || entry.contact.full_name || "",
        phone: entry.phone, reason: entry.result.reason
      });
    }
    fileName.textContent = file.name;
    status.textContent = "Checked locally. Duplicate numbers are excluded together; only explicit marketing opt-ins are included in drafts.";
    render();
  } catch (error) {
    imported = []; eligible = []; excluded = []; duplicates = 0;
    fileName.textContent = file.name;
    status.textContent = error.message || "Unable to read this CSV.";
    render();
  }
});

templateInput.addEventListener("input", render);
downloadDrafts.addEventListener("click", () => downloadCsv("mrsa-message-drafts.csv",
  eligible.map(({contact, phone}) => ({name: contact.name || contact.full_name || "", phone, message: makeDraft(contact, phone), status: "draft_only"}))));
downloadExcluded.addEventListener("click", () => downloadCsv("mrsa-excluded-contacts.csv", excluded));

render();
