// Secretary · Make an App · the app engine (24 Nov 2026). One file runs every app the builder makes: inside Secretary (the live
// preview) and inside the one-file app it saves (this source is copied into that file). It needs nothing else: no server, no
// account, no internet. Records live in this device's browser storage (IndexedDB); Backup / Restore moves them between devices.
// An app design ("def") = company (name, logo, colour, contact, people) + modules; a module = fields + the views that suit them.
// Field types: text long number money date time choice check person link phone email url address photo file signature lines checks.
export const TYPES = { text: "Short text", long: "Long text (🎤 say it)", number: "Number", money: "Money", date: "Date", time: "Time", choice: "Pick one", check: "Yes / no", person: "Person on the team",
  link: "Link to another list", phone: "Phone", email: "Email", url: "Web link", address: "Address", photo: "Photos", file: "Files", signature: "Signature", lines: "Line items (qty × price)", checks: "Checklist" };
const DONE = /^(done|closed|paid|solved|approved|answered|accepted|declined|rejected|retired|returned|won|lost|pass|sent back|cancel+ed|complete)/i;
const DUE = /due|expires|valid until|deadline|answer due|due back|next date|work date/i;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = v => (+v || 0).toLocaleString(undefined, { style: "currency", currency: "USD" });
const lday = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10), today = () => lday(Date.now());
const dshow = d => d ? new Date(d + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
const linesTotal = v => (Array.isArray(v) ? v : []).reduce((a, r) => a + (+r.q || 0) * (+r.p || 0), 0);

export function runApp(host, def, opt = {}) {
  const dbName = (opt.preview ? "secapp_preview_" : "secapp_") + def.id;
  let dbp = null; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open(dbName, 1); r.onupgradeneeded = () => r.result.createObjectStore("rec", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction("rec", mode), s = t.objectStore("rec"); const r = fn(s); t.oncomplete = () => ok(r?.result); t.onerror = () => no(t.error); }); };
  let R = [];                                                     // all records in memory (small business sizes)
  const load = async () => { R = (await tx("readonly", s => s.getAll())) || []; };
  const put = rec => tx("readwrite", s => s.put(rec)); const del = id => tx("readwrite", s => s.delete(id));
  const M = id => def.modules.find(m => m.id === id), F = (m, t) => m.fields.filter(f => f.t === t), title = (m, r) => { const f = m.fields[0]; return f ? show(f, r.f[f.k], true) || "(untitled)" : "(untitled)"; };
  const me = () => { try { return localStorage.getItem(dbName + ".me") || ""; } catch { return ""; } };
  let view = { page: "home" }, undoDel = null;
  const acc = def.color || "#2563eb", dark = !!def.dark;
  host.innerHTML = ""; const root = document.createElement("div"); root.className = "xa" + (dark ? " dk" : ""); host.appendChild(root);
  root.innerHTML = `<style>
  .xa{--a:${acc};--bg:${dark ? "#111418" : "#f6f7f9"};--card:${dark ? "#1b2027" : "#fff"};--ink:${dark ? "#e9edf2" : "#1c2230"};--dim:${dark ? "#98a2b3" : "#667085"};--line:${dark ? "#2c3440" : "#e3e6ec"};
    position:relative;display:flex;flex-direction:column;height:100%;min-height:420px;background:var(--bg);color:var(--ink);font:15px "Segoe UI",system-ui,sans-serif;overflow:hidden}
  .xa *{box-sizing:border-box}.xa button,.xa input,.xa select,.xa textarea{font:inherit;color:inherit}
  .xa .xhd{display:flex;align-items:center;gap:10px;padding:8px 14px;background:var(--card);border-bottom:3px solid var(--a)}.xa .xhd img{height:34px;max-width:120px;object-fit:contain}
  .xa .xhd b{font-size:17px}.xa .xhd .tg{color:var(--dim);font-size:13px}.xa .sp{flex:1}
  .xa .bd{flex:1;display:flex;min-height:0}.xa nav{width:220px;flex:none;overflow:auto;background:var(--card);border-right:1px solid var(--line);padding:8px}
  .xa nav button{display:flex;gap:9px;align-items:center;width:100%;text-align:left;border:0;background:none;padding:9px 10px;border-radius:9px;cursor:pointer}
  .xa nav button.on{background:var(--a);color:#fff;font-weight:700}.xa nav button:not(.on):hover{background:color-mix(in srgb,var(--a) 12%,transparent)}.xa nav .c{margin-left:auto;font-size:12px;opacity:.7}
  .xa main{flex:1;overflow:auto;padding:16px 18px 80px}.xa h2{margin:0 0 12px;font-size:21px}.xa h3{margin:16px 0 8px;font-size:14px;letter-spacing:.06em;color:var(--dim);text-transform:uppercase}
  .xa .b{height:36px;padding:0 13px;border-radius:9px;border:1px solid var(--line);background:var(--card);cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
  .xa .b.go{background:var(--a);border-color:var(--a);color:#fff;font-weight:700}.xa .b.red{color:#d92d20}.xa .b:hover{border-color:var(--a)}
  .xa .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
  .xa input[type=text],.xa input[type=number],.xa input[type=date],.xa input[type=time],.xa input[type=email],.xa input[type=tel],.xa input[type=url],.xa select,.xa textarea{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:8px 10px;width:100%}
  .xa textarea{min-height:84px;resize:vertical}.xa .srch{max-width:280px}
  .xa .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}.xa .tile{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;cursor:pointer}
  .xa .tile .n{font-size:26px;font-weight:700}.xa .tile .m{color:var(--dim);font-size:13px}.xa .tile.warn{border-color:#f79009}.xa .tile.bad{border-color:#d92d20}
  .xa table{width:100%;border-collapse:collapse;background:var(--card);border-radius:10px;overflow:hidden}.xa th,.xa td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
  .xa th{font-size:12px;color:var(--dim);cursor:pointer;user-select:none}.xa tbody tr{cursor:pointer}.xa tbody tr:hover{background:color-mix(in srgb,var(--a) 8%,transparent)}
  .xa .pill{display:inline-block;padding:1px 9px;border-radius:999px;font-size:12px;background:color-mix(in srgb,var(--a) 16%,transparent)}.xa .pill.late{background:#fee4e2;color:#b42318}
  .xa .board{display:flex;gap:10px;overflow:auto;align-items:flex-start}.xa .col{flex:0 0 250px;background:color-mix(in srgb,var(--line) 45%,transparent);border-radius:12px;padding:8px;min-height:120px}
  .xa .col h4{margin:2px 4px 8px;font-size:13px}.xa .card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px;margin-bottom:8px;cursor:grab}.xa .col.over{outline:2px dashed var(--a)}
  .xa .card img,.xa .gal img{width:100%;border-radius:8px;display:block;margin-top:6px;max-height:140px;object-fit:cover}
  .xa .gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}.xa .gal div{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px;cursor:pointer;font-size:13px}
  .xa .cal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.xa .cal div{background:var(--card);border:1px solid var(--line);border-radius:8px;min-height:84px;padding:4px;font-size:12px}
  .xa .cal .dn{font-weight:700;color:var(--dim)}.xa .cal .td{border-color:var(--a)}.xa .cal span{display:block;background:color-mix(in srgb,var(--a) 15%,transparent);border-radius:5px;padding:1px 5px;margin-top:3px;cursor:pointer;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  .xa .form{max-width:760px;display:grid;grid-template-columns:1fr 1fr;gap:12px 16px}.xa .form .wide{grid-column:1/-1}.xa .form label{display:block;font-size:13px;color:var(--dim);margin-bottom:4px}
  .xa .pics{display:flex;gap:8px;flex-wrap:wrap}.xa .pics div{position:relative}.xa .pics img{width:110px;height:84px;object-fit:cover;border-radius:8px;display:block}.xa .pics button{position:absolute;right:2px;top:2px;border:0;border-radius:50%;width:22px;height:22px;background:#000a;color:#fff;cursor:pointer}
  .xa .sig{border:1px dashed var(--line);border-radius:8px;background:#fff;touch-action:none;width:100%;max-width:420px;height:140px;display:block}
  .xa .ln td,.xa .ln th{padding:4px}.xa .ln input{padding:6px}.xa .feed div{padding:7px 0;border-bottom:1px solid var(--line);cursor:pointer}
  .xa .toast{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:9px 14px;border-radius:10px;display:none;gap:10px;align-items:center;z-index:9}
  .xa .toast button{background:none;border:1px solid currentColor;border-radius:7px;color:inherit;cursor:pointer;padding:2px 8px}.xa .hist{font-size:13px;color:var(--dim)}
  @media (max-width:720px){.xa .bd{flex-direction:column-reverse}.xa nav{width:auto;display:flex;overflow-x:auto;border-right:0;border-top:1px solid var(--line);padding:4px}.xa nav button{flex-direction:column;gap:2px;font-size:11px;padding:6px 8px;width:auto;min-width:64px;text-align:center}.xa nav .c,.xa nav .tx{display:none}.xa .form{grid-template-columns:1fr}.xa main{padding:12px 12px 70px}}
  </style><div class="xhd">${def.logo ? `<img src="${def.logo}" alt="">` : ""}<div><b>${esc(def.name || "Our app")}</b>${def.tagline ? `<div class="tg">${esc(def.tagline)}</div>` : ""}</div><span class="sp"></span>
  <select class="me" title="Who is using this device (it signs your changes)" style="width:auto"><option value="">Who are you?</option>${(def.people || []).map(p => `<option ${me() === p.name ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div>
  <div class="bd"><nav></nav><main></main></div><div class="toast"></div>`;
  const nav = root.querySelector("nav"), main = root.querySelector("main"), toastEl = root.querySelector(".toast");
  root.querySelector(".me").onchange = e => { try { localStorage.setItem(dbName + ".me", e.target.value); } catch {} };
  const toast = (h, undo) => { toastEl.innerHTML = h + (undo ? ` <button>Undo</button>` : ""); toastEl.style.display = "flex"; clearTimeout(toast.t);
    if (undo) toastEl.querySelector("button").onclick = () => { toastEl.style.display = "none"; undo(); }; toast.t = setTimeout(() => toastEl.style.display = "none", undo ? 8000 : 3000); };

  // ------------------------------------------------------------ showing a value
  function show(f, v, plain) {
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) return "";
    switch (f.t) {
      case "money": return money(v); case "date": return dshow(v); case "check": return v ? "✓ Yes" : "";
      case "link": { const r = R.find(x => x.id === v), m = M(f.link); return r && m ? title(m, r) : ""; }
      case "photo": return plain ? `${v.length} photo${v.length > 1 ? "s" : ""}` : `📷 ${v.length}`; case "file": return `📎 ${v.length}`; case "signature": return "✍ signed";
      case "lines": return money(linesTotal(v)); case "checks": { const n = Object.values(v).filter(Boolean).length; return `${n}/${(f.opts || []).length} ticked`; }
      case "long": return plain ? String(v).slice(0, 80) : esc(String(v).slice(0, 120)); default: return plain ? String(v) : esc(v);
    }
  }
  const late = (m, r) => { const st = F(m, "choice")[0], s = st ? r.f[st.k] : ""; if (s && DONE.test(s)) return false; return m.fields.some(f => f.t === "date" && DUE.test(f.l) && r.f[f.k] && r.f[f.k] < today()); };
  const soon = (m, r) => { const st = F(m, "choice")[0], s = st ? r.f[st.k] : ""; if (s && DONE.test(s)) return false; const lim = lday(Date.now() + 14 * 864e5);
    return m.fields.some(f => f.t === "date" && DUE.test(f.l) && r.f[f.k] && r.f[f.k] >= today() && r.f[f.k] <= lim); };
  const totalOf = (m, rs) => { const f = F(m, "money")[0] || F(m, "lines")[0]; return f ? rs.reduce((a, r) => a + (f.t === "lines" ? linesTotal(r.f[f.k]) : +r.f[f.k] || 0), 0) : null; };

  // ------------------------------------------------------------ pages
  function drawNav() {
    nav.innerHTML = `<button data-go="home" class="${view.page === "home" ? "on" : ""}"><span>🏠</span><span class="tx">Home</span></button>` +
      (def.modules.some(m => m.report) ? `<button data-go="today" class="${view.page === "today" ? "on" : ""}"><span>📰</span><span class="tx">Today's report</span></button>` : "") +
      def.modules.map(m => `<button data-go="${m.id}" class="${view.m === m.id && view.page !== "home" ? "on" : ""}"><span>${m.icon || "•"}</span><span class="tx">${esc(m.name)}</span><span class="c">${R.filter(r => r.m === m.id).length || ""}</span></button>`).join("") +
      `<button data-go="data"><span>💾</span><span class="tx">Backup & data</span></button>`;
    nav.onclick = e => { const g = e.target.closest("[data-go]")?.dataset.go; if (!g) return; view = ["home", "today", "data"].includes(g) ? { page: g } : { page: "list", m: g, v: (M(g).views || ["list"])[0] }; draw(); };
  }
  function draw() { drawNav(); main.scrollTop = 0; ({ home, today: todayPage, data: dataPage, list: listPage, rec: recPage })[view.page](); }

  function home() {
    const lateAll = [], soonAll = [];
    def.modules.forEach(m => R.filter(r => r.m === m.id).forEach(r => { if (late(m, r)) lateAll.push([m, r]); else if (soon(m, r)) soonAll.push([m, r]); }));
    const recent = [...R].sort((a, b) => (b.u || 0) - (a.u || 0)).slice(0, 12);
    main.innerHTML = `<h2>${esc(def.homeTitle || "Good to see you")}${me() ? ", " + esc(me().split(" ")[0]) : ""}</h2>
      <div class="row">${def.modules.filter(m => m.kind !== "shifts").slice(0, 6).map(m => `<button class="b" data-new="${m.id}">＋ ${esc(m.one || m.name)}</button>`).join("")}</div>
      <div class="tiles">${def.modules.map(m => { const rs = R.filter(r => r.m === m.id), l = rs.filter(r => late(m, r)).length, t = totalOf(m, rs), st = F(m, "choice")[0], open = st ? rs.filter(r => r.f[st.k] && !DONE.test(r.f[st.k])).length : null;
        return `<div class="tile ${l ? "bad" : ""}" data-go="${m.id}"><div class="m">${m.icon || ""} ${esc(m.name)}</div><div class="n">${rs.length}</div><div class="m">${open != null ? `${open} open · ` : ""}${l ? `<b style="color:#d92d20">${l} late</b> · ` : ""}${t != null ? money(t) : ""}</div></div>`; }).join("")}</div>
      ${lateAll.length ? `<h3>⚠ Late (${lateAll.length})</h3>${miniList(lateAll)}` : ""}${soonAll.length ? `<h3>Coming up in the next 2 weeks (${soonAll.length})</h3>${miniList(soonAll)}` : ""}
      <h3>Latest changes</h3><div class="feed">${recent.map(r => { const m = M(r.m); return m ? `<div data-open="${r.id}">${m.icon || ""} <b>${esc(title(m, r))}</b> <span class="hist">· ${esc(m.one || m.name)} · ${new Date(r.u).toLocaleString()}${r.by ? " · " + esc(r.by) : ""}</span></div>` : ""; }).join("") || `<div class="hist">Nothing yet. Press one of the ＋ buttons to add the first thing.</div>`}</div>`;
    main.onclick = e => { const n = e.target.closest("[data-new]"), g = e.target.closest("[data-go]"), o = e.target.closest("[data-open]");
      if (n) openRec(n.dataset.new); else if (o) openRec(null, o.dataset.open); else if (g) { view = { page: "list", m: g.dataset.go, v: (M(g.dataset.go).views || ["list"])[0] }; draw(); } };
  }
  const miniList = arr => `<table><tbody>${arr.map(([m, r]) => { const df = m.fields.find(f => f.t === "date" && DUE.test(f.l) && r.f[f.k]); return `<tr data-open="${r.id}"><td>${m.icon || ""} ${esc(title(m, r))}</td><td>${esc(m.one || m.name)}</td><td><span class="pill ${late(m, r) ? "late" : ""}">${df ? esc(df.l) + " " + dshow(r.f[df.k]) : ""}</span></td></tr>`; }).join("")}</tbody></table>`;

  function listPage() {
    const m = M(view.m); if (!m) { view = { page: "home" }; return draw(); }
    if (m.kind === "shifts") {                                   // the scheduler: in Secretary it's shifts.html next door; in a saved app it rides along
      main.innerHTML = ""; const fr = document.createElement("iframe"); fr.title = "Staff schedule"; fr.style.cssText = "border:0;width:100%;height:100%;min-height:70vh;display:block";
      if (def.shiftsHtml) fr.srcdoc = def.shiftsHtml; else fr.src = "shifts.html"; main.append(fr); main.style.padding = "0"; return;
    }
    main.style.padding = "";
    const views = m.views || ["list"], q = (view.q || "").toLowerCase(), st = F(m, "choice")[0];
    let rs = R.filter(r => r.m === m.id && (!q || JSON.stringify(m.fields.map(f => show(f, r.f[f.k], true))).toLowerCase().includes(q)) && (!view.only || (st && r.f[st.k] === view.only)));
    if (view.sort) { const f = m.fields.find(x => x.k === view.sort); rs.sort((a, b) => { const A = f.t === "money" || f.t === "number" ? +a.f[f.k] || 0 : show(f, a.f[f.k], true), B = f.t === "money" || f.t === "number" ? +b.f[f.k] || 0 : show(f, b.f[f.k], true); return (A > B ? 1 : A < B ? -1 : 0) * (view.desc ? -1 : 1); }); }
    else rs.sort((a, b) => (b.u || 0) - (a.u || 0));
    const VN = { list: "☰ List", board: "▥ Board", calendar: "📅 Calendar", gallery: "🖼 Photos" };
    main.innerHTML = `<h2>${m.icon || ""} ${esc(m.name)}</h2><div class="row"><button class="b go" data-new>＋ New ${esc(m.one || "")}</button><input type="text" class="srch" placeholder="Search…" value="${esc(view.q || "")}">
      ${st ? `<select style="width:auto" class="only"><option value="">Every ${esc(st.l.toLowerCase())}</option>${(st.opts || []).map(o => `<option ${view.only === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>` : ""}
      <span class="sp"></span>${views.length > 1 ? views.map(v => `<button class="b ${view.v === v ? "go" : ""}" data-v="${v}">${VN[v]}</button>`).join("") : ""}<button class="b" data-print>🖨 Print list</button><button class="b" data-csv>⇩ Spreadsheet</button></div><div class="vw"></div>
      ${totalOf(m, rs) != null ? `<p class="hist">Total of what's shown: <b>${money(totalOf(m, rs))}</b></p>` : ""}`;
    const vw = main.querySelector(".vw"), cols = m.fields.filter(f => !["long", "photo", "file", "signature", "checks"].includes(f.t)).slice(0, 6);
    if (view.v === "board" && st) {
      vw.innerHTML = `<div class="board">${[...(st.opts || []), ""].map(o => { const cs = rs.filter(r => (r.f[st.k] || "") === o); if (!o && !cs.length) return "";
        return `<div class="col" data-col="${esc(o)}"><h4>${esc(o || "(none)")} · ${cs.length}</h4>${cs.map(r => { const p = F(m, "photo")[0], pic = p && r.f[p.k]?.[0];
          return `<div class="card" draggable="true" data-open="${r.id}"><b>${esc(title(m, r))}</b><div class="hist">${cols.slice(1, 4).filter(f => f.k !== st.k).map(f => show(f, r.f[f.k])).filter(Boolean).join(" · ")}</div>${late(m, r) ? `<span class="pill late">late</span>` : ""}${pic ? `<img src="${pic}" alt="">` : ""}</div>`; }).join("")}</div>`; }).join("")}</div>`;
      let dragId = null;
      vw.addEventListener("dragstart", e => dragId = e.target.closest("[data-open]")?.dataset.open);
      vw.addEventListener("dragover", e => { const c = e.target.closest(".col"); if (!c || !dragId) return; e.preventDefault(); vw.querySelectorAll(".over").forEach(x => x.classList.remove("over")); c.classList.add("over"); });
      vw.addEventListener("drop", async e => { const c = e.target.closest(".col"); if (!c || !dragId) return; e.preventDefault(); const r = R.find(x => x.id === dragId); dragId = null; if (!r || (r.f[st.k] || "") === c.dataset.col) return draw();
        await saveRec(r, { ...r.f, [st.k]: c.dataset.col }, `${st.l} → ${c.dataset.col || "(none)"}`); draw(); });
    } else if (view.v === "calendar") {
      const df = F(m, "date")[0], base = view.month ? new Date(view.month + "-01T12:00") : new Date(), y = base.getFullYear(), mo = base.getMonth(), first = new Date(y, mo, 1), start = new Date(y, mo, 1 - first.getDay());
      const key = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      vw.innerHTML = `<div class="row"><button class="b" data-mo="-1">◀</button><b>${first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b><button class="b" data-mo="1">▶</button><button class="b" data-mo="0">This month</button></div>
        <div class="cal">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<div class="dn" style="min-height:0">${d}</div>`).join("")}${Array.from({ length: 42 }, (_, i) => { const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = key(d);
          return `<div class="${k === today() ? "td" : ""}" style="${d.getMonth() !== mo ? "opacity:.45" : ""}">${d.getDate()}${df ? rs.filter(r => r.f[df.k] === k).map(r => `<span data-open="${r.id}">${esc(title(m, r))}</span>`).join("") : ""}</div>`; }).join("")}</div>`;
      vw.onclick = e => { const b = e.target.closest("[data-mo]"); if (!b) return; e.stopPropagation(); const n = +b.dataset.mo; const d = n ? new Date(y, mo + n, 1) : new Date(); view.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; draw(); };
    } else if (view.v === "gallery") {
      const pf = F(m, "photo"); vw.innerHTML = `<div class="gal">${rs.flatMap(r => pf.flatMap(f => (r.f[f.k] || []).map(src => `<div data-open="${r.id}"><img src="${src}" alt=""><b>${esc(title(m, r))}</b></div>`))).join("") || `<p class="hist">No photos yet.</p>`}</div>`;
    } else {
      vw.innerHTML = rs.length ? `<table><thead><tr>${cols.map(f => `<th data-sort="${f.k}">${esc(f.l)}${view.sort === f.k ? (view.desc ? " ▾" : " ▴") : ""}</th>`).join("")}</tr></thead><tbody>${rs.map(r => `<tr data-open="${r.id}">${cols.map((f, i) => `<td>${i === 0 ? `<b>${show(f, r.f[f.k]) || "(untitled)"}</b>` : f === st ? (r.f[f.k] ? `<span class="pill">${esc(r.f[f.k])}</span>` : "") : show(f, r.f[f.k])}${i === 0 && late(m, r) ? ` <span class="pill late">late</span>` : ""}</td>`).join("")}</tr>`).join("")}</tbody></table>`
        : `<p class="hist">${q || view.only ? "Nothing matches." : `No ${esc((m.one || m.name).toLowerCase())} yet. Press ＋ New to add one.`}</p>`;
    }
    const s = main.querySelector(".srch"); s.oninput = () => { view.q = s.value; clearTimeout(s.t); s.t = setTimeout(() => { const p = s.selectionStart; draw(); const n = main.querySelector(".srch"); n.focus(); n.setSelectionRange(p, p); }, 250); };
    const o = main.querySelector(".only"); if (o) o.onchange = () => { view.only = o.value; draw(); };
    main.onclick = e => { const t = e.target;
      if (t.closest("[data-new]")) return openRec(m.id); const op = t.closest("[data-open]"); if (op) return openRec(null, op.dataset.open);
      const v = t.closest("[data-v]"); if (v) { view.v = v.dataset.v; return draw(); } const so = t.closest("[data-sort]"); if (so) { view.desc = view.sort === so.dataset.sort ? !view.desc : false; view.sort = so.dataset.sort; return draw(); }
      if (t.closest("[data-csv]")) return csv(m, rs); if (t.closest("[data-print]")) return printList(m, rs); };
  }

  // ------------------------------------------------------------ one record: the form
  function openRec(mid, id) { const r = id ? R.find(x => x.id === id) : null; view = { page: "rec", m: r ? r.m : mid, id: r ? r.id : null, back: view.page === "rec" ? view.back : { ...view } }; draw(); }
  let work = null;
  function recPage() {
    const m = M(view.m), r = view.id ? R.find(x => x.id === view.id) : null; if (!m) { view = { page: "home" }; return draw(); }
    work = structuredClone(r ? r.f : Object.fromEntries(m.fields.map(f => [f.k, f.t === "date" && /^(date|taken|when|asked|received|earned)$/i.test(f.l) ? today() : f.t === "person" && me() ? me() : f.t === "choice" && f.opts?.length && /status|stage|result/i.test(f.l) ? f.opts[0] : undefined]).filter(([, v]) => v != null)));
    const back = R.filter(x => x.id !== view.id && view.id && Object.values(x.f).includes(view.id));
    main.innerHTML = `<div class="row"><button class="b" data-back>◀ Back</button><h2 style="margin:0">${m.icon || ""} ${r ? esc(title(m, r)) : "New " + esc((m.one || m.name).toLowerCase())}</h2><span class="sp"></span>
      ${r ? `<button class="b" data-print>🖨 Print / PDF</button><button class="b" data-copy>Copy as text</button><button class="b red" data-del>Delete</button>` : ""}<button class="b go" data-save>Save</button></div>
      <div class="form">${m.fields.map(f => `<div class="${["long", "photo", "file", "signature", "lines", "checks"].includes(f.t) ? "wide" : ""}" data-f="${f.k}"><label>${esc(f.l)}${f.req ? " *" : ""}</label>${widget(f)}</div>`).join("")}</div>
      ${back.length ? `<h3>Linked to this</h3><div class="feed">${back.map(x => { const mm = M(x.m); return mm ? `<div data-open="${x.id}">${mm.icon || ""} <b>${esc(title(mm, x))}</b> <span class="hist">· ${esc(mm.one || mm.name)}</span></div>` : ""; }).join("")}</div>` : ""}
      ${r?.h?.length ? `<h3>History</h3><div class="hist">${r.h.slice().reverse().map((h, i) => `<div>${new Date(h.t).toLocaleString()} · ${esc(h.w)}${h.by ? " · " + esc(h.by) : ""}${h.f ? ` <button class="b" style="height:26px" data-ver="${r.h.length - 1 - i}">Go back to before this</button>` : ""}</div>`).join("")}</div>` : ""}`;
    wireForm(m);
    main.onclick = async e => { const t = e.target;
      if (t.closest("[data-back]")) { view = view.back?.page && view.back.page !== "rec" ? view.back : { page: "list", m: m.id, v: (m.views || ["list"])[0] }; return draw(); }
      const op = t.closest("[data-open]"); if (op) return openRec(null, op.dataset.open);
      if (t.closest("[data-save]")) { const miss = m.fields.find(f => f.req && (work[f.k] == null || work[f.k] === "")); if (miss) return toast(`Please fill in “${esc(miss.l)}”.`);
        if (r) await saveRec(r, work, "Changed"); else { const n = { id: uid(), m: m.id, f: work, c: Date.now(), u: Date.now(), by: me(), h: [{ t: Date.now(), w: "Added", by: me() }] }; await put(n); R.push(n); view.id = n.id; }
        toast("Saved."); return draw(); }
      if (t.closest("[data-del]")) { const copy = structuredClone(r); await del(r.id); R = R.filter(x => x.id !== r.id); view = view.back?.page && view.back.page !== "rec" ? view.back : { page: "list", m: m.id, v: (m.views || ["list"])[0] }; draw();
        return toast(`Deleted “${esc(title(m, copy))}”.`, async () => { await put(copy); R.push(copy); draw(); }); }
      const ver = t.closest("[data-ver]"); if (ver) { const h = r.h[+ver.dataset.ver]; await saveRec(r, structuredClone(h.f), "Went back to an earlier version"); toast("Done. (History keeps the version you left.)"); return draw(); }
      if (t.closest("[data-print]")) return printRecs([[m, r]], title(m, r));
      if (t.closest("[data-copy]")) { const s = `${m.one || m.name}: ${title(m, r)}\n` + m.fields.map(f => { const v = show(f, r.f[f.k], true); return v ? `${f.l}: ${f.t === "long" ? r.f[f.k] : v}` : ""; }).filter(Boolean).join("\n"); try { await navigator.clipboard.writeText(s); toast("Copied: paste it into an email or text."); } catch { toast("Couldn't copy here."); } } };
  }
  async function saveRec(r, f, what) { const old = r.f; r.h = [...(r.h || []), { t: Date.now(), w: what, by: me(), f: old }].slice(-30); r.f = f; r.u = Date.now(); r.by = me(); await put(r); }

  function widget(f) {
    const v = work[f.k], A = `data-k="${f.k}"`;
    switch (f.t) {
      case "long": return `<textarea ${A}>${esc(v || "")}</textarea>${("webkitSpeechRecognition" in window || "SpeechRecognition" in window) ? `<button class="b" data-say="${f.k}" style="margin-top:6px">🎤 Say it</button>` : ""}`;
      case "number": case "money": return `<input type="number" step="any" ${A} value="${esc(v ?? "")}">`;
      case "date": case "time": return `<input type="${f.t}" ${A} value="${esc(v || "")}">`;
      case "phone": return `<input type="tel" ${A} value="${esc(v || "")}">${v ? ` <a href="tel:${esc(v)}">call</a>` : ""}`;
      case "email": return `<input type="email" ${A} value="${esc(v || "")}">${v ? ` <a href="mailto:${esc(v)}">write</a>` : ""}`;
      case "url": return `<input type="url" ${A} value="${esc(v || "")}">`;
      case "address": return `<input type="text" ${A} value="${esc(v || "")}">${v ? ` <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent(v)}">map</a>` : ""}`;
      case "check": return `<label style="display:flex;gap:8px;align-items:center;color:inherit"><input type="checkbox" ${A} ${v ? "checked" : ""}> Yes</label>`;
      case "choice": return `<select ${A}><option value=""></option>${(f.opts || []).map(o => `<option ${v === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
      case "person": return `<select ${A}><option value=""></option>${(def.people || []).map(p => `<option ${v === p.name ? "selected" : ""}>${esc(p.name)}</option>`).join("")}${v && !(def.people || []).some(p => p.name === v) ? `<option selected>${esc(v)}</option>` : ""}</select>`;
      case "link": { const m = M(f.link); return m ? `<select ${A}><option value=""></option>${R.filter(r => r.m === m.id).map(r => `<option value="${r.id}" ${v === r.id ? "selected" : ""}>${esc(title(m, r))}</option>`).join("")}</select>` : `<div class="hist">(the “${esc(f.link)}” list isn't in this app)</div>`; }
      case "photo": return `<div class="pics">${(v || []).map((s, i) => `<div><img src="${s}" alt=""><button data-rm="${f.k}:${i}" title="Remove">✕</button></div>`).join("")}</div><label class="b" style="margin-top:6px;width:max-content;color:inherit">📷 Add photos<input type="file" accept="image/*" multiple data-pic="${f.k}" hidden></label>`;
      case "file": return `<div class="feed">${(v || []).map((x, i) => `<div style="cursor:default">📎 <a download="${esc(x.n)}" href="${x.d}">${esc(x.n)}</a> <button class="b" style="height:24px" data-rm="${f.k}:${i}">✕</button></div>`).join("")}</div><label class="b" style="margin-top:6px;width:max-content;color:inherit">📎 Add files<input type="file" multiple data-file="${f.k}" hidden></label>`;
      case "signature": return v ? `<img src="${v}" style="max-width:320px;background:#fff;border-radius:8px;display:block"><button class="b" data-rm="${f.k}:sig" style="margin-top:6px">Sign again</button>` : `<canvas class="sig" data-sig="${f.k}" width="840" height="280"></canvas><div class="hist">Sign with a finger or the mouse.</div>`;
      case "lines": { const rows = Array.isArray(v) && v.length ? v : [{ d: "", q: 1, p: "" }]; work[f.k] = rows;
        return `<table class="ln"><thead><tr><th>What</th><th style="width:90px">Qty</th><th style="width:120px">Price</th><th style="width:110px">Amount</th><th style="width:36px"></th></tr></thead><tbody>${rows.map((r, i) => `<tr><td><input type="text" data-ln="${f.k}:${i}:d" value="${esc(r.d)}"></td><td><input type="number" step="any" data-ln="${f.k}:${i}:q" value="${esc(r.q)}"></td><td><input type="number" step="any" data-ln="${f.k}:${i}:p" value="${esc(r.p)}"></td><td>${money((+r.q || 0) * (+r.p || 0))}</td><td><button class="b" style="height:28px" data-lrm="${f.k}:${i}">✕</button></td></tr>`).join("")}</tbody></table>
          <div class="row" style="margin-top:6px"><button class="b" data-ladd="${f.k}">＋ Line</button><span class="sp"></span><b>Total ${money(linesTotal(rows))}</b></div>`; }
      case "checks": { const o = v || {}; return (f.opts || []).map((t, i) => `<label style="display:flex;gap:8px;align-items:center;color:inherit;margin:4px 0"><input type="checkbox" data-ck="${f.k}:${i}" ${o[i] ? "checked" : ""}> ${esc(t)}</label>`).join(""); }
      default: return `<input type="text" ${A} value="${esc(v || "")}">`;
    }
  }
  function wireForm(m) {
    const fm = main.querySelector(".form"), redraw = k => { const f = m.fields.find(x => x.k === k), box = fm.querySelector(`[data-f="${k}"]`); box.innerHTML = `<label>${esc(f.l)}${f.req ? " *" : ""}</label>` + widget(f); if (f.t === "signature") sigPad(box); };
    fm.addEventListener("input", e => { const t = e.target, k = t.dataset.k;
      if (k) { const f = m.fields.find(x => x.k === k); work[k] = t.type === "checkbox" ? t.checked : (f.t === "number" || f.t === "money") ? (t.value === "" ? "" : +t.value) : t.value; }
      if (t.dataset.ln) { const [fk, i, c] = t.dataset.ln.split(":"); work[fk][+i][c] = t.value; const tr = t.closest("tr"), r = work[fk][+i]; tr.children[3].textContent = money((+r.q || 0) * (+r.p || 0)); t.closest(".wide").querySelector(".row b").textContent = "Total " + money(linesTotal(work[fk])); }
      if (t.dataset.ck) { const [fk, i] = t.dataset.ck.split(":"); work[fk] = { ...(work[fk] || {}), [i]: t.checked }; } });
    fm.addEventListener("change", e => { const t = e.target; if (t.tagName === "SELECT" || t.type === "checkbox") t.dispatchEvent(new Event("input", { bubbles: true })); });
    fm.addEventListener("change", async e => { const t = e.target;
      if (t.dataset.pic) { const k = t.dataset.pic; for (const file of t.files) work[k] = [...(work[k] || []), await shrink(file)]; redraw(k); }
      if (t.dataset.file) { const k = t.dataset.file; for (const file of t.files) { if (file.size > 15e6) { toast(`${esc(file.name)} is over 15 MB; keep big files in your drive and paste a link instead.`); continue; } work[k] = [...(work[k] || []), { n: file.name, d: await dataUrl(file) }]; } redraw(k); } });
    fm.addEventListener("click", e => { const t = e.target;
      const rm = t.closest("[data-rm]"); if (rm) { e.preventDefault(); const [k, i] = rm.dataset.rm.split(":"); if (i === "sig") delete work[k]; else work[k] = work[k].filter((_, j) => j !== +i); redraw(k); }
      const la = t.closest("[data-ladd]"); if (la) { work[la.dataset.ladd].push({ d: "", q: 1, p: "" }); redraw(la.dataset.ladd); }
      const lr = t.closest("[data-lrm]"); if (lr) { const [k, i] = lr.dataset.lrm.split(":"); work[k].splice(+i, 1); redraw(k); }
      const say = t.closest("[data-say]"); if (say) listen(say.dataset.say, fm.querySelector(`textarea[data-k="${say.dataset.say}"]`), say); });
    fm.querySelectorAll("[data-f]").forEach(box => { if (box.querySelector("canvas.sig")) sigPad(box); });
  }
  function sigPad(box) {
    const c = box.querySelector("canvas.sig"); if (!c) return; const g = c.getContext("2d"), k = box.parentElement && box.dataset.f; let on = false;
    g.lineWidth = 4; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#111";
    const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    c.onpointerdown = e => { on = true; c.setPointerCapture(e.pointerId); g.beginPath(); g.moveTo(...pt(e)); };
    c.onpointermove = e => { if (!on) return; g.lineTo(...pt(e)); g.stroke(); };
    c.onpointerup = () => { if (!on) return; on = false; work[k] = c.toDataURL("image/png"); };
  }
  function listen(k, ta, btn) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return; const s = new SR(); s.lang = navigator.language || "en-US"; s.interimResults = false;
    btn.textContent = "🎤 Listening… (speak now)"; s.onresult = e => { const said = [...e.results].map(r => r[0].transcript).join(" "); ta.value = (ta.value ? ta.value.trimEnd() + " " : "") + said; work[k] = ta.value; };
    s.onerror = e => toast(e.error === "network" ? "Saying it needs the internet (the browser's speech service)." : "Couldn't hear that: " + esc(e.error)); s.onend = () => btn.textContent = "🎤 Say it"; s.start();
  }
  const dataUrl = f => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
  async function shrink(f) { const u = URL.createObjectURL(f); try { const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement("canvas");
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", .82); } finally { URL.revokeObjectURL(u); } }

  // ------------------------------------------------------------ today's report (the wow moment: photo + a sentence -> today's PDF)
  function todayPage() {
    const d = view.d || today(), mods = def.modules.filter(m => m.report), rs = R.filter(r => mods.some(m => m.id === r.m) && (lday(r.c) === d || m_date(r) === d || lday(r.u) === d));
    main.innerHTML = `<h2>📰 Today's report</h2><div class="row"><input type="date" value="${d}" style="width:auto" class="dd"><button class="b go" data-print>🖨 Make the PDF</button>${mods.map(m => `<button class="b" data-new="${m.id}">＋ ${esc(m.one || m.name)}</button>`).join("")}</div>
      <p class="hist">Everything added or changed on this day in ${mods.map(m => esc(m.name)).join(", ")} goes in the report, with its photos. Print it to PDF and send it to the board.</p>
      <div class="feed">${rs.map(r => { const m = M(r.m); return `<div data-open="${r.id}">${m.icon || ""} <b>${esc(title(m, r))}</b> <span class="hist">· ${esc(m.one || m.name)}</span></div>`; }).join("") || `<p class="hist">Nothing on this day yet.</p>`}</div>`;
    main.querySelector(".dd").onchange = e => { view.d = e.target.value; draw(); };
    main.onclick = e => { const n = e.target.closest("[data-new]"), o = e.target.closest("[data-open]"); if (n) return openRec(n.dataset.new); if (o) return openRec(null, o.dataset.open);
      if (e.target.closest("[data-print]")) printRecs(rs.map(r => [M(r.m), r]), `Report for ${dshow(d)}`); };
  }
  const m_date = r => { const m = M(r.m), f = m && F(m, "date")[0]; return f ? r.f[f.k] : null; };

  // ------------------------------------------------------------ printing (branded), spreadsheet, backup
  function head() { return `<div style="display:flex;align-items:center;gap:14px;border-bottom:3px solid ${acc};padding-bottom:8px;margin-bottom:14px">${def.logo ? `<img src="${def.logo}" style="height:52px">` : ""}<div><div style="font:700 20px 'Segoe UI'">${esc(def.name || "")}</div><div style="color:#667085;font-size:12px">${esc([def.address, def.phone, def.email].filter(Boolean).join(" · "))}</div></div></div>`; }
  function printHtml(t, body) {
    let f = document.getElementById("xaprint"); f?.remove(); f = document.createElement("iframe"); f.id = "xaprint"; f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"; document.body.appendChild(f);
    f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t)}</title><style>body{font:13px 'Segoe UI',sans-serif;color:#1c2230;margin:0}@page{margin:14mm}h1{font-size:18px;margin:0 0 10px}h2{font-size:15px;margin:18px 0 6px;color:${acc}}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e3e6ec;padding:5px 6px;text-align:left;vertical-align:top}th{font-size:11px;color:#667085}.k{color:#667085;width:30%}.pics img{width:31%;margin:1%;border-radius:4px}.rec{break-inside:avoid-page;margin-bottom:14px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${head()}<h1>${esc(t)}</h1>${body}<p style="color:#98a2b3;font-size:11px;margin-top:20px">Printed ${new Date().toLocaleString()}${me() ? " by " + esc(me()) : ""}</p></body></html>`;
    f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); }; toast("In the print window choose “Save as PDF” to make a PDF.");
  }
  function recBody(m, r) {
    const rows = m.fields.map(f => { const v = r.f[f.k]; if (v == null || v === "" || (Array.isArray(v) && !v.length)) return "";
      if (f.t === "photo") return `<tr><td class="k">${esc(f.l)}</td><td class="pics">${v.map(s => `<img src="${s}">`).join("")}</td></tr>`;
      if (f.t === "signature") return `<tr><td class="k">${esc(f.l)}</td><td><img src="${v}" style="height:70px"></td></tr>`;
      if (f.t === "lines") return `<tr><td class="k">${esc(f.l)}</td><td><table><tr><th>What</th><th>Qty</th><th>Price</th><th>Amount</th></tr>${v.map(x => `<tr><td>${esc(x.d)}</td><td>${esc(x.q)}</td><td>${money(x.p)}</td><td>${money((+x.q || 0) * (+x.p || 0))}</td></tr>`).join("")}<tr><td colspan="3"><b>Total</b></td><td><b>${money(linesTotal(v))}</b></td></tr></table></td></tr>`;
      if (f.t === "checks") return `<tr><td class="k">${esc(f.l)}</td><td>${(f.opts || []).map((t, i) => `${v[i] ? "☑" : "☐"} ${esc(t)}`).join("<br>")}</td></tr>`;
      if (f.t === "file") return `<tr><td class="k">${esc(f.l)}</td><td>${v.map(x => esc(x.n)).join(", ")}</td></tr>`;
      return `<tr><td class="k">${esc(f.l)}</td><td>${f.t === "long" ? esc(v).replace(/\n/g, "<br>") : show(f, v)}</td></tr>`; }).join("");
    return `<div class="rec"><h2>${m.icon || ""} ${esc(m.one || m.name)}: ${esc(title(m, r))}</h2><table>${rows}</table></div>`;
  }
  const printRecs = (pairs, t) => printHtml(t, pairs.map(([m, r]) => recBody(m, r)).join("") || "<p>Nothing to show.</p>");
  function printList(m, rs) { const cols = m.fields.filter(f => !["long", "photo", "file", "signature", "checks"].includes(f.t)).slice(0, 7), t = totalOf(m, rs);
    printHtml(m.name, `<table><tr>${cols.map(f => `<th>${esc(f.l)}</th>`).join("")}</tr>${rs.map(r => `<tr>${cols.map(f => `<td>${show(f, r.f[f.k])}</td>`).join("")}</tr>`).join("")}</table>${t != null ? `<p><b>Total ${money(t)}</b></p>` : ""}`); }
  function save(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  function csv(m, rs) { const cols = m.fields.filter(f => !["photo", "file", "signature"].includes(f.t)), q = s => `"${String(s ?? "").replace(/"/g, '""')}"`;
    save(new Blob(["﻿" + [cols.map(f => q(f.l)).join(","), ...rs.map(r => cols.map(f => q(f.t === "money" || f.t === "number" ? r.f[f.k] : f.t === "long" ? r.f[f.k] : show(f, r.f[f.k], true))).join(","))].join("\r\n")], { type: "text/csv" }), `${m.name}.csv`); }
  function dataPage() {
    const bytes = new Blob([JSON.stringify(R)]).size;
    main.innerHTML = `<h2>💾 Backup & data</h2><p>Everything in this app is kept <b>on this device only</b> (${(bytes / 1048576).toFixed(1)} MB, ${R.length} things). Nothing is sent anywhere.</p>
      <div class="row"><button class="b go" data-bak>⇩ Save a backup file</button><label class="b">⇧ Bring in a backup file<input type="file" accept=".json,.secappdata" data-res hidden></label></div>
      <p class="hist">To share with the team: save a backup on one device and bring it in on another. Things are matched up, and the newer change wins, so nothing is doubled.<br>Keep a backup in your Google Drive, OneDrive or Dropbox folder for safety.</p>
      <h3>Every list as a spreadsheet</h3><div class="row">${def.modules.map(m => `<button class="b" data-csv="${m.id}">⇩ ${esc(m.name)}</button>`).join("")}</div>`;
    main.onclick = e => { if (e.target.closest("[data-bak]")) save(new Blob([JSON.stringify({ app: def.id, name: def.name, saved: new Date().toISOString(), records: R })], { type: "application/json" }), `${def.name || "app"} backup ${today()}.secappdata`);
      const c = e.target.closest("[data-csv]"); if (c) csv(M(c.dataset.csv), R.filter(r => r.m === c.dataset.csv)); };
    main.querySelector("[data-res]").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const d = JSON.parse(await f.text()), rs = d.records || d; if (!Array.isArray(rs)) throw 0; let n = 0;
      for (const r of rs) { const o = R.find(x => x.id === r.id); if (!o || (r.u || 0) > (o.u || 0)) { await put(r); n++; } } await load(); toast(`Brought in ${n} new or newer thing${n === 1 ? "" : "s"}.`); draw(); } catch { toast("That isn't a backup from this kind of app."); } };
  }

  const api = { reload: async () => { await load(); draw(); }, get records() { return R; }, openRec, go: v => { view = v; draw(); },
    seed: async () => { const pics = n => { const c = document.createElement("canvas"); c.width = 480; c.height = 320; const g = c.getContext("2d"); const gr = g.createLinearGradient(0, 0, 480, 320); gr.addColorStop(0, acc); gr.addColorStop(1, "#222"); g.fillStyle = gr; g.fillRect(0, 0, 480, 320); g.fillStyle = "#fff"; g.font = "bold 40px Segoe UI"; g.fillText("Sample photo " + n, 30, 170); return [c.toDataURL("image/jpeg", .7)]; };
      const made = {}; let i = 0;
      for (const m of def.modules) for (let j = 1; j <= 3; j++) { const f = {}; i++;
        for (const fl of m.fields) { const t = fl.t;
          f[fl.k] = t === "text" ? (fl === m.fields[0] ? `${m.one || m.name} ${j}` : `Sample ${fl.l.toLowerCase()}`) : t === "long" ? `A note about ${m.one || m.name} ${j}.` : t === "number" ? j * 3 : t === "money" ? j * 125 : t === "date" ? new Date(Date.now() + (j - 2) * 6 * 864e5).toISOString().slice(0, 10)
            : t === "choice" ? (fl.opts || [])[j % Math.max(1, (fl.opts || []).length)] : t === "person" ? (def.people || [])[j % Math.max(1, (def.people || []).length)]?.name : t === "check" ? j % 2 === 0 : t === "link" ? made[fl.link]?.[j - 1] : t === "phone" ? "808-555-01" + (10 + i) : t === "email" ? `sample${i}@example.com`
            : t === "photo" ? (j === 1 ? pics(i) : undefined) : t === "lines" ? [{ d: "Labour", q: j * 2, p: 85 }, { d: "Materials", q: 1, p: 140 }] : t === "checks" ? { 0: true, 1: j > 1 } : t === "address" ? `${100 + i} Sample St` : undefined; }
        Object.keys(f).forEach(k => f[k] == null && delete f[k]); const r = { id: uid(), m: m.id, f, c: Date.now(), u: Date.now() - i * 6e4, by: "", h: [{ t: Date.now(), w: "Sample" }], sample: true };
        await put(r); (made[m.id] ||= []).push(r.id); }
      await load(); draw(); },
    clear: async () => { for (const r of R) await del(r.id); await load(); draw(); } };
  load().then(draw);
  return api;
}
