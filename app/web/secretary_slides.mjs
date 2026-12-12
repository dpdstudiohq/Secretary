// Secretary · Slides tab v1 (24 Nov 2026). The user: "a power point tab, since we already did so much of the work for webstrator
// and tile studio… make it simple and intuitive". People hate: fiddly alignment, themes that break, decks that look the same.
// Our answer: the Style dial restyles the WHOLE deck at once (colours + font pair), elements snap to the middle lines, layouts
// to start from, drag/resize/turn on the slide, present full screen, and save as real PowerPoint (PptxGenJS 4.0.1, MIT) or PDF.
// v2 (24 Nov): open PowerPoint (.pptx) files, and a presenter view (this slide, next slide, notes, timer; the audience window goes on the projector).
// Slides are 1280×720 units; colours and fonts are theme words ("ink", "acc", "title") so a new style reaches every slide.
const SEC = window.SEC, esc = SEC.esc, TAB = "slides";
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const DRAFT = "dpd.secretary.slides.draft";
const W = 1280, H = 720;
const THEMES = [
  { id: "glass", n: "Glass", bg: "#0b0a0f", bg2: "#1c1b24", ink: "#ededf2", muted: "#9a97a8", acc: "#e8b64c", title: "Segoe UI", body: "Segoe UI" },
  { id: "forest", n: "Forest", bg: "#0e1a14", bg2: "#17281f", ink: "#e8f1ea", muted: "#9db8a6", acc: "#5fbf7f", title: "Georgia", body: "Segoe UI" },
  { id: "forge", n: "Forge", bg: "#17110d", bg2: "#2a1d15", ink: "#f3e9dd", muted: "#b9a391", acc: "#ff7a2f", title: "Arial Black", body: "Arial" },
  { id: "paper", n: "Paper", bg: "#fbf8f2", bg2: "#efe8da", ink: "#1d1d1f", muted: "#6b6660", acc: "#c0392b", title: "Georgia", body: "Georgia" },
  { id: "ocean", n: "Ocean", bg: "#0d2a3f", bg2: "#133a55", ink: "#eaf6ff", muted: "#9cc3db", acc: "#39d0d8", title: "Segoe UI", body: "Segoe UI" },
  { id: "sunset", n: "Sunset", bg: "#2b1331", bg2: "#42203f", ink: "#fff1e6", muted: "#d9b3c0", acc: "#ff8a5b", title: "Trebuchet MS", body: "Trebuchet MS" },
  { id: "clean", n: "Clean", bg: "#ffffff", bg2: "#f1f4f9", ink: "#222222", muted: "#6b7280", acc: "#2563eb", title: "Arial", body: "Arial" },
];
const LAYOUTS = {
  title: () => [txt(140, 250, 1000, 130, "Your title", "title", 72, "ink", true, "center"), txt(240, 400, 800, 60, "A short line about it", "body", 30, "muted", false, "center"), shp("rect", 590, 222, 100, 8, "acc")],
  content: () => [txt(90, 60, 1100, 90, "A clear heading", "title", 50, "ink", true), shp("rect", 90, 150, 80, 6, "acc"), txt(90, 190, 1100, 470, "<ul><li>First point</li><li>Second point</li><li>Third point</li></ul>", "body", 32, "ink")],
  two: () => [txt(90, 60, 1100, 90, "Compare two things", "title", 50, "ink", true), shp("rect", 90, 150, 80, 6, "acc"), txt(90, 200, 520, 450, "<b>Before</b><ul><li>One</li><li>Two</li></ul>", "body", 28, "ink"), txt(670, 200, 520, 450, "<b>After</b><ul><li>One</li><li>Two</li></ul>", "body", 28, "ink")],
  picture: () => [pic(0, 0, 620, 720), txt(680, 120, 520, 120, "Picture and words", "title", 46, "ink", true), shp("rect", 680, 245, 80, 6, "acc"), txt(680, 280, 520, 360, "Say one thing about the picture.", "body", 28, "muted")],
  quote: () => [txt(160, 180, 960, 280, "“A big line that people will remember.”", "title", 54, "ink", true, "center"), txt(160, 480, 960, 60, "— Someone worth quoting", "body", 28, "acc", false, "center")],
  number: () => [txt(140, 150, 1000, 260, "87%", "title", 200, "acc", true, "center"), txt(140, 430, 1000, 80, "of what a big number means", "body", 36, "ink", false, "center")],
  blank: () => [],
};
const LNAMES = { title: "Title", content: "Heading + points", two: "Two columns", picture: "Picture + words", quote: "Quote", number: "Big number", blank: "Blank" };
function txt(x, y, w, h, html, font, size, color, bold = false, align = "left") { return { id: uid(), t: "text", x, y, w, h, html, font, size, color, bold, align, rot: 0 }; }
function shp(kind, x, y, w, h, fill) { return { id: uid(), t: "shape", kind, x, y, w, h, fill, rot: 0 }; }
function pic(x, y, w, h, src = null) { return { id: uid(), t: "img", x, y, w, h, src, fit: "cover", rad: 0, rot: 0 }; }

let D = { name: "Untitled deck", theme: "glass", slides: [] }, cur = null, sel = null, editing = null, zoomFit = 1;
const theme = () => ({ ...(THEMES.find(t => t.id === D.theme) || THEMES[0]), ...(D.fontOver || {}) });   // a picked title/body font rides on top of the style
const col = c => (c && theme()[c]) || c || theme().ink;
const fnt = f => f === "title" ? theme().title : f === "body" ? theme().body : f || theme().body;
const curSlide = () => D.slides.find(s => s.id === cur) || D.slides[0];

// ------------------------------------------------------------------ history + draft
const snap = () => structuredClone({ D, cur });
function restore(st) { D = structuredClone(st.D); cur = st.cur; sel = null; editing = null; drawAll(); }
function step(label) { SEC.hist.push(TAB, label, snap()); try { localStorage.setItem(DRAFT, JSON.stringify(D)); } catch { if (!step.warned) { step.warned = true; SEC.toast("This deck is too big to keep as a draft here: use 💾 Save to keep it.", 4500); } } }

// ------------------------------------------------------------------ drawing a slide (used for the stage, the thumbnails, present, print)
function slideHtml(s, { edit = false } = {}) {
  const t = theme(), bg = s.bgImg ? `background:${col(s.bg || "bg")} url("${s.bgImg}") center/cover` : `background:${col(s.bg || "bg")}`;
  return `<div class="sl" style="width:${W}px;height:${H}px;position:relative;overflow:hidden;${bg};color:${t.ink}">${s.els.map(e => elHtml(e, edit)).join("")}</div>`;
}
function elHtml(e, edit) {
  const box = `position:absolute;left:${e.x}px;top:${e.y}px;width:${e.w}px;height:${e.h}px;transform:rotate(${e.rot || 0}deg)`;
  const attrs = edit ? ` data-el="${e.id}"` : "";
  if (e.t === "text") return `<div${attrs} class="el tx" style="${box};font-family:'${fnt(e.font)}',sans-serif;font-size:${e.size}px;line-height:1.22;color:${col(e.color)};font-weight:${e.bold ? 700 : 400};text-align:${e.align};overflow:visible">${e.html}</div>`;
  if (e.t === "img") return `<div${attrs} class="el im" style="${box};border-radius:${e.rad || 0}px;overflow:hidden;${e.src ? `background:url('${e.src}') center/${e.fit === "contain" ? "contain" : "cover"} no-repeat` : `background:${theme().bg2};display:flex;align-items:center;justify-content:center;color:${theme().muted};font:22px 'Segoe UI';border:3px dashed ${theme().muted}`}">${e.src ? "" : edit ? "Double-click to add a picture" : ""}</div>`;
  const f = col(e.fill);
  if (e.kind === "line") return `<div${attrs} class="el sh" style="${box}"><div style="position:absolute;left:0;right:0;top:50%;height:${Math.max(3, e.lw || 6)}px;margin-top:-${Math.max(3, e.lw || 6) / 2}px;background:${f};border-radius:3px"></div></div>`;
  return `<div${attrs} class="el sh" style="${box};background:${f};border-radius:${e.kind === "ellipse" ? "50%" : e.kind === "round" ? "28px" : "0"}"></div>`;
}

