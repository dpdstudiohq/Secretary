// Secretary · Base tab v1 (24 Nov 2026): the database maker. The user: "a database creator like ms access… research the features people
// like most… make it as easy and simple as it can be, and be creative". People find Access scary (tables, keys, queries, SQL).
// Here: start from a template (Contacts, Inventory, Jobs, Customers + Orders) or blank; columns are plain kinds (Text, Number, Money,
// Date, Yes/No, Choice, Link, Photo, Email, Phone, Long text); link two tables by DRAWING a line between them; see a table as a
// Grid, Cards (with photos), a Board (by a Choice), or a Form to fill in one record at a time. Search, sort, totals.
// Saved on this computer (IndexedDB); Excel/CSV out; a backup file. Every change is a history step.
const SEC = window.SEC, esc = SEC.esc, TAB = "base";
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const KINDS = { text: "Text", long: "Long text", number: "Number", money: "Money", date: "Date", yes: "Yes / No", choice: "Choice", link: "Link to another table", photo: "Photo / file", email: "Email", phone: "Phone" };
const KICON = { text: "Aa", long: "¶", number: "#", money: "$", date: "📅", yes: "☑", choice: "◉", link: "🔗", photo: "🖼", email: "@", phone: "☎" };
const CHC = ["#39d0d8", "#e8b64c", "#5fbf7f", "#ff7a2f", "#9b7bff", "#ff5d8f", "#64748b"];

