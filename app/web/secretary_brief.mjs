// Secretary · Brief tab v1 (24 Nov 2026): the Daily Brief + Working Projects board.
// The user: "your dailys are just a godsend and anyone that sees and uses them can never go back… my bestie has several projects
// going at any given time". So: a board of every project (Planning / Active / Waiting / Done, drag between them), each with its
// next step, due date, who's on it, progress, notes, photos and files, a log of updates and questions with answer boxes.
// The Brief writes itself from that for any day: what got done (with photos), what's due or late, who we're waiting on,
// questions still open, and every project at a glance. Copy it, save it as PDF, or as a web page to send.
// Kept on this computer (IndexedDB: words + photos), nothing uploaded. Every change is a history step.
const SEC = window.SEC, esc = SEC.esc, TAB = "brief";
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const today = () => new Date().toLocaleDateString("en-CA");          // yyyy-mm-dd, local
const COLS = [["plan", "Planning"], ["active", "Active"], ["waiting", "Waiting on someone"], ["done", "Done"]];
const COLORS = ["#39d0d8", "#e8b64c", "#5fbf7f", "#ff7a2f", "#9b7bff", "#ff5d8f"];

// ------------------------------------------------------------------ storage: one small database on this computer
let dbp = null;
const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("secretary", 1); r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("files"); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idb = async (store, mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(store, mode), s = t.objectStore(store), q = fn(s); t.oncomplete = () => ok(q?.result); t.onerror = () => no(t.error); }); };
const kvGet = k => idb("kv", "readonly", s => s.get(k)), kvSet = (k, v) => idb("kv", "readwrite", s => s.put(v, k));
const fileGet = id => idb("files", "readonly", s => s.get(id)), filePut = (id, blob) => idb("files", "readwrite", s => s.put(blob, id));
const urls = new Map(); async function fileUrl(id) { if (!urls.has(id)) { const b = await fileGet(id).catch(() => null); urls.set(id, b ? URL.createObjectURL(b) : ""); } return urls.get(id); }

let P = { projects: [] }, view = "brief", open = null, day = today();
const snap = () => structuredClone({ P });
function restore(st) { P = structuredClone(st.P); save(); draw(); }
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => kvSet("brief", P).catch(e => console.warn(e)), 300); };
function step(label) { SEC.hist.push(TAB, label, snap()); save(); }