// ------------------------------------------------------------------ the page
const ui = {};
function mount(el) {
  el.innerHTML = `<style>
  #sw{display:flex;width:100%;height:100%;min-height:0}
  #srail{width:200px;flex:none;overflow:auto;padding:10px;border-right:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24)}
  .sth{position:relative;margin:0 0 12px;border-radius:8px;border:2px solid transparent;cursor:pointer;overflow:hidden;width:176px;height:99px}
  .sth.cur{border-color:var(--t-acc,#39d0d8)}.sth .sc{transform:scale(${176 / W});transform-origin:0 0;pointer-events:none}
  .sth .n{position:absolute;left:4px;bottom:4px;background:#000b;color:#fff;border-radius:5px;padding:0 6px;font:600 11px "Segoe UI"}
  .sth.dropb{box-shadow:0 -4px 0 var(--t-acc,#39d0d8)}.sth.dropa{box-shadow:0 4px 0 var(--t-acc,#39d0d8)}
  #snew{width:176px;height:44px;border:2px dashed var(--t-line,#2c3646);border-radius:8px;background:none;cursor:pointer}
  #sstage{flex:1;min-width:0;position:relative;overflow:hidden;background:var(--t-bg,#0f1218);display:flex;align-items:center;justify-content:center}
  #sframe{position:relative;box-shadow:0 10px 40px #000a}
  #sinner{transform-origin:0 0;position:absolute;left:0;top:0}
  #sinner .el{cursor:move}#sinner .el.on{outline:2px solid #39d0d8;outline-offset:2px}#sinner .el.tx[contenteditable=true]{cursor:text;outline:2px dashed #39d0d8}
  #sinner .el.tx ul{margin:.2em 0;padding-left:1.1em}#sinner .el.tx li{margin:.25em 0}.sl .el.tx ul{margin:.2em 0;padding-left:1.1em}.sl .el.tx li{margin:.25em 0}
  .hd{position:absolute;width:16px;height:16px;background:#39d0d8;border:2px solid #fff;border-radius:50%;z-index:5}
  .guide{position:absolute;background:#ff3fa4;z-index:4;pointer-events:none}
  #sside{width:270px;flex:none;overflow:auto;padding:12px;border-left:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24)}
  #sside h4{margin:4px 0 8px;font:700 11.5px "Segoe UI";letter-spacing:.12em;color:var(--t-dim,#93a0b4)}
  #sside .row{display:flex;gap:6px;align-items:center;margin:6px 0;flex-wrap:wrap}
  .thm{display:grid;grid-template-columns:1fr 1fr;gap:8px}.thm button{height:58px;border-radius:9px;border:2px solid transparent;cursor:pointer;text-align:left;padding:6px 8px;font-size:12px}
  .thm button.on{border-color:var(--t-ink,#fff)}
  .sw{display:flex;gap:5px;flex-wrap:wrap}.sw button{width:24px;height:24px;border-radius:50%;border:2px solid #fff3;cursor:pointer}.sw button.on{border-color:var(--t-ink,#fff)}
  #snotes{width:100%;min-height:90px}
  #lmenu{position:absolute;z-index:20;background:var(--t-card,#1d2430);border:1px solid var(--t-line,#2c3646);border-radius:10px;padding:6px;display:none;box-shadow:0 10px 30px #0009}
  #lmenu button{display:block;width:100%;text-align:left;border:0;background:none;padding:7px 12px;border-radius:7px;cursor:pointer}#lmenu button:hover{background:var(--t-acc,#39d0d8);color:#000}
  #show{position:fixed;inset:0;background:#000;z-index:100;display:none;align-items:center;justify-content:center;cursor:none}#show.on{display:flex}
  #pres{position:fixed;inset:0;z-index:100;display:none;flex-direction:column;background:var(--t-bg,#0f1218);color:var(--t-ink,#e8eef7)}#pres.on{display:flex}
  .pv-top{display:flex;gap:10px;align-items:center;padding:10px 14px;border-bottom:1px solid var(--t-line,#2c3646);flex-wrap:wrap}
  .pv-n{font:700 16px "Segoe UI"}.pv-t{font:700 28px "Segoe UI";font-variant-numeric:tabular-nums;color:var(--t-acc,#39d0d8)}.pv-t.paused{opacity:.45}.pv-c{font:15px "Segoe UI";color:var(--t-dim,#93a0b4)}
  .pv-main{flex:1;min-height:0;display:grid;grid-template-columns:62fr 38fr;gap:14px;padding:14px}
  .pv-cur,.pv-next{position:relative;min-height:0;overflow:hidden;background:#000;border-radius:8px}.pv-cur{cursor:pointer}#pres.blk .pv-cur{outline:4px solid #ff3fa4}
  .pv-side{display:flex;flex-direction:column;gap:8px;min-height:0}.pv-next{flex:none;aspect-ratio:16/9}
  .pv-lbl{font:700 11.5px "Segoe UI";letter-spacing:.12em;color:var(--t-dim,#93a0b4);display:flex;gap:6px;align-items:center}
  .pv-notes{flex:1;overflow:auto;white-space:pre-wrap;line-height:1.45;padding:10px 12px;border-radius:8px;background:var(--t-panel,#161b24)}
  .pv-end{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff8;font:20px "Segoe UI"}
  .sl .el.tx ol,#sinner .el.tx ol{margin:.2em 0;padding-left:1.4em}
  #show .stage{transform-origin:center;transition:opacity .35s}#show .cnt{position:fixed;right:18px;bottom:12px;color:#fff8;font:13px "Segoe UI"}
  </style>
  <div id="sw">
    <div id="srail"><div id="sthumbs"></div><button id="snew">＋ New slide</button></div>
    <div id="sstage"><div id="sframe"><div id="sinner"></div></div></div>
    <div id="sside"></div>
  </div>
  <div id="lmenu"></div><div id="pres"></div><div id="show"><div class="stage"></div><div class="cnt"></div></div>
  <input type="file" id="spic" accept="image/*" hidden><input type="file" id="sopen" accept=".pptx,.secslides,.json" hidden>`;
  Object.assign(ui, { rail: $("#sthumbs"), stage: $("#sstage"), frame: $("#sframe"), inner: $("#sinner"), side: $("#sside"), lmenu: $("#lmenu"), show: $("#show"), pres: $("#pres"), pic: $("#spic") });
  let d = null; try { d = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch {}
  if (d?.slides?.length) D = d; else D = { name: "Untitled deck", theme: "glass", slides: [newSlide("title")] };
  cur = D.slides[0].id; SEC.hist.start(TAB, d ? "Your draft" : "New deck", snap());
  wire(); new ResizeObserver(fit).observe(ui.stage); drawAll();
}
function newSlide(layout) { return { id: uid(), layout, bg: "bg", els: LAYOUTS[layout](), notes: "" }; }
function fit() { if (!ui.stage) return; const r = ui.stage.getBoundingClientRect(); zoomFit = Math.min((r.width - 60) / W, (r.height - 60) / H); ui.frame.style.width = W * zoomFit + "px"; ui.frame.style.height = H * zoomFit + "px"; ui.inner.style.transform = `scale(${zoomFit})`; drawSel(); }
function drawAll() { drawRail(); drawStage(); drawSide(); }
function drawRail() {
  ui.rail.innerHTML = D.slides.map((s, i) => `<div class="sth${s.id === cur ? " cur" : ""}" draggable="true" data-s="${s.id}"><div class="sc">${slideHtml(s)}</div><span class="n">${i + 1}</span></div>`).join("");
}
function drawStage() { const s = curSlide(); if (!s) return; cur = s.id; ui.inner.innerHTML = slideHtml(s, { edit: true }); fit(); }
function drawSel() {
  ui.inner.querySelectorAll(".hd,.guide").forEach(h => h.remove()); ui.inner.querySelectorAll(".el.on").forEach(e => e.classList.remove("on"));
  if (!sel) return; const e = curSlide().els.find(x => x.id === sel), n = ui.inner.querySelector(`[data-el="${sel}"]`); if (!e || !n) return; n.classList.add("on");
  if (editing) return; const k = 1 / zoomFit;
  [["nw", e.x, e.y], ["ne", e.x + e.w, e.y], ["sw", e.x, e.y + e.h], ["se", e.x + e.w, e.y + e.h]].forEach(([c, x, y]) => { const h = document.createElement("div"); h.className = "hd"; h.dataset.h = c; h.style.cssText = `left:${x - 8 * k}px;top:${y - 8 * k}px;width:${16 * k}px;height:${16 * k}px;cursor:${c === "nw" || c === "se" ? "nwse" : "nesw"}-resize`; ui.inner.querySelector(".sl").appendChild(h); });
}

// ------------------------------------------------------------------ mouse on the slide: pick, move (snaps to the middle), resize, edit text
function wire() {
  let act = null;
  const pt = ev => { const r = ui.inner.getBoundingClientRect(); return [(ev.clientX - r.left) / zoomFit, (ev.clientY - r.top) / zoomFit]; };
  ui.inner.addEventListener("pointerdown", ev => {
    if (editing && ev.target.closest(`[data-el="${editing}"]`)) return;
    if (editing) stopEdit();
    const h = ev.target.closest(".hd"), n = ev.target.closest("[data-el]"), s = curSlide();
    if (h) { const e = s.els.find(x => x.id === sel); act = { k: "size", c: h.dataset.h, e, o: { ...e }, p: pt(ev) }; }
    else if (n) { sel = n.dataset.el; const e = s.els.find(x => x.id === sel); act = { k: "move", e, o: { ...e }, p: pt(ev) }; }
    else { sel = null; act = null; }
    drawSel(); drawSide(); if (act) ui.inner.setPointerCapture(ev.pointerId); });
  ui.inner.addEventListener("pointermove", ev => {
    if (!act) return; const [x, y] = pt(ev), dx = x - act.p[0], dy = y - act.p[1], e = act.e, o = act.o;
    ui.inner.querySelectorAll(".guide").forEach(g => g.remove());
    if (act.k === "move") { e.x = Math.round(o.x + dx); e.y = Math.round(o.y + dy);
      const g = (v, horiz) => { const d = document.createElement("div"); d.className = "guide"; d.style.cssText = horiz ? `left:0;right:0;top:${v}px;height:${2 / zoomFit}px` : `top:0;bottom:0;left:${v}px;width:${2 / zoomFit}px`; ui.inner.querySelector(".sl").appendChild(d); };
      if (Math.abs(e.x + e.w / 2 - W / 2) < 10) { e.x = Math.round(W / 2 - e.w / 2); g(W / 2, false); }
      if (Math.abs(e.y + e.h / 2 - H / 2) < 10) { e.y = Math.round(H / 2 - e.h / 2); g(H / 2, true); }
      if (Math.abs(e.x) < 10) e.x = 0; if (Math.abs(e.y) < 10) e.y = 0; if (Math.abs(e.x + e.w - W) < 10) e.x = W - e.w; if (Math.abs(e.y + e.h - H) < 10) e.y = H - e.h; }
    else { const c = act.c, ar = o.w / o.h, keep = e.t === "img" ? !ev.shiftKey : ev.shiftKey;
      let nx = o.x, ny = o.y, nw = o.w, nh = o.h;
      if (c.includes("e")) nw = o.w + dx; if (c.includes("s")) nh = o.h + dy; if (c.includes("w")) { nw = o.w - dx; nx = o.x + dx; } if (c.includes("n")) { nh = o.h - dy; ny = o.y + dy; }
      if (keep) { nh = nw / ar; if (c.includes("n")) ny = o.y + o.h - nh; }
      if (nw > 20) { e.w = Math.round(nw); e.x = Math.round(nx); } if (nh > 12) { e.h = Math.round(nh); e.y = Math.round(ny); } }
    const n = ui.inner.querySelector(`[data-el="${e.id}"]`); if (n) { n.style.left = e.x + "px"; n.style.top = e.y + "px"; n.style.width = e.w + "px"; n.style.height = e.h + "px"; }
    act.moved = true; ui.inner.querySelectorAll(".hd").forEach(h => h.remove()); });
  const up = () => { if (act?.moved) { step(act.k === "move" ? "Moved" : "Resized"); ui.inner.querySelectorAll(".guide").forEach(g => g.remove()); drawSel(); drawRail(); } act = null; };
  ui.inner.addEventListener("pointerup", up); ui.inner.addEventListener("pointercancel", up);
  ui.inner.addEventListener("dblclick", ev => { const n = ev.target.closest("[data-el]"); if (!n) return; const e = curSlide().els.find(x => x.id === n.dataset.el);
    if (e.t === "text") startEdit(e, n); else if (e.t === "img") { sel = e.id; ui.pic.click(); } });
  ui.pic.onchange = async () => { const f = ui.pic.files[0]; ui.pic.value = ""; if (!f) return; const url = await shrinkPic(f), s = curSlide();
    let e = s.els.find(x => x.id === sel && x.t === "img"); if (e) { e.src = url; step("Picture"); } else { const im = await loadImg(url), w = Math.min(640, im.width), h = w * im.height / im.width; s.els.push(e = pic((W - w) / 2, (H - h) / 2, w, h, url)); sel = e.id; step("Added a picture"); } drawAll(); };
  // rail: pick, drag to reorder, right-click to remove
  let drag = null;
  ui.rail.onclick = ev => { const t = ev.target.closest(".sth"); if (!t) return; if (editing) stopEdit(); cur = t.dataset.s; sel = null; drawAll(); };
  ui.rail.addEventListener("dragstart", ev => { drag = ev.target.closest(".sth")?.dataset.s; ev.dataTransfer.effectAllowed = "move"; });
  ui.rail.addEventListener("dragover", ev => { if (!drag) return; ev.preventDefault(); const t = ev.target.closest(".sth"); ui.rail.querySelectorAll(".dropa,.dropb").forEach(x => x.classList.remove("dropa", "dropb")); if (t) { const r = t.getBoundingClientRect(); t.classList.add(ev.clientY > r.top + r.height / 2 ? "dropa" : "dropb"); } });
  ui.rail.addEventListener("drop", ev => { ev.preventDefault(); const t = ev.target.closest(".sth"), m = ui.rail.querySelector(".dropa,.dropb"); const after = m?.classList.contains("dropa"); if (!t || !drag || t.dataset.s === drag) { drag = null; drawRail(); return; }
    const s = D.slides.find(x => x.id === drag); D.slides = D.slides.filter(x => x.id !== drag); D.slides.splice(D.slides.findIndex(x => x.id === t.dataset.s) + (after ? 1 : 0), 0, s); drag = null; step("Moved a slide"); drawRail(); });
  $("#snew").onclick = ev => layoutMenu(ev.currentTarget);
  document.addEventListener("pointerdown", ev => { if (!ev.target.closest("#lmenu,#snew,[data-cmd=snew]")) ui.lmenu.style.display = "none"; });
  $("#sopen").onchange = async () => { const f = $("#sopen").files[0]; $("#sopen").value = ""; if (!f) return; if (/\.pptx$/i.test(f.name)) { try { await openPptx(f); } catch (er) { console.error(er); SEC.toast("Couldn't open that PowerPoint file: " + esc(er.message || String(er)), 6000); } return; } try { const d = JSON.parse(await f.text()); if (!d.slides) throw 0; D = d; cur = D.slides[0].id; sel = null; step("Opened " + f.name); drawAll(); } catch { SEC.toast("That isn't a Secretary deck."); } };
}
function startEdit(e, n) { editing = e.id; sel = e.id; n.contentEditable = "true"; n.focus(); const r = document.createRange(); r.selectNodeContents(n); const s = getSelection(); s.removeAllRanges(); s.addRange(r); drawSel();
  n.addEventListener("keydown", k => { if (k.key === "Escape") { k.preventDefault(); stopEdit(); } k.stopPropagation(); }); }
function stopEdit() { const n = ui.inner.querySelector(`[data-el="${editing}"]`), e = curSlide().els.find(x => x.id === editing); editing = null; if (n && e) { n.contentEditable = "false"; if (n.innerHTML !== e.html) { e.html = n.innerHTML; step("Edited text"); drawRail(); } } drawSel(); }
const loadImg = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
async function shrinkPic(f) { const u = URL.createObjectURL(f), im = await loadImg(u), k = Math.min(1, 1920 / Math.max(im.width, im.height)); const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); return c.toDataURL(/png/.test(f.type) ? "image/png" : "image/jpeg", .88); }
function layoutMenu(anchor) {
  const r = anchor.getBoundingClientRect(), pr = ui.lmenu.parentElement.getBoundingClientRect();
  ui.lmenu.innerHTML = Object.entries(LNAMES).map(([k, n]) => `<button data-l="${k}">${n}</button>`).join(""); ui.lmenu.style.display = "block";
  ui.lmenu.style.left = Math.max(4, r.left - pr.left) + "px"; ui.lmenu.style.top = Math.min(pr.height - 300, r.bottom - pr.top + 4) + "px";
  ui.lmenu.onclick = ev => { const l = ev.target.closest("[data-l]")?.dataset.l; if (!l) return; ui.lmenu.style.display = "none"; const s = newSlide(l), i = D.slides.findIndex(x => x.id === cur); D.slides.splice(i + 1, 0, s); cur = s.id; sel = null; step("New slide: " + LNAMES[l]); drawAll(); };
}