// ------------------------------------------------------------------ storage
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("secretary_base", 1); r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("files"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const io = async (store, k, v) => { const d = await db(); return new Promise(ok => { const t = d.transaction(store, v === undefined ? "readonly" : "readwrite"), s = t.objectStore(store), q = v === undefined ? s.get(k) : s.put(v, k); t.oncomplete = () => ok(q.result); t.onerror = () => ok(null); }); };
const furls = new Map(); const furl = async id => { if (!furls.has(id)) { const b = await io("files", id); furls.set(id, b ? URL.createObjectURL(b) : ""); } return furls.get(id); };

let B = { tables: [], cur: null, pos: {} }, q = "";
const snap = () => structuredClone({ B });
function restore(st) { B = structuredClone(st.B); io("kv", "b", B); draw(); }
function step(label) { SEC.hist.push(TAB, label, snap()); io("kv", "b", B); }
const tbl = id => B.tables.find(t => t.id === (id ?? B.cur)) || B.tables[0];
const fld = (t, id) => t.fields.find(f => f.id === id);
const primary = t => t.fields[0];

// ------------------------------------------------------------------ templates: a quick, friendly start
const F = (name, type, opts = {}) => ({ id: uid(), name, type, opts });
const R = (t, vals) => ({ id: uid(), v: Object.fromEntries(t.fields.map((f, i) => [f.id, vals[i] ?? (f.type === "link" || f.type === "photo" ? [] : f.type === "yes" ? false : "")])) });
const ch = (...n) => ({ choices: n.map((v, i) => ({ v, c: CHC[i % CHC.length] })) });
const TEMPLATES = {
  contacts: () => { const t = { id: uid(), name: "Contacts", icon: "👤", view: "grid", fields: [F("Name", "text"), F("Company", "text"), F("Phone", "phone"), F("Email", "email"), F("Kind", "choice", ch("Client", "Contractor", "Supplier", "Board")), F("Notes", "long")], rows: [] };
    t.rows.push(R(t, ["Leilani Kahale", "Kapiolani Lofts AOAO", "808-555-0141", "", "Board", "Board president"]), R(t, ["Kai Nakamura", "Aloha Roofing LLC", "808-555-0177", "", "Contractor", ""])); return [t]; },
  inventory: () => { const t = { id: uid(), name: "Inventory", icon: "📦", view: "cards", fields: [F("Item", "text"), F("Photo", "photo"), F("How many", "number"), F("Cost each", "money"), F("Where", "choice", ch("Shop", "Truck", "Storage", "Site")), F("Reorder?", "yes")], rows: [] };
    t.rows.push(R(t, ["Deck screws 5lb", [], 12, 34.97, "Shop", false]), R(t, ["Caulk tubes", [], 3, 6.49, "Truck", true])); return [t]; },
  jobs: () => { const t = { id: uid(), name: "Jobs", icon: "🛠", view: "board", fields: [F("Job", "text"), F("Building", "text"), F("Status", "choice", ch("Quote", "Scheduled", "In progress", "Done")), F("Start", "date"), F("Budget", "money"), F("Photos", "photo"), F("Notes", "long")], rows: [] };
    t.board = t.fields[2].id; t.rows.push(R(t, ["Spall repair 12B", "1450 Ala Moana", "In progress", "", 4200]), R(t, ["Repipe units 2–8", "Kapiolani Lofts", "Quote", "", 38000])); return [t]; },
  orders: () => { const c = { id: uid(), name: "Customers", icon: "🧑", view: "grid", fields: [F("Name", "text"), F("Phone", "phone"), F("Email", "email")], rows: [] };
    const o = { id: uid(), name: "Orders", icon: "🧾", view: "grid", fields: [F("Order", "text"), F("Customer", "link", { table: c.id }), F("Date", "date"), F("Amount", "money"), F("Paid", "yes")], rows: [] };
    c.rows.push(R(c, ["Ana Silva", "702-555-0100"]), R(c, ["Ben Ito", "702-555-0123"])); o.rows.push(R(o, ["#1001", [c.rows[0].id], new Date().toLocaleDateString("en-CA"), 120, true]), R(o, ["#1002", [c.rows[1].id], "", 75.5, false])); return [c, o]; },
  blank: () => { const t = { id: uid(), name: "New table", icon: "▦", view: "grid", fields: [F("Name", "text"), F("Notes", "long")], rows: [] }; t.rows.push(R(t, [])); return [t]; },
};
function addTemplate(k) { const ts = TEMPLATES[k](); B.tables.push(...ts); B.cur = ts[ts.length - 1].id; ts.forEach((t, i) => B.pos[t.id] ||= { x: 60 + (B.tables.length - ts.length + i) * 240 % 960, y: 60 + Math.floor((B.tables.length - ts.length + i) / 4) * 220 }); step("New table: " + ts.map(t => t.name).join(" + ")); draw(); }

// ------------------------------------------------------------------ showing a value
const fmtMoney = v => v === "" || v == null || isNaN(v) ? "" : "$" + (+v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function show(t, f, v) {
  if (f.type === "money") return fmtMoney(v); if (f.type === "number") return v === "" || v == null ? "" : (+v).toLocaleString();
  if (f.type === "yes") return v ? "✓" : ""; if (f.type === "date") return v ? new Date(v + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
  if (f.type === "choice") { const c = f.opts.choices?.find(x => x.v === v); return v ? `<span class="chip" style="background:${c?.c || "#888"}">${esc(v)}</span>` : ""; }
  if (f.type === "link") { const o = tbl(f.opts.table); if (!o) return ""; return (v || []).map(id => { const r = o.rows.find(x => x.id === id); return r ? `<span class="chip lk">${esc(r.v[primary(o).id] || "(no name)")}</span>` : ""; }).join(" "); }
  if (f.type === "photo") return (v || []).length ? `<span class="ph" data-ph="${(v || []).map(a => a.id).join(",")}">${(v || []).length} 🖼</span>` : "";
  if (f.type === "email" && v) return `<a href="mailto:${esc(v)}">${esc(v)}</a>`; if (f.type === "phone" && v) return `<a href="tel:${esc(v)}">${esc(v)}</a>`;
  return esc(v ?? "");
}
function rowsOf(t) {
  let rs = t.rows; if (q) { const w = q.toLowerCase(); rs = rs.filter(r => t.fields.some(f => String(f.type === "link" ? show(t, f, r.v[f.id]).replace(/<[^>]+>/g, "") : r.v[f.id] ?? "").toLowerCase().includes(w))); }
  if (t.sort) { const f = fld(t, t.sort.f); if (f) rs = rs.slice().sort((a, b) => { const x = a.v[f.id], y = b.v[f.id]; const r = typeof x === "number" || typeof y === "number" ? (+x || 0) - (+y || 0) : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true }); return t.sort.d ? -r : r; }); }
  return rs;
}

// ------------------------------------------------------------------ the page
const ui = {};
function mount(el) {
  el.innerHTML = `<style>
  #bsw{display:flex;width:100%;height:100%;min-height:0}
  #btl{width:210px;flex:none;border-right:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24);overflow:auto;padding:10px}
  #btl .tb{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:9px;cursor:pointer;margin-bottom:3px}#btl .tb.on{background:var(--t-acc,#39d0d8);color:#022;font-weight:700}#btl .tb:hover:not(.on){background:#8881}
  #btl .tb small{margin-left:auto;opacity:.7}#btl h4{margin:14px 4px 6px;font:700 11px "Segoe UI";letter-spacing:.12em;color:var(--t-dim,#93a0b4)}
  #bmain2{flex:1;min-width:0;display:flex;flex-direction:column}
  #bvbar{display:flex;gap:6px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--t-line,#2c3646);flex-wrap:wrap}
  #bbody{flex:1;overflow:auto;padding:12px}
  .bg{border-collapse:separate;border-spacing:0;font-size:13.5px;min-width:100%}.bg th{position:sticky;top:-12px;background:var(--t-panel,#161b24);text-align:left;padding:7px 8px;border-bottom:1px solid var(--t-line,#2c3646);white-space:nowrap;font-weight:600;cursor:pointer}
  .bg th .k{opacity:.6;font-size:11px;margin-right:5px}.bg td{border-bottom:1px solid var(--t-line,#2c3646);padding:0;min-width:110px;max-width:320px;vertical-align:top}
  .bg td .cv{padding:6px 8px;min-height:30px;cursor:text;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bg td:first-child .cv{font-weight:600}
  .bg td input,.bg td select,.bg td textarea{width:100%;border:2px solid var(--t-acc,#39d0d8);background:var(--t-field,#0f1218);padding:4px 6px;border-radius:5px}
  .bg tfoot td{font-size:12px;color:var(--t-dim,#93a0b4);padding:6px 8px}.bg .rn{width:38px;min-width:38px;text-align:center;color:var(--t-dim,#93a0b4);font-size:12px;cursor:pointer}
  .chip{display:inline-block;padding:1px 9px;border-radius:999px;color:#fff;font-size:12px;font-weight:600;margin:1px}.chip.lk{background:#8883;color:inherit;border:1px solid var(--t-line,#2c3646)}
  .ph{font-size:12px;color:var(--t-acc,#39d0d8);cursor:pointer}
  .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.crd{background:var(--t-card,#1d2430);border:1px solid var(--t-line,#2c3646);border-radius:14px;overflow:hidden;cursor:pointer}
  .crd .im{height:140px;background:#8882 center/cover;display:flex;align-items:center;justify-content:center;font-size:34px;opacity:.9}.crd .b{padding:10px 12px}.crd .b b{display:block;font-size:15px;margin-bottom:4px}.crd .b div{font-size:12.5px;margin:2px 0}
  .brd{display:flex;gap:12px;align-items:flex-start;min-height:100%}.bcol2{width:250px;flex:none;background:var(--t-panel,#161b24);border:1px solid var(--t-line,#2c3646);border-radius:14px;padding:10px}.bcol2 h3{margin:0 0 8px;font-size:13px}
  .bcol2.over{outline:2px dashed var(--t-acc,#39d0d8)}.bcol2 .crd{margin-bottom:8px}.bcol2 .crd .im{height:90px}
  .form{max-width:620px;margin:10px auto;background:var(--t-panel,#161b24);border:1px solid var(--t-line,#2c3646);border-radius:16px;padding:18px 22px}.form h2{margin:0 0 12px}
  .form label{display:block;font-size:12.5px;color:var(--t-dim,#93a0b4);margin:12px 0 4px}.form input,.form select,.form textarea{width:100%}.form textarea{min-height:80px}
  #bdiag{position:relative;min-height:600px}#bdiag .tbx{position:absolute;width:200px;background:var(--t-card,#1d2430);border:2px solid var(--t-line,#2c3646);border-radius:12px;cursor:grab;user-select:none;z-index:2}
  #bdiag .tbx header{padding:8px 10px;font-weight:700;border-bottom:1px solid var(--t-line,#2c3646)}#bdiag .tbx div{padding:3px 10px;font-size:12.5px}#bdiag .tbx .knob{position:absolute;right:-9px;top:12px;width:16px;height:16px;border-radius:50%;background:var(--t-acc,#39d0d8);cursor:crosshair;border:2px solid #fff}
  #bdiag svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
  .tpl{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;max-width:900px}.tpl button{text-align:left;padding:14px;border-radius:14px;border:1px solid var(--t-line,#2c3646);background:var(--t-card,#1d2430);cursor:pointer}.tpl button b{display:block;font-size:16px;margin-bottom:4px}.tpl button:hover{border-color:var(--t-acc,#39d0d8)}
  #bzm{position:fixed;inset:0;background:#000d;z-index:90;display:none;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;padding:30px}#bzm.on{display:flex}#bzm img{max-width:44vw;max-height:80vh;border-radius:8px}
  </style>
  <div id="bsw"><div id="btl"></div><div id="bmain2"><div id="bvbar"></div><div id="bbody"></div></div></div><div id="bzm"></div>`;
  Object.assign(ui, { tl: $("#btl"), vbar: $("#bvbar"), body: $("#bbody"), zm: $("#bzm") });
  ui.zm.onclick = () => ui.zm.classList.remove("on");
  io("kv", "b").then(d => { if (d?.tables) B = d; SEC.hist.start(TAB, B.tables.length ? "Your tables" : "Start", snap()); draw(); });
}
function draw() {
  ui.tl.innerHTML = `<h4>TABLES</h4>${B.tables.map(t => `<div class="tb ${t.id === tbl()?.id && B.cur !== "_diagram" && B.cur !== "_new" ? "on" : ""}" data-t="${t.id}">${t.icon || "▦"} ${esc(t.name)}<small>${t.rows.length}</small></div>`).join("") || `<div class="dim" style="font-size:12.5px;padding:6px">None yet.</div>`}
    <div class="tb ${B.cur === "_new" ? "on" : ""}" data-t="_new">＋ New table</div><h4>HOW THEY CONNECT</h4><div class="tb ${B.cur === "_diagram" ? "on" : ""}" data-t="_diagram">🔗 Draw links</div>`;
  ui.tl.onclick = e => { const t = e.target.closest("[data-t]")?.dataset.t; if (!t) return; B.cur = t; q = ""; draw(); };
  if (!B.tables.length || B.cur === "_new") return drawNew();
  if (B.cur === "_diagram") return drawDiagram();
  const t = tbl(); B.cur = t.id;
  ui.vbar.innerHTML = `<b style="font-size:16px">${t.icon || "▦"} ${esc(t.name)}</b><span class="sep"></span>${[["grid", "▦ Grid"], ["cards", "🃏 Cards"], ["board", "🗂 Board"], ["form", "📝 Form"]].map(([k, n]) => `<button class="cb ${t.view === k ? "on" : ""}" data-view="${k}">${n}</button>`).join("")}
    <span class="sep"></span><input type="search" id="bq" placeholder="Find…" value="${esc(q)}" style="width:170px;height:30px"><span class="sp" style="flex:1"></span>
    <button class="cb" id="baddr">＋ Record</button><button class="cb" id="baddf">＋ Column</button><button class="cb" id="btop" title="Table options">⋯</button>`;
  ui.vbar.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { t.view = b.dataset.view; step("View: " + b.textContent.trim()); draw(); });
  $("#bq", ui.vbar).oninput = e => { q = e.target.value; drawView(t); };
  $("#baddr", ui.vbar).onclick = () => { const r = R(t, []); t.rows.push(r); step("New record"); if (t.view === "form") { formRow = r.id; } draw(); if (t.view === "grid") setTimeout(() => editCell(t, r.id, primary(t).id), 30); };
  $("#baddf", ui.vbar).onclick = () => fieldDialog(t);
  $("#btop", ui.vbar).onclick = () => tableDialog(t);
  drawView(t);
}
function drawView(t) { if (t.view === "cards") drawCards(t); else if (t.view === "board") drawBoard(t); else if (t.view === "form") drawForm(t); else drawGrid(t); }

