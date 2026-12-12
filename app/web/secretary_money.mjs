// Secretary · Money tab v1 (24 Nov 2026): "drop some kind of bank statement or scan and auto convert to spread sheet complete with
// filling out the sections… as easy as can be for those that don't deal with this" (the user).
// Three big steps: 1 Drop it → 2 Check the highlighted bits → 3 Done.
//  - Reads text PDFs (pdf.js: every word with its place on the page → rows → date · description · amount · balance), the bank's CSV
//    download, and OFX/QFX. Photos and scans: read with OCR when that's switched on (see readImage).
//  - Checks itself: opening balance + money in − money out must equal the closing balance, and each row's balance must follow.
//    Rows that don't add up are highlighted so only those get looked at.
//  - Sorts spending into plain categories, learns from every fix ("COSTCO → Groceries"), finds subscriptions, flags maybe-tax items.
//  - Done: a summary (in / out / by category / by month / subscriptions) and a live Sheets workbook with formulas, or Excel.
// Words used: "money in / money out", never debit/credit. Everything stays on this computer (IndexedDB).
import * as pdfjs from "./vendor/pdfjs-6.5.438/pdf.min.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs-6.5.438/pdf.worker.min.mjs", import.meta.url).href;
const SEC = window.SEC, esc = SEC.esc, TAB = "money";
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);