// ------------------------------------------------------------------ side panel: the Style dial (whole deck), the slide, the picked thing
const SW = ["ink", "muted", "acc", "bg", "bg2"];
function swatches(cur, attr) { return `<div class="sw">${SW.map(k => `<button data-${attr}="${k}" class="${cur === k ? "on" : ""}" title="${k}" style="background:${theme()[k]}"></button>`).join("")}<input type="color" data-${attr}c value="${/^#/.test(cur) ? cur : theme()[cur] || "#ffffff"}" style="width:28px;height:24px;padding:0;border:0;background:none"></div>`; }
function drawSide() {
  const s = curSlide(), e = sel && s.els.find(x => x.id === sel); let h = "";
  if (e) {
    h += `<h4>${{ text: "TEXT", img: "PICTURE", shape: "SHAPE" }[e.t]}</h4>`;
    if (e.t === "text") h += `<div class="row"><select data-p="font"><option value="title" ${e.font === "title" ? "selected" : ""}>Title font (${esc(theme().title)})</option><option value="body" ${e.font === "body" ? "selected" : ""}>Body font (${esc(theme().body)})</option>${!["title", "body"].includes(e.font) ? `<option selected>${esc(e.font)}</option>` : ""}</select><button class="cb" id="sfp">Aa…</button></div>
      <div class="row">Size <input type="range" data-p="size" min="12" max="220" value="${e.size}" style="flex:1"> <span>${e.size}</span></div>
      <div class="row"><button class="cb ${e.bold ? "on" : ""}" data-tog="bold"><b>B</b></button>${["left", "center", "right"].map(a => `<button class="cb ${e.align === a ? "on" : ""}" data-al="${a}">${{ left: "⯇", center: "≡", right: "⯈" }[a]}</button>`).join("")}<button class="cb" id="sbul">• List</button></div>
      <div class="row">Colour</div>${swatches(e.color, "c")}<p class="dim" style="font-size:12px">Double-click the text on the slide to type.</p>`;
    if (e.t === "img") h += `<div class="row"><button class="cb" id="srep">Replace picture</button></div><div class="row"><button class="cb ${e.fit !== "contain" ? "on" : ""}" data-fit="cover">Fill the box</button><button class="cb ${e.fit === "contain" ? "on" : ""}" data-fit="contain">Show all</button></div><div class="row">Corners <input type="range" data-p="rad" min="0" max="200" value="${e.rad || 0}" style="flex:1"></div>`;
    if (e.t === "shape") h += `<div class="row">${["rect", "round", "ellipse", "line"].map(k => `<button class="cb ${e.kind === k ? "on" : ""}" data-k="${k}">${{ rect: "▬", round: "▢", ellipse: "●", line: "―" }[k]}</button>`).join("")}</div><div class="row">Colour</div>${swatches(e.fill, "f")}`;
    h += `<div class="row">Turn <input type="range" data-p="rot" min="-180" max="180" value="${e.rot || 0}" style="flex:1"></div>
      <div class="row"><button class="cb" data-o="front" title="Bring to front">⬆ Front</button><button class="cb" data-o="back" title="Send to back">⬇ Back</button><button class="cb" data-o="dup">⧉ Copy</button><button class="cb" data-o="del">🗑</button></div>
      <div class="row"><button class="cb" data-o="cx">Centre ↔</button><button class="cb" data-o="cy">Centre ↕</button></div>`;
  } else {
    h += `<h4>STYLE DIAL: THE WHOLE DECK</h4><div class="thm">${THEMES.map(t => `<button data-th="${t.id}" class="${t.id === D.theme ? "on" : ""}" style="background:${t.bg};color:${t.ink};font-family:'${t.title}'"><b style="color:${t.acc}">${t.n}</b><br><span style="font-family:'${t.body}';opacity:.8">Aa Bb</span></button>`).join("")}</div>
      <div class="row" style="margin-top:8px"><button class="cb" id="stf">Title font…</button><button class="cb" id="sbf">Body font…</button></div>
      <h4 style="margin-top:16px">THIS SLIDE</h4><div class="row">Background</div>${swatches(s.bg || "bg", "b")}<div class="row"><button class="cb" id="sbgp">Picture background</button>${s.bgImg ? `<button class="cb" id="sbgx">✕</button>` : ""}</div>
      <div class="row"><button class="cb" data-add="text">＋ Text</button><button class="cb" data-add="img">＋ Picture</button><button class="cb" data-add="shape">＋ Shape</button></div>
      <h4 style="margin-top:14px">SPEAKER NOTES</h4><textarea id="snotes" placeholder="What you'll say on this slide (only you see these)">${esc(s.notes || "")}</textarea>`;
  }
  ui.side.innerHTML = h; sideEvents(s, e);
}
function sideEvents(s, e) {
  const S = ui.side, redo = label => { step(label); drawStage(); drawSel(); drawRail(); drawSide(); };
  S.querySelectorAll("[data-th]").forEach(b => b.onclick = () => { D.theme = b.dataset.th; D.fontOver = {}; redo("Style " + theme().n); });
  S.querySelectorAll("[data-b]").forEach(b => b.onclick = () => { s.bg = b.dataset.b; redo("Background"); }); S.querySelector("[data-bc]")?.addEventListener("change", ev => { s.bg = ev.target.value; redo("Background"); });
  $("#sbgp", S)?.addEventListener("click", () => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = async () => { if (i.files[0]) { s.bgImg = await shrinkPic(i.files[0]); redo("Picture background"); } }; i.click(); });
  $("#sbgx", S)?.addEventListener("click", () => { delete s.bgImg; redo("Removed background picture"); });
  S.querySelectorAll("[data-add]").forEach(b => b.onclick = () => addEl(b.dataset.add));
  $("#snotes", S)?.addEventListener("change", ev => { s.notes = ev.target.value; step("Notes"); });
  const fontPick = (anchor, on) => { if (window.DPDFonts) window.DPDFonts.open(anchor, "", f => { window.DPDFonts.use(f); on(f); }); else { const f = prompt("Font name (installed on this computer):"); if (f) on(f); } };
  const lf = () => window.DPDFonts ? Promise.resolve() : new Promise(ok => { const sc = document.createElement("script"); sc.src = "fonts.jslib"; sc.onload = ok; sc.onerror = ok; document.head.appendChild(sc); });
  $("#stf", S)?.addEventListener("click", ev => lf().then(() => fontPick(ev.target, f => { D.fontOver = { ...(D.fontOver || {}), title: f }; redo("Title font " + f); })));
  $("#sbf", S)?.addEventListener("click", ev => lf().then(() => fontPick(ev.target, f => { D.fontOver = { ...(D.fontOver || {}), body: f }; redo("Body font " + f); })));
  if (!e) return;
  S.querySelectorAll("[data-p]").forEach(i => { i.oninput = () => { e[i.dataset.p] = i.type === "range" ? +i.value : i.value; if (i.nextElementSibling?.tagName === "SPAN") i.nextElementSibling.textContent = i.value; drawStage(); drawSel(); }; i.onchange = () => redo({ size: "Size", rot: "Turned", rad: "Corners", font: "Font" }[i.dataset.p] || "Changed"); });
  $("#sfp", S)?.addEventListener("click", ev => lf().then(() => fontPick(ev.target, f => { e.font = f; redo("Font " + f); })));
  S.querySelector("[data-tog]")?.addEventListener("click", () => { e.bold = !e.bold; redo("Bold"); });
  S.querySelectorAll("[data-al]").forEach(b => b.onclick = () => { e.align = b.dataset.al; redo("Align"); });
  $("#sbul", S)?.addEventListener("click", () => { if (/<ul/.test(e.html)) e.html = e.html.replace(/<\/?ul>/g, "").replace(/<li>/g, "").replace(/<\/li>/g, "<br>"); else e.html = `<ul>${e.html.split(/<br\s*\/?>|<\/?div>|<\/p>|<p>/).map(x => x.trim()).filter(Boolean).map(x => `<li>${x}</li>`).join("")}</ul>`; redo("List"); });
  S.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { e.color = b.dataset.c; redo("Colour"); }); S.querySelector("[data-cc]")?.addEventListener("change", ev => { e.color = ev.target.value; redo("Colour"); });
  S.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { e.fill = b.dataset.f; redo("Colour"); }); S.querySelector("[data-fc]")?.addEventListener("change", ev => { e.fill = ev.target.value; redo("Colour"); });
  S.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { e.kind = b.dataset.k; if (e.kind === "line") e.h = Math.max(e.h, 20); redo("Shape"); });
  S.querySelectorAll("[data-fit]").forEach(b => b.onclick = () => { e.fit = b.dataset.fit; redo("Picture fit"); });
  $("#srep", S)?.addEventListener("click", () => ui.pic.click());
  S.querySelectorAll("[data-o]").forEach(b => b.onclick = () => op(b.dataset.o));
}
function addEl(kind) {
  const s = curSlide(); let e;
  if (kind === "text") e = txt(390, 300, 500, 90, "New text", "body", 36, "ink", false, "center");
  if (kind === "shape") e = shp("round", 540, 260, 200, 200, "acc");
  if (kind === "img") { sel = null; ui.pic.click(); return; }
  s.els.push(e); sel = e.id; step("Added " + kind); drawStage(); drawSel(); drawRail(); drawSide();
}
function op(o) {
  const s = curSlide(), i = s.els.findIndex(x => x.id === sel); if (i < 0) return; const e = s.els[i];
  if (o === "del") { s.els.splice(i, 1); sel = null; }
  if (o === "dup") { const c = { ...structuredClone(e), id: uid(), x: e.x + 24, y: e.y + 24 }; s.els.push(c); sel = c.id; }
  if (o === "front") { s.els.splice(i, 1); s.els.push(e); } if (o === "back") { s.els.splice(i, 1); s.els.unshift(e); }
  if (o === "cx") e.x = Math.round((W - e.w) / 2); if (o === "cy") e.y = Math.round((H - e.h) / 2);
  step({ del: "Removed", dup: "Copied", front: "To front", back: "To back", cx: "Centred", cy: "Centred" }[o]); drawStage(); drawSel(); drawRail(); drawSide();
}