// ------------------------------------------------------------------ grid
function drawGrid(t) {
  const rs = rowsOf(t);
  let h = `<table class="bg"><thead><tr><th class="rn"></th>${t.fields.map(f => `<th data-f="${f.id}" title="Click to sort · double-click to change">${`<span class="k">${KICON[f.type]}</span>`}${esc(f.name)}${t.sort?.f === f.id ? (t.sort.d ? " ↓" : " ↑") : ""}</th>`).join("")}<th data-addf style="opacity:.6">＋</th></tr></thead><tbody>`;
  h += rs.map((r, i) => `<tr data-r="${r.id}"><td class="rn" title="Open this record">${i + 1}</td>${t.fields.map(f => `<td data-c="${f.id}"><div class="cv">${show(t, f, r.v[f.id])}</div></td>`).join("")}<td></td></tr>`).join("");
  h += `</tbody><tfoot><tr><td class="rn"></td>${t.fields.map((f, k) => { if (k === 0) return `<td>${rs.length} record${rs.length === 1 ? "" : "s"}</td>`; if (f.type === "number" || f.type === "money") { const s = rs.reduce((a, r) => a + (+r.v[f.id] || 0), 0); return `<td>Total ${f.type === "money" ? fmtMoney(s) : s.toLocaleString()}</td>`; }
    if (f.type === "yes") return `<td>${rs.filter(r => r.v[f.id]).length} ✓</td>`; return "<td></td>"; }).join("")}<td></td></tr></tfoot></table>`;
  if (!rs.length) h += `<p class="dim" style="padding:10px">${q ? "Nothing matches." : "No records yet: press ＋ Record."}</p>`;
  ui.body.innerHTML = h;
  ui.body.querySelectorAll("th[data-f]").forEach(th => { th.onclick = () => { const f = th.dataset.f; t.sort = t.sort?.f === f ? (t.sort.d ? null : { f, d: true }) : { f, d: false }; step("Sort"); drawGrid(t); }; th.ondblclick = e => { e.stopPropagation(); fieldDialog(t, fld(t, th.dataset.f)); }; });
  $("th[data-addf]", ui.body).onclick = () => fieldDialog(t);
  ui.body.querySelectorAll("td[data-c]").forEach(td => td.onclick = e => { if (e.target.closest("a")) return; const ph = e.target.closest("[data-ph]"); if (ph) return zoom(ph.dataset.ph.split(",")); editCell(t, td.parentElement.dataset.r, td.dataset.c); });
  ui.body.querySelectorAll("td.rn[title]").forEach(td => td.onclick = () => { formRow = td.parentElement.dataset.r; t.view = "form"; draw(); });
}
function editCell(t, rid, fid) {
  const r = t.rows.find(x => x.id === rid), f = fld(t, fid), td = ui.body.querySelector(`tr[data-r="${rid}"] td[data-c="${fid}"]`); if (!r || !f || !td) return;
  if (f.type === "yes") { r.v[fid] = !r.v[fid]; step(`${f.name}: ${r.v[fid] ? "yes" : "no"}`); return drawGrid(t); }
  if (f.type === "link" || f.type === "photo") return pickDialog(t, r, f);
  const v = r.v[fid] ?? ""; let el;
  if (f.type === "choice") { el = document.createElement("select"); el.innerHTML = `<option value=""></option>${(f.opts.choices || []).map(c => `<option ${c.v === v ? "selected" : ""}>${esc(c.v)}</option>`).join("")}<option value="__new">＋ New choice…</option>`; }
  else if (f.type === "long") { el = document.createElement("textarea"); el.value = v; el.rows = 3; }
  else { el = document.createElement("input"); el.type = { number: "number", money: "number", date: "date", email: "email", phone: "tel" }[f.type] || "text"; if (f.type === "money") el.step = "0.01"; el.value = v; }
  td.innerHTML = ""; td.appendChild(el); el.focus(); el.select?.();
  let done = false; const commit = keep => { if (done) return; done = true; if (keep) { let nv = el.value; if (f.type === "number" || f.type === "money") nv = nv === "" ? "" : +nv;
      if (nv === "__new") { const n = prompt("New choice:"); if (n) { f.opts.choices ||= []; f.opts.choices.push({ v: n, c: CHC[f.opts.choices.length % CHC.length] }); nv = n; } else nv = v; }
      if (nv !== v) { r.v[fid] = nv; step(`${f.name}: ${String(nv).slice(0, 24)}`); } } drawGrid(t); draw.tl?.(); };
  el.addEventListener("blur", () => commit(true)); el.addEventListener("change", () => { if (f.type === "choice" || f.type === "date") commit(true); });
  el.addEventListener("keydown", e => { if (e.key === "Enter" && !(f.type === "long" && !e.ctrlKey)) { e.preventDefault(); commit(true); } if (e.key === "Escape") commit(false); if (e.key === "Tab") { e.preventDefault(); commit(true); const i = t.fields.indexOf(f), nf = t.fields[i + (e.shiftKey ? -1 : 1)]; if (nf) setTimeout(() => editCell(t, rid, nf.id), 10); } e.stopPropagation(); });
}