// ------------------------------------------------------------------ categories: plain words + simple rules (and the person's own fixes)
const CATS = ["Income", "Groceries", "Eating out", "Gas & car", "Bills & utilities", "Home & rent", "Subscriptions", "Shopping", "Health", "Insurance", "Travel", "Entertainment", "Cash", "Transfers", "Fees", "Giving", "Taxes", "Other"];
const RULES = [
  ["Income", /payroll|direct dep|dir dep|salary|wages|social security|ssa treas|ssi|pension|refund|interest paid|dividend|deposit from|mobile deposit|venmo cashout|tax ref/i],
  ["Groceries", /safeway|kroger|costco|trader joe|whole foods|smith'?s|albertsons|aldi|sprouts|food 4 less|winco|vons|ralphs|publix|heb\b|wegmans|grocery|market\b|99 ranch|walmart.*(grocery|supercenter)/i],
  ["Eating out", /restaurant|mcdonald|starbucks|doordash|uber\s*eats|grubhub|pizza|cafe|coffee|taco|chipotle|subway|wendy|burger|in-n-out|panda|chick-fil|denny|ihop|bar & grill|kitchen|sushi|dining/i],
  ["Gas & car", /shell|chevron|arco|exxon|mobil|\b76\b|circle k|maverik|speedway|sinclair|valero|gas station|fuel|jiffy|auto ?zone|o'?reilly|car wash|dmv|parking|toll/i],
  ["Bills & utilities", /nv energy|power|electric|water|sewer|southwest gas|gas co|cox|comcast|xfinity|spectrum|verizon|t-mobile|at&t|sprint|internet|utility|trash|republic services/i],
  ["Home & rent", /\brent\b|mortgage|hoa|home depot|lowe'?s|ikea|apartment|property mgmt|landlord|storage|roof|plumb|contractor|construction|repair|lumber|hardware|handyman|hvac|pest control/i],
  ["Subscriptions", /netflix|spotify|hulu|disney|apple\.com\/bill|itunes|google \*|youtube|prime video|amazon prime|adobe|openai|chatgpt|anthropic|claude\.ai|patreon|paramount|max\.com|hbo|peacock|audible|dropbox|icloud|microsoft 365|xbox|playstation|nintendo|github|runpod/i],
  ["Health", /pharmacy|cvs|walgreens|rite aid|doctor|dental|dentist|medical|hospital|clinic|urgent care|optometr|vision|labcorp|quest diag/i],
  ["Insurance", /geico|state farm|progressive|allstate|insurance|farmers ins|usaa ins|liberty mutual/i],
  ["Travel", /airline|delta|united|southwest air|american air|alaska air|hawaiian air|hotel|marriott|hilton|airbnb|expedia|uber(?! *eats)|lyft|rental car|hertz|enterprise/i],
  ["Entertainment", /cinema|theat(er|re)|amc|regal|steam|ticketmaster|concert|bowling|golf|casino|game/i],
  ["Giving", /donation|church|charity|red cross|salvation army|goodwill|united way|gofundme|tithe/i],
  ["Taxes", /\birs\b|tax pmt|treasury|state tax|franchise tax|dept of revenue/i],
  ["Shopping", /amazon|amzn|target|ebay|best buy|walmart|etsy|kohl'?s|macy'?s|\bross\b(?! ?(stores? )?dress)?|tj ?maxx|marshalls|old navy|nike|apple store|newegg|micro center|b&h/i],
  ["Cash", /\batm\b|cash withdrawal|withdrawal at/i],
  ["Transfers", /transfer|zelle|venmo|paypal|cash app|wire|to savings|from savings|online banking/i],
  ["Fees", /\bfee\b|overdraft|nsf|service charge|interest charge|finance charge|late charge/i],
];
const MAYBE_TAX = new Set(["Giving", "Health", "Taxes"]);
const key = d => String(d).toUpperCase().replace(/#?\d{3,}|\d+\/\d+|[*#]|\b(POS|DEBIT|CREDIT|CARD|PURCHASE|ACH|ONLINE|RECURRING|PAYMENT|PMT|WWW|COM|INC|LLC)\b/g, " ").replace(/[^A-Z&' ]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 2).join(" ");
let M = { rows: [], docs: [], learned: {}, opening: null, closing: null, source: "", stage: 1, mode: "bank" };
function categorize(r) {
  const k = key(r.desc); if (M.learned[k]) return M.learned[k];
  if (r.amount > 0) return /transfer|zelle|venmo|paypal|from savings|online banking/i.test(r.desc) && !/payroll|deposit/i.test(r.desc) ? "Transfers" : "Income";
  for (const [c, re] of RULES) if (c !== "Income" && re.test(r.desc)) return c;
  return "Other";
}

// ------------------------------------------------------------------ storage
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("secretary_money", 2); r.onupgradeneeded = () => { for (const s of ["kv", "files"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = async (k, v) => { const d = await db(); return new Promise(ok => { const t = d.transaction("kv", v === undefined ? "readonly" : "readwrite"), s = t.objectStore("kv"), q = v === undefined ? s.get(k) : s.put(v, k); t.oncomplete = () => ok(q.result); t.onerror = () => ok(null); }); };
const snap = () => structuredClone({ M });
function restore(st) { M = structuredClone(st.M); kv("m", M); draw(); }
function step(label) { SEC.hist.push(TAB, label, snap()); kv("m", M); }
// loaded at start (not only when the tab opens), so the Brief can show bills that are due
const loaded = kv("m").then(d => { if (d?.rows) M = { ...M, ...d }; M.docs ||= []; }).catch(() => {});

// ------------------------------------------------------------------ reading money and dates the way statements write them
const AMT = /^\(?-?\$?\s?\d{1,3}(?:,\d{3})*\.\d{2}\)?(?:\s?(?:CR|DR|-))?$|^\(?-?\$?\s?\d+\.\d{2}\)?(?:\s?(?:CR|DR|-))?$/i;
function money(s) { s = String(s).trim(); const neg = /^\(|\)$|^-|-$|\bDR$/i.test(s) && !/\bCR$/i.test(s); const n = parseFloat(s.replace(/[^\d.]/g, "")); return isNaN(n) ? null : neg ? -n : n; }
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const DATE_RE = /^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$|^(\d{4})-(\d{2})-(\d{2})$|^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$|^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/;
function dateOf(s, year) { const m = DATE_RE.exec(String(s).trim()); if (!m) return null; let y, mo, d;
  if (m[1]) { mo = +m[1]; d = +m[2]; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : year; } else if (m[4]) { y = +m[4]; mo = +m[5]; d = +m[6]; }
  else if (m[7]) { mo = MON[m[7].toLowerCase()]; d = +m[8]; y = m[9] ? +m[9] : year; } else { d = +m[10]; mo = MON[m[11].toLowerCase()]; y = m[12] ? +m[12] : year; }
  if (!mo || mo > 12 || !d || d > 31) return null; return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }

// ------------------------------------------------------------------ PDF statements: words → lines → transactions
async function pdfLines(bytes) {
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise, lines = [];
  for (let p = 1; p <= doc.numPages; p++) { const pg = await doc.getPage(p), tc = await pg.getTextContent(), items = tc.items.filter(i => i.str.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width }));
    group(lines, items, p, 3); }
  return { doc, lines };
}
function group(lines, items, p, tol) { items.sort((a, b) => b.y - a.y || a.x - b.x); for (const it of items) { const L = lines.find(l => l.p === p && Math.abs(l.y - it.y) < tol); if (L) L.items.push(it); else lines.push({ p, y: it.y, items: [it] }); } }
function mergeLines(lines, gap = 4) {
  lines.forEach(l => { l.items.sort((a, b) => a.x - b.x); const merged = []; for (const it of l.items) { const last = merged[merged.length - 1]; if (last && it.x - (last.x + last.w) < gap && !AMT.test(it.s) && !AMT.test(last.s)) { last.s += (it.x - (last.x + last.w) > 1 ? " " : "") + it.s; last.w = it.x + it.w - last.x; } else merged.push({ ...it }); } l.items = merged; l.text = merged.map(i => i.s).join(" "); });
}
async function readPdf(bytes) {
  const { doc, lines } = await pdfLines(bytes); mergeLines(lines);
  if (!lines.some(l => /\d{1,2}[\/.-]\d{1,2}|\d+\.\d{2}/.test(l.text))) return { scanned: true, doc };
  return parseLines(lines);
}
function parseLines(lines) {
  const all = lines.map(l => l.text).join("\n");
  const ym = all.match(/(?:statement|period|through|to|ending|closing date)[^\n]{0,60}?\b(20\d{2})\b/i) || all.match(/\b(20\d{2})\b/); const year = ym ? +ym[1] : new Date().getFullYear();
  const bal = re => { const m = all.match(re); return m ? money(m[1]) : null; };
  const opening = bal(/(?:beginning|opening|previous|starting)\s+balance[^\n\d$(-]*(\(?-?\$?\s?[\d,]+\.\d{2}\)?)/i), closing = bal(/(?:ending|closing|new|current)\s+balance[^\n\d$(-]*(\(?-?\$?\s?[\d,]+\.\d{2}\)?)/i);
  // columns: if the statement has separate money-in / money-out columns, learn where they are from the header line
  let inX = null, outX = null, section = 0;
  const rows = [];
  for (const l of lines) {
    const t = l.text;
    const hIn = l.items.find(i => /^(deposits?|credits?|additions|money in|amount in)/i.test(i.s)), hOut = l.items.find(i => /^(withdrawals?|debits?|subtractions|payments|money out|amount out|checks)/i.test(i.s));
    if (hIn && hOut) { inX = hIn.x + hIn.w; outX = hOut.x + hOut.w; continue; }
    if (/^(deposits|credits|deposits and (other )?additions|other credits)\b/i.test(t) && !/total/i.test(t)) { section = 1; continue; }
    if (/^(withdrawals|debits|checks paid|electronic withdrawals|atm (and|&) debit card|other debits|fees|card purchases)/i.test(t) && !/total/i.test(t)) { section = -1; continue; }
    const first = l.items[0]?.s || "", date = dateOf(first, year) || dateOf(l.items.slice(0, 2).map(i => i.s).join(" "), year); const amts = l.items.filter(i => AMT.test(i.s));
    if (!date || !amts.length) { const prev = rows[rows.length - 1]; if (prev && !amts.length && !date && prev.p === l.p && Math.abs(prev.y - l.y) < 26 && t.length < 80 && !/balance|total|page \d/i.test(t)) prev.desc += " " + t; continue; }
    if (/(beginning|opening|ending|closing|previous) balance/i.test(t)) continue;
    const descItems = l.items.filter(i => i !== l.items[0] && !AMT.test(i.s) && !(dateOf(l.items.slice(0, 2).map(x => x.s).join(" "), year) && i === l.items[1]));
    let amount, balance = null, a1 = amts[0];
    if (amts.length >= 2) { a1 = amts[amts.length - 2]; balance = money(amts[amts.length - 1].s); }
    amount = money(a1.s);
    const ex = a1.x + a1.w;
    if (inX != null && outX != null && !/[-()]|CR|DR/i.test(a1.s)) amount = Math.abs(ex - inX) < Math.abs(ex - outX) ? Math.abs(amount) : -Math.abs(amount);
    else if (section && !/[-()]|CR|DR/i.test(a1.s)) amount = section * Math.abs(amount);
    rows.push({ id: uid(), date, desc: descItems.map(i => i.s).join(" ").trim() || "(no description)", amount, balance, p: l.p, y: l.y, signGuess: inX == null && !section && !/[-()]|CR|DR/i.test(a1.s) });
  }
  // when nothing told us the sign, use the running balance: it must go down for money out
  let prevBal = opening;
  for (const r of rows) { if (r.balance != null && prevBal != null && r.signGuess) { const d = +(r.balance - prevBal).toFixed(2); if (Math.abs(Math.abs(d) - Math.abs(r.amount)) < .011) { r.amount = d; r.signGuess = false; } } if (r.balance != null) prevBal = r.balance; }
  if (rows.length && rows.every(r => r.signGuess)) rows.forEach(r => { if (!/deposit|payroll|refund|credit|transfer from|interest/i.test(r.desc)) r.amount = -Math.abs(r.amount); });
  return { rows: rows.map(({ p, y, signGuess, ...r }) => ({ ...r, guess: signGuess })), opening, closing };
}
// ------------------------------------------------------------------ CSV and OFX/QFX (the bank's own downloads: the most reliable)
function csvRows(text) { const out = []; let row = [], cell = "", q = false; for (let i = 0; i < text.length; i++) { const c = text[i];
  if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; } else if (c === '"') q = true; else if (c === "," || c === "\t" || c === ";" && !text.includes(",")) { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); out.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); out.push(row); } return out.filter(r => r.some(x => x.trim())); }
function readCsv(text) {
  const R = csvRows(text); const hi = R.findIndex(r => r.some(c => /date/i.test(c)) && r.some(c => /amount|debit|credit|withdraw|deposit/i.test(c))); if (hi < 0) throw new Error("I couldn't find the Date and Amount columns in this file.");
  const H = R[hi].map(h => h.trim().toLowerCase()), col = re => H.findIndex(h => re.test(h));
  const cD = col(/date/), cDesc = [col(/description|payee|merchant|name|memo|details|transaction/)].filter(i => i >= 0)[0] ?? col(/./), cAmt = col(/^amount|amount$/), cOut = col(/debit|withdraw|money out|paid out/), cIn = col(/credit|deposit|money in|paid in/), cBal = col(/balance/), cCat = col(/category/);
  const year = new Date().getFullYear(), rows = [];
  for (const r of R.slice(hi + 1)) { const date = dateOf(r[cD], year); if (!date) continue; let amount = cAmt >= 0 ? money(r[cAmt]) : (money(r[cIn]) || 0) - Math.abs(money(r[cOut]) || 0); if (amount == null) continue;
    if (cAmt >= 0 && cOut < 0 && /debit|withdraw/i.test(String(r[col(/type/)] || ""))) amount = -Math.abs(amount);
    rows.push({ id: uid(), date, desc: (r[cDesc] || "").trim(), amount, balance: cBal >= 0 ? money(r[cBal]) : null, bankCat: cCat >= 0 ? r[cCat] : "" }); }
  return { rows, opening: null, closing: null };
}
function readOfx(text) {
  const tag = (s, t) => (s.match(new RegExp(`<${t}>([^<\\r\\n]*)`, "i")) || [])[1]?.trim(); const rows = [];
  for (const m of text.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|<\/BANKTRANLIST>)/gi)) { const s = m[1], d = tag(s, "DTPOSTED") || ""; const amt = parseFloat(tag(s, "TRNAMT"));
    if (!d || isNaN(amt)) continue; rows.push({ id: uid(), date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, desc: [tag(s, "NAME"), tag(s, "MEMO")].filter(Boolean).join(" · "), amount: amt, balance: null }); }
  const lb = text.match(/<LEDGERBAL>[\s\S]*?<BALAMT>([-\d.]+)/i); return { rows, opening: null, closing: lb ? +lb[1] : null };
}
// photos and scans: OCR with Tesseract (vendored, runs here; nothing is uploaded). The picture is cleaned up first (grey, more contrast,
// big enough to read), every word comes back with its place, and then the very same row reader as the PDFs runs on them.
let worker = null;
async function ocrWorker(prog) {
  if (worker) return worker;
  if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/tesseract-7.0.0/tesseract.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const base = new URL("vendor/tesseract-7.0.0/", location.href).href;
  worker = await window.Tesseract.createWorker("eng", 1, { workerPath: base + "worker.min.js", corePath: base + "core", langPath: base + "lang", gzip: true, logger: m => m.status === "recognizing text" && prog?.(m.progress) });
  return worker;
}
function cleanUp(src, w0, h0) {                                    // grey + stretch the contrast + make it ~2400px wide
  const k = Math.min(3, 2400 / w0), c = document.createElement("canvas"); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data; let lo = 255, hi = 0; const g = new Uint8Array(d.length / 4);
  for (let i = 0; i < g.length; i++) { const v = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) | 0; g[i] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = Math.max(40, hi - lo - 30); for (let i = 0; i < g.length; i++) { const v = Math.max(0, Math.min(255, (g[i] - lo - 10) * 255 / span)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
  x.putImageData(im, 0, 0); return c;
}
async function ocrPage(canvas, p, lines, prog) {
  const w = await ocrWorker(prog), { data } = await w.recognize(canvas, {}, { blocks: true }), k = 612 / canvas.width, items = [];
  for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const ln of para.lines || []) for (const wd of ln.words || []) {
    const t = wd.text.trim(); if (!t || wd.confidence < 25) continue; const bb = wd.bbox; items.push({ s: t, x: bb.x0 * k, y: -((bb.y0 + bb.y1) / 2) * k, w: (bb.x1 - bb.x0) * k }); }
  group(lines, items, p, 4.5);
}
async function readImage(file, doc) {
  const lines = [], say = (n, of, f) => SEC.toast(`Reading ${of > 1 ? `page ${n} of ${of}` : "the picture"}… ${Math.round((f || 0) * 100)}%`, 60000);
  if (doc) { for (let p = 1; p <= doc.numPages; p++) { const pg = await doc.getPage(p), v = pg.getViewport({ scale: 3 }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height;
      await pg.render({ canvas: c, viewport: v }).promise; await ocrPage(cleanUp(c, c.width, c.height), p, lines, f => say(p, doc.numPages, f)); } }
  else { const url = URL.createObjectURL(file), img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That picture couldn't be opened (iPhone HEIC photos: share them as JPEG).")); i.src = url; });
    await ocrPage(cleanUp(img, img.naturalWidth, img.naturalHeight), 1, lines, f => say(1, 1, f)); URL.revokeObjectURL(url); }
  mergeLines(lines, 6); const r = parseLines(lines); r.rows.forEach(x => x.ocr = true); SEC.toast("Done reading. Please glance over the rows: reading pictures is never perfect.", 3500); return r;
}

// ------------------------------------------------------------------ checking: does it all add up?
function checks() {
  const rows = M.rows, sum = rows.reduce((t, r) => t + r.amount, 0), out = [];
  let prev = M.opening; rows.forEach(r => { r.off = false; if (r.balance != null && prev != null && Math.abs(prev + r.amount - r.balance) > .011) r.off = true; if (r.balance != null) prev = r.balance; if (r.guess) r.off = true; });
  if (M.opening != null && M.closing != null) { const calc = +(M.opening + sum).toFixed(2), ok = Math.abs(calc - M.closing) < .011;
    out.push(ok ? ["good", `Everything adds up: starting $${fmt(M.opening)} + money in − money out = ending $${fmt(M.closing)} ✓`] : ["bad", `Doesn't add up yet: starting $${fmt(M.opening)} + these rows = $${fmt(calc)}, but the statement ends at $${fmt(M.closing)} (off by $${fmt(Math.abs(calc - M.closing))}). Check the highlighted rows.`]); }
  else out.push(["meh", "The statement's starting and ending balances weren't found, so the total can't be double-checked: glance over the rows."]);
  const off = rows.filter(r => r.off).length; if (off) out.push(["bad", `${off} row${off > 1 ? "s" : ""} highlighted: the running balance doesn't follow, or I wasn't sure if it was money in or out.`]);
  return out;
}
const fmt = n => (Math.abs(n)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ------------------------------------------------------------------ the page
const ui = {};
function mount(el) {
  el.innerHTML = `<style>
  #mw{width:100%;height:100%;overflow:auto;padding:18px 26px 80px}
  .steps{display:flex;gap:10px;margin:0 0 18px;flex-wrap:wrap}.stp{flex:1;min-width:180px;padding:12px 16px;border-radius:14px;border:2px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24);cursor:pointer}
  .stp b{font-size:17px}.stp.on{border-color:var(--t-acc,#39d0d8)}.stp.done{opacity:.75}.stp .n{display:inline-flex;width:26px;height:26px;border-radius:50%;background:var(--t-acc,#39d0d8);color:#022;font-weight:800;align-items:center;justify-content:center;margin-right:8px}
  #mdrop{border:3px dashed var(--t-line,#2c3646);border-radius:22px;padding:50px 30px;text-align:center;cursor:pointer;max-width:820px;margin:20px auto;line-height:1.6}
  #mdrop.over{border-color:var(--t-acc,#39d0d8);background:color-mix(in srgb,var(--t-acc,#39d0d8) 8%,transparent)}#mdrop b{font-size:22px}
  .chk{padding:10px 14px;border-radius:12px;margin:6px 0;border:2px solid var(--t-line,#2c3646)}.chk.good{border-color:#3fbf6f}.chk.bad{border-color:#ff6b6b}.chk.meh{border-color:#e8b64c}
  #mt{border-collapse:collapse;width:100%;font-size:13.5px;margin-top:10px}#mt th{position:sticky;top:-18px;background:var(--t-panel,#161b24);text-align:left;padding:7px 8px;font:700 12px "Segoe UI";letter-spacing:.06em;color:var(--t-dim,#93a0b4)}
  #mt td{padding:4px 6px;border-bottom:1px solid var(--t-line,#2c3646)}#mt tr.off td{background:color-mix(in srgb,#ff6b6b 16%,transparent)}
  #mt input,#mt select{background:transparent;border:1px solid transparent;border-radius:6px;padding:3px 5px;width:100%}#mt input:hover,#mt input:focus,#mt select:hover{border-color:var(--t-line,#2c3646)}
  #mt .in{color:#3fbf6f;font-weight:600}#mt .out{color:inherit}.num{text-align:right}
  .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:10px 0 18px}.kpi{background:var(--t-panel,#161b24);border:1px solid var(--t-line,#2c3646);border-radius:14px;padding:12px 16px}.kpi b{display:block;font-size:24px}.kpi span{font-size:12.5px;color:var(--t-dim,#93a0b4)}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:18px}@media(max-width:1000px){.two{grid-template-columns:1fr}}
  .box{background:var(--t-panel,#161b24);border:1px solid var(--t-line,#2c3646);border-radius:14px;padding:12px 16px}.box h3{margin:0 0 10px;font-size:15px}
  .bars div{display:grid;grid-template-columns:130px 1fr 90px;gap:8px;align-items:center;margin:5px 0;font-size:13px}.bars i{display:block;height:14px;border-radius:7px;background:var(--t-acc,#39d0d8)}
  </style><div id="mw"></div><input type="file" id="mfile" accept=".pdf,.csv,.tsv,.txt,.ofx,.qfx,image/*" multiple hidden>`;
  ui.w = $("#mw"); ui.f = $("#mfile");
  ui.f.onchange = () => { const fs = [...ui.f.files]; ui.f.value = ""; if (fs.length) take(fs); };
  ui.w.addEventListener("click", e => { const m = e.target.closest("[data-mode]")?.dataset.mode; if (m) { M.mode = m; kv("m", M); draw(); } });
  loaded.then(() => { SEC.hist.start(TAB, M.rows.length || M.docs.length ? "Your money" : "Start", snap()); draw(); });
}
async function take(files) {
  ui.w.querySelector("#mdrop")?.classList.add("over"); let added = 0, notes = [];
  for (const f of files) {
    try { let r;
      if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) { r = await readPdf(new Uint8Array(await f.arrayBuffer())); if (r.scanned) r = await readImage(f, r.doc); }
      else if (/\.(ofx|qfx)$/i.test(f.name)) r = readOfx(await f.text());
      else if (/^image\//.test(f.type)) r = await readImage(f);
      else r = readCsv(await f.text());
      if (!r.rows.length) { notes.push(`${f.name}: no transactions found`); continue; }
      const seen = new Set(M.rows.map(x => x.date + "|" + x.amount + "|" + key(x.desc))); let n = 0;
      for (const x of r.rows) { const k = x.date + "|" + x.amount + "|" + key(x.desc); if (seen.has(k)) continue; seen.add(k); x.cat = categorize(x); x.src = f.name; M.rows.push(x); n++; }
      if (r.opening != null && M.opening == null) M.opening = r.opening; if (r.closing != null) M.closing = r.closing;
      M.source = M.source ? M.source + ", " + f.name : f.name; added += n; if (n < r.rows.length) notes.push(`${f.name}: ${r.rows.length - n} already here, skipped`);
    } catch (e) { console.error(e); notes.push(`${f.name}: ${e.message}`); }
  }
  M.rows.sort((a, b) => a.date.localeCompare(b.date)); if (added) { matchBank(); M.stage = 2; step(`Read ${added} transactions`); }
  draw(); SEC.toast(added ? `Found <b>${added}</b> transactions.${notes.length ? "<br>" + notes.map(esc).join("<br>") : ""}` : notes.map(esc).join("<br>") || "Nothing found.", added ? 3500 : 7000);
}
const modeBar = () => { const due = (M.docs || []).filter(d => d.type === "bill" && !d.paid).length;
  return `<div class="mmode"><button class="${M.mode !== "docs" ? "on" : ""}" data-mode="bank">🏦 Bank statements</button><button class="${M.mode === "docs" ? "on" : ""}" data-mode="docs">🧾 Receipts & bills${due ? ` <span class="mbadge">${due} to pay</span>` : ""}</button></div>`; };
function draw() {
  if (M.mode === "docs") return drawDocs();
  const st = M.stage || 1;
  let h = modeBar() + `<div class="steps">${[["Drop it", "a bank statement (PDF), the bank's download (CSV / OFX) or a photo"], ["Check it", "only the highlighted bits need a look"], ["Done", "where your money went, and a spreadsheet"]].map(([b, s], i) => `<div class="stp ${st === i + 1 ? "on" : st > i + 1 ? "done" : ""}" data-st="${i + 1}"><b><span class="n">${st > i + 1 ? "✓" : i + 1}</span>${b}</b><div class="dim" style="font-size:12.5px;margin-top:4px">${s}</div></div>`).join("")}</div>`;
  if (st === 1) h += `<div id="mdrop"><b>Drop a bank statement here</b><br>or click to pick one. Several months at once is fine.<br><span class="dim">PDF statements, the bank's CSV or OFX/QFX download, or a photo or scan of one. Nothing leaves this computer.</span>${M.rows.length ? `<br><br><button class="btn" data-go="2">Keep going with the ${M.rows.length} transactions already here →</button>` : ""}</div>
    <p class="dim" style="max-width:820px;margin:0 auto;font-size:13px">Tip: on your bank's website, look for <b>Statements</b> (a PDF) or <b>Download transactions</b> (choose CSV). Those read perfectly.</p>`;
  if (st === 2) { const C = checks();
    h += C.map(([k, t]) => `<div class="chk ${k}">${k === "good" ? "✅" : k === "bad" ? "⚠" : "ℹ"} ${esc(t)}</div>`).join("");
    h += `<div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap"><span class="dim">Starting balance</span><input type="number" step="0.01" id="mop" value="${M.opening ?? ""}" style="width:120px"><span class="dim">Ending balance</span><input type="number" step="0.01" id="mcl" value="${M.closing ?? ""}" style="width:120px"><span class="sp" style="flex:1"></span><button class="btn" data-go="1">＋ Add another statement</button><button class="btn go" data-go="3">Looks right → Done</button></div>
    <table id="mt"><tr><th style="width:110px">Date</th><th>What</th><th style="width:170px">Kind</th><th class="num" style="width:110px">Money in</th><th class="num" style="width:110px">Money out</th><th class="num" style="width:100px">Balance</th><th style="width:30px"></th></tr>
    ${M.rows.map(r => `<tr class="${r.off ? "off" : ""}" data-r="${r.id}"><td><input type="date" data-f="date" value="${r.date}"></td><td><input data-f="desc" value="${esc(r.desc)}"></td>
      <td><select data-f="cat">${CATS.map(c => `<option ${c === r.cat ? "selected" : ""}>${c}</option>`).join("")}</select></td>
      <td class="num"><input class="num in" data-f="in" value="${r.amount > 0 ? fmt(r.amount) : ""}"></td><td class="num"><input class="num out" data-f="out" value="${r.amount < 0 ? fmt(r.amount) : ""}"></td>
      <td class="num dim">${r.balance != null ? fmt(r.balance) : ""}</td><td><button class="cb" data-del="${r.id}" title="Remove this row">✕</button></td></tr>`).join("")}</table>
    <p class="dim" style="font-size:12.5px">Change a row's kind and I'll remember it for that shop next time. Money that came in goes in <b>Money in</b>; money that went out in <b>Money out</b>.</p>`; }
  if (st === 3) h += summary();
  ui.w.innerHTML = h; wire();
}
function wire() {
  const d = $("#mdrop", ui.w);
  if (d) { d.onclick = e => { if (!e.target.closest("[data-go]")) ui.f.click(); }; d.ondragover = e => { e.preventDefault(); d.classList.add("over"); }; d.ondragleave = () => d.classList.remove("over"); d.ondrop = e => { e.preventDefault(); d.classList.remove("over"); take([...e.dataTransfer.files]); }; }
  ui.w.querySelectorAll("[data-st]").forEach(s => s.onclick = () => { const n = +s.dataset.st; if (n > 1 && !M.rows.length) return SEC.toast("Drop a statement first."); M.stage = n; draw(); });
  ui.w.querySelectorAll("[data-go]").forEach(b => b.onclick = e => { e.stopPropagation(); M.stage = +b.dataset.go; kv("m", M); draw(); });
  $("#mop", ui.w)?.addEventListener("change", e => { M.opening = e.target.value === "" ? null : +e.target.value; step("Starting balance"); draw(); });
  $("#mcl", ui.w)?.addEventListener("change", e => { M.closing = e.target.value === "" ? null : +e.target.value; step("Ending balance"); draw(); });
  ui.w.querySelectorAll("#mt [data-f]").forEach(i => i.addEventListener("change", () => { const r = M.rows.find(x => x.id === i.closest("tr").dataset.r), f = i.dataset.f;
    if (f === "date") r.date = i.value; if (f === "desc") r.desc = i.value;
    if (f === "in") { const v = money(i.value); if (v != null) r.amount = Math.abs(v); r.guess = false; } if (f === "out") { const v = money(i.value); if (v != null) r.amount = -Math.abs(v); r.guess = false; }
    if (f === "cat") { r.cat = i.value; const k = key(r.desc); if (k) { M.learned[k] = r.cat; let n = 0; M.rows.forEach(x => { if (x !== r && key(x.desc) === k && x.cat !== r.cat) { x.cat = r.cat; n++; } }); SEC.toast(`I'll remember: <b>${esc(k)}</b> → ${esc(r.cat)}${n ? ` (changed ${n} more)` : ""}`); } }
    step(f === "cat" ? "Kind: " + r.cat : "Fixed a row"); draw(); }));
  ui.w.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { M.rows = M.rows.filter(x => x.id !== b.dataset.del); step("Removed a row"); draw(); });
  $("#msheet", ui.w)?.addEventListener("click", toSheets); $("#mxl", ui.w)?.addEventListener("click", toExcel); $("#mclear", ui.w)?.addEventListener("click", () => { if (!confirm("Start over with no transactions? (Undo brings them back.)")) return; M = { ...M, rows: [], opening: null, closing: null, source: "", stage: 1 }; step("Started over"); draw(); });
}

// ------------------------------------------------------------------ 3 done: where the money went
function analyse() {
  const rows = M.rows, inc = rows.filter(r => r.amount > 0 && r.cat !== "Transfers"), out = rows.filter(r => r.amount < 0 && r.cat !== "Transfers");
  const byCat = {}; out.forEach(r => byCat[r.cat] = (byCat[r.cat] || 0) - r.amount);
  const byMonth = {}; rows.forEach(r => { if (r.cat === "Transfers") return; const m = r.date.slice(0, 7); (byMonth[m] ||= { in: 0, out: 0 }); r.amount > 0 ? byMonth[m].in += r.amount : byMonth[m].out -= r.amount; });
  const groups = {}; out.forEach(r => (groups[key(r.desc)] ||= []).push(r));
  const subs = Object.entries(groups).filter(([k, g]) => k && g.length >= 2 && new Set(g.map(r => r.date.slice(0, 7))).size >= 2 && Math.max(...g.map(r => -r.amount)) <= Math.min(...g.map(r => -r.amount)) * 1.15).map(([k, g]) => ({ k, each: -g[g.length - 1].amount, n: g.length }))
    .concat(Object.entries(groups).filter(([k, g]) => g[0].cat === "Subscriptions" && !(g.length >= 2 && new Set(g.map(r => r.date.slice(0, 7))).size >= 2)).map(([k, g]) => ({ k, each: -g[g.length - 1].amount, n: g.length, one: true })));
  const tax = rows.filter(r => MAYBE_TAX.has(r.cat));
  return { tin: inc.reduce((t, r) => t + r.amount, 0), tout: out.reduce((t, r) => t - r.amount, 0), byCat, byMonth, subs, tax };
}
function summary() {
  const A = analyse(), cats = Object.entries(A.byCat).sort((a, b) => b[1] - a[1]), mx = cats[0]?.[1] || 1, months = Object.keys(A.byMonth).sort();
  return `<div class="cards"><div class="kpi"><span>Money in</span><b style="color:#3fbf6f">$${fmt(A.tin)}</b></div><div class="kpi"><span>Money out</span><b>$${fmt(A.tout)}</b></div><div class="kpi"><span>${A.tin >= A.tout ? "Left over" : "Spent more than came in"}</span><b style="color:${A.tin >= A.tout ? "#3fbf6f" : "#ff6b6b"}">$${fmt(A.tin - A.tout)}</b></div><div class="kpi"><span>Transactions</span><b>${M.rows.length}</b><span>${esc(M.source)}</span></div></div>
  <div style="display:flex;gap:8px;margin:0 0 16px;flex-wrap:wrap"><button class="btn go" id="msheet">▦ Open it in Sheets (live formulas)</button><button class="btn" id="mxl">Save as Excel</button><button class="btn" data-go="2">← Back to the rows</button><button class="btn" data-go="1">＋ Add another statement</button><span style="flex:1"></span><button class="btn" id="mclear">Start over</button></div>
  <div class="two"><div class="box"><h3>Where the money went</h3><div class="bars">${cats.map(([c, v]) => `<div><span>${esc(c)}</span><i style="width:${Math.max(2, v / mx * 100)}%"></i><b class="num">$${fmt(v)}</b></div>`).join("") || `<p class="dim">No spending found.</p>`}</div></div>
  <div class="box"><h3>Month by month</h3><table style="width:100%;font-size:13.5px;border-collapse:collapse">${months.map(m => { const v = A.byMonth[m]; return `<tr><td style="padding:4px 0">${new Date(m + "-15").toLocaleDateString(undefined, { month: "long", year: "numeric" })}</td><td class="num" style="color:#3fbf6f">+$${fmt(v.in)}</td><td class="num">−$${fmt(v.out)}</td><td class="num" style="color:${v.in >= v.out ? "#3fbf6f" : "#ff6b6b"}">${v.in >= v.out ? "+" : "−"}$${fmt(v.in - v.out)}</td></tr>`; }).join("")}</table></div>
  <div class="box"><h3>🔁 Subscriptions and repeat bills</h3>${A.subs.length ? A.subs.map(s => `<div style="display:flex;justify-content:space-between;margin:4px 0"><span>${esc(s.k)}${s.one ? ` <span class="dim">(seen once so far)</span>` : ` <span class="dim">×${s.n}</span>`}</span><b>$${fmt(s.each)}</b></div>`).join("") + `<p class="dim" style="font-size:12.5px">About <b>$${fmt(A.subs.reduce((t, s) => t + s.each, 0))}</b> a month. Any you forgot you had?</p>` : `<p class="dim">None found yet (they show once two months are in).</p>`}</div>
  <div class="box"><h3>🧾 Maybe useful at tax time</h3>${A.tax.length ? A.tax.slice(0, 30).map(r => `<div style="display:flex;justify-content:space-between;margin:3px 0;font-size:13.5px"><span>${r.date} · ${esc(r.desc.slice(0, 40))} <span class="dim">(${r.cat})</span></span><b>$${fmt(Math.abs(r.amount))}</b></div>`).join("") + `<p class="dim" style="font-size:12.5px">Giving, medical and tax payments can matter for taxes. The Tax tab will use these.</p>` : `<p class="dim">Nothing that looks tax-related.</p>`}</div></div>`;
}
function workbook() {
  const rows = M.rows, n = rows.length + 1, T = {}, S = {};
  [["A1", "Date"], ["B1", "What"], ["C1", "Kind"], ["D1", "Money in"], ["E1", "Money out"], ["F1", "Balance"], ["G1", "Month"]].forEach(([a, v]) => T[a] = { v, s: { b: true, bg: "#eef2f7" } });
  rows.forEach((r, i) => { const k = i + 2; T["A" + k] = { v: r.date }; T["B" + k] = { v: r.desc }; T["C" + k] = { v: r.cat }; if (r.amount > 0) T["D" + k] = { v: String(r.amount), s: { nf: "cur" } }; if (r.amount < 0) T["E" + k] = { v: String(-r.amount), s: { nf: "cur" } }; if (r.balance != null) T["F" + k] = { v: String(r.balance), s: { nf: "cur" } }; T["G" + k] = { v: `=IF(C${k}="Transfers","",LEFT(A${k},7))` }; });   // the month (transfers left out, live)
  [["A1", "Kind"], ["B1", "Spent"], ["C1", "Came in"]].forEach(([a, v]) => S[a] = { v, s: { b: true, bg: "#eef2f7" } });
  const cats = [...new Set(rows.map(r => r.cat))].sort((a, b) => CATS.indexOf(a) - CATS.indexOf(b));
  cats.forEach((c, i) => { const k = i + 2; S["A" + k] = { v: c }; S["B" + k] = { v: `=SUMIF(Transactions!C2:C${n},A${k},Transactions!E2:E${n})`, s: { nf: "cur" } }; S["C" + k] = { v: `=SUMIF(Transactions!C2:C${n},A${k},Transactions!D2:D${n})`, s: { nf: "cur" } }; });
  const e = cats.length + 3; S["A" + e] = { v: "Total (transfers left out)", s: { b: true } }; S["B" + e] = { v: `=SUM(B2:B${e - 2})-SUMIF(A2:A${e - 2},"Transfers",B2:B${e - 2})`, s: { b: true, nf: "cur" } }; S["C" + e] = { v: `=SUM(C2:C${e - 2})-SUMIF(A2:A${e - 2},"Transfers",C2:C${e - 2})`, s: { b: true, nf: "cur" } };
  S["A" + (e + 2)] = { v: "Left over", s: { b: true } }; S["B" + (e + 2)] = { v: `=C${e}-B${e}`, s: { b: true, nf: "cur" } };
  const months = [...new Set(rows.map(r => r.date.slice(0, 7)))].sort(), mo = e + 4; S["A" + mo] = { v: "Month", s: { b: true, bg: "#eef2f7" } }; S["B" + mo] = { v: "Spent", s: { b: true, bg: "#eef2f7" } }; S["C" + mo] = { v: "Came in", s: { b: true, bg: "#eef2f7" } };
  months.forEach((m, i) => { const k = mo + 1 + i; S["A" + k] = { v: m }; S["B" + k] = { v: `=SUMIF(Transactions!G2:G${n},A${k},Transactions!E2:E${n})`, s: { nf: "cur" } }; S["C" + k] = { v: `=SUMIF(Transactions!G2:G${n},A${k},Transactions!D2:D${n})`, s: { nf: "cur" } }; });
  const sheet = (name, cells, cw, rowsN) => ({ id: uid(), name, cells, cw, rows: Math.max(100, rowsN + 20), cols: 26, charts: [] });
  const sum = sheet("Summary", S, { A: 170, B: 120, C: 120 }, mo + months.length + 2); sum.charts.push({ id: uid(), range: `A1:B${cats.length + 1}`, type: "bar", x: 470, y: 20, w: 520, h: 320, title: "Where the money went" });
  return { name: "Money " + (months[0] || "") + (months.length > 1 ? " to " + months[months.length - 1] : ""), cur: 0, sheets: [sum, sheet("Transactions", T, { A: 110, B: 300, C: 140, D: 110, E: 110, F: 110, G: 90 }, n)] };
}
function toSheets() { if (!window.SEC_SHEETS?.load) return SEC.toast("Sheets isn't loaded."); window.SEC_SHEETS.load(workbook()); document.querySelector('[data-tab="sheets"]')?.click(); SEC.toast("Here it is in Sheets: change a kind on the Transactions sheet and the Summary updates.", 5000); }
async function toExcel() { if (!window.SEC_SHEETS?.load) return; const keep = window.SEC_SHEETS.D; window.SEC_SHEETS.load(workbook(), true); try { const b = await window.SEC_SHEETS.toXlsx(); SEC.save(new Blob([b], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), (workbook().name || "Money") + ".xlsx"); } finally { window.SEC_SHEETS.load(keep, true); } }

// ================================================================== 🧾 RECEIPTS & BILLS (24 Nov): drop photos or PDFs of receipts,
// invoices and bills → who, when, total, tax, how it was paid; bills also get their number, due date and amount due. Each is matched
// to the bank rows (same amount within a few days = "✓ in the bank", and a bill found there counts as paid). Unpaid bills show in the
// Brief under "Bills to pay". An expense log for taxes and reimbursements, in Sheets or Excel. Originals are kept here to look at.
const fput = async (id, blob) => { const d = await db(); return new Promise(ok => { const t = d.transaction("files", "readwrite"); t.objectStore("files").put(blob, id); t.oncomplete = ok; t.onerror = ok; }); };
const fget = async id => { const d = await db(); return new Promise(ok => { const q = d.transaction("files").objectStore("files").get(id); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); };
const furls = new Map(); const furl = async id => { if (!furls.has(id)) { const b = await fget(id); furls.set(id, b ? URL.createObjectURL(b) : ""); } return furls.get(id); };
{ const st = document.createElement("style"); st.textContent = `.mmode{display:inline-flex;border:1px solid var(--t-line,#2c3646);border-radius:999px;overflow:hidden;margin:0 0 14px}.mmode button{border:0;background:none;padding:7px 16px;cursor:pointer;font-weight:600}.mmode button.on{background:var(--t-acc,#39d0d8);color:#022}
.mbadge{background:#ff6b6b;color:#fff;border-radius:999px;padding:0 7px;font-size:11px;margin-left:4px}
#dt{border-collapse:collapse;width:100%;font-size:13.5px}#dt th{text-align:left;padding:7px 6px;font:700 12px "Segoe UI";letter-spacing:.06em;color:var(--t-dim,#93a0b4);border-bottom:1px solid var(--t-line,#2c3646)}
#dt td{padding:5px 6px;border-bottom:1px solid var(--t-line,#2c3646);vertical-align:middle}#dt tr.off td{background:color-mix(in srgb,#ff6b6b 14%,transparent)}#dt tr.late td{background:color-mix(in srgb,#e8b64c 16%,transparent)}
#dt input,#dt select{background:transparent;border:1px solid transparent;border-radius:6px;padding:3px 5px;width:100%}#dt input:hover,#dt input:focus,#dt select:hover{border-color:var(--t-line,#2c3646)}
#dt img{width:46px;height:46px;object-fit:cover;border-radius:6px;cursor:zoom-in;background:#fff}.dok{color:#3fbf6f;font-size:12px;white-space:nowrap}
#ddrop{border:3px dashed var(--t-line,#2c3646);border-radius:18px;padding:26px;text-align:center;cursor:pointer;margin:0 0 16px}#ddrop.over{border-color:var(--t-acc,#39d0d8)}
#dview{position:fixed;inset:0;background:#000d;z-index:95;display:none;align-items:center;justify-content:center}#dview.on{display:flex}#dview img,#dview iframe{max-width:92vw;max-height:92vh;background:#fff}#dview iframe{width:80vw;height:90vh;border:0}`; document.head.appendChild(st); }

// words → the lines of a document, whatever it is: a text PDF, a scanned PDF or a photo
async function docLines(file) {
  if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) {
    const bytes = new Uint8Array(await file.arrayBuffer()), { doc, lines } = await pdfLines(bytes); mergeLines(lines);
    if (lines.some(l => /\d+\.\d{2}/.test(l.text))) return { lines, how: "text" };
    const L = []; for (let p = 1; p <= Math.min(doc.numPages, 3); p++) { const pg = await doc.getPage(p), v = pg.getViewport({ scale: 3 }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; await pg.render({ canvas: c, viewport: v }).promise; await ocrPage(cleanUp(c, c.width, c.height), p, L, f => SEC.toast(`Reading ${esc(file.name)}… ${Math.round(f * 100)}%`, 60000)); }
    mergeLines(L, 6); return { lines: L, how: "ocr" };
  }
  const url = URL.createObjectURL(file), img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That picture couldn't be opened (iPhone HEIC photos: share them as JPEG).")); i.src = url; });
  const L = []; await ocrPage(cleanUp(img, img.naturalWidth, img.naturalHeight), 1, L, f => SEC.toast(`Reading ${esc(file.name)}… ${Math.round(f * 100)}%`, 60000)); URL.revokeObjectURL(url); mergeLines(L, 6); return { lines: L, how: "ocr" };
}
// a receipt or a bill, read from its lines
const DATE_ANY = /\b(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4})\b/i;
const amtIn = t => { const m = [...String(t).matchAll(/\(?-?\$?\s?\d{1,3}(?:,\d{3})*\.\d{2}\)?|\(?-?\$?\s?\d+\.\d{2}\)?/g)]; return m.length ? money(m[m.length - 1][0]) : null; };
function parseDoc(lines, name) {
  const T = lines.map(l => l.text.trim()).filter(Boolean), all = T.join("\n"), year = new Date().getFullYear();
  const bill = /\binvoice\b|amount due|balance due|total due|due date|payment due|pay by|bill to|account (number|no)|statement date|minimum payment/i.test(all);
  const find = re => { for (const t of T) if (re.test(t)) { const a = amtIn(t); if (a != null) return { a, t }; } return null; };
  const dateIn = t => { const m = t.match(DATE_ANY); return m ? dateOf(m[1].replace(/,/g, "").replace(/(\d{1,2})[.-](\d{1,2})[.-]/, "$1/$2/"), year) || dateOf(m[1].replace(",", ""), year) : null; };
  // the total: the biggest amount on a "total / amount due / balance" line that isn't a subtotal or tax
  const totals = T.filter(t => /(grand\s*)?total|amount\s*(due|paid)|balance\s*due|total\s*due|you paid|charged|new balance/i.test(t) && !/sub\s*-?\s*total|tax|savings|discount|items?\s*sold|tip guide/i.test(t)).map(amtIn).filter(v => v != null);
  const total = totals.length ? Math.max(...totals.map(Math.abs)) : null, sub = find(/sub\s*-?\s*total/i)?.a ?? null;
  const taxes = T.filter(t => /\b(sales\s*)?tax\b|\bgst\b|\bvat\b|\bget\b/i.test(t) && !/tax\s*(id|#|no|exempt)|before tax|pre-?tax|total/i.test(t)).map(amtIn).filter(v => v != null && v < (total || 1e9));
  const tax = taxes.length ? +taxes.reduce((t, v) => t + v, 0).toFixed(2) : null;
  // who it's from: a store we know, else the first real line at the top
  let from = ""; for (const [, re] of RULES) { const m = all.match(re); if (m && m.index < 400) { from = T.find(t => t.toLowerCase().includes(m[0].toLowerCase())) || m[0]; break; } }
  // otherwise: the first real name at the top-left (the words "invoice"/"receipt" taken out; never the "bill to" customer)
  if (!from) { const cands = lines.slice(0, 10).flatMap(l => l.items.map(i => i.s)).map(s => s.replace(/\b(tax\s+)?(invoice|receipt|statement|bill)\b/gi, "").trim());
    from = cands.find(t => /[a-z]{3}/i.test(t) && !DATE_ANY.test(t) && !/^(bill|ship|sold|remit)\s*to|^customer|^page|thank|welcome|store\s*#|tel|phone|www|http|^#|^date|^due|^no\.?\s/i.test(t) && t.replace(/[^a-z]/gi, "").length >= 4) || name.replace(/\.[^.]+$/, ""); }
  from = from.replace(/\b(tax\s+)?(invoice|receipt|statement)\b/gi, " ").trim().replace(/\s{2,}.*/, "").replace(/\s*#?\d{3,}.*$/, "").slice(0, 60).trim();
  let date = null, due = null; for (const t of T) { const d = dateIn(t); if (!d) continue; if (/due|pay by/i.test(t)) due ||= d; else if (!/period|from|through|expires?|exp\b/i.test(t)) date ||= d; }
  const pay = (all.match(/\b(visa|master\s?card|amex|american express|discover|debit|cash|apple pay|google pay|check|ach)\b/i) || [])[1] || "", last4 = (all.match(/(?:\*{2,}|x{2,}|ending in\s*)(\d{4})\b/i) || [])[1] || "";
  const no = bill ? ((all.match(/(?:invoice|bill|account)\s*(?:#|no\.?|number)\s*[:\-]?\s*([A-Z0-9][\w-]{2,})/i) || [])[1] || "") : "";
  const items = []; if (!bill) for (const l of lines) { const a = amtIn(l.text); if (a == null || /total|tax|change|cash|visa|master|debit|balance|tend|amount/i.test(l.text)) continue; const d = l.text.replace(/\(?-?\$?\s?[\d,]+\.\d{2}\)?.*$/, "").trim(); if (d.length > 1 && items.length < 40) items.push({ d, a }); }
  const d = { id: uid(), type: bill ? "bill" : "receipt", from, date, due, total, sub, tax, pay: [pay, last4 && "•" + last4].filter(Boolean).join(" "), no, items, paid: !bill };
  d.cat = categorize({ desc: from + " " + T.slice(0, 4).join(" "), amount: -1 });
  d.flags = []; if (total == null) d.flags.push("No total found: please type it in"); if (sub != null && tax != null && total != null && Math.abs(sub + tax - total) > .02 && !/tip|gratuity/i.test(all)) d.flags.push(`Subtotal $${fmt(sub)} + tax $${fmt(tax)} isn't the total $${fmt(total)}: check it`);
  if (!date) d.flags.push("No date found"); if (bill && !due) d.flags.push("No due date found");
  return d;
}
function matchBank() {                                             // a receipt/bill whose amount shows up in the bank within a few days
  for (const d of M.docs) { d.bank = null; if (d.total == null) continue;
    const hit = M.rows.find(r => Math.abs(Math.abs(r.amount) - d.total) < .011 && r.amount < 0 && (!d.date || Math.abs(new Date(r.date) - new Date(d.date)) <= (d.type === "bill" ? 45 : 6) * 864e5));
    if (hit) { d.bank = hit.date; if (d.type === "bill" && !d.paidSet) d.paid = true; } }
}
async function takeDocs(files) {
  let n = 0, notes = [];
  for (const f of files) {
    try { if (/\.(csv|ofx|qfx)$/i.test(f.name)) { notes.push(`${f.name}: that's a bank file: use Bank statements`); continue; }
      const { lines, how } = await docLines(f), d = parseDoc(lines, f.name); d.file = uid(); d.ftype = f.type || (/\.pdf$/i.test(f.name) ? "application/pdf" : "image/jpeg"); d.fname = f.name; d.how = how;
      if (M.docs.some(x => x.total === d.total && x.date === d.date && x.from === d.from)) { notes.push(`${f.name}: already here`); continue; }
      await fput(d.file, f); M.docs.unshift(d); n++;
    } catch (e) { console.error(e); notes.push(`${f.name}: ${e.message}`); }
  }
  matchBank(); if (n) step(`Read ${n} receipt${n > 1 ? "s" : ""} / bill${n > 1 ? "s" : ""}`); draw();
  SEC.toast(n ? `Read <b>${n}</b>. Glance over the highlighted ones.${notes.length ? "<br>" + notes.map(esc).join("<br>") : ""}` : notes.map(esc).join("<br>") || "Nothing read.", 5000);
}
const todayS = () => new Date().toLocaleDateString("en-CA"), daysTo = d => Math.round((new Date(d + "T12:00") - new Date(todayS() + "T12:00")) / 864e5);
function billsDue() { return (M.docs || []).filter(d => d.type === "bill" && !d.paid).sort((a, b) => (a.due || "9").localeCompare(b.due || "9")); }
async function drawDocs() {
  const D = M.docs || [], R = D.filter(d => d.type === "receipt"), B = billsDue(), month = todayS().slice(0, 7);
  const spent = R.filter(d => (d.date || "").startsWith(month)).reduce((t, d) => t + (d.total || 0), 0), taxPaid = R.reduce((t, d) => t + (d.tax || 0), 0), owe = B.reduce((t, d) => t + (d.total || 0), 0), next = B.find(d => d.due);
  let h = modeBar() + `<div id="ddrop"><b style="font-size:18px">Drop receipts, invoices and bills here</b><br><span class="dim">Photos from your phone, scans or PDFs, several at once. They're read right here: nothing is uploaded.</span></div>
  <div class="cards"><div class="kpi"><span>Receipts this month</span><b>$${fmt(spent)}</b></div><div class="kpi"><span>Sales tax you paid (all receipts)</span><b>$${fmt(taxPaid)}</b></div>
  <div class="kpi"><span>Bills to pay</span><b style="color:${owe ? "#ff6b6b" : "#3fbf6f"}">$${fmt(owe)}</b><span>${B.length} bill${B.length === 1 ? "" : "s"}</span></div><div class="kpi"><span>Next due</span><b style="font-size:18px">${next ? esc(next.from) : "—"}</b><span>${next ? (daysTo(next.due) < 0 ? `⚠ ${-daysTo(next.due)} days late` : daysTo(next.due) === 0 ? "due today" : `in ${daysTo(next.due)} days · ${next.due}`) : ""}</span></div></div>
  <div style="display:flex;gap:8px;margin:0 0 10px;flex-wrap:wrap"><button class="btn go" id="dsheet">▦ Expense log in Sheets</button><button class="btn" id="dxl">Save as Excel</button><span class="dim" style="align-self:center;font-size:12.5px">${M.rows.length ? `Matched against ${M.rows.length} bank rows.` : "Add bank statements too, and receipts get matched to them."}</span></div>`;
  if (!D.length) h += `<div class="empty dim" style="padding:30px;text-align:center">Nothing here yet. Drop a receipt (a phone photo is fine) or a bill.</div>`;
  else h += `<table id="dt"><tr><th style="width:56px"></th><th style="width:96px">Kind</th><th>From</th><th style="width:130px">Date</th><th class="num" style="width:100px">Total</th><th class="num" style="width:80px">Tax</th><th style="width:150px">Category</th><th style="width:130px">Due</th><th style="width:110px">Paid / bank</th><th style="width:30px"></th></tr>
    ${D.map(d => { const late = d.type === "bill" && !d.paid && d.due && daysTo(d.due) <= 3; return `<tr class="${d.flags?.length ? "off" : late ? "late" : ""}" data-d="${d.id}" title="${esc((d.flags || []).join(" · "))}">
      <td><img data-view="${d.id}" alt=""></td><td><select data-g="type"><option value="receipt" ${d.type === "receipt" ? "selected" : ""}>🧾 Receipt</option><option value="bill" ${d.type === "bill" ? "selected" : ""}>📄 Bill</option></select></td>
      <td><input data-g="from" value="${esc(d.from)}">${d.no ? `<div class="dim" style="font-size:11.5px;padding-left:6px">#${esc(d.no)}</div>` : ""}${d.pay ? `<div class="dim" style="font-size:11.5px;padding-left:6px">${esc(d.pay)}</div>` : ""}</td>
      <td><input type="date" data-g="date" value="${d.date || ""}"></td><td><input class="num" data-g="total" value="${d.total != null ? fmt(d.total) : ""}"></td><td><input class="num" data-g="tax" value="${d.tax != null ? fmt(d.tax) : ""}"></td>
      <td><select data-g="cat">${CATS.filter(c => c !== "Income").map(c => `<option ${c === d.cat ? "selected" : ""}>${c}</option>`).join("")}</select></td>
      <td>${d.type === "bill" ? `<input type="date" data-g="due" value="${d.due || ""}">` : ""}</td>
      <td>${d.type === "bill" ? `<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" data-g="paid" ${d.paid ? "checked" : ""} style="width:auto"> paid</label>` : ""}${d.bank ? `<div class="dok">✓ in the bank ${d.bank.slice(5)}</div>` : ""}</td>
      <td><button class="cb" data-ddel="${d.id}" title="Remove">✕</button></td></tr>`; }).join("")}</table>
    <p class="dim" style="font-size:12.5px">Highlighted rows need a look (hover for why). Change a category once and that shop is remembered.</p>`;
  ui.w.innerHTML = h + `<div id="dview"></div>`;
  for (const d of D) { const im = ui.w.querySelector(`img[data-view="${d.id}"]`); if (!im) continue; if (/^image/.test(d.ftype)) furl(d.file).then(u => im.src = u); else im.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='46' height='46'><rect width='46' height='46' fill='#eef2f7'/><text x='23' y='29' font-size='13' text-anchor='middle' font-family='Segoe UI' fill='#c0392b'>PDF</text></svg>`); }
  const dz = $("#ddrop", ui.w), pick = document.createElement("input"); pick.type = "file"; pick.multiple = true; pick.accept = "image/*,.pdf"; pick.onchange = () => takeDocs([...pick.files]);
  dz.onclick = () => pick.click(); dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); }; dz.ondragleave = () => dz.classList.remove("over"); dz.ondrop = e => { e.preventDefault(); dz.classList.remove("over"); takeDocs([...e.dataTransfer.files]); };
  ui.w.querySelectorAll("#dt [data-g]").forEach(i => i.addEventListener("change", () => { const d = M.docs.find(x => x.id === i.closest("tr").dataset.d), g = i.dataset.g;
    if (g === "total" || g === "tax") d[g] = money(i.value); else if (g === "paid") { d.paid = i.checked; d.paidSet = true; } else d[g] = i.value;
    if (g === "type") d.paid = d.type === "receipt" ? true : d.paid && d.paidSet;
    if (g === "cat") { const k = key(d.from); if (k) { M.learned[k] = d.cat; SEC.toast(`I'll remember: <b>${esc(k)}</b> → ${esc(d.cat)}`); } }
    d.flags = (d.flags || []).filter(f => !(g === "total" && /total/.test(f)) && !(g === "date" && /date/.test(f)) && !(g === "due" && /due/.test(f))); matchBank(); step("Fixed " + d.from); draw(); }));
  ui.w.querySelectorAll("[data-ddel]").forEach(b => b.onclick = () => { M.docs = M.docs.filter(x => x.id !== b.dataset.ddel); step("Removed a receipt"); draw(); });
  ui.w.querySelectorAll("img[data-view]").forEach(im => im.onclick = async () => { const d = M.docs.find(x => x.id === im.dataset.view), u = await furl(d.file), v = $("#dview", ui.w); v.innerHTML = /^image/.test(d.ftype) ? `<img src="${u}">` : `<iframe src="${u}"></iframe>`; v.classList.add("on"); v.onclick = () => v.classList.remove("on"); });
  $("#dsheet", ui.w).onclick = () => { if (!window.SEC_SHEETS?.load) return; window.SEC_SHEETS.load(docsWorkbook()); document.querySelector('[data-tab="sheets"]')?.click(); };
  $("#dxl", ui.w).onclick = async () => { const keep = window.SEC_SHEETS.D; window.SEC_SHEETS.load(docsWorkbook(), true); try { SEC.save(new Blob([await window.SEC_SHEETS.toXlsx()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "Expense log.xlsx"); } finally { window.SEC_SHEETS.load(keep, true); } };
}
function docsWorkbook() {
  const D = (M.docs || []).slice().sort((a, b) => (a.date || "").localeCompare(b.date || "")), n = D.length + 1, L = {}, S = {}, hd = { b: true, bg: "#eef2f7" };
  ["Date", "Kind", "From", "Category", "Total", "Tax", "Paid with", "Due", "Paid", "In the bank"].forEach((v, i) => L[colL(i) + "1"] = { v, s: hd });
  D.forEach((d, i) => { const k = i + 2; L["A" + k] = { v: d.date || "" }; L["B" + k] = { v: d.type === "bill" ? "Bill" : "Receipt" }; L["C" + k] = { v: d.from }; L["D" + k] = { v: d.cat }; if (d.total != null) L["E" + k] = { v: String(d.total), s: { nf: "cur" } }; if (d.tax != null) L["F" + k] = { v: String(d.tax), s: { nf: "cur" } };
    L["G" + k] = { v: d.pay || "" }; L["H" + k] = { v: d.due || "" }; L["I" + k] = { v: d.paid ? "yes" : "NO" }; L["J" + k] = { v: d.bank || "" }; });
  [["A1", "Category"], ["B1", "Total"], ["C1", "Tax"]].forEach(([a, v]) => S[a] = { v, s: hd }); const cats = [...new Set(D.map(d => d.cat))];
  cats.forEach((c, i) => { const k = i + 2; S["A" + k] = { v: c }; S["B" + k] = { v: `=SUMIF(Log!D2:D${n},A${k},Log!E2:E${n})`, s: { nf: "cur" } }; S["C" + k] = { v: `=SUMIF(Log!D2:D${n},A${k},Log!F2:F${n})`, s: { nf: "cur" } }; });
  const e = cats.length + 3; S["A" + e] = { v: "Total", s: { b: true } }; S["B" + e] = { v: `=SUM(B2:B${e - 2})`, s: { b: true, nf: "cur" } }; S["C" + e] = { v: `=SUM(C2:C${e - 2})`, s: { b: true, nf: "cur" } };
  S["A" + (e + 1)] = { v: "Unpaid bills", s: { b: true } }; S["B" + (e + 1)] = { v: `=SUMIF(Log!I2:I${n},"NO",Log!E2:E${n})`, s: { b: true, nf: "cur", fg: "#c0392b" } };
  const sheet = (name, cells, cw, rows) => ({ id: uid(), name, cells, cw, rows: Math.max(100, rows + 20), cols: 26, charts: [] });
  return { name: "Expense log", cur: 0, sheets: [sheet("Summary", S, { A: 170, B: 120, C: 110 }, e + 2), sheet("Log", L, { A: 100, B: 80, C: 220, D: 140, E: 100, F: 80, G: 120, H: 100, I: 60, J: 100 }, n)] };
}
const colL = i => String.fromCharCode(65 + i);

SEC.commands(TAB, [
  { id: "mdocs", label: "Receipts and bills", short: "Receipts", icon: "🧾", top: true, words: "receipt invoice bill expense log due", run: () => { M.mode = "docs"; draw(); } },
  { id: "mdrop", label: "Drop a bank statement", short: "Statement", icon: "🏦", top: true, words: "import bank pdf csv ofx scan receipt", run: () => { M.stage = 1; draw(); setTimeout(() => ui.f.click(), 50); } },
  { id: "mcheck", label: "Check the rows", short: "Check", icon: "✔", top: true, run: () => { if (!M.rows.length) return SEC.toast("Drop a statement first."); M.stage = 2; draw(); } },
  { id: "mdone", label: "Where my money went", short: "Done", icon: "📊", top: true, words: "summary spending categories", run: () => { if (!M.rows.length) return SEC.toast("Drop a statement first."); M.stage = 3; draw(); } },
  { id: "msheets", label: "Open my money in Sheets", icon: "▦", words: "spreadsheet workbook", run: toSheets },
]);
SEC.ready(TAB, { mount, snapshot: snap, restore });
window.SEC_MONEY = { readPdf, readCsv, readOfx, take, takeDocs, parseDoc, billsDue: () => loaded.then(billsDue), get M() { return M; }, draw, workbook, analyse, docsWorkbook };