// ------------------------------------------------------------------ present (full screen, arrows / click / Esc)
function present(from = D.slides.findIndex(s => s.id === cur)) {
  let i = Math.max(0, from); const st = ui.show.querySelector(".stage"), cnt = ui.show.querySelector(".cnt");
  const draw = () => { const k = Math.min(innerWidth / W, innerHeight / H); st.style.opacity = 0; setTimeout(() => { st.innerHTML = slideHtml(D.slides[i]); st.style.transform = `scale(${k})`; st.style.width = W + "px"; st.style.height = H + "px"; st.style.opacity = 1; cnt.textContent = `${i + 1} / ${D.slides.length}`; }, 120); };
  const key = ev => { if (["ArrowRight", "PageDown", " ", "Enter"].includes(ev.key)) { i = Math.min(i + 1, D.slides.length - 1); draw(); } else if (["ArrowLeft", "PageUp", "Backspace"].includes(ev.key)) { i = Math.max(0, i - 1); draw(); } else if (ev.key === "Escape") end(); ev.preventDefault(); ev.stopPropagation(); };
  const click = () => { if (i < D.slides.length - 1) { i++; draw(); } else end(); };
  const end = () => { ui.show.classList.remove("on"); removeEventListener("keydown", key, true); ui.show.removeEventListener("click", click); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  ui.show.classList.add("on"); addEventListener("keydown", key, true); ui.show.addEventListener("click", click); ui.show.requestFullscreen?.().catch(() => {}); draw();
  SEC.toast("→ or click for the next slide, Esc to stop.", 2500);
}

// ------------------------------------------------------------------ saving: PowerPoint, PDF, our own deck file
const hex = c => { const v = col(c); return /^#/.test(v) ? v.slice(1).toUpperCase() : "FFFFFF"; };
function runsOf(html, base) {                                    // the text box's HTML -> PptxGenJS text runs (paragraphs, bullets, bold/italic/underline)
  const d = document.createElement("div"); d.innerHTML = html; const out = [];
  const walk = (n, f, bullet) => { for (const c of n.childNodes) {
    if (c.nodeType === 3) { if (c.nodeValue.replace(/\s/g, "")) out.push({ text: c.nodeValue, options: { ...base, ...f, ...(bullet ? { bullet: true } : {}) } }); continue; }
    const t = c.tagName; if (t === "BR") { if (out.length) out[out.length - 1].options.breakLine = true; continue; }
    if ((t === "UL" || t === "OL" || t === "TABLE") && out.length) out[out.length - 1].options.breakLine = true;   // a list starts on its own line
    if (t === "LI") { walk(c, f, true); if (out.length) out[out.length - 1].options.breakLine = true; continue; }
    const g = { ...f }; if (t === "B" || t === "STRONG") g.bold = true; if (t === "I" || t === "EM") g.italic = true; if (t === "U") g.underline = { style: "sng" };
    if (c.style?.color) { const m = c.style.color.match(/\d+/g); if (m) g.color = m.slice(0, 3).map(v => (+v).toString(16).padStart(2, "0")).join(""); }
    if (t === "TD" || t === "TH") { walk(c, g, bullet); out.push({ text: "   ", options: { ...base, ...g } }); continue; }
    walk(c, g, bullet); if ((t === "DIV" || t === "P" || t === "TR") && out.length) out[out.length - 1].options.breakLine = true; } };
  walk(d, {}, false); return out.length ? out : [{ text: "", options: base }];
}
async function toPptx() {
  if (!window.PptxGenJS) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/pptxgenjs-4.0.1/pptxgen.bundle.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  const p = new window.PptxGenJS(); p.layout = "LAYOUT_WIDE"; p.title = D.name; p.author = "Secretary"; const IN = 96;
  for (const s of D.slides) {
    const sl = p.addSlide(); sl.background = s.bgImg ? { data: s.bgImg } : { color: hex(s.bg || "bg") };
    for (const e of s.els) {
      const box = { x: e.x / IN, y: e.y / IN, w: e.w / IN, h: e.h / IN, rotate: e.rot || 0 };
      if (e.t === "text") sl.addText(runsOf(e.html, { fontFace: fnt(e.font), fontSize: Math.round(e.size * .75), color: hex(e.color), bold: !!e.bold }), { ...box, align: e.align, valign: "top", margin: 0, paraSpaceAfter: 4, fit: "none" });
      else if (e.t === "img" && e.src) sl.addImage({ data: e.src, ...box, sizing: { type: e.fit === "contain" ? "contain" : "cover", w: box.w, h: box.h }, rounding: e.rad >= Math.min(e.w, e.h) / 2 });
      else if (e.t === "shape") { const T = p.ShapeType; if (e.kind === "line") sl.addShape(T.line, { x: box.x, y: box.y + box.h / 2, w: box.w, h: 0, line: { color: hex(e.fill), width: Math.max(2, (e.lw || 6) * .75) }, rotate: box.rotate });
        else sl.addShape(e.kind === "ellipse" ? T.ellipse : e.kind === "round" ? T.roundRect : T.rect, { ...box, fill: { color: hex(e.fill) }, line: { color: hex(e.fill), width: 0 }, ...(e.kind === "round" ? { rectRadius: .3 } : {}) }); }
    }
    if (s.notes) sl.addNotes(s.notes);
  }
  return p.write({ outputType: "uint8array" });
}
function printPdf() {
  let f = $("#sprint"); f?.remove(); f = document.createElement("iframe"); f.id = "sprint"; f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"; document.body.appendChild(f);
  f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:13.333in 7.5in;margin:0}html,body{margin:0}.pg{width:1280px;height:720px;break-after:page;overflow:hidden}.sl .el.tx ul{margin:.2em 0;padding-left:1.1em}.sl .el.tx li{margin:.25em 0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${D.slides.map(s => `<div class="pg">${slideHtml(s)}</div>`).join("")}</body></html>`;
  f.onload = () => { SEC.toast("In the print window, choose <b>Save as PDF</b>.", 5000); f.contentWindow.focus(); f.contentWindow.print(); };
}
const fname = () => (D.name || "deck").replace(/[\\/:*?"<>|]/g, "_");
function saveDialog() {
  let d = $("#secdlg"); if (!d) { d = document.createElement("div"); d.id = "secdlg"; d.className = "dlg"; document.body.appendChild(d); }
  d.innerHTML = `<div class="box"><h3>💾 Save the deck</h3><div class="row">Name <input type="text" id="svn" value="${esc(D.name)}" style="flex:1"></div>
    <div class="row" style="flex-direction:column;align-items:stretch"><button class="btn go" data-s="pptx">PowerPoint (.pptx): opens in PowerPoint, Keynote, Google Slides</button>
    <button class="btn" data-s="pdf">PDF, one slide per page (print window → Save as PDF)</button><button class="btn" data-s="deck">Secretary deck (.secslides): keeps everything editable here</button></div>
    <div class="btns"><button class="btn" data-s="x">Cancel</button></div></div>`;
  d.classList.add("on");
  d.onclick = async ev => { const s = ev.target.closest("[data-s]")?.dataset.s; if (ev.target === d || s === "x") return d.classList.remove("on"); if (!s) return;
    const n = $("#svn", d).value.trim(); if (n && n !== D.name) { D.name = n; step("Renamed"); } d.classList.remove("on");
    if (s === "pptx") { try { const b = await toPptx(); SEC.save(new Blob([b], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }), fname() + ".pptx"); SEC.toast(`Saved <b>${esc(fname())}.pptx</b> (${SEC.size(b.length)}).`, 4000); } catch (er) { console.error(er); SEC.toast("Couldn't make the PowerPoint file: " + esc(er.message), 5000); } }
    if (s === "pdf") printPdf();
    if (s === "deck") SEC.save(new Blob([JSON.stringify(D)], { type: "application/json" }), fname() + ".secslides"); };
}

// ------------------------------------------------------------------ v2: open PowerPoint (.pptx). Our own small zip reader (the browser unzips), then the slide XML -> our elements.
// What comes across: text (sizes, bold/italic/underline, colours, fonts, bullets, levels, alignment), placeholders that take their place from
// the layout/master, pictures, simple shapes and lines, tables, groups, backgrounds, the layout's and master's own decorations, speaker notes.
// Charts, SmartArt and drawn freeform shapes are counted and named, not faked.
async function unzip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), td = new TextDecoder(); let e = u8.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("this isn't a PowerPoint file (no zip inside)");
  const files = {}; let p = dv.getUint32(e + 16, true);
  for (let k = dv.getUint16(e + 10, true); k > 0; k--) { if (dv.getUint32(p, true) !== 0x02014b50) break;
    const nl = dv.getUint16(p + 28, true), name = td.decode(u8.subarray(p + 46, p + 46 + nl));
    files[name] = { m: dv.getUint16(p + 10, true), cs: dv.getUint32(p + 20, true), lh: dv.getUint32(p + 42, true) };
    p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true); }
  const bytes = async name => { const f = files[name]; if (!f) return null; const o = f.lh + 30 + dv.getUint16(f.lh + 26, true) + dv.getUint16(f.lh + 28, true), d = u8.subarray(o, o + f.cs);
    return f.m === 0 ? d : new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()); };
  return { files, bytes, text: async name => { const b = await bytes(name); return b ? td.decode(b) : null; } };
}
const xmlOf = s => s ? new DOMParser().parseFromString(s, "application/xml") : null;
const kid = (n, ...names) => { for (const nm of names) n = n ? [...n.children].find(c => c.localName === nm) || null : null; return n; };
const kids = (n, nm) => n ? [...n.children].filter(c => c.localName === nm) : [];
const deep = (n, nm) => n ? n.getElementsByTagNameNS("*", nm)[0] || null : null;
const at = (n, a) => n ? n.getAttribute(a) : null;
function relPath(base, t) { if (t.startsWith("/")) return t.slice(1); const p = base.split("/"); p.pop(); for (const s of t.split("/")) { if (s === "..") p.pop(); else if (s && s !== ".") p.push(s); } return p.join("/"); }
async function relsOf(z, path) {
  const i = path.lastIndexOf("/"), d = xmlOf(await z.text(path.slice(0, i) + "/_rels/" + path.slice(i + 1) + ".rels")), m = {};
  for (const r of d ? [...d.getElementsByTagNameNS("*", "Relationship")] : []) m[at(r, "Id")] = { to: at(r, "TargetMode") === "External" ? null : relPath(path, at(r, "Target")), type: (at(r, "Type") || "").split("/").pop() };
  return m;
}
function lum(hx, mod = 1, off = 0) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hx.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0, l = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6; }
  l = Math.min(1, Math.max(0, l * mod + off));
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [h + 1 / 3, h, h - 1 / 3].map(t => Math.round((s ? f(t) : l) * 255).toString(16).padStart(2, "0")).join("");
}
function clrIn(n, C) {                                            // a fill / colour holder -> "#rrggbb"
  const c = n && (kid(n, "srgbClr") || kid(n, "schemeClr") || kid(n, "sysClr") || kid(n, "prstClr")); if (!c) return null;
  let hx = c.localName === "srgbClr" ? at(c, "val") : c.localName === "sysClr" ? at(c, "lastClr") || "000000" : c.localName === "schemeClr" ? C.scheme(at(c, "val")) : ({ black: "000000", white: "FFFFFF", red: "FF0000", blue: "0000FF", green: "008000", gray: "808080" })[at(c, "val")] || "000000";
  if (!/^[0-9a-f]{6}$/i.test(hx || "")) return null; hx = hx.toLowerCase();
  const v = nm => { const k = kid(c, nm); return k ? +at(k, "val") / 1e5 : null; };
  if (v("lumMod") != null || v("lumOff") != null) hx = lum(hx, v("lumMod") ?? 1, v("lumOff") ?? 0);
  if (v("tint") != null) hx = lum(hx, v("tint"), 1 - v("tint")); if (v("shade") != null) hx = lum(hx, v("shade"), 0);
  return "#" + hx;
}
function fillOf(pr, C) { if (!pr) return null; if (kid(pr, "noFill")) return "none"; const s = kid(pr, "solidFill"); if (s) return clrIn(s, C); const g = kid(pr, "gradFill"); if (g) return clrIn(deep(g, "gs"), C); return null; }
function colorsOf(thm, mas) {
  const sc = {}, cs = deep(thm?.doc, "clrScheme");
  for (const c of cs ? [...cs.children] : []) { const v = c.firstElementChild; if (v) sc[c.localName] = v.localName === "srgbClr" ? at(v, "val") : at(v, "lastClr") || at(v, "val"); }
  const map = deep(mas?.doc, "clrMap"), M = n => (map && at(map, n)) || ({ bg1: "lt1", tx1: "dk1", bg2: "lt2", tx2: "dk2" })[n] || n;
  const fn = k => at(kid(deep(thm?.doc, k), "latin"), "typeface") || "Calibri";
  return { scheme: n => sc[M(n)] || sc[n] || "000000", major: fn("majorFont"), minor: fn("minorFont") };
}
function phOf(n) { const nv = n && [...n.children].find(c => /^nv/.test(c.localName)); const p = kid(nv, "nvPr", "ph"); return p ? { type: at(p, "type") || "body", idx: at(p, "idx") } : null; }
function findPh(pt, ph) {
  if (!pt || !ph) return null; const norm = t => ({ ctrTitle: "title", subTitle: "body", obj: "body" })[t] || t, all = [...pt.doc.getElementsByTagNameNS("*", "ph")];
  const hit = (ph.idx != null && all.find(p => at(p, "idx") === ph.idx && norm(at(p, "type") || "body") === norm(ph.type))) || all.find(p => (at(p, "type") || "body") === ph.type) || all.find(p => norm(at(p, "type") || "body") === norm(ph.type)) || (ph.idx != null && all.find(p => at(p, "idx") === ph.idx));
  let n = hit; while (n && !["sp", "pic", "graphicFrame"].includes(n.localName)) n = n.parentElement; return n;
}
const xfOf = n => { const x = n && (kid(n, "spPr", "xfrm") || kid(n, "grpSpPr", "xfrm") || kid(n, "xfrm")); const o = kid(x, "off"), e = kid(x, "ext"); return o && e ? { x: +at(o, "x"), y: +at(o, "y"), w: +at(e, "cx"), h: +at(e, "cy"), rot: (+at(x, "rot") || 0) / 6e4, fv: at(x, "flipV") === "1", fh: at(x, "flipH") === "1" } : null; };

// a text body -> our text box HTML (paragraphs, bullets and levels, runs with their own size/colour/font) plus the box's base size/colour/font
function textOf(tx, k) {
  const paras = kids(tx, "p"), out = []; let base = null, first = null;
  const runs = paras.map(p => {
    const pPr = kid(p, "pPr"), lvl = +at(pPr, "lvl") || 0, lv = k.chain.map(n => kid(n, `lvl${lvl + 1}pPr`)).filter(Boolean), all = [pPr, ...lv].filter(Boolean);
    const pick = f => { for (const n of all) { const v = f(n); if (v != null) return v; } return null; };
    const algn = pick(n => at(n, "algn")), bu = pick(n => kid(n, "buNone") ? "none" : kid(n, "buAutoNum") ? "num" : kid(n, "buChar") || kid(n, "buBlip") ? "char" : null) || "none";
    const defs = all.map(n => kid(n, "defRPr")).filter(Boolean), pr = f => { for (const n of defs) { const v = f(n); if (v != null) return v; } return null; };
    const rs = [];
    for (const r of p.children) {
      if (r.localName === "br") { rs.push({ br: true }); continue; }
      if (r.localName !== "r" && r.localName !== "fld") continue;
      const rp = kid(r, "rPr"), t = kid(r, "t")?.textContent || ""; if (!t) continue;
      const g = (a) => at(rp, a) ?? pr(n => at(n, a));
      const face = at(kid(rp, "latin"), "typeface") ?? pr(n => at(kid(n, "latin"), "typeface"));
      const font = !face || face === "+mn-lt" ? (face ? k.C.minor : k.defFont) : face === "+mj-lt" ? k.C.major : face;
      const run = { t, pt: (+(g("sz") ?? k.defSz)) / 100 * k.fs, b: /^(1|true)$/.test(g("b") || ""), i: /^(1|true)$/.test(g("i") || ""), u: !!g("u") && g("u") !== "none",
        color: clrIn(kid(rp, "solidFill"), k.C) || k.over || pr(n => clrIn(kid(n, "solidFill"), k.C)) || k.defColor, font };
      rs.push(run); if (!base || t.trim().length > (base.t.trim().length) * 2) base = base || run;
    }
    if (!first && algn) first = algn;
    return { lvl, algn, bu, rs };
  });
  base = base || { pt: (k.defSz / 100) * k.fs, color: k.defColor, font: k.defFont };
  const runHtml = r => { if (r.br) return "<br>"; let h = esc(r.t), st = [];
    if (Math.abs(r.pt - base.pt) > .25) st.push(`font-size:${(r.pt / base.pt).toFixed(3)}em`); if (r.color !== base.color) st.push(`color:${r.color}`); if (r.font !== base.font) st.push(`font-family:'${esc(r.font)}'`);
    if (r.b) h = `<b>${h}</b>`; if (r.i) h = `<i>${h}</i>`; if (r.u) h = `<u>${h}</u>`; return st.length ? `<span style="${st.join(";")}">${h}</span>` : h; };
  const AL = { ctr: "center", r: "right", just: "left", l: "left" }, align = AL[first] || "left";
  let list = null;
  for (const p of runs) {
    const body = p.rs.map(runHtml).join("") || "<br>", al = AL[p.algn] && AL[p.algn] !== align ? `text-align:${AL[p.algn]};` : "";
    const want = p.bu === "char" ? "ul" : p.bu === "num" ? "ol" : null;
    if (list && list !== want) { out.push(`</${list}>`); list = null; }
    if (want) { if (!list) { out.push(`<${want}>`); list = want; } out.push(`<li style="${al}${p.lvl ? `margin-left:${(p.lvl * 1.2).toFixed(1)}em` : ""}">${body}</li>`); }
    else out.push(`<div${al || p.lvl ? ` style="${al}${p.lvl ? `margin-left:${(p.lvl * 1.2).toFixed(1)}em` : ""}"` : ""}>${body}</div>`);
  }
  if (list) out.push(`</${list}>`);
  const has = runs.some(p => p.rs.some(r => r.t && r.t.trim()));
  return { has, html: out.join(""), size: Math.max(6, Math.round(base.pt * 4 / 3 * k.s * 10) / 10), color: base.color, font: base.font, align };
}

async function openPptx(f) {
  if (!("DecompressionStream" in window)) return SEC.toast("This browser is too old to open PowerPoint files.");
  SEC.toast(`Opening <b>${esc(f.name)}</b>…`, 2500);
  const z = await unzip(await f.arrayBuffer()), cache = {}, pics = {};
  const part = p => p ? (cache[p] ||= (async () => { const t = await z.text(p); return t ? { p, doc: xmlOf(t), rels: await relsOf(z, p) } : null; })()) : null;
  const relTo = (pt, ty) => pt ? Object.values(pt.rels).find(r => r.type === ty)?.to : null;
  const pres = await part("ppt/presentation.xml"); if (!pres) throw new Error("there are no slides inside");
  const sz = deep(pres.doc, "sldSz"), cx = +at(sz, "cx") || 12192000, cy = +at(sz, "cy") || 6858000;
  const s = Math.min(W / (cx / 9525), H / (cy / 9525)), ox = (W - cx / 9525 * s) / 2, oy = (H - cy / 9525 * s) / 2, E = v => (+v || 0) / 9525 * s;
  const defStyle = deep(pres.doc, "defaultTextStyle"), miss = { chart: 0, diagram: 0, freeform: 0, picture: 0, other: 0 };
  const meas = document.createElement("div"); meas.style.cssText = "position:fixed;left:-99999px;top:0;visibility:hidden"; document.body.appendChild(meas);
  const media = async (pt, rid) => {
    const to = rid && pt.rels[rid]?.to; if (!to) return null; if (to in pics) return pics[to];
    const ext = to.split(".").pop().toLowerCase(), mime = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp", svg: "image/svg+xml" }[ext];
    if (!mime) { miss.picture++; return pics[to] = null; }
    const b = await z.bytes(to); if (!b) return pics[to] = null; const blob = new Blob([b], { type: mime });
    try { return pics[to] = mime === "image/svg+xml" ? await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }) : await shrinkPic(blob); } catch { miss.picture++; return pics[to] = null; }
  };
  const out = { name: f.name.replace(/\.pptx$/i, ""), theme: "clean", slides: [], fontOver: null };
  try {
    for (const sid of kids(deep(pres.doc, "sldIdLst"), "sldId")) {
      const sp = await part(pres.rels[at(sid, "r:id")]?.to); if (!sp) continue;
      const lay = await part(relTo(sp, "slideLayout")), mas = await part(relTo(lay, "slideMaster")), thm = await part(relTo(mas, "theme")), C = colorsOf(thm, mas);
      if (!out.fontOver) out.fontOver = { title: C.major, body: C.minor };
      const els = [], X0 = (x, y, w, h) => ({ x: ox + E(x), y: oy + E(y), w: E(w), h: E(h) });
      const txSt = deep(mas?.doc, "txStyles");
      const walk = async (tree, pt, X, deco) => {
        for (const n of tree ? [...tree.children] : []) {
          const L = n.localName;
          if (L === "AlternateContent") { await walk(kid(n, "Fallback") || kid(n, "Choice"), pt, X, deco); continue; }
          if (L === "grpSp") { const g = xfOf(n), gx = kid(n, "grpSpPr", "xfrm"), co = kid(gx, "chOff"), ce = kid(gx, "chExt");
            const X2 = g && co && ce ? (x, y, w, h) => { const kx = g.w / (+at(ce, "cx") || g.w || 1), ky = g.h / (+at(ce, "cy") || g.h || 1); return X(g.x + (x - +at(co, "x")) * kx, g.y + (y - +at(co, "y")) * ky, w * kx, h * ky); } : X;
            await walk(n, pt, X2, deco); continue; }
          if (!["sp", "pic", "graphicFrame", "cxnSp"].includes(L)) continue;
          const ph = phOf(n); if (deco && ph) continue;
          const inh = ph && !deco ? [findPh(lay, ph), findPh(mas, ph)].filter(Boolean) : [];
          const bx = xfOf(n) || inh.map(xfOf).find(Boolean); if (!bx) continue;
          const b = X(bx.x, bx.y, bx.w, bx.h), R = v => Math.round(v), rot = bx.rot || 0;
          if (L === "graphicFrame") {
            const tbl = deep(n, "tbl");
            if (!tbl) { const u = at(deep(n, "graphicData"), "uri") || ""; if (/chart/.test(u)) miss.chart++; else if (/diagram/.test(u)) miss.diagram++; else miss.other++; continue; }
            let bs = null; const rows = kids(tbl, "tr").map(tr => `<tr>${kids(tr, "tc").map(tc => { if (at(tc, "hMerge") === "1" || at(tc, "vMerge") === "1") return "";
              const t = textOf(kid(tc, "txBody"), { chain: [defStyle].filter(Boolean), C, fs: 1, s, defSz: 1800, defColor: "#" + C.scheme("tx1"), defFont: C.minor }); bs = bs || t;
              const bg = fillOf(kid(tc, "tcPr"), C), sp2 = (at(tc, "gridSpan") ? ` colspan="${at(tc, "gridSpan")}"` : "") + (at(tc, "rowSpan") ? ` rowspan="${at(tc, "rowSpan")}"` : "");
              return `<td${sp2} style="border:1px solid #8889;padding:.2em .4em;vertical-align:top${bg && bg !== "none" ? `;background:${bg}` : ""}${t.size && bs && Math.abs(t.size - bs.size) > .5 ? `;font-size:${(t.size / bs.size).toFixed(3)}em` : ""}${t.color !== bs.color ? `;color:${t.color}` : ""}">${t.html}</td>`; }).join("")}</tr>`).join("");
            const e = txt(R(b.x), R(b.y), R(b.w), R(b.h), `<table style="width:100%;border-collapse:collapse">${rows}</table>`, bs?.font || C.minor, bs?.size || 18, bs?.color || "#" + C.scheme("tx1"));
            els.push(e); continue;
          }
          const spPr = kid(n, "spPr"), style = kid(n, "style");
          if (L === "pic") { const src = await media(pt, at(deep(n, "blip"), "r:embed")); if (src) { const e = pic(R(b.x), R(b.y), R(b.w), R(b.h), src); e.rot = rot; els.push(e); } continue; }
          const geom = at(kid(spPr, "prstGeom"), "prst") || (kid(spPr, "custGeom") ? "cust" : null);
          const ln = kid(spPr, "ln"), lnc = ln && kid(ln, "noFill") ? null : fillOf(ln, C) || (+at(kid(style, "lnRef"), "idx") > 0 ? clrIn(kid(style, "lnRef"), C) : null);
          if (L === "cxnSp" || /^(line|straightConnector1|bentConnector\d|curvedConnector\d)$/.test(geom || "")) {
            if (lnc && lnc !== "none") { const len = Math.hypot(b.w, b.h), a = Math.atan2(b.h, b.w) * 180 / Math.PI * (bx.fv !== bx.fh ? -1 : 1) + rot, mx = b.x + b.w / 2, my = b.y + b.h / 2, lw = Math.max(1, E(at(ln, "w") || 12700));
              els.push({ ...shp("line", R(mx - len / 2), R(my - 10), R(Math.max(len, 4)), 20, lnc), lw: Math.round(lw * 10) / 10, rot: Math.round(a * 10) / 10 }); }
            continue;
          }
          const bl = kid(spPr, "blipFill");
          if (bl) { const src = await media(pt, at(deep(bl, "blip"), "r:embed")); if (src) { const e = pic(R(b.x), R(b.y), R(b.w), R(b.h), src); e.rot = rot; if (geom === "ellipse") e.rad = 9999; els.push(e); } }
          else {
            let fill = fillOf(spPr, C); if (fill == null && +at(kid(style, "fillRef"), "idx") > 0) fill = clrIn(kid(style, "fillRef"), C);
            if (fill && fill !== "none" && geom) {
              const kind = /^(ellipse|flowChartConnector|donut)$/.test(geom) ? "ellipse" : /round/i.test(geom) ? "round" : /^(rect|flowChartProcess|frame|snip\w*Rect|plaque)$/.test(geom) ? "rect" : null;
              if (kind) els.push({ ...shp(kind, R(b.x), R(b.y), R(b.w), R(b.h), fill), rot });
              else { miss.freeform++; els.push({ ...shp("round", R(b.x), R(b.y), R(b.w), R(b.h), fill), rot }); }
            }
          }
          const tx = kid(n, "txBody"); if (!tx) continue;
          const isT = ph && /title/i.test(ph.type), stl = isT ? kid(txSt, "titleStyle") : ph ? kid(txSt, "bodyStyle") : null;
          const chain = ph ? [kid(tx, "lstStyle"), ...inh.map(i => kid(kid(i, "txBody"), "lstStyle")), stl].filter(Boolean) : [kid(tx, "lstStyle"), defStyle].filter(Boolean);
          const bps = [kid(tx, "bodyPr"), ...inh.map(i => kid(kid(i, "txBody"), "bodyPr"))].filter(Boolean), bp = a => { for (const p of bps) { const v = at(p, a); if (v != null) return v; } return null; };
          const fsc = at(kid(kid(tx, "bodyPr"), "normAutofit"), "fontScale"), fs = fsc ? +fsc / 1e5 : 1;
          const t = textOf(tx, { chain, C, fs, s, defSz: isT ? 4400 : 1800, defColor: clrIn(kid(style, "fontRef"), C) || "#" + C.scheme("tx1"), over: ph ? null : clrIn(kid(style, "fontRef"), C), defFont: isT ? C.major : C.minor });
          if (!t.has) continue;
          const li = E(bp("lIns") ?? 91440), ri = E(bp("rIns") ?? 91440), ti = E(bp("tIns") ?? 45720), bi = E(bp("bIns") ?? 45720);
          const e = txt(R(b.x + li), R(b.y + ti), R(Math.max(20, b.w - li - ri)), R(Math.max(12, b.h - ti - bi)), t.html, t.font, t.size, t.color, false, t.align); e.rot = rot;
          const anc = bp("anchor");
          if (anc === "ctr" || anc === "b") { meas.innerHTML = `<div class="sl">${elHtml({ ...e, h: 0 }, false).replace("height:0px", "height:auto")}</div>`; const th = meas.querySelector(".el")?.offsetHeight || 0;
            if (th && th < e.h) { e.y = R(e.y + (anc === "b" ? e.h - th : (e.h - th) / 2)); e.h = R(th); } }
          els.push(e);
        }
      };
      const show = n => at(n?.doc.documentElement, "showMasterSp") !== "0";
      if (show(sp) && show(lay)) await walk(kid(deep(mas?.doc, "cSld"), "spTree"), mas, X0, true);
      if (show(sp)) await walk(kid(deep(lay?.doc, "cSld"), "spTree"), lay, X0, true);
      await walk(kid(deep(sp.doc, "cSld"), "spTree"), sp, X0, false);
      const slide = { id: uid(), layout: "blank", bg: "#ffffff", els, notes: "" };
      for (const pt of [sp, lay, mas].filter(Boolean)) {
        const bg = deep(pt.doc, "bg"); if (!bg) continue; const pr = kid(bg, "bgPr");
        if (pr) { const bl = kid(pr, "blipFill"); if (bl) { const src = await media(pt, at(deep(bl, "blip"), "r:embed")); if (src) { slide.bgImg = src; break; } }
          const c = fillOf(pr, C); if (c && c !== "none") { slide.bg = c; break; } }
        const ref = kid(bg, "bgRef"); if (ref) { const c = clrIn(ref, C); if (c) { slide.bg = c; break; } }
      }
      const np = await part(relTo(sp, "notesSlide"));
      if (np) for (const n of np.doc.getElementsByTagNameNS("*", "sp")) { const ph = phOf(n); if (ph?.type !== "body") continue;
        slide.notes = kids(kid(n, "txBody"), "p").map(p => [...p.getElementsByTagNameNS("*", "t")].map(t => t.textContent).join("")).join("\n").trim(); }
      out.slides.push(slide);
    }
  } finally { meas.remove(); }
  if (!out.slides.length) throw new Error("there are no slides inside");
  out.fontOver = out.fontOver || {};
  D = out; cur = D.slides[0].id; sel = null; step("Opened " + f.name); drawAll();
  const left = [miss.chart && `${miss.chart} chart${miss.chart > 1 ? "s" : ""}`, miss.diagram && `${miss.diagram} SmartArt`, miss.freeform && `${miss.freeform} drawn shape${miss.freeform > 1 ? "s" : ""} (shown as plain boxes)`, miss.picture && `${miss.picture} picture${miss.picture > 1 ? "s" : ""} in a format browsers can't show (EMF/WMF/TIFF)`, miss.other && `${miss.other} other object${miss.other > 1 ? "s" : ""}`].filter(Boolean);
  SEC.toast(`Opened <b>${esc(f.name)}</b>: ${D.slides.length} slide${D.slides.length > 1 ? "s" : ""}.${left.length ? "<br>Not brought across: " + left.join(", ") + "." : ""}`, left.length ? 9000 : 4000);
  return { slides: D.slides.length, miss };
}

// ------------------------------------------------------------------ v2: presenter view. You see this slide, the next one, your notes and a timer;
// the audience sees only the slide, in a second window you drag onto the projector or TV (double-click it to fill that screen).
function presenter(from = D.slides.findIndex(s => s.id === cur)) {
  if (editing) stopEdit();
  let i = Math.max(0, from), t0 = Date.now(), pausedAt = 0, black = false, aud = null, nz = 26;
  try { nz = +(localStorage.getItem("dpd.secretary.slides.notesize") || 26) || 26; } catch {}
  const P = ui.pres; P.classList.add("on");
  P.innerHTML = `<div class="pv-top"><span class="pv-n"></span><span class="pv-t" title="Time since you started (P pauses it)"></span><span class="pv-c"></span><span style="flex:1"></span>
    <button class="btn" data-p="prev">◀ Back</button><button class="btn go" data-p="next">Next ▶</button><button class="btn" data-p="pause">⏸ Pause timer</button><button class="btn" data-p="reset">↺ Restart timer</button>
    <button class="btn" data-p="black" title="B">⬛ Black screen</button><button class="btn" data-p="aud">🖥 Audience window</button><button class="btn" data-p="end" title="Esc">✕ End show</button></div>
    <div class="pv-main"><div class="pv-cur" title="Click for the next slide"><div class="pv-box"></div></div><div class="pv-side"><div class="pv-lbl">NEXT SLIDE</div><div class="pv-next"><div class="pv-box"></div></div>
    <div class="pv-lbl">YOUR NOTES <button class="cb" data-p="nz-">A−</button><button class="cb" data-p="nz+">A+</button></div><div class="pv-notes"></div></div></div>`;
  const put = (host, sl) => { const bx = host.querySelector(".pv-box"); if (!sl) { bx.style.cssText = ""; bx.innerHTML = `<div class="pv-end">End of the show</div>`; return; }
    const r = host.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H) || .1; bx.innerHTML = slideHtml(sl);
    bx.style.cssText = `position:absolute;width:${W}px;height:${H}px;transform:scale(${k});transform-origin:0 0;left:${(r.width - W * k) / 2}px;top:${(r.height - H * k) / 2}px`; };
  const drawAud = () => { if (!aud || aud.closed) return; const st = aud.document.getElementById("st"); if (!st) return; const k = Math.min(aud.innerWidth / W, aud.innerHeight / H);
    st.innerHTML = black ? "" : slideHtml(D.slides[i]); st.style.cssText = `width:${W}px;height:${H}px;transform:scale(${k});left:${(aud.innerWidth - W * k) / 2}px;top:${(aud.innerHeight - H * k) / 2}px`; };
  const draw = () => { put(P.querySelector(".pv-cur"), D.slides[i]); put(P.querySelector(".pv-next"), D.slides[i + 1]);
    const nt = P.querySelector(".pv-notes"); nt.textContent = D.slides[i].notes || "(No notes on this slide. Add them under SPEAKER NOTES on the right side of the editor.)"; nt.style.fontSize = nz + "px"; nt.style.opacity = D.slides[i].notes ? 1 : .55;
    P.querySelector(".pv-n").textContent = `Slide ${i + 1} of ${D.slides.length}`; P.classList.toggle("blk", black); P.querySelector('[data-p="black"]').classList.toggle("go", black); drawAud(); };
  const tick = () => { const ms = (pausedAt || Date.now()) - t0, m = Math.floor(ms / 60000), sec = Math.floor(ms / 1000) % 60, el = P.querySelector(".pv-t"); if (!el) return;
    el.textContent = `${m}:${String(sec).padStart(2, "0")}`; el.classList.toggle("paused", !!pausedAt); P.querySelector(".pv-c").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
  const openAud = () => {
    aud = window.open("", "secretary-audience", "popup,width=1280,height=760");
    if (!aud) { SEC.toast("The browser stopped the audience window. Allow pop-ups for this page, then press <b>🖥 Audience window</b>.", 7000); return; }
    const d = aud.document; d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(D.name)} · audience</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}#st{position:absolute;left:0;top:0;transform-origin:0 0}#hint{position:fixed;left:0;right:0;bottom:24px;text-align:center;color:#fffc;font:18px 'Segoe UI',sans-serif;text-shadow:0 1px 4px #000}body.full{cursor:none}body.full #hint{display:none}.sl .el.tx ul,.sl .el.tx ol{margin:.2em 0;padding-left:1.1em}.sl .el.tx li{margin:.25em 0}</style></head><body><div id="st"></div><div id="hint">Drag this window onto the projector or TV, then double-click it to fill that screen.</div></body></html>`);
    d.close();
    aud.addEventListener("dblclick", () => { const ad = aud.document; ad.fullscreenElement ? ad.exitFullscreen().catch(() => {}) : ad.documentElement.requestFullscreen().catch(() => {}); });
    aud.document.addEventListener("fullscreenchange", () => aud.document.body.classList.toggle("full", !!aud.document.fullscreenElement));
    aud.addEventListener("resize", drawAud); aud.addEventListener("keydown", key, true); setTimeout(drawAud, 60); drawAud(); focus();
  };
  const go = d => { i = Math.min(D.slides.length - 1, Math.max(0, i + d)); draw(); };
  const act = a => { if (a === "next") go(1); if (a === "prev") go(-1); if (a === "end") end(); if (a === "black") { black = !black; draw(); }
    if (a === "pause") { if (pausedAt) { t0 += Date.now() - pausedAt; pausedAt = 0; } else pausedAt = Date.now(); P.querySelector('[data-p="pause"]').textContent = pausedAt ? "▶ Resume timer" : "⏸ Pause timer"; tick(); }
    if (a === "reset") { t0 = Date.now(); if (pausedAt) pausedAt = t0; tick(); }
    if (a === "aud") { if (aud && !aud.closed) aud.focus(); else openAud(); }
    if (a === "nz+" || a === "nz-") { nz = Math.max(14, Math.min(72, nz + (a === "nz+" ? 4 : -4))); try { localStorage.setItem("dpd.secretary.slides.notesize", nz); } catch {} draw(); } };
  function key(ev) { const k = ev.key;
    if (["ArrowRight", "PageDown", " ", "Enter", "ArrowDown"].includes(k)) act("next"); else if (["ArrowLeft", "PageUp", "Backspace", "ArrowUp"].includes(k)) act("prev");
    else if (k === "Escape") act("end"); else if (k.toLowerCase() === "b" || k === ".") act("black"); else if (k.toLowerCase() === "p") act("pause"); else if (k === "Home") { i = 0; draw(); } else if (k === "End") { i = D.slides.length - 1; draw(); } else return;
    ev.preventDefault(); ev.stopPropagation(); }
  const click = ev => { const a = ev.target.closest("[data-p]")?.dataset.p; if (a) return act(a); if (ev.target.closest(".pv-cur")) act("next"); };
  const ro = new ResizeObserver(draw), iv = setInterval(tick, 500);
  function end() { clearInterval(iv); ro.disconnect(); removeEventListener("keydown", key, true); P.removeEventListener("click", click); P.classList.remove("on"); P.innerHTML = "";
    if (aud && !aud.closed) aud.close(); cur = D.slides[i].id; sel = null; drawAll(); }
  addEventListener("keydown", key, true); P.addEventListener("click", click); ro.observe(P); openAud(); draw(); tick();
  SEC.toast("Presenter view: → next, ← back, B black screen, P pause the timer, Esc to end.", 4000);
  return { get i() { return i; }, get aud() { return aud; }, end };
}