// ------------------------------------------------------------------ cards and board
function cardHtml(t, r, small) {
  const ph = t.fields.find(f => f.type === "photo"), pv = ph && (r.v[ph.id] || [])[0];
  return `<div class="crd" data-r="${r.id}" draggable="${t.view === "board"}"><div class="im" data-img="${pv?.id || ""}">${pv ? "" : t.icon || "▦"}</div><div class="b"><b>${esc(r.v[primary(t).id] || "(no name)")}</b>${t.fields.slice(1).filter(f => f.type !== "photo" && f.type !== "long" && f.id !== t.board).slice(0, small ? 2 : 4).map(f => { const s = show(t, f, r.v[f.id]); return s ? `<div><span class="dim">${esc(f.name)}:</span> ${s}</div>` : ""; }).join("")}</div></div>`;
}
async function fillImgs() { for (const d of ui.body.querySelectorAll("[data-img]")) if (d.dataset.img) { const u = await furl(d.dataset.img); if (u) d.style.backgroundImage = `url("${u}")`; } }
function drawCards(t) { const rs = rowsOf(t); ui.body.innerHTML = `<div class="cards">${rs.map(r => cardHtml(t, r)).join("")}</div>` + (rs.length ? "" : `<p class="dim">No records yet.</p>`); fillImgs();
  ui.body.querySelectorAll(".crd").forEach(c => c.onclick = () => { formRow = c.dataset.r; t.view = "form"; draw(); }); }
function drawBoard(t) {
  let bf = fld(t, t.board) || t.fields.find(f => f.type === "choice");
  if (!bf) { ui.body.innerHTML = `<div class="form"><h2>🗂 Board</h2><p>A board sorts cards into columns by a <b>Choice</b> column (like Status). This table doesn't have one yet.</p><button class="btn go" id="bmk">＋ Add a "Status" column</button></div>`;
    $("#bmk").onclick = () => { const f = F("Status", "choice", ch("To do", "Doing", "Done")); t.fields.push(f); t.rows.forEach(r => r.v[f.id] = "To do"); t.board = f.id; step("Status column"); drawView(t); }; return; }
  t.board = bf.id; const rs = rowsOf(t), cols = [...(bf.opts.choices || []).map(c => c.v), ""];
  ui.body.innerHTML = `<div class="brd">${cols.map(v => { const items = rs.filter(r => (r.v[bf.id] || "") === v); if (v === "" && !items.length) return "";
    const c = bf.opts.choices?.find(x => x.v === v); return `<div class="bcol2" data-v="${esc(v)}"><h3><span class="chip" style="background:${c?.c || "#888"}">${esc(v || "No " + bf.name.toLowerCase())}</span> <span class="dim">${items.length}</span></h3>${items.map(r => cardHtml(t, r, true)).join("")}</div>`; }).join("")}</div>`;
  fillImgs(); let drag = null;
  ui.body.querySelectorAll(".crd").forEach(c => { c.addEventListener("dragstart", () => drag = c.dataset.r); c.onclick = () => { formRow = c.dataset.r; t.view = "form"; draw(); }; });
  ui.body.querySelectorAll(".bcol2").forEach(col => { col.ondragover = e => { e.preventDefault(); col.classList.add("over"); }; col.ondragleave = () => col.classList.remove("over");
    col.ondrop = e => { e.preventDefault(); col.classList.remove("over"); const r = t.rows.find(x => x.id === drag); if (r && r.v[bf.id] !== col.dataset.v) { r.v[bf.id] = col.dataset.v; step(`${r.v[primary(t).id]} → ${col.dataset.v}`); drawBoard(t); } }; });
}