// ------------------------------------------------------------------ the page
const ui = {};
function mount(el) {
  el.innerHTML = `<style>
  #bw{display:flex;flex-direction:column;width:100%;height:100%;min-height:0}
  #bbar{display:flex;gap:6px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24);flex-wrap:wrap}
  #bmain{flex:1;min-height:0;display:flex}
  #bview{flex:1;overflow:auto;padding:16px 20px 60px}
  #board{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;align-items:start}
  .bcol{background:var(--t-panel,#161b24);border:1px solid var(--t-line,#2c3646);border-radius:14px;padding:10px;min-height:160px}
  .bcol h3{margin:2px 4px 10px;font:700 12px "Segoe UI";letter-spacing:.1em;text-transform:uppercase;color:var(--t-dim,#93a0b4);display:flex;gap:6px}
  .bcol.over{outline:2px dashed var(--t-acc,#39d0d8)}
  .pc{background:var(--t-card,#1d2430);border:1px solid var(--t-line,#2c3646);border-left:5px solid var(--c,#39d0d8);border-radius:10px;padding:9px 11px;margin:0 0 9px;cursor:grab;user-select:none}
  .pc:hover{border-color:var(--t-acc,#39d0d8)}.pc b{font-size:14.5px}.pc .pl{font-size:12px;color:var(--t-dim,#93a0b4)}
  .pc .nx{font-size:12.5px;margin-top:6px}.pc .meta{display:flex;gap:8px;flex-wrap:wrap;font-size:11.5px;margin-top:6px;color:var(--t-dim,#93a0b4)}
  .bar{height:5px;border-radius:3px;background:#8883;margin-top:7px;overflow:hidden}.bar i{display:block;height:100%;background:var(--c,#39d0d8)}
  .late{color:#ff6b6b;font-weight:700}.soon{color:#e8b64c;font-weight:700}
  #bside{width:420px;flex:none;border-left:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24);overflow:auto;padding:14px;display:none}#bside.on{display:block}
  #bside h4{margin:14px 0 6px;font:700 11.5px "Segoe UI";letter-spacing:.12em;color:var(--t-dim,#93a0b4)}
  #bside input[type=text],#bside input[type=date],#bside select,#bside textarea{width:100%}#bside textarea{min-height:70px}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .up{border-left:3px solid var(--t-acc,#39d0d8);padding:4px 10px;margin:8px 0;background:#0001;border-radius:0 8px 8px 0}.up .d{font-size:11.5px;color:var(--t-dim,#93a0b4)}
  .ph{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.ph img{height:74px;border-radius:6px;cursor:zoom-in;object-fit:cover;max-width:130px}
  .drop{border:2px dashed var(--t-line,#2c3646);border-radius:10px;padding:10px;text-align:center;font-size:12.5px;color:var(--t-dim,#93a0b4);cursor:pointer}.drop.over{border-color:var(--t-acc,#39d0d8)}
  .qa{background:#0001;border-radius:8px;padding:8px 10px;margin:6px 0}.qa textarea{min-height:44px;margin-top:5px}
  .fl{display:flex;gap:6px;flex-wrap:wrap}.fl a{font-size:12.5px;padding:3px 8px;border:1px solid var(--t-line,#2c3646);border-radius:7px;color:inherit;text-decoration:none}
  #brief{max-width:900px;margin:0 auto}
  #brief h1{font-size:26px;margin:0 0 2px}#brief h2{font-size:15px;letter-spacing:.06em;text-transform:uppercase;color:var(--t-acc,#39d0d8);margin:26px 0 8px;border-bottom:1px solid var(--t-line,#2c3646);padding-bottom:4px}
  #brief .proj{margin:12px 0 4px;font-weight:700}#brief table{border-collapse:collapse;width:100%;font-size:13.5px}#brief td,#brief th{border-bottom:1px solid var(--t-line,#2c3646);padding:6px 8px;text-align:left;vertical-align:top}
  #brief .empty{color:var(--t-dim,#93a0b4);font-style:italic}
  #bzoom{position:fixed;inset:0;background:#000d;z-index:90;display:none;align-items:center;justify-content:center;cursor:zoom-out}#bzoom.on{display:flex}#bzoom img{max-width:94vw;max-height:94vh}
  </style>
  <div id="bw">
    <div id="bbar"><button class="cb" data-v="brief">☀ Brief</button><button class="cb" data-v="board">▦ Projects</button><span class="sep"></span>
      <span id="bday" style="display:flex;gap:4px;align-items:center"><button class="cb" data-d="-1">‹</button><input type="date" id="bdate"><button class="cb" data-d="1">›</button><button class="cb" data-d="0">Today</button></span>
      <span class="sp"></span><button class="cb" id="bnew">＋ New project</button></div>
    <div id="bmain"><div id="bview"></div><div id="bside"></div></div>
  </div><div id="bzoom"><img></div>`;
  Object.assign(ui, { view: $("#bview"), side: $("#bside"), date: $("#bdate"), zoom: $("#bzoom") });
  if (!window.DPDmd) { const s = document.createElement("script"); s.src = "dpd_md.jslib?v=1"; s.onload = () => draw(); document.head.appendChild(s); }
  $("#bbar").addEventListener("click", e => { const v = e.target.closest("[data-v]")?.dataset.v; if (v) { view = v; draw(); } const d = e.target.closest("[data-d]")?.dataset.d;
    if (d !== undefined) { if (d === "0") day = today(); else { const t = new Date(day + "T12:00"); t.setDate(t.getDate() + +d); day = t.toLocaleDateString("en-CA"); } view = "brief"; draw(); } });
  ui.date.onchange = () => { day = ui.date.value || today(); view = "brief"; draw(); };
  $("#bnew").onclick = newProject;
  ui.zoom.onclick = () => ui.zoom.classList.remove("on");
  ui.view.addEventListener("click", async e => { const im = e.target.closest("img[data-f]"); if (im) { ui.zoom.querySelector("img").src = im.src; ui.zoom.classList.add("on"); return; } const c = e.target.closest("[data-p]"); if (c) { open = c.dataset.p; drawSide(); } });
  kvGet("brief").then(d => { if (d?.projects) P = d; SEC.hist.start(TAB, d?.projects?.length ? "Your projects" : "Start", snap()); draw(); }).catch(() => { SEC.hist.start(TAB, "Start", snap()); draw(); SEC.toast("This browser won't keep projects between visits (storage is blocked)."); });
}
const proj = id => P.projects.find(p => p.id === id);
function newProject() { const p = { id: uid(), name: "New project", place: "", status: "plan", next: "", due: "", who: "", progress: 0, notes: "", color: COLORS[P.projects.length % COLORS.length], files: [], updates: [], questions: [], made: today() };
  P.projects.push(p); open = p.id; view = "board"; step("New project"); draw(); setTimeout(() => { const n = $("#bside [data-k=name]"); n?.focus(); n?.select(); }, 50); }