// ------------------------------------------------------------------ commands
SEC.commands(TAB, [
  { id: "snew", label: "New slide", short: "Slide", icon: "＋", top: true, words: "add layout", run: () => layoutMenu(document.querySelector('[data-cmd="snew"]') || $("#snew")) },
  { id: "sdeck", label: "New deck", short: "New", icon: "🗂", top: true, words: "blank start presentation", run: () => { if (!confirm("Start a new deck? (Undo brings this one back.)")) return; D = { name: "Untitled deck", theme: D.theme, slides: [newSlide("title")] }; cur = D.slides[0].id; sel = null; step("New deck"); drawAll(); } },
  { id: "sopen", label: "Open a PowerPoint (.pptx) or Secretary deck", short: "Open", words: "pptx powerpoint import load", icon: "📂", top: true, run: () => $("#sopen").click() },
  { id: "ssave", label: "Save as PowerPoint, PDF or deck", short: "Save", icon: "💾", top: true, keys: "Ctrl+S", words: "pptx export pdf download", run: saveDialog },
  { id: "splay", label: "Present (full screen)", short: "Present", icon: "▶", top: true, sepBefore: true, keys: "Ctrl+Enter", words: "slideshow play show", run: () => present() },
  { id: "spres", label: "Presenter view (your notes, next slide, timer; audience window for the projector)", short: "Presenter", icon: "🎤", top: true, keys: "Ctrl+Shift+Enter", words: "speaker notes timer projector second screen rehearse", run: () => presenter() },
  { id: "stext", label: "Add text", short: "", icon: "T", top: true, sepBefore: true, words: "textbox", run: () => addEl("text") },
  { id: "spic", label: "Add a picture", short: "", icon: "🖼", top: true, words: "image photo", run: () => addEl("img") },
  { id: "sshape", label: "Add a shape", short: "", icon: "▢", top: true, words: "rectangle circle", run: () => addEl("shape") },
  { id: "sdup", label: "Copy this slide", icon: "⧉", words: "duplicate", run: () => { const s = curSlide(), c = { ...structuredClone(s), id: uid() }; c.els.forEach(e => e.id = uid()); D.slides.splice(D.slides.indexOf(s) + 1, 0, c); cur = c.id; step("Copied slide"); drawAll(); } },
  { id: "sdel", label: "Remove this slide", icon: "🗑", words: "delete", run: () => { if (D.slides.length < 2) return SEC.toast("A deck needs at least one slide."); const i = D.slides.findIndex(s => s.id === cur); D.slides.splice(i, 1); cur = D.slides[Math.max(0, i - 1)].id; sel = null; step("Removed slide"); drawAll(); } },
  ...THEMES.map(t => ({ id: "sth-" + t.id, label: "Style: " + t.n, icon: "🎨", words: "theme dial look colours", run: () => { D.theme = t.id; D.fontOver = {}; step("Style " + t.n); drawAll(); } })),
]);
SEC.ready(TAB, {
  mount, snapshot: snap, restore,
  key(ev) {
    const k = ev.key, c = ev.ctrlKey || ev.metaKey;
    if (c && ev.shiftKey && k === "Enter") { ev.preventDefault(); presenter(); return; }
    if (c && k === "Enter") { ev.preventDefault(); present(); return; }
    if (c && k.toLowerCase() === "s") { ev.preventDefault(); saveDialog(); return; }
    if (editing) return;
    const s = curSlide(), e = sel && s.els.find(x => x.id === sel);
    if (e && (k === "Delete" || k === "Backspace")) { ev.preventDefault(); op("del"); return; }
    if (e && c && k.toLowerCase() === "d") { ev.preventDefault(); op("dup"); return; }
    if (e && k.startsWith("Arrow")) { ev.preventDefault(); const d = ev.shiftKey ? 20 : 2; if (k === "ArrowLeft") e.x -= d; if (k === "ArrowRight") e.x += d; if (k === "ArrowUp") e.y -= d; if (k === "ArrowDown") e.y += d; drawStage(); drawSel(); clearTimeout(op.t); op.t = setTimeout(() => { step("Nudged"); drawRail(); }, 500); return; }
    if (!e && (k === "PageDown" || k === "ArrowDown")) { const i = D.slides.findIndex(x => x.id === cur); if (i < D.slides.length - 1) { cur = D.slides[i + 1].id; drawAll(); } }
    if (!e && (k === "PageUp" || k === "ArrowUp")) { const i = D.slides.findIndex(x => x.id === cur); if (i > 0) { cur = D.slides[i - 1].id; drawAll(); } }
    if (k === "Escape") { sel = null; drawSel(); drawSide(); }
  },
});
window.SEC_SLIDES = { get D() { return D; }, toPptx, present, presenter, openPptx };