// ------------------------------------------------------------------ form: one record at a time, big and friendly (also how new records get typed in)
let formRow = null;
function drawForm(t) {
  const rs = rowsOf(t); let r = t.rows.find(x => x.id === formRow) || rs[0]; if (!r) { r = R(t, []); t.rows.push(r); step("New record"); }
  formRow = r.id; const i = rs.indexOf(r);
  let h = `<div class="form"><div style="display:flex;gap:6px;align-items:center"><h2 style="flex:1">${esc(r.v[primary(t).id] || "New " + t.name.replace(/s$/, "").toLowerCase())}</h2><button class="cb" id="bprev" ${i <= 0 ? "disabled" : ""}>‹</button><span class="dim">${i + 1} of ${rs.length}</span><button class="cb" id="bnext" ${i >= rs.length - 1 ? "disabled" : ""}>›</button></div>`;
  for (const f of t.fields) { const v = r.v[f.id]; h += `<label>${KICON[f.type]} ${esc(f.name)}</label>`;
    if (f.type === "long") h += `<textarea data-ff="${f.id}">${esc(v ?? "")}</textarea>`;
    else if (f.type === "choice") h += `<select data-ff="${f.id}"><option value=""></option>${(f.opts.choices || []).map(c => `<option ${c.v === v ? "selected" : ""}>${esc(c.v)}</option>`).join("")}</select>`;
    else if (f.type === "yes") h += `<input type="checkbox" data-ff="${f.id}" ${v ? "checked" : ""} style="width:auto;transform:scale(1.4)">`;
    else if (f.type === "link" || f.type === "photo") h += `<div>${show(t, f, v) || `<span class="dim">none</span>`} <button class="cb" data-pick="${f.id}" style="margin-left:6px">${f.type === "link" ? "Pick…" : "Add / remove…"}</button></div>${f.type === "photo" ? `<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(90px,1fr));margin-top:6px">${(v || []).map(a => `<div class="crd"><div class="im" style="height:80px" data-img="${a.id}"></div></div>`).join("")}</div>` : ""}`;
    else h += `<input type="${{ number: "number", money: "number", date: "date", email: "email", phone: "tel" }[f.type] || "text"}" ${f.type === "money" ? 'step="0.01"' : ""} data-ff="${f.id}" value="${esc(v ?? "")}">`; }
  h += `<div style="display:flex;gap:8px;margin-top:18px"><button class="btn go" id="bnew2">＋ Another one</button><span style="flex:1"></span><button class="btn" id="bdelr">🗑 Remove this record</button></div></div>`;
  ui.body.innerHTML = h; fillImgs();
  ui.body.querySelectorAll("[data-ff]").forEach(el => el.addEventListener("change", () => { const f = fld(t, el.dataset.ff); let v = el.type === "checkbox" ? el.checked : el.value; if (f.type === "number" || f.type === "money") v = v === "" ? "" : +v; r.v[f.id] = v; step(`${f.name}: ${String(v).slice(0, 24)}`); if (f === primary(t)) drawForm(t); }));
  ui.body.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => pickDialog(t, r, fld(t, b.dataset.pick)));
  $("#bprev")?.addEventListener("click", () => { formRow = rs[i - 1].id; drawForm(t); }); $("#bnext")?.addEventListener("click", () => { formRow = rs[i + 1].id; drawForm(t); });
  $("#bnew2").onclick = () => { const n = R(t, []); t.rows.push(n); formRow = n.id; step("New record"); drawForm(t); setTimeout(() => ui.body.querySelector("[data-ff]")?.focus(), 30); };
  $("#bdelr").onclick = () => { if (!confirm("Remove this record? (Undo brings it back.)")) return; t.rows = t.rows.filter(x => x !== r); for (const o of B.tables) for (const f of o.fields) if (f.type === "link" && f.opts.table === t.id) o.rows.forEach(x => x.v[f.id] = (x.v[f.id] || []).filter(id => id !== r.id)); formRow = null; step("Removed a record"); draw(); };
}