// ------------------------------------------------------------------ dates said simply
const nice = d => new Date(d + "T12:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
const short = d => new Date(d + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
const daysTo = d => Math.round((new Date(d + "T12:00") - new Date(day + "T12:00")) / 864e5);
function dueTag(p) { if (!p.due || p.status === "done") return ""; const n = daysTo(p.due);
  return n < 0 ? `<span class="late">⚠ ${-n} day${n < -1 ? "s" : ""} late</span>` : n === 0 ? `<span class="soon">due today</span>` : n <= 3 ? `<span class="soon">due in ${n} day${n > 1 ? "s" : ""}</span>` : `due ${short(p.due)}`; }

// ------------------------------------------------------------------ drawing
function draw() {
  document.querySelectorAll("#bbar [data-v]").forEach(b => b.classList.toggle("on", b.dataset.v === view)); $("#bday").style.display = view === "brief" ? "flex" : "none"; ui.date.value = day;
  if (view === "board") drawBoard(); else drawBrief(); drawSide();
}
function drawBoard() {
  ui.view.innerHTML = `<div id="board">${COLS.map(([k, n]) => { const ps = P.projects.filter(p => p.status === k);
    return `<div class="bcol" data-col="${k}"><h3>${n} <span>${ps.length || ""}</span></h3>${ps.map(card).join("") || `<div class="dim" style="font-size:12.5px;padding:6px">${k === "plan" ? "Press ＋ New project to start." : "Drag cards here."}</div>`}</div>`; }).join("")}</div>`;
  let drag = null;
  ui.view.querySelectorAll(".pc").forEach(c => { c.draggable = true; c.addEventListener("dragstart", e => { drag = c.dataset.p; e.dataTransfer.effectAllowed = "move"; }); });
  ui.view.querySelectorAll(".bcol").forEach(col => { col.addEventListener("dragover", e => { if (drag) { e.preventDefault(); col.classList.add("over"); } }); col.addEventListener("dragleave", () => col.classList.remove("over"));
    col.addEventListener("drop", e => { e.preventDefault(); col.classList.remove("over"); const p = proj(drag); drag = null; if (!p || p.status === col.dataset.col) return; p.status = col.dataset.col; if (p.status === "done") p.progress = 100;
      p.updates.unshift({ id: uid(), date: today(), text: `Moved to **${COLS.find(c => c[0] === p.status)[1]}**.`, files: [], auto: true }); step(`${p.name} → ${COLS.find(c => c[0] === p.status)[1]}`); draw(); }); });
}
function card(p) { const openQ = p.questions.filter(q => !q.a).length, photos = p.updates.reduce((t, u) => t + u.files.length, 0) + p.files.filter(f => /^image/.test(f.type)).length;
  return `<div class="pc" data-p="${p.id}" style="--c:${p.color}"><b>${esc(p.name)}</b>${p.place ? `<div class="pl">${esc(p.place)}</div>` : ""}${p.next ? `<div class="nx">➜ ${esc(p.next)}</div>` : ""}
    <div class="bar"><i style="width:${p.progress}%"></i></div><div class="meta">${dueTag(p)}${p.who ? `<span>👤 ${esc(p.who)}</span>` : ""}${photos ? `<span>📷 ${photos}</span>` : ""}${openQ ? `<span class="soon">❓ ${openQ}</span>` : ""}<span>${p.progress}%</span></div></div>`; }
const md = t => window.DPDmd ? window.DPDmd(t) : esc(t).replace(/\n/g, "<br>");
async function photosHtml(ids) { if (!ids?.length) return ""; const us = await Promise.all(ids.map(fileUrl)); return `<div class="ph">${us.filter(Boolean).map(u => `<img data-f src="${u}">`).join("")}</div>`; }
async function drawBrief() {
  const live = P.projects.filter(p => p.status !== "done"), todays = P.projects.map(p => ({ p, ups: p.updates.filter(u => u.date === day) })).filter(x => x.ups.length);
  const due = live.filter(p => p.due && daysTo(p.due) <= 7).sort((a, b) => a.due.localeCompare(b.due)), waiting = P.projects.filter(p => p.status === "waiting"), qs = P.projects.flatMap(p => p.questions.filter(q => !q.a).map(q => ({ p, q })));
  let h = `<div id="brief"><h1>☀ Brief for ${nice(day)}</h1><div class="dim">${live.length} project${live.length === 1 ? "" : "s"} going · ${todays.reduce((t, x) => t + x.ups.length, 0)} update${todays.length === 1 ? "" : "s"} ${day === today() ? "today" : "that day"} · ${due.length} due within a week · ${qs.length} question${qs.length === 1 ? "" : "s"} open</div>`;
  h += `<h2>What got done</h2>`;
  if (!todays.length) h += `<p class="empty">${P.projects.length ? `Nothing logged ${day === today() ? "yet today" : "that day"}. Open a project and press <b>＋ Add an update</b>.` : `No projects yet. Press <b>＋ New project</b> to start: each one keeps its photos, notes, next step and due date, and this brief writes itself from them.`}</p>`;
  for (const { p, ups } of todays) { h += `<div class="proj" style="color:${p.color}">${esc(p.name)}${p.place ? ` <span class="dim" style="font-weight:400">· ${esc(p.place)}</span>` : ""}</div>`; for (const u of ups) h += `<div class="up dpdmd">${md(u.text)}${await photosHtml(u.files)}</div>`; }
  h += `<h2>Due soon or late</h2>` + (due.length ? `<table>${due.map(p => `<tr><td data-p="${p.id}" style="cursor:pointer"><b>${esc(p.name)}</b></td><td>${dueTag(p)}</td><td>➜ ${esc(p.next || "next step not set")}</td><td>${esc(p.who || "")}</td></tr>`).join("")}</table>` : `<p class="empty">Nothing due in the next week.</p>`);
  const bills = (await window.SEC_MONEY?.billsDue?.().catch(() => [])) || [];          // from Money → Receipts & bills
  if (bills.length) h += `<h2>Bills to pay</h2><table>${bills.map(b => { const n = b.due ? daysTo(b.due) : null; return `<tr><td><b>${esc(b.from)}</b>${b.no ? ` <span class="dim">#${esc(b.no)}</span>` : ""}</td><td>${b.total != null ? "$" + b.total.toLocaleString(undefined, { minimumFractionDigits: 2 }) : ""}</td><td>${n == null ? "no due date" : n < 0 ? `<span class="late">⚠ ${-n} day${n < -1 ? "s" : ""} late</span>` : n === 0 ? `<span class="soon">due today</span>` : n <= 7 ? `<span class="soon">due in ${n} day${n > 1 ? "s" : ""}</span>` : "due " + short(b.due)}</td></tr>`; }).join("")}</table><p class="dim" style="font-size:12.5px">Tick them off in Money → Receipts & bills.</p>`;
  h += `<h2>Waiting on someone</h2>` + (waiting.length ? waiting.map(p => `<p data-p="${p.id}" style="cursor:pointer"><b>${esc(p.name)}</b>: ${esc(p.next || "waiting")}${p.who ? ` (${esc(p.who)})` : ""}</p>`).join("") : `<p class="empty">Nobody.</p>`);
  h += `<h2>Questions to answer</h2>` + (qs.length ? qs.map(({ p, q }) => `<div class="qa"><b style="color:${p.color}">${esc(p.name)}</b>: <span class="dpdmd">${md(q.q)}</span><textarea data-ans="${p.id}|${q.id}" placeholder="Your answer…"></textarea><button class="cb" data-ansb="${p.id}|${q.id}" style="margin-top:4px">Send answer</button></div>`).join("") : `<p class="empty">No open questions.</p>`);
  h += `<h2>Every project at a glance</h2>` + (P.projects.length ? `<table><tr><th>Project</th><th>Where</th><th>Status</th><th>Done</th><th>Next step</th><th>Due</th></tr>${P.projects.map(p => `<tr data-p="${p.id}" style="cursor:pointer"><td><b style="color:${p.color}">${esc(p.name)}</b></td><td>${esc(p.place)}</td><td>${COLS.find(c => c[0] === p.status)[1]}</td><td>${p.progress}%</td><td>${esc(p.next)}</td><td>${p.due ? dueTag(p) || short(p.due) : ""}</td></tr>`).join("")}</table>` : `<p class="empty">No projects yet.</p>`);
  h += `</div>`; ui.view.innerHTML = h;
  ui.view.querySelectorAll("[data-ansb]").forEach(b => b.onclick = () => { const [pid, qid] = b.dataset.ansb.split("|"), t = ui.view.querySelector(`[data-ans="${b.dataset.ansb}"]`).value.trim(); if (!t) return SEC.toast("Write an answer first."); const q = proj(pid).questions.find(x => x.id === qid); q.a = t; q.ad = today(); step("Answered a question"); draw(); SEC.toast("Answer saved. ✓"); });
}

// ------------------------------------------------------------------ one project, on the right
async function drawSide() {
  const p = open && proj(open); ui.side.classList.toggle("on", !!p); if (!p) { ui.side.innerHTML = ""; return; }
  const f = (k, lab, type = "text") => `<label class="dim" style="font-size:12px">${lab}</label><input type="${type}" data-k="${k}" value="${esc(p[k] ?? "")}">`;
  let h = `<div style="display:flex;gap:6px;align-items:center"><input type="text" data-k="name" value="${esc(p.name)}" style="font-size:17px;font-weight:700;flex:1"><button class="cb" id="bx" title="Close">✕</button></div>
    <div class="two" style="margin-top:8px"><div>${f("place", "Where (building, unit, client)")}</div><div><label class="dim" style="font-size:12px">Status</label><select data-k="status">${COLS.map(([k, n]) => `<option value="${k}" ${p.status === k ? "selected" : ""}>${n}</option>`).join("")}</select></div>
    <div>${f("who", "Who's on it")}</div><div>${f("due", "Due", "date")}</div></div>
    <label class="dim" style="font-size:12px">Next step</label><input type="text" data-k="next" value="${esc(p.next)}" placeholder="The very next thing that has to happen">
    <div class="row" style="display:flex;gap:8px;align-items:center;margin-top:8px"><span class="dim" style="font-size:12px">Done</span><input type="range" data-k="progress" min="0" max="100" step="5" value="${p.progress}" style="flex:1"><b id="bpv">${p.progress}%</b>
      <span style="display:flex;gap:3px">${COLORS.map(c => `<button data-col="${c}" style="width:18px;height:18px;border-radius:50%;border:2px solid ${c === p.color ? "#fff" : "transparent"};background:${c};cursor:pointer"></button>`).join("")}</span></div>
    <h4>＋ ADD AN UPDATE</h4><textarea id="bupt" placeholder="What happened? (shows in today's brief)"></textarea><div class="drop" id="bupd">Drop photos here, or click to add them</div><div class="ph" id="bupp"></div><button class="cb" id="bupb" style="margin-top:6px">Add update</button>
    <h4>UPDATES</h4>`;
  for (const u of p.updates.slice(0, 40)) h += `<div class="up"><div class="d">${short(u.date)}${u.auto ? " · automatic" : ""} <a href="#" data-delu="${u.id}" style="float:right;color:inherit;opacity:.5">✕</a></div><div class="dpdmd">${md(u.text)}</div>${await photosHtml(u.files)}</div>`;
  if (!p.updates.length) h += `<p class="dim" style="font-size:12.5px">None yet.</p>`;
  h += `<h4>QUESTIONS</h4>${p.questions.map(q => `<div class="qa"><div class="dpdmd">${md(q.q)}</div>${q.a ? `<div style="margin-top:4px">✓ <b>${esc(q.a)}</b> <span class="dim">(${short(q.ad || q.date)})</span></div>` : `<textarea data-qa="${q.id}" placeholder="Answer…"></textarea><button class="cb" data-qab="${q.id}" style="margin-top:4px">Answer</button>`}</div>`).join("")}
    <div style="display:flex;gap:6px"><input type="text" id="bq" placeholder="Ask something about this project…" style="flex:1"><button class="cb" id="bqb">Ask</button></div>
    <h4>FILES (REPORTS, PDFS, PHOTOS)</h4><div class="fl" id="bfl">${p.files.map(x => `<a href="#" data-file="${x.id}">${/^image/.test(x.type) ? "🖼" : /pdf/.test(x.type) ? "📄" : "📎"} ${esc(x.name)}</a>`).join("") || `<span class="dim" style="font-size:12.5px">None yet.</span>`}</div><div class="drop" id="bfd" style="margin-top:6px">Drop files here, or click</div>
    <h4>NOTES</h4><textarea data-k="notes" placeholder="Anything worth keeping (- bullets, **bold**)" style="min-height:110px">${esc(p.notes)}</textarea>
    <div style="margin-top:16px;display:flex;gap:6px"><button class="cb" id="bdel">🗑 Remove project</button></div>`;
  ui.side.innerHTML = h; sideEvents(p);
}
function sideEvents(p) {
  const S = ui.side; let pend = [];
  $("#bx", S).onclick = () => { open = null; drawSide(); };
  S.querySelectorAll("[data-k]").forEach(i => { i.addEventListener(i.type === "range" ? "input" : "change", () => { const k = i.dataset.k; p[k] = i.type === "range" ? +i.value : i.value; if (k === "progress") $("#bpv", S).textContent = p.progress + "%";
    if (i.type === "range") return; if (k === "status" && p.status === "done") p.progress = 100; step(`${p.name}: ${{ name: "renamed", place: "where", status: "status", who: "who", due: "due date", next: "next step", notes: "notes" }[k] || k}`); if (view === "board" || k !== "notes") view === "board" ? drawBoard() : drawBrief(); }); });
  S.querySelector("[data-k=progress]").addEventListener("change", () => { step(`${p.name}: ${p.progress}% done`); view === "board" ? drawBoard() : drawBrief(); });
  S.querySelectorAll("[data-col]").forEach(b => b.onclick = () => { p.color = b.dataset.col; step("Colour"); draw(); });
  const pick = (multi, accept, cb) => { const i = document.createElement("input"); i.type = "file"; i.multiple = multi; i.accept = accept; i.onchange = () => cb([...i.files]); i.click(); };
  const dropZone = (z, cb) => { z.onclick = () => z.dataset.accept ? pick(true, z.dataset.accept, cb) : pick(true, "", cb); z.addEventListener("dragover", e => { e.preventDefault(); z.classList.add("over"); }); z.addEventListener("dragleave", () => z.classList.remove("over")); z.addEventListener("drop", e => { e.preventDefault(); z.classList.remove("over"); cb([...e.dataTransfer.files]); }); };
  const upd = $("#bupd", S); upd.dataset.accept = "image/*";
  dropZone(upd, async fs => { for (const f of fs.filter(f => f.type.startsWith("image/"))) { const id = uid(); await filePut(id, await shrink(f)); pend.push(id); } const us = await Promise.all(pend.map(fileUrl)); $("#bupp", S).innerHTML = us.map(u => `<img src="${u}">`).join(""); });
  $("#bupb", S).onclick = () => { const t = $("#bupt", S).value.trim(); if (!t && !pend.length) return SEC.toast("Write what happened, or add a photo."); p.updates.unshift({ id: uid(), date: today(), text: t || "📷 Photos", files: pend }); pend = []; step(`${p.name}: update`); day = today(); draw(); SEC.toast("Added to today's brief. ✓"); };
  S.querySelectorAll("[data-delu]").forEach(a => a.onclick = e => { e.preventDefault(); p.updates = p.updates.filter(u => u.id !== a.dataset.delu); step("Removed an update"); draw(); });
  $("#bqb", S).onclick = () => { const q = $("#bq", S).value.trim(); if (!q) return; p.questions.push({ id: uid(), q, a: "", date: today() }); step(`${p.name}: question`); draw(); };
  S.querySelectorAll("[data-qab]").forEach(b => b.onclick = () => { const q = p.questions.find(x => x.id === b.dataset.qab), t = S.querySelector(`[data-qa="${q.id}"]`).value.trim(); if (!t) return; q.a = t; q.ad = today(); step("Answered a question"); draw(); });
  dropZone($("#bfd", S), async fs => { for (const f of fs) { const id = uid(); await filePut(id, f); p.files.push({ id, name: f.name, type: f.type }); } step(`${p.name}: ${fs.length} file${fs.length > 1 ? "s" : ""}`); draw(); });
  S.querySelectorAll("[data-file]").forEach(a => a.onclick = async e => { e.preventDefault(); const u = await fileUrl(a.dataset.file); if (u) window.open(u, "_blank"); });
  $("#bdel", S).onclick = () => { if (!confirm(`Remove "${p.name}"? (Undo brings it back.)`)) return; P.projects = P.projects.filter(x => x !== p); open = null; step("Removed a project"); draw(); };
}
async function shrink(f) { try { const u = URL.createObjectURL(f), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }); const k = Math.min(1, 2000 / Math.max(im.width, im.height)); if (k === 1 && f.size < 1.5e6) { URL.revokeObjectURL(u); return f; }
  const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); return await new Promise(r => c.toBlob(r, "image/webp", .85)); } catch { return f; } }

// ------------------------------------------------------------------ sending the brief: text, PDF, web page (photos inside)
async function briefHtml() { view = "brief"; await drawBrief(); const b = $("#brief").cloneNode(true); b.querySelectorAll("textarea,button").forEach(x => x.remove());
  for (const im of b.querySelectorAll("img")) { try { const bl = await (await fetch(im.src)).blob(); im.src = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(bl); }); } catch {} }
  return `<!doctype html><html><head><meta charset="utf-8"><title>Brief ${day}</title><style>body{font:15px/1.55 "Segoe UI",Arial,sans-serif;color:#1d1d1f;max-width:860px;margin:30px auto;padding:0 20px}h1{font-size:26px;margin:0}h2{font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:#0a8f96;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:26px}.dim,.empty{color:#667}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e3e3e3;padding:6px 8px;text-align:left;vertical-align:top}.up{border-left:3px solid #0a8f96;padding:4px 10px;margin:8px 0}.ph img{height:110px;border-radius:6px;margin:4px 4px 0 0}.late{color:#c62828;font-weight:700}.soon{color:#b7791f;font-weight:700}.proj{margin-top:12px;font-weight:700}@page{margin:.6in}</style></head><body>${b.innerHTML}</body></html>`; }
function briefText() { const live = P.projects.filter(p => p.status !== "done"); let t = `Brief for ${nice(day)}\n\n`;
  const todays = P.projects.map(p => ({ p, ups: p.updates.filter(u => u.date === day && !u.auto) })).filter(x => x.ups.length);
  t += "WHAT GOT DONE\n" + (todays.map(({ p, ups }) => `${p.name}${p.place ? " (" + p.place + ")" : ""}\n` + ups.map(u => "  - " + u.text.replace(/\*\*/g, "").replace(/\n/g, " ")).join("\n")).join("\n") || "  (nothing logged)") + "\n\n";
  const due = live.filter(p => p.due && daysTo(p.due) <= 7); t += "DUE SOON OR LATE\n" + (due.map(p => `  - ${p.name}: ${dueTag(p).replace(/<[^>]+>/g, "")}; next: ${p.next || "-"}`).join("\n") || "  (none)") + "\n\n";
  t += "EVERY PROJECT\n" + P.projects.map(p => `  - ${p.name}: ${COLS.find(c => c[0] === p.status)[1]}, ${p.progress}% done${p.next ? "; next: " + p.next : ""}`).join("\n"); return t; }
function sendDialog() {
  let d = $("#secdlg"); if (!d) { d = document.createElement("div"); d.id = "secdlg"; d.className = "dlg"; document.body.appendChild(d); }
  d.innerHTML = `<div class="box"><h3>📤 Share the brief for ${esc(nice(day))}</h3><div class="row" style="flex-direction:column;align-items:stretch">
    <button class="btn go" data-s="copy">Copy as text (paste into an email or text message)</button><button class="btn" data-s="pdf">PDF with photos (print window → Save as PDF)</button><button class="btn" data-s="html">Web page with photos (one file, opens anywhere)</button></div><div class="btns"><button class="btn" data-s="x">Cancel</button></div></div>`;
  d.classList.add("on"); d.onclick = async e => { const s = e.target.closest("[data-s]")?.dataset.s; if (e.target === d || s === "x") return d.classList.remove("on"); if (!s) return; d.classList.remove("on");
    if (s === "copy") { try { await navigator.clipboard.writeText(briefText()); SEC.toast("Copied. Paste it anywhere."); } catch { SEC.toast("Couldn't reach the clipboard."); } }
    if (s === "html") SEC.save(new Blob([await briefHtml()], { type: "text/html" }), `Brief ${day}.html`);
    if (s === "pdf") { const h = await briefHtml(); let f = $("#bprint"); f?.remove(); f = document.createElement("iframe"); f.id = "bprint"; f.style.cssText = "position:fixed;width:0;height:0;border:0"; document.body.appendChild(f); f.srcdoc = h; f.onload = () => { SEC.toast("Choose <b>Save as PDF</b> in the print window.", 4000); f.contentWindow.print(); }; } };
}

SEC.commands(TAB, [
  { id: "bbrief", label: "Today's brief", short: "Brief", icon: "☀", top: true, words: "daily summary morning", run: () => { view = "brief"; day = today(); draw(); } },
  { id: "bboard", label: "Projects board", short: "Projects", icon: "▦", top: true, words: "kanban board jobs", run: () => { view = "board"; draw(); } },
  { id: "bnewp", label: "New project", short: "New", icon: "＋", top: true, words: "add job", run: newProject },
  { id: "bshare", label: "Share the brief (copy, PDF, web page)", short: "Share", icon: "📤", top: true, sepBefore: true, words: "send email print export", run: sendDialog },
  { id: "bbak", label: "Save a backup of all projects", icon: "💾", words: "export backup", run: async () => { const files = {}; for (const p of P.projects) for (const id of [...p.files.map(f => f.id), ...p.updates.flatMap(u => u.files)]) { const b = await fileGet(id).catch(() => null); if (b) files[id] = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }); } SEC.save(new Blob([JSON.stringify({ P, files })], { type: "application/json" }), `Projects backup ${today()}.secprojects`); } },
  { id: "bres", label: "Bring back a projects backup", icon: "📂", words: "import restore", run: () => { const i = document.createElement("input"); i.type = "file"; i.accept = ".secprojects,.json"; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); for (const [id, u] of Object.entries(d.files || {})) await filePut(id, await (await fetch(u)).blob()); P = d.P; step("Restored a backup"); draw(); } catch { SEC.toast("That isn't a projects backup."); } }; i.click(); } },
]);
SEC.ready(TAB, { mount, snapshot: snap, restore, key(e) { if (e.key === "Escape" && open) { open = null; drawSide(); } } });
window.SEC_BRIEF = { get P() { return P; }, newProject, briefText, draw, setView: v => { view = v; draw(); } };