// ------------------------------------------------------------------ dialogs: a column, the table, picking links / photos
function dlg(html) { let d = $("#secdlg"); if (!d) { d = document.createElement("div"); d.id = "secdlg"; d.className = "dlg"; document.body.appendChild(d); } d.innerHTML = `<div class="box">${html}</div>`; d.classList.add("on"); d.onclick = e => { if (e.target === d) d.classList.remove("on"); }; return d; }
const close = () => $("#secdlg")?.classList.remove("on");
function fieldDialog(t, f) {
  const isNew = !f; f ||= { id: uid(), name: "", type: "text", opts: {} };
  const d = dlg(`<h3>${isNew ? "＋ New column" : "Change column"}</h3><div class="row">Name <input type="text" id="fn" value="${esc(f.name)}" style="flex:1" placeholder="e.g. Phone, Price, Status"></div>
    <div class="row" style="flex-wrap:wrap">${Object.entries(KINDS).map(([k, n]) => `<label class="cb ${f.type === k ? "on" : ""}" style="cursor:pointer"><input type="radio" name="fk" value="${k}" ${f.type === k ? "checked" : ""} style="display:none">${KICON[k]} ${n}</label>`).join("")}</div>
    <div id="fx"></div><div class="btns">${!isNew && t.fields[0] !== f ? `<button class="btn" id="fdel" style="margin-right:auto">🗑 Remove column</button>` : ""}<button class="btn" id="fx0">Cancel</button><button class="btn go" id="fok">${isNew ? "Add" : "Save"}</button></div>`);
  const extra = () => { const k = d.querySelector("[name=fk]:checked").value; d.querySelectorAll("[name=fk]").forEach(r => r.parentElement.classList.toggle("on", r.checked));
    $("#fx", d).innerHTML = k === "choice" ? `<div class="row">Choices (one per line)<textarea id="fc" style="width:100%;min-height:90px">${esc((f.opts.choices || []).map(c => c.v).join("\n") || "To do\nDoing\nDone")}</textarea></div>`
      : k === "link" ? `<div class="row">Link to <select id="ft">${B.tables.filter(x => x !== t).map(x => `<option value="${x.id}" ${f.opts.table === x.id ? "selected" : ""}>${x.icon || ""} ${esc(x.name)}</option>`).join("") || `<option value="">(make another table first)</option>`}</select></div><p class="dim" style="font-size:12.5px">Each ${esc(t.name.replace(/s$/, ""))} can then point at records in that table, e.g. an order → its customer.</p>` : ""; };
  d.querySelectorAll("[name=fk]").forEach(r => r.onchange = extra); extra(); setTimeout(() => $("#fn", d).focus(), 30);
  $("#fx0", d).onclick = close;
  $("#fdel", d)?.addEventListener("click", () => { if (!confirm(`Remove the column "${f.name}" and what's in it? (Undo brings it back.)`)) return; t.fields = t.fields.filter(x => x !== f); close(); step("Removed column " + f.name); draw(); });
  $("#fok", d).onclick = () => { const name = $("#fn", d).value.trim() || "Column", k = d.querySelector("[name=fk]:checked").value, was = f.type;
    if (k === "link" && !$("#ft", d)?.value) return SEC.toast("Make another table first, then link to it.");
    f.name = name; f.type = k; if (k === "choice") { const old = f.opts.choices || []; f.opts = { choices: $("#fc", d).value.split("\n").map(s => s.trim()).filter(Boolean).map((v, i) => ({ v, c: old.find(o => o.v === v)?.c || CHC[i % CHC.length] })) }; }
    else if (k === "link") f.opts = { table: $("#ft", d).value }; else f.opts = {};
    if (isNew) { t.fields.push(f); t.rows.forEach(r => r.v[f.id] = k === "link" || k === "photo" ? [] : k === "yes" ? false : ""); }
    else if (was !== k) t.rows.forEach(r => { const v = r.v[f.id]; r.v[f.id] = k === "link" || k === "photo" ? (Array.isArray(v) ? v : []) : k === "yes" ? !!v && v !== "no" : k === "number" || k === "money" ? (isNaN(parseFloat(v)) ? "" : parseFloat(v)) : Array.isArray(v) ? "" : v; });
    close(); step(`${isNew ? "New" : "Changed"} column ${name}`); draw(); };
}
function tableDialog(t) {
  const d = dlg(`<h3>${t.icon || "▦"} ${esc(t.name)}</h3><div class="row">Name <input type="text" id="tn" value="${esc(t.name)}" style="flex:1"> Icon <input type="text" id="ti" value="${esc(t.icon || "")}" style="width:56px"></div>
    <div class="row" style="flex-direction:column;align-items:stretch;margin-top:10px"><button class="btn" data-o="csv">⇩ Save this table as CSV</button><button class="btn" data-o="xlsx">⇩ Save every table as Excel</button><button class="btn" data-o="csvin">⇧ Add records from a CSV / Excel file</button><button class="btn" data-o="bak">💾 Backup of the whole base</button><button class="btn" data-o="res">📂 Bring back a backup</button><button class="btn" data-o="del" style="color:#ff6b6b">🗑 Remove this table</button></div>
    <div class="btns"><button class="btn" data-o="x">Close</button><button class="btn go" data-o="ok">Save</button></div>`);
  d.onclick = async e => { const o = e.target.closest("[data-o]")?.dataset.o; if (e.target === d || o === "x") return close(); if (!o) return;
    if (o === "ok") { t.name = $("#tn", d).value.trim() || t.name; t.icon = $("#ti", d).value.trim().slice(0, 2); close(); step("Renamed table"); draw(); }
    if (o === "csv") { const cell = s => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; const txt = [t.fields.map(f => cell(f.name)).join(","), ...t.rows.map(r => t.fields.map(f => cell(f.type === "link" ? show(t, f, r.v[f.id]).replace(/<[^>]+>/g, "").trim() : f.type === "photo" ? (r.v[f.id] || []).map(a => a.name).join("; ") : String(r.v[f.id] ?? ""))).join(","))].join("\n"); SEC.save(new Blob([txt], { type: "text/csv" }), t.name + ".csv"); }
    if (o === "xlsx") toExcel();
    if (o === "csvin") importInto(t);
    if (o === "bak") backup(); if (o === "res") restoreBackup();
    if (o === "del") { if (!confirm(`Remove the table "${t.name}" and all ${t.rows.length} records? (Undo brings it back.)`)) return; B.tables = B.tables.filter(x => x !== t); for (const x of B.tables) x.fields = x.fields.filter(f => !(f.type === "link" && f.opts.table === t.id)); B.cur = B.tables[0]?.id || "_new"; close(); step("Removed table"); draw(); } };
}
function pickDialog(t, r, f) {
  if (f.type === "photo") { const d = dlg(`<h3>🖼 ${esc(f.name)}</h3><div class="cards" id="pl" style="grid-template-columns:repeat(auto-fill,minmax(110px,1fr))"></div><div class="row" style="margin-top:10px"><button class="btn go" id="padd">＋ Add photos or files</button></div><div class="btns"><button class="btn" id="px">Done</button></div>`);
    const list = () => { $("#pl", d).innerHTML = (r.v[f.id] || []).map(a => `<div class="crd"><div class="im" data-img="${a.id}" style="height:90px">${/^image/.test(a.type) ? "" : "📄"}</div><div class="b" style="padding:5px 8px;font-size:11.5px">${esc(a.name)} <a href="#" data-rm="${a.id}">✕</a></div></div>`).join("") || `<p class="dim">None yet.</p>`;
      d.querySelectorAll("[data-img]").forEach(async x => { const u = await furl(x.dataset.img); if (u && /^image/.test((r.v[f.id] || []).find(a => a.id === x.dataset.img)?.type)) x.style.backgroundImage = `url("${u}")`; });
      d.querySelectorAll("[data-rm]").forEach(a => a.onclick = e => { e.preventDefault(); r.v[f.id] = r.v[f.id].filter(x => x.id !== a.dataset.rm); step("Removed a photo"); list(); }); };
    list(); $("#padd", d).onclick = () => { const i = document.createElement("input"); i.type = "file"; i.multiple = true; i.onchange = async () => { for (const file of i.files) { const id = uid(); await io("files", id, file); (r.v[f.id] ||= []).push({ id, name: file.name, type: file.type }); } step(`${f.name}: ${i.files.length} added`); list(); }; i.click(); };
    $("#px", d).onclick = () => { close(); draw(); }; return; }
  const o = tbl(f.opts.table); if (!o) return SEC.toast("The linked table is gone.");
  const sel = new Set(r.v[f.id] || []); const d = dlg(`<h3>🔗 ${esc(f.name)} <span class="dim" style="font-weight:400">from ${esc(o.name)}</span></h3><input type="search" id="lq" placeholder="Find…" style="width:100%"><div id="ll" style="max-height:50vh;overflow:auto;margin-top:8px"></div>
    <div class="row"><button class="btn" id="lnew">＋ New ${esc(o.name.replace(/s$/, ""))}</button></div><div class="btns"><button class="btn go" id="lok">Done</button></div>`);
  const list = () => { const w = $("#lq", d).value.toLowerCase(); $("#ll", d).innerHTML = o.rows.filter(x => !w || String(x.v[primary(o).id] ?? "").toLowerCase().includes(w)).map(x => `<label style="display:flex;gap:8px;padding:6px;border-bottom:1px solid var(--t-line,#2c3646)"><input type="checkbox" data-l="${x.id}" ${sel.has(x.id) ? "checked" : ""}> <b>${esc(x.v[primary(o).id] || "(no name)")}</b> <span class="dim">${o.fields.slice(1, 3).map(ff => show(o, ff, x.v[ff.id])).filter(Boolean).join(" · ")}</span></label>`).join("");
    d.querySelectorAll("[data-l]").forEach(c => c.onchange = () => c.checked ? sel.add(c.dataset.l) : sel.delete(c.dataset.l)); };
  $("#lq", d).oninput = list; list();
  $("#lnew", d).onclick = () => { const n = prompt(`Name of the new ${o.name.replace(/s$/, "").toLowerCase()}:`); if (!n) return; const x = R(o, [n]); o.rows.push(x); sel.add(x.id); list(); };
  $("#lok", d).onclick = () => { r.v[f.id] = [...sel]; close(); step(`${f.name} linked`); draw(); };
}
async function zoom(ids) { ui.zm.innerHTML = ""; for (const id of ids) { const u = await furl(id); if (u) ui.zm.insertAdjacentHTML("beforeend", `<img src="${u}">`); } ui.zm.classList.add("on"); }

// ------------------------------------------------------------------ new table + drawing links between tables
function drawNew() {
  ui.vbar.innerHTML = `<b style="font-size:16px">＋ Make a table</b>`;
  ui.body.innerHTML = `<p style="max-width:760px">Start from one of these (you can change everything later), or a blank one. A table is just a list of things, like contacts, jobs or tools. Each column is one thing you want to know about them.</p>
  <div class="tpl">${[["contacts", "👤 Contacts", "Names, phones, emails, who they are"], ["jobs", "🛠 Jobs", "Each job, its building, status, budget and photos, as a board"], ["inventory", "📦 Inventory", "Tools and stock with photos, how many, where, reorder"], ["orders", "🧑🧾 Customers + Orders", "Two tables already linked: each order points at its customer"], ["blank", "▦ Blank table", "Just a name and notes: add your own columns"]].map(([k, n, s]) => `<button data-tp="${k}"><b>${n}</b><span class="dim" style="font-size:13px">${s}</span></button>`).join("")}</div>
  <p class="dim" style="max-width:760px;margin-top:18px;font-size:13px">Got a spreadsheet already? Make a blank table, then ⋯ → <b>Add records from a CSV / Excel file</b>: the columns come across too.</p>`;
  ui.body.querySelectorAll("[data-tp]").forEach(b => b.onclick = () => addTemplate(b.dataset.tp));
}
function drawDiagram() {
  ui.vbar.innerHTML = `<b style="font-size:16px">🔗 How the tables connect</b><span class="dim" style="font-size:13px;margin-left:10px">Drag a table by its name to move it. To link two tables, drag the round dot on one onto the other.</span>`;
  ui.body.innerHTML = `<div id="bdiag"><svg></svg>${B.tables.map(t => { const p = B.pos[t.id] ||= { x: 40 + Math.random() * 500, y: 40 + Math.random() * 300 };
    return `<div class="tbx" data-t="${t.id}" style="left:${p.x}px;top:${p.y}px"><header>${t.icon || "▦"} ${esc(t.name)}</header>${t.fields.map(f => `<div>${KICON[f.type]} ${esc(f.name)}${f.type === "link" ? ` → <b>${esc(tbl(f.opts.table)?.name || "?")}</b>` : ""}</div>`).join("")}<span class="knob" title="Drag onto another table to link them"></span></div>`; }).join("")}</div>`;
  const dg = $("#bdiag"), svg = dg.querySelector("svg");
  const lines = (tmp) => { const box = id => dg.querySelector(`.tbx[data-t="${id}"]`), mid = el => [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2];
    let s = `<defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="#39d0d8"/></marker></defs>`;
    for (const t of B.tables) for (const f of t.fields) if (f.type === "link") { const a = box(t.id), b = box(f.opts.table); if (!a || !b) continue; const [x1, y1] = mid(a), [x2, y2] = mid(b); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#39d0d8" stroke-width="2.5" marker-end="url(#ar)"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 6}" fill="currentColor" font-size="12" text-anchor="middle">${esc(f.name)}</text>`; }
    if (tmp) s += `<line x1="${tmp[0]}" y1="${tmp[1]}" x2="${tmp[2]}" y2="${tmp[3]}" stroke="#e8b64c" stroke-width="2.5" stroke-dasharray="6 4"/>`; svg.innerHTML = s; };
  lines();
  dg.querySelectorAll(".tbx").forEach(el => el.addEventListener("pointerdown", e => {
    const id = el.dataset.t, r0 = dg.getBoundingClientRect();
    if (e.target.classList.contains("knob")) { e.preventDefault(); const sx = el.offsetLeft + el.offsetWidth, sy = el.offsetTop + 20;
      const mv = ev => lines([sx, sy, ev.clientX - r0.left + dg.parentElement.scrollLeft, ev.clientY - r0.top]);
      const up = ev => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); const over = document.elementsFromPoint(ev.clientX, ev.clientY).map(x => x.closest?.(".tbx")).find(x => x && x !== el);
        lines(); if (!over) return; const t = tbl(id), o = tbl(over.dataset.t), n = prompt(`Link ${t.name} → ${o.name}. What should the column be called?`, o.name.replace(/s$/, ""));
        if (!n) return; const f = F(n, "link", { table: o.id }); t.fields.push(f); t.rows.forEach(r => r.v[f.id] = []); step(`Linked ${t.name} → ${o.name}`); drawDiagram(); SEC.toast(`Linked. Each ${t.name.replace(/s$/, "").toLowerCase()} now has a <b>${esc(n)}</b> column to pick from ${esc(o.name)}.`, 4500); };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); return; }
    const ox = e.clientX - el.offsetLeft, oy = e.clientY - el.offsetTop; el.setPointerCapture(e.pointerId);
    const mv = ev => { el.style.left = Math.max(0, ev.clientX - ox) + "px"; el.style.top = Math.max(0, ev.clientY - oy) + "px"; lines(); };
    const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); B.pos[id] = { x: el.offsetLeft, y: el.offsetTop }; io("kv", "b", B); };
    el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); }));
}

// ------------------------------------------------------------------ files
function toBook() { return { name: "Base", cur: 0, sheets: B.tables.map(t => { const cells = {}; const col = i => String.fromCharCode(65 + i);
  t.fields.forEach((f, i) => cells[col(i) + "1"] = { v: f.name, s: { b: true, bg: "#eef2f7" } });
  t.rows.forEach((r, k) => t.fields.forEach((f, i) => { let v = r.v[f.id]; if (f.type === "link") v = show(t, f, v).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); else if (f.type === "photo") v = (v || []).map(a => a.name).join("; "); else if (f.type === "yes") v = v ? "TRUE" : "FALSE";
    if (v !== "" && v != null) cells[col(i) + (k + 2)] = { v: String(v), ...(f.type === "money" ? { s: { nf: "cur" } } : {}) }; }));
  return { id: uid(), name: t.name.slice(0, 31), cells, cw: {}, rows: t.rows.length + 20, cols: 26, charts: [] }; }) }; }
async function toExcel() { if (!window.SEC_SHEETS?.load) return; const keep = window.SEC_SHEETS.D; window.SEC_SHEETS.load(toBook(), true); try { SEC.save(new Blob([await window.SEC_SHEETS.toXlsx()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "Base.xlsx"); } finally { window.SEC_SHEETS.load(keep, true); } }
function importInto(t) {
  const i = document.createElement("input"); i.type = "file"; i.accept = ".csv,.xlsx,.xls,.tsv";
  i.onchange = async () => { const file = i.files[0]; if (!file) return; let rows;
    if (/\.xlsx?$/i.test(file.name)) { if (!window.XLSX) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/sheetjs-0.20.3/xlsx.full.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); const wb = window.XLSX.read(await file.arrayBuffer()); rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false }); }
    else rows = (await file.text()).replace(/\r/g, "").split("\n").filter(Boolean).map(l => { const out = []; let c = "", qd = false; for (let k = 0; k < l.length; k++) { const ch2 = l[k]; if (qd) { if (ch2 === '"' && l[k + 1] === '"') { c += '"'; k++; } else if (ch2 === '"') qd = false; else c += ch2; } else if (ch2 === '"') qd = true; else if (ch2 === "," || ch2 === "\t") { out.push(c); c = ""; } else c += ch2; } out.push(c); return out; });
    if (!rows?.length) return SEC.toast("That file is empty.");
    const head = rows[0].map(h => String(h ?? "").trim()), map = head.map(h => t.fields.find(f => f.name.toLowerCase() === h.toLowerCase()));
    head.forEach((h, k) => { if (!map[k] && h) { const nums = rows.slice(1).map(r => r[k]).filter(v => v !== "" && v != null), isNum = nums.length && nums.every(v => !isNaN(parseFloat(String(v).replace(/[$,]/g, "")))), isMoney = isNum && nums.some(v => /\$/.test(v));
      const f = F(h, isMoney ? "money" : isNum ? "number" : "text"); t.fields.push(f); t.rows.forEach(r => r.v[f.id] = ""); map[k] = f; } });
    for (const r of rows.slice(1)) { const x = R(t, []); map.forEach((f, k) => { if (!f) return; let v = r[k] ?? ""; if (f.type === "number" || f.type === "money") v = v === "" ? "" : parseFloat(String(v).replace(/[$,]/g, "")); if (f.type === "yes") v = /^(y|yes|true|1|x|✓)$/i.test(v); x.v[f.id] = v; }); t.rows.push(x); }
    close(); step(`Added ${rows.length - 1} records from ${file.name}`); draw(); SEC.toast(`Added <b>${rows.length - 1}</b> records.`); };
  i.click();
}
async function backup() { const files = {}; for (const t of B.tables) for (const f of t.fields) if (f.type === "photo") for (const r of t.rows) for (const a of r.v[f.id] || []) { const b = await io("files", a.id); if (b) files[a.id] = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); }); }
  SEC.save(new Blob([JSON.stringify({ B, files })], { type: "application/json" }), `Base backup ${new Date().toLocaleDateString("en-CA")}.secbase`); }
function restoreBackup() { const i = document.createElement("input"); i.type = "file"; i.accept = ".secbase,.json"; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); for (const [id, u] of Object.entries(d.files || {})) await io("files", id, await (await fetch(u)).blob()); B = d.B; close(); step("Restored a backup"); draw(); } catch { SEC.toast("That isn't a Base backup."); } }; i.click(); }

SEC.commands(TAB, [
  { id: "bnewt", label: "New table", short: "Table", icon: "＋", top: true, words: "create template contacts jobs inventory", run: () => { B.cur = "_new"; draw(); } },
  { id: "bnewr", label: "New record", short: "Record", icon: "📝", top: true, words: "add row entry", run: () => $("#baddr")?.click() },
  { id: "bnewf", label: "New column", short: "Column", icon: "▥", top: true, words: "field add", run: () => $("#baddf")?.click() },
  { id: "bdiag", label: "Draw links between tables", short: "Links", icon: "🔗", top: true, sepBefore: true, words: "relationship connect relate diagram", run: () => { B.cur = "_diagram"; draw(); } },
  { id: "bxl", label: "Save every table as Excel", icon: "⇩", words: "export xlsx", run: toExcel },
  { id: "bbak", label: "Backup the whole base", icon: "💾", words: "save export", run: backup },
]);
SEC.ready(TAB, { mount, snapshot: snap, restore, key(e) { if (e.key === "Escape") close(); } });
window.SEC_BASE = { get B() { return B; }, addTemplate, draw, toBook };
