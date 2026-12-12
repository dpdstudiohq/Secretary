// Secretary · PDF tab v1 (24 Nov 2026). "A PDF killer: people hate Adobe Acrobat" (the user). Free, offline, no account.
// Open PDFs and photos (they become pages) · page board: drag to reorder, rotate, copy, delete, blank page, merge by opening more ·
// pen, highlighter, text, box, white-out · signature (draw or type, remembered on this computer) · stamps (APPROVED, PAID, date…) ·
// fill PDF forms · save with a size slider that shows the real size and whether it fits in an email · split into pages.
// Viewing: pdf.js 6.5.438 (Apache-2.0). Writing: @cantoo/pdf-lib 2.11.1 (MIT). Both vendored, checksums in vendor/CHECKSUMS_2026-11-24.txt.
// Marks are kept in the page's own unrotated frame (PDF points, y down) so they turn with the page; on save they go onto the page
// as one see-through picture per marked page, so they look exactly as on screen in any reader.
import * as pdfjs from "./vendor/pdfjs-6.5.438/pdf.min.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs-6.5.438/pdf.worker.min.mjs", import.meta.url).href;
await new Promise((ok, no) => { if (window.PDFLib) return ok(); const s = document.createElement("script"); s.src = "vendor/pdf-lib-2.11.1/pdf-lib.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
const L = window.PDFLib, SEC = window.SEC, esc = SEC.esc, TAB = "pdf";
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const LETTER = [612, 792];

// ------------------------------------------------------------------ state
const S = { src: new Map(), pages: [], cur: null, sel: new Set(), tool: "select", color: "#1d4ed8", width: 3, text: 16, fields: {}, zoom: 1, name: "" };
const assets = new Map();                                    // id -> {url, img} (signatures, stamps)
const geo = new Map();                                        // "src:i" -> {page (pdf.js), base, W, H}
let selAnn = null;                                            // {page, i}

const snap = () => ({ pages: structuredClone(S.pages), fields: structuredClone(S.fields), cur: S.cur, name: S.name });
function restore(st) { S.pages = structuredClone(st.pages); S.fields = structuredClone(st.fields); S.cur = st.cur; S.name = st.name; S.sel.clear(); selAnn = null; applyFieldsToViewers(); drawAll(); }
const step = label => SEC.hist.push(TAB, label, snap());

// ------------------------------------------------------------------ opening files
async function openFiles(files, at = S.pages.length) {
  const added = [];
  for (const f of files) {
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
        const id = uid();
        const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, password: undefined, onPassword: undefined }).promise.catch(async e => {
          if (e?.name !== "PasswordException") throw e;
          const pw = prompt(`"${f.name}" is locked. Type its password to open it (it stays on this computer):`);
          if (!pw) throw new Error("locked");
          return pdfjs.getDocument({ data: bytes.slice(), password: pw, isEvalSupported: false }).promise;
        });
        S.src.set(id, { id, kind: "pdf", name: f.name, bytes, doc, n: doc.numPages });
        for (let i = 0; i < doc.numPages; i++) added.push({ id: uid(), src: id, i, rot: 0, anns: [] });
        await loadFields(id);
      } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(f.name)) {
        const url = URL.createObjectURL(f), img = await loadImg(url), id = uid();
        const land = img.naturalWidth > img.naturalHeight, [bw, bh] = land ? [LETTER[1], LETTER[0]] : LETTER;   // a photo fills a Letter page, turned to suit it
        const k = Math.min(bw / img.naturalWidth, bh / img.naturalHeight), W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
        S.src.set(id, { id, kind: "img", name: f.name, bytes, img, url, W, H, type: f.type });
        added.push({ id: uid(), src: id, i: 0, rot: 0, anns: [] });
      } else SEC.toast(`"${esc(f.name)}" isn't a PDF or a picture, so it was skipped.`);
    } catch (e) { SEC.toast(`Couldn't open "${esc(f.name)}"${e?.message === "locked" ? " (locked)" : ""}.`, 4000); console.error(e); }
  }
  if (!added.length) return;
  const wasEmpty = !S.pages.length;
  S.pages.splice(at, 0, ...added);
  if (wasEmpty || !S.cur) S.cur = added[0].id;
  if (!S.name) S.name = (files[0]?.name || "document").replace(/\.[^.]+$/, "");
  if (wasEmpty && !SEC.hist._started) { SEC.hist.start(TAB, "Opened " + (files.length > 1 ? files.length + " files" : files[0].name), snap()); SEC.hist._started = true; }
  else step(wasEmpty ? "Opened" : `Added ${added.length} page${added.length > 1 ? "s" : ""}`);
  drawAll();
  SEC.toast(`${added.length} page${added.length > 1 ? "s" : ""} added. Drag them on the left to put them in order.`);
}
const loadImg = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });

async function pageGeo(p) {
  const s = S.src.get(p.src);
  if (s.kind === "img") return { base: 0, W: s.W, H: s.H };
  if (s.kind === "blank") return { base: 0, W: LETTER[0], H: LETTER[1] };
  const k = p.src + ":" + p.i;
  if (!geo.has(k)) { const pg = await s.doc.getPage(p.i + 1); const v = pg.getViewport({ scale: 1, rotation: 0 }); geo.set(k, { page: pg, base: pg.rotate || 0, W: v.width, H: v.height }); }
  return geo.get(k);
}
function blankSource() { let b = [...S.src.values()].find(s => s.kind === "blank"); if (!b) { b = { id: uid(), kind: "blank", name: "blank" }; S.src.set(b.id, b); } return b.id; }

// ------------------------------------------------------------------ drawing a page (pdf/picture + marks) into a canvas
// T = how far the page is turned on screen (clockwise). The page's own frame is turned onto the canvas with these transforms.
function frame(ctx, T, Wd, Hd) {
  if (T === 90) { ctx.translate(Wd, 0); ctx.rotate(Math.PI / 2); }
  else if (T === 180) { ctx.translate(Wd, Hd); ctx.rotate(Math.PI); }
  else if (T === 270) { ctx.translate(0, Hd); ctx.rotate(-Math.PI / 2); }
}
const tasks = new WeakMap();
async function renderPage(p, canvas, scale, { marks = true, overlay = null } = {}) {
  const g = await pageGeo(p), s = S.src.get(p.src), T = (g.base + p.rot) % 360;
  const swap = T % 180 !== 0, Wd = Math.round((swap ? g.H : g.W) * scale), Hd = Math.round((swap ? g.W : g.H) * scale);
  canvas.width = Wd; canvas.height = Hd;
  const ctx = canvas.getContext("2d");
  if (s.kind === "pdf") {
    tasks.get(canvas)?.cancel();
    const t = g.page.render({ canvas, viewport: g.page.getViewport({ scale, rotation: T }), annotationMode: pdfjs.AnnotationMode.ENABLE_STORAGE });
    tasks.set(canvas, t);
    try { await t.promise; } catch (e) { if (e?.name === "RenderingCancelledException") return null; throw e; }
  } else {
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, Wd, Hd);
    if (s.kind === "img") { ctx.save(); frame(ctx, T, Wd, Hd); ctx.scale(scale, scale); ctx.drawImage(s.img, 0, 0, g.W, g.H); ctx.restore(); }
  }
  if (marks) drawMarks(overlay ? overlay.getContext("2d") : ctx, p, scale, T, Wd, Hd, !!overlay);
  return { T, Wd, Hd, g };
}
function drawMarks(ctx, p, scale, T, Wd, Hd, clear) {
  if (clear) { ctx.canvas.width = Wd; ctx.canvas.height = Hd; }
  ctx.save(); frame(ctx, T, Wd, Hd); ctx.scale(scale, scale);
  p.anns.forEach((a, i) => { drawAnn(ctx, a); if (!exporting && a.redact) { ctx.save(); ctx.setLineDash([5 / scale, 3 / scale]); ctx.strokeStyle = "#ff3b3b"; ctx.lineWidth = 1.5 / scale; ctx.strokeRect(a.x, a.y, a.w, a.h); ctx.restore(); }
    if (selAnn && selAnn.page === p.id && selAnn.i === i) { const b = bbox(a); ctx.save(); ctx.setLineDash([6 / scale, 4 / scale]); ctx.strokeStyle = "#39d0d8"; ctx.lineWidth = 1.5 / scale; ctx.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6); ctx.restore(); } });
  if (!exporting && S.hits?.[p.id]) { ctx.fillStyle = "rgba(255,200,0,.42)"; for (const r of S.hits[p.id]) ctx.fillRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2); }   // Find results
  ctx.restore();
}
let exporting = false;                                          // true while saving: no find highlights or red redaction outlines in the file
const CSSF = { Helvetica: "Arial, Helvetica, sans-serif", Times: '"Times New Roman", Times, serif', Courier: '"Courier New", Courier, monospace' };
function drawAnn(ctx, a) {
  ctx.save();
  if (a.t === "ink") {
    ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = a.color; ctx.lineWidth = a.w; ctx.globalAlpha = a.alpha ?? 1;
    if (a.hl) ctx.globalCompositeOperation = "multiply";
    ctx.beginPath(); a.pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); if (a.pts.length === 1) ctx.lineTo(a.pts[0][0] + .1, a.pts[0][1]); ctx.stroke();
  } else if (a.t === "rect") {
    if (a.fill) { ctx.fillStyle = a.fill; ctx.fillRect(a.x, a.y, a.w, a.h); }
    else { ctx.strokeStyle = a.color; ctx.lineWidth = a.lw || 2; ctx.strokeRect(a.x, a.y, a.w, a.h); }
  } else if (a.t === "text") {
    ctx.translate(a.x, a.y); ctx.rotate(-a.a * Math.PI / 180); ctx.fillStyle = a.color; ctx.font = `${a.s}px "Segoe UI", Arial, sans-serif`; ctx.textBaseline = "top";
    a.text.split("\n").forEach((l, k) => ctx.fillText(l, 0, k * a.s * 1.25));
  } else if (a.t === "img") {
    const im = assets.get(a.asset)?.img; if (im) { ctx.translate(a.x, a.y); ctx.rotate(-a.a * Math.PI / 180); ctx.drawImage(im, 0, 0, a.w, a.h); }
  } else if (a.t === "edit") {                                    // the PDF's own words, retyped: covered in white, new words on top
    ctx.fillStyle = "#fff"; ctx.fillRect(a.x - .6, a.y - .6, a.w + 1.2, a.h + 1.2);
    ctx.fillStyle = a.color || "#000"; ctx.font = `${a.italic ? "italic " : ""}${a.bold ? "700 " : ""}${a.s}px ${CSSF[a.fam] || CSSF.Helvetica}`; ctx.textBaseline = "alphabetic"; ctx.fillText(a.text, a.x, a.y + a.h * .8);
  }
  ctx.restore();
}
const mctx = document.createElement("canvas").getContext("2d");
function bbox(a) {
  if (a.t === "ink") { const xs = a.pts.map(p => p[0]), ys = a.pts.map(p => p[1]); const x = Math.min(...xs) - a.w / 2, y = Math.min(...ys) - a.w / 2; return { x, y, w: Math.max(...xs) + a.w / 2 - x, h: Math.max(...ys) + a.w / 2 - y }; }
  if (a.t === "rect" || a.t === "edit") return { x: a.x, y: a.y, w: a.w, h: a.h };
  let w, h;
  if (a.t === "text") { mctx.font = `${a.s}px "Segoe UI", Arial`; const ls = a.text.split("\n"); w = Math.max(...ls.map(l => mctx.measureText(l).width), 4); h = ls.length * a.s * 1.25; }
  else { w = a.w; h = a.h; }
  const r = -a.a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const pts = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => [a.x + x * c - y * s, a.y + x * s + y * c]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
// a point on the screen canvas -> the page's own frame (points)
function toPt(xd, yd, T, scale, g) {
  if (T === 90) return [yd / scale, g.H - xd / scale];
  if (T === 180) return [g.W - xd / scale, g.H - yd / scale];
  if (T === 270) return [g.W - yd / scale, xd / scale];
  return [xd / scale, yd / scale];
}

// ------------------------------------------------------------------ forms (fill in, written into the PDF on save)
async function loadFields(id) {
  // read the form boxes from each page's widgets (pdf.js getFieldObjects() comes back empty in 6.5 for many files)
  const s = S.src.get(id), by = new Map();
  for (let i = 1; i <= s.n; i++) {
    let anns = []; try { anns = await (await s.doc.getPage(i)).getAnnotations(); } catch {}
    for (const a of anns) {
      if (a.subtype !== "Widget" || !a.fieldName || a.readOnly || a.hidden) continue;
      const type = a.fieldType === "Tx" ? "text" : a.fieldType === "Ch" ? "combobox" : a.fieldType === "Btn" ? (a.checkBox ? "checkbox" : a.radioButton ? "radiobutton" : null) : null;
      if (!type) continue;
      const f = by.get(a.fieldName) || { name: a.fieldName, type, ids: [], opts: [], w: [], value: type === "checkbox" ? false : "" };
      f.ids.push(a.id); f.w.push({ id: a.id, buttonValue: a.buttonValue });
      if (type === "combobox" && !f.opts.length) f.opts = (a.options || []).map(o => o.exportValue ?? o.displayValue);
      if (type === "radiobutton" && a.buttonValue != null) { f.opts.push(a.buttonValue); if (a.fieldValue === a.buttonValue) f.value = a.buttonValue; }
      else if (type === "checkbox") f.value = !!a.fieldValue && a.fieldValue !== "Off";
      else if (a.fieldValue != null) f.value = Array.isArray(a.fieldValue) ? a.fieldValue[0] ?? "" : a.fieldValue;
      by.set(a.fieldName, f);
    }
  }
  const list = [...by.values()];
  if (list.length) { s.fieldList = list; S.fields[id] = S.fields[id] || {}; }
}
function applyFieldsToViewers() {
  for (const [id, vals] of Object.entries(S.fields)) {
    const s = S.src.get(id); if (!s?.fieldList) continue; const st = s.doc.annotationStorage;
    for (const f of s.fieldList) {
      if (!(f.name in vals)) continue; const v = vals[f.name];
      if (f.type === "checkbox") f.ids.forEach(i => st.setValue(i, { value: !!v }));
      else if (f.type === "radiobutton") f.w.forEach(o => st.setValue(o.id, { value: (o.buttonValue || o.exportValues) === v }));
      else f.ids.forEach(i => st.setValue(i, { value: String(v) }));
    }
  }
}

// ------------------------------------------------------------------ the page: board on the left, the page in the middle, a side panel
const ui = {};
function mount(el) {
  el.innerHTML = `<style>
  #pdfw{display:flex;width:100%;height:100%;min-height:0}
  #board{width:190px;border-right:1px solid var(--t-line,#2c3646);overflow:auto;padding:10px 10px 30px;background:var(--t-panel,#161b24);flex:none}
  #pdfw.bigboard #board{width:100%;border:0}#pdfw.bigboard #view,#pdfw.bigboard #side{display:none}
  #thumbs{display:flex;flex-direction:column;gap:12px;align-items:center}#pdfw.bigboard #thumbs{flex-direction:row;flex-wrap:wrap;align-items:flex-start;gap:18px}
  .th{position:relative;padding:5px;border-radius:9px;border:2px solid transparent;cursor:pointer;background:var(--t-card,#1d2430);user-select:none}
  .th canvas{display:block;box-shadow:0 2px 10px #0006;background:#fff;max-width:150px;max-height:200px}#pdfw.bigboard .th canvas{max-width:210px;max-height:280px}
  .th.cur{border-color:var(--t-acc,#39d0d8)}.th.sel{background:color-mix(in srgb,var(--t-acc,#39d0d8) 25%,transparent)}
  .th .n{position:absolute;left:8px;bottom:8px;background:#000b;color:#fff;border-radius:6px;padding:0 6px;font:600 11px "Segoe UI"}
  .th .mk{position:absolute;right:8px;bottom:8px;background:#e8b64c;color:#000;border-radius:6px;padding:0 5px;font:700 10px "Segoe UI"}
  .th .ops{position:absolute;top:8px;right:8px;display:none;gap:3px}.th:hover .ops{display:flex}
  .th .ops button{width:24px;height:24px;border-radius:6px;border:0;background:#000c;color:#fff;cursor:pointer;font-size:12px;padding:0}
  .th.dropb{box-shadow:0 -4px 0 0 var(--t-acc,#39d0d8)}.th.dropa{box-shadow:0 4px 0 0 var(--t-acc,#39d0d8)}
  #pdfw.bigboard .th.dropb{box-shadow:-4px 0 0 0 var(--t-acc,#39d0d8)}#pdfw.bigboard .th.dropa{box-shadow:4px 0 0 0 var(--t-acc,#39d0d8)}
  #addzone{margin-top:6px;border:2px dashed var(--t-line,#2c3646);border-radius:10px;padding:14px 8px;text-align:center;cursor:pointer;font-size:12px;width:150px}
  #view{flex:1;min-width:0;overflow:auto;position:relative;background:var(--t-bg,#0f1218)}
  #stage{position:relative;margin:24px auto;width:max-content}
  #stage canvas{display:block}#pc{box-shadow:0 6px 30px #0008;background:#fff}#oc{position:absolute;left:0;top:0;touch-action:none}
  #empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
  #empty .drop{border:2px dashed var(--t-line,#2c3646);border-radius:18px;padding:40px 50px;text-align:center;max-width:560px;line-height:1.6;cursor:pointer}
  #empty .drop b{font-size:20px}#pdfw.over #empty .drop,#pdfw.over #view{outline:3px dashed var(--t-acc,#39d0d8);outline-offset:-8px}
  #side{width:250px;border-left:1px solid var(--t-line,#2c3646);overflow:auto;padding:12px;background:var(--t-panel,#161b24);flex:none}
  #side h4{margin:4px 0 8px;font:700 11.5px "Segoe UI";letter-spacing:.12em;color:var(--t-dim,#93a0b4)}
  #side .fld{margin:0 0 9px}#side .fld label{display:block;font-size:12px;margin-bottom:3px;color:var(--t-dim,#93a0b4);word-break:break-word}
  #side .fld input[type=text],#side .fld select{width:100%}
  .sw{display:flex;gap:5px;flex-wrap:wrap}.sw button{width:24px;height:24px;border-radius:50%;border:2px solid transparent;cursor:pointer}.sw button.on{border-color:var(--t-ink,#fff)}
  #tbox{position:absolute;min-width:120px;min-height:30px;background:#fffe;color:#000;border:1px dashed #1d4ed8;padding:2px;resize:both;font-family:"Segoe UI";z-index:5}
  #zoomv{display:flex;gap:4px;align-items:center}
  .help{font-size:12.5px;line-height:1.55}
  </style>
  <div id="pdfw">
    <div id="board"><div id="thumbs"></div><div id="addzone" title="Open more PDFs or photos: they join this document">＋ Add PDFs or photos</div></div>
    <div id="view"><div id="stage"><canvas id="pc"></canvas><canvas id="oc"></canvas></div>
      <div id="empty"><div class="drop"><b>Drop PDFs or photos here</b><br>or click to open them.<br><span class="dim">Several at once? They join into one document. Photos become pages.<br>Nothing is uploaded: everything stays on this computer.</span></div></div></div>
    <div id="side"></div>
  </div>
  <input type="file" id="pf" accept=".pdf,application/pdf,image/*" multiple hidden>`;
  Object.assign(ui, { w: $("#pdfw"), thumbs: $("#thumbs"), view: $("#view"), stage: $("#stage"), pc: $("#pc"), oc: $("#oc"), empty: $("#empty"), side: $("#side"), pf: $("#pf"), board: $("#board") });
  ui.pf.onchange = () => { openFiles([...ui.pf.files], openAt ?? S.pages.length); openAt = null; ui.pf.value = ""; };
  $("#empty .drop").onclick = () => ui.pf.click(); $("#addzone").onclick = () => ui.pf.click();
  // drop files anywhere on the tab
  ui.w.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); ui.w.classList.add("over"); } });
  ui.w.addEventListener("dragleave", e => { if (e.target === ui.w || !ui.w.contains(e.relatedTarget)) ui.w.classList.remove("over"); });
  ui.w.addEventListener("drop", e => { ui.w.classList.remove("over"); if (e.dataTransfer.files.length) { e.preventDefault(); const th = e.target.closest?.(".th"); openFiles([...e.dataTransfer.files], th ? S.pages.findIndex(p => p.id === th.dataset.id) + 1 : S.pages.length); } });
  boardEvents(); viewEvents();
  ui.view.addEventListener("wheel", e => { if (e.ctrlKey) { e.preventDefault(); setZoom(S.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); } }, { passive: false });
  new ResizeObserver(() => { if (S.zoom === 1) drawView(); }).observe(ui.view);
  drawAll();
}
let openAt = null;

// ---- board (thumbnails): click, Ctrl/Shift-click to pick several, drag to reorder, hover buttons
const thumbCache = new Map();
function drawBoard() {
  const T = ui.thumbs; if (!T) return;
  const have = new Map([...T.children].map(e => [e.dataset.id, e]));
  S.pages.forEach((p, k) => {
    let e = have.get(p.id);
    if (!e) { e = document.createElement("div"); e.className = "th"; e.draggable = true; e.dataset.id = p.id;
      e.innerHTML = `<canvas></canvas><span class="n"></span><span class="mk" hidden>✎</span><div class="ops"><button data-op="l" title="Turn left">⟲</button><button data-op="r" title="Turn right">⟳</button><button data-op="d" title="Make a copy">⧉</button><button data-op="x" title="Remove this page">✕</button></div>`; }
    have.delete(p.id); T.appendChild(e);
    e.querySelector(".n").textContent = k + 1; e.querySelector(".mk").hidden = !p.anns.length;
    e.classList.toggle("cur", p.id === S.cur); e.classList.toggle("sel", S.sel.has(p.id));
    const key = `${p.src}:${p.i}:${p.rot}`;
    if (e.dataset.key !== key) { e.dataset.key = key; const c = e.querySelector("canvas"); renderPage(p, c, 0.28, { marks: false }).catch(() => {}); }
  });
  have.forEach(e => e.remove());
  $("#addzone").style.display = S.pages.length ? "" : "none";
}
function boardEvents() {
  let last = null, drag = null;
  ui.thumbs.onclick = e => {
    const th = e.target.closest(".th"); if (!th) return; const id = th.dataset.id, op = e.target.closest("[data-op]")?.dataset.op;
    if (op) { const ids = S.sel.has(id) ? [...S.sel] : [id]; ({ l: () => rotate(ids, -90), r: () => rotate(ids, 90), d: () => duplicate(ids), x: () => remove(ids) })[op](); return; }
    if (e.shiftKey && last) { const a = S.pages.findIndex(p => p.id === last), b = S.pages.findIndex(p => p.id === id); S.pages.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(p => S.sel.add(p.id)); }
    else if (e.ctrlKey || e.metaKey) { S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); }
    else { S.sel.clear(); S.sel.add(id); }
    last = id; S.cur = id; selAnn = null;
    if (ui.w.classList.contains("bigboard") && e.detail === 2) toggleBoard(false);
    drawBoard(); drawView(); drawSide();
  };
  ui.thumbs.ondblclick = e => { if (ui.w.classList.contains("bigboard") && e.target.closest(".th")) toggleBoard(false); };
  ui.thumbs.addEventListener("dragstart", e => { const th = e.target.closest(".th"); if (!th) return; const id = th.dataset.id; drag = S.sel.has(id) ? S.pages.filter(p => S.sel.has(p.id)).map(p => p.id) : [id]; e.dataTransfer.setData("text/x-sec-pages", "1"); e.dataTransfer.effectAllowed = "move"; });
  const horiz = () => ui.w.classList.contains("bigboard");
  ui.thumbs.addEventListener("dragover", e => {
    if (!drag) return; const th = e.target.closest(".th"); e.preventDefault(); ui.thumbs.querySelectorAll(".dropb,.dropa").forEach(x => x.classList.remove("dropb", "dropa")); if (!th) return;
    const r = th.getBoundingClientRect(), after = horiz() ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2; th.classList.add(after ? "dropa" : "dropb"); });
  ui.thumbs.addEventListener("drop", e => {
    if (!drag) return; e.preventDefault(); e.stopPropagation();
    const th = e.target.closest(".th"), mark = ui.thumbs.querySelector(".dropb,.dropa"); const after = mark?.classList.contains("dropa"); ui.thumbs.querySelectorAll(".dropb,.dropa").forEach(x => x.classList.remove("dropb", "dropa"));
    if (!th || drag.includes(th.dataset.id)) { drag = null; return; }
    const moving = S.pages.filter(p => drag.includes(p.id)); S.pages = S.pages.filter(p => !drag.includes(p.id));
    let at = S.pages.findIndex(p => p.id === th.dataset.id) + (after ? 1 : 0); S.pages.splice(at, 0, ...moving); drag = null;
    step(`Moved ${moving.length > 1 ? moving.length + " pages" : "page"}`); drawAll(); });
  ui.thumbs.addEventListener("dragend", () => { drag = null; ui.thumbs.querySelectorAll(".dropb,.dropa").forEach(x => x.classList.remove("dropb", "dropa")); });
}
function toggleBoard(on = !ui.w.classList.contains("bigboard")) { ui.w.classList.toggle("bigboard", on); SEC.mark("board", on); [...ui.thumbs.children].forEach(e => delete e.dataset.key); drawBoard(); if (!on) drawView(); }

// ---- page edits
const targets = () => S.sel.size ? S.pages.filter(p => S.sel.has(p.id)).map(p => p.id) : S.cur ? [S.cur] : [];
function rotate(ids, d) { if (!ids.length) return; S.pages.forEach(p => { if (ids.includes(p.id)) p.rot = (p.rot + d + 360) % 360; }); step(`Turned ${ids.length > 1 ? ids.length + " pages" : "page"} ${d > 0 ? "right" : "left"}`); drawAll(); }
function duplicate(ids) { if (!ids.length) return; const out = []; S.pages.forEach(p => { out.push(p); if (ids.includes(p.id)) out.push({ ...structuredClone(p), id: uid() }); }); S.pages = out; step(`Copied ${ids.length > 1 ? ids.length + " pages" : "page"}`); drawAll(); }
function remove(ids) {
  if (!ids.length) return; if (ids.length === S.pages.length && !confirm("Remove every page? (Undo brings them back.)")) return;
  const k = S.pages.findIndex(p => p.id === ids[0]); S.pages = S.pages.filter(p => !ids.includes(p.id)); S.sel.clear();
  S.cur = S.pages[Math.min(k, S.pages.length - 1)]?.id || null; step(`Removed ${ids.length > 1 ? ids.length + " pages" : "page"}`); drawAll(); }
function blank() { const k = S.pages.findIndex(p => p.id === S.cur); const p = { id: uid(), src: blankSource(), i: 0, rot: 0, anns: [] }; S.pages.splice(k + 1, 0, p); S.cur = p.id; step("Added a blank page"); drawAll(); }

// ---- the big page view + drawing tools
let view = null;                                              // {p, T, scale, g}
async function drawView() {
  const has = !!S.pages.length; ui.empty.style.display = has ? "none" : ""; ui.stage.style.display = has ? "" : "none";
  if (!has) { view = null; return; }
  const p = S.pages.find(x => x.id === S.cur) || S.pages[0]; S.cur = p.id;
  const g = await pageGeo(p), T = (g.base + p.rot) % 360, swap = T % 180 !== 0;
  const fit = Math.min((ui.view.clientWidth - 48) / (swap ? g.H : g.W), (ui.view.clientHeight - 48) / (swap ? g.W : g.H));
  const css = Math.max(.1, fit * S.zoom), dpr = devicePixelRatio || 1, scale = css * dpr;
  const r = await renderPage(p, ui.pc, scale, { overlay: ui.oc }); if (!r) return;
  [ui.pc, ui.oc].forEach(c => { c.style.width = r.Wd / dpr + "px"; c.style.height = r.Hd / dpr + "px"; });
  view = { p, T: r.T, scale, g: r.g, dpr };
  $("#zl") && ($("#zl").textContent = Math.round(S.zoom * 100) + "%");
}
function redrawMarks() { if (!view) return; drawMarks(ui.oc.getContext("2d"), view.p, view.scale, view.T, ui.oc.width, ui.oc.height, true); }
function setZoom(z) { S.zoom = Math.min(6, Math.max(.25, z)); drawView(); }
function evPt(e) { const r = ui.oc.getBoundingClientRect(); return toPt((e.clientX - r.left) * view.dpr, (e.clientY - r.top) * view.dpr, view.T, view.scale, view.g); }
function hit(p, [x, y]) { for (let i = p.anns.length - 1; i >= 0; i--) { const b = bbox(p.anns[i]); if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) return i; } return -1; }
let placing = null;                                           // {asset, w, h} for a signature/stamp waiting for a click
function viewEvents() {
  let act = null, pan = null;
  ui.oc.addEventListener("pointerdown", e => {
    if (!view) return; const p = view.p, pt = evPt(e);
    if (e.button === 1 || (e.button === 0 && e.altKey)) { pan = { x: e.clientX, y: e.clientY, l: ui.view.scrollLeft, t: ui.view.scrollTop }; ui.oc.setPointerCapture(e.pointerId); return; }
    if (placing) { const a = { t: "img", asset: placing.asset, x: pt[0] - placing.w / 2, y: pt[1] - placing.h / 2, w: placing.w, h: placing.h, a: view.T };
      // keep it the right way up on screen: move its anchor so the middle lands on the click
      const r = -view.T * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); a.x = pt[0] - (placing.w / 2 * c - placing.h / 2 * s); a.y = pt[1] - (placing.w / 2 * s + placing.h / 2 * c);
      p.anns.push(a); selAnn = { page: p.id, i: p.anns.length - 1 }; step(placing.label); if (!e.shiftKey) { placing = null; setTool("select"); } redrawMarks(); drawBoard(); return; }
    const t = S.tool;
    if (t === "select") { const i = hit(p, pt); selAnn = i >= 0 ? { page: p.id, i } : null; redrawMarks();
      if (i >= 0) { act = { kind: "move", i, from: pt, orig: structuredClone(p.anns[i]) }; ui.oc.setPointerCapture(e.pointerId); }
      else pan = { x: e.clientX, y: e.clientY, l: ui.view.scrollLeft, t: ui.view.scrollTop }; return; }
    if (t === "pen" || t === "hl") { const a = t === "hl" ? { t: "ink", pts: [pt], w: 14, color: "#ffd400", alpha: .45, hl: true } : { t: "ink", pts: [pt], w: S.width, color: S.color }; p.anns.push(a); act = { kind: "ink", a }; }
    else if (t === "box" || t === "white" || t === "redact") { const a = t === "white" ? { t: "rect", x: pt[0], y: pt[1], w: 0, h: 0, fill: "#ffffff" } : t === "redact" ? { t: "rect", x: pt[0], y: pt[1], w: 0, h: 0, fill: "#000000", redact: true } : { t: "rect", x: pt[0], y: pt[1], w: 0, h: 0, color: S.color, lw: S.width }; p.anns.push(a); act = { kind: "rect", a, o: pt }; }
    else if (t === "text") { textBox(e, pt); return; }
    else if (t === "edit") { editText(e, p, pt); return; }
    ui.oc.setPointerCapture(e.pointerId);
  });
  ui.oc.addEventListener("pointermove", e => {
    if (pan) { ui.view.scrollLeft = pan.l - (e.clientX - pan.x); ui.view.scrollTop = pan.t - (e.clientY - pan.y); return; }
    if (!act || !view) { if (view && S.tool === "select") ui.oc.style.cursor = hit(view.p, evPt(e)) >= 0 ? "move" : "grab"; return; }
    const pt = evPt(e);
    if (act.kind === "ink") act.a.pts.push(pt);
    else if (act.kind === "rect") { act.a.x = Math.min(act.o[0], pt[0]); act.a.y = Math.min(act.o[1], pt[1]); act.a.w = Math.abs(pt[0] - act.o[0]); act.a.h = Math.abs(pt[1] - act.o[1]); }
    else if (act.kind === "move") { const dx = pt[0] - act.from[0], dy = pt[1] - act.from[1], a = view.p.anns[act.i], o = act.orig;
      if (a.pts) a.pts = o.pts.map(([x, y]) => [x + dx, y + dy]); else { a.x = o.x + dx; a.y = o.y + dy; } act.moved = true; }
    redrawMarks();
  });
  const up = () => {
    if (pan) { pan = null; return; } if (!act) return; const a = act;  act = null;
    if (a.kind === "rect" && (a.a.w < 2 || a.a.h < 2)) { view.p.anns.pop(); redrawMarks(); return; }
    if (a.kind === "move" && !a.moved) return;
    step({ ink: S.tool === "hl" ? "Highlight" : "Pen", rect: S.tool === "white" ? "White-out" : S.tool === "redact" ? "Redaction" : "Box", move: "Moved a mark" }[a.kind]); drawBoard();
  };
  ui.oc.addEventListener("pointerup", up); ui.oc.addEventListener("pointercancel", up);
  ui.oc.addEventListener("dblclick", e => { if (!view) return; const i = hit(view.p, evPt(e)); const a = view.p.anns[i]; if (a?.t === "text") { const n = prompt("Change the text:", a.text); if (n !== null && n !== a.text) { a.text = n; step("Changed text"); redrawMarks(); } } });
}
function textBox(e, pt) {
  $("#tbox")?.remove(); const r = ui.stage.getBoundingClientRect();
  const t = document.createElement("textarea"); t.id = "tbox"; t.style.left = e.clientX - r.left + "px"; t.style.top = e.clientY - r.top + "px"; t.style.fontSize = S.text * view.scale / view.dpr + "px"; t.style.color = S.color;
  t.placeholder = "Type, then click away"; ui.stage.appendChild(t); setTimeout(() => t.focus());
  const p = view.p, T = view.T;
  const done = () => { const v = t.value.replace(/\s+$/, ""); t.remove(); if (!v) return; p.anns.push({ t: "text", x: pt[0], y: pt[1], s: S.text, color: S.color, text: v, a: T }); step("Text"); redrawMarks(); drawBoard(); };
  t.addEventListener("blur", done, { once: true }); t.addEventListener("keydown", k => { if (k.key === "Escape") { t.value = ""; t.blur(); } if (k.key === "Enter" && (k.ctrlKey || k.metaKey)) t.blur(); });
}
function deleteMark() { if (!selAnn) return false; const p = S.pages.find(x => x.id === selAnn.page); if (!p) return false; p.anns.splice(selAnn.i, 1); selAnn = null; step("Removed a mark"); redrawMarks(); drawBoard(); return true; }
function setTool(t) { S.tool = t; placing = t === "sign" || t === "stamp" ? placing : null; ["select", "pen", "hl", "text", "box", "white", "redact", "edit"].forEach(x => SEC.mark(x, x === t)); if (ui.oc) ui.oc.style.cursor = t === "select" ? "grab" : t === "text" || t === "edit" ? "text" : "crosshair"; drawSide(); }

// ---- the side panel: tool options, then form fields when the PDF has them
const COLORS = ["#111111", "#1d4ed8", "#dc2626", "#16a34a", "#9333ea", "#ea580c"];
function drawSide() {
  if (!ui.side) return; const cur = S.pages.find(p => p.id === S.cur), src = cur && S.src.get(cur.src);
  let h = `<h4>${{ select: "SELECT & MOVE", pen: "PEN", hl: "HIGHLIGHTER", text: "TEXT", box: "BOX", white: "WHITE-OUT", redact: "REDACT (FOR GOOD)", edit: "EDIT THE PDF'S TEXT" }[S.tool] || "TOOLS"}</h4>`;
  if (["pen", "text", "box"].includes(S.tool)) h += `<div class="sw">${COLORS.map(c => `<button data-c="${c}" class="${c === S.color ? "on" : ""}" style="background:${c}"></button>`).join("")}<input type="color" id="cpick" value="${S.color}" style="width:28px;height:24px;padding:0;border:0;background:none"></div>`;
  if (S.tool === "pen" || S.tool === "box") h += `<div class="row" style="margin-top:8px">Thickness <input type="range" id="wsl" min="1" max="12" value="${S.width}"></div>`;
  if (S.tool === "text") h += `<div class="row" style="margin-top:8px">Size <input type="range" id="tsl" min="8" max="48" value="${S.text}"> <span id="tsv">${S.text}</span></div><p class="help dim">Click where the text goes. Double-click a text later to change it.</p>`;
  if (S.tool === "select") h += `<p class="help dim">Click a mark to pick it, drag to move it, <b>Delete</b> to remove it. Drag empty space to move around the page. Ctrl+wheel zooms.</p>`;
  if (S.tool === "white") h += `<p class="help dim">Drag over anything to cover it with white. <b>It hides, it doesn't erase</b>: to really remove private text, also choose a smaller size when saving (that turns pages into pictures, so nothing is left underneath).</p>`;
  if (S.tool === "hl") h += `<p class="help dim">Drag over text to highlight it.</p>`;
  if (S.tool === "redact") h += `<p class="help">Drag black boxes over anything private. <b>When you save, each page with a black box becomes a picture</b>, so the hidden words are truly gone: nobody can copy, search or uncover them. (Other pages keep their text.)</p>`;
  if (S.tool === "edit") { h += `<p class="help dim">Click a line of the PDF's own text to retype it. Fonts: <b style="color:#3fbf6f">✓ same</b> = the page's font family; <b style="color:#e8b64c">≈ close</b> = the nearest standard font stands in. The old words are covered, not cut out of the file: if they must be <i>gone</i> (a wrong price, a private detail), black them out with ⬛ Redact instead.</p>`;
    const eds = cur?.anns.filter(a => a.t === "edit") || []; if (eds.length) h += `<h4 style="margin-top:12px">TEXT YOU CHANGED ON THIS PAGE</h4>` + eds.map(a => `<div class="fld" style="font-size:12.5px"><div><s class="dim">${esc(a.orig)}</s></div><div>→ <b>${esc(a.text)}</b></div><div>${a.match === "same" ? `<span style="color:#3fbf6f">✓ same font family</span>` : `<span style="color:#e8b64c">≈ close: ${esc(a.std)} stands in for ${esc(a.fontName || "the original")}</span>`}</div></div>`).join(""); }
  if (src?.fieldList?.length) {
    const vals = S.fields[src.id] || {};
    h += `<h4 style="margin-top:16px">FILL IN THIS FORM</h4><p class="help dim" style="margin-top:-4px">${esc(src.name)}: ${src.fieldList.length} boxes. What you type shows on the page and is saved into the PDF.</p>`;
    h += src.fieldList.map((f, k) => { const v = f.name in vals ? vals[f.name] : f.value; const lab = esc(f.name.replace(/[._]/g, " "));
      if (f.type === "checkbox") return `<div class="fld"><label><input type="checkbox" data-f="${k}" ${v ? "checked" : ""}> ${lab}</label></div>`;
      if ((f.type === "combobox" || f.type === "listbox" || f.type === "radiobutton") && f.opts.length) return `<div class="fld"><label>${lab}</label><select data-f="${k}"><option value=""></option>${f.opts.map(o => `<option ${String(o) === String(v) ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></div>`;
      return `<div class="fld"><label>${lab}</label><input type="text" data-f="${k}" value="${esc(v)}"></div>`; }).join("");
  }
  if (cur) h += `<h4 style="margin-top:16px">THIS PAGE</h4><p class="help dim">Page ${S.pages.indexOf(cur) + 1} of ${S.pages.length}, from ${esc(src?.kind === "blank" ? "a blank page" : src?.name)}.${cur.anns.length ? ` ${cur.anns.length} mark${cur.anns.length > 1 ? "s" : ""}.` : ""}</p>`;
  ui.side.innerHTML = h;
  ui.side.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { S.color = b.dataset.c; drawSide(); });
  $("#cpick", ui.side)?.addEventListener("input", e => { S.color = e.target.value; });
  $("#wsl", ui.side)?.addEventListener("input", e => { S.width = +e.target.value; });
  $("#tsl", ui.side)?.addEventListener("input", e => { S.text = +e.target.value; $("#tsv", ui.side).textContent = S.text; });
  let ft = null;
  ui.side.querySelectorAll("[data-f]").forEach(el => el.addEventListener(el.type === "text" ? "input" : "change", () => {
    const f = src.fieldList[+el.dataset.f]; (S.fields[src.id] ||= {})[f.name] = el.type === "checkbox" ? el.checked : el.value;
    applyFieldsToViewers(); clearTimeout(ft); ft = setTimeout(() => { step("Filled in " + f.name.replace(/[._]/g, " ")); drawView(); }, el.type === "text" ? 600 : 0); }));
}

// ---- signature + stamps
function dialog(html) { let d = $("#secdlg"); if (!d) { d = document.createElement("div"); d.id = "secdlg"; d.className = "dlg"; document.body.appendChild(d); } d.innerHTML = `<div class="box">${html}</div>`; d.classList.add("on"); d.onclick = e => { if (e.target === d) d.classList.remove("on"); }; return d; }
const closeDlg = () => $("#secdlg")?.classList.remove("on");
function addAsset(canvas) { const id = uid(), url = canvas.toDataURL("image/png"), img = new Image(); img.src = url; assets.set(id, { url, img }); return id; }
function trim(c) { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return null; const o = document.createElement("canvas"); o.width = x1 - x0 + 12; o.height = y1 - y0 + 12; o.getContext("2d").drawImage(c, x0 - 6, y0 - 6, o.width, o.height, 0, 0, o.width, o.height); return o; }
function startPlacing(canvas, wPt, label) { const asset = addAsset(canvas); placing = { asset, w: wPt, h: wPt * canvas.height / canvas.width, label }; SEC.toast(`Click on the page to put it there. <span class="dim">(Shift-click to place more than one.)</span>`, 3500); if (ui.oc) ui.oc.style.cursor = "copy"; }
function signDialog() {
  if (!S.pages.length) return SEC.toast("Open a PDF first.");
  let saved = null; try { saved = localStorage.getItem("dpd.secretary.signature"); } catch {}
  const d = dialog(`<h3>✍ Your signature</h3>
    <div class="row"><button class="btn go" id="sg-draw-t">Draw it</button><button class="btn" id="sg-type-t">Type it</button>${saved ? `<button class="btn" id="sg-last">Use my saved one</button>` : ""}</div>
    <div id="sg-draw"><canvas id="sgc" width="560" height="180" style="background:#fff;border-radius:10px;touch-action:none;cursor:crosshair;max-width:100%"></canvas><div class="row"><button class="btn" id="sg-clear">Clear</button><span class="dim">Sign with the mouse, a pen or a finger.</span></div></div>
    <div id="sg-type" hidden><input type="text" id="sgn" placeholder="Your name" style="width:100%;font-size:18px"><div id="sgprev" style="background:#fff;color:#0b2a6b;border-radius:10px;margin-top:8px;padding:10px 16px;font:44px 'Segoe Script','Brush Script MT',cursive;min-height:74px"></div></div>
    <label class="row"><input type="checkbox" id="sgkeep" checked> Remember it on this computer</label>
    <div class="btns"><button class="btn" id="sg-x">Cancel</button><button class="btn go" id="sg-ok">Place it</button></div>`);
  const c = $("#sgc", d), ctx = c.getContext("2d"); let mode = "draw", down = false;
  ctx.lineWidth = 3.2; ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = "#0b2a6b";
  const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.onpointerdown = e => { down = true; c.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); };
  c.onpointermove = e => { if (down) { ctx.lineTo(...pos(e)); ctx.stroke(); } }; c.onpointerup = () => down = false;
  $("#sg-clear", d).onclick = () => ctx.clearRect(0, 0, c.width, c.height);
  const tab = m => { mode = m; $("#sg-draw", d).hidden = m !== "draw"; $("#sg-type", d).hidden = m !== "type"; $("#sg-draw-t", d).classList.toggle("go", m === "draw"); $("#sg-type-t", d).classList.toggle("go", m === "type"); if (m === "type") $("#sgn", d).focus(); };
  $("#sg-draw-t", d).onclick = () => tab("draw"); $("#sg-type-t", d).onclick = () => tab("type");
  $("#sgn", d).oninput = e => $("#sgprev", d).textContent = e.target.value;
  $("#sg-x", d).onclick = closeDlg;
  const use = cv => { if (!cv) return SEC.toast("Sign or type your name first."); try { if ($("#sgkeep", d).checked) localStorage.setItem("dpd.secretary.signature", cv.toDataURL()); } catch {} closeDlg(); setTool("sign"); startPlacing(cv, 150, "Signed"); };
  $("#sg-ok", d).onclick = () => {
    if (mode === "draw") return use(trim(c));
    const n = $("#sgn", d).value.trim(); if (!n) return SEC.toast("Type your name first.");
    const t = document.createElement("canvas"); t.width = 900; t.height = 220; const x = t.getContext("2d"); x.font = "120px 'Segoe Script','Brush Script MT',cursive"; x.fillStyle = "#0b2a6b"; x.textBaseline = "middle"; x.fillText(n, 20, 115); use(trim(t)); };
  $("#sg-last", d)?.addEventListener("click", async () => { const im = await loadImg(saved), cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height; cv.getContext("2d").drawImage(im, 0, 0); closeDlg(); setTool("sign"); startPlacing(cv, 150, "Signed"); });
}
const STAMPS = [["APPROVED", "#15803d"], ["REVIEWED", "#1d4ed8"], ["RECEIVED", "#1d4ed8"], ["PAID", "#15803d"], ["DRAFT", "#b45309"], ["REJECTED", "#b91c1c"], ["CONFIDENTIAL", "#b91c1c"], ["FOR YOUR SIGNATURE", "#7c3aed"]];
function stampCanvas(word, col, dated) {
  const date = new Date().toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  const t = document.createElement("canvas"), x = t.getContext("2d"); x.font = "800 64px 'Segoe UI',Arial"; const w1 = x.measureText(word).width; x.font = "600 28px 'Segoe UI',Arial"; const w2 = dated ? x.measureText(date).width : 0;
  t.width = Math.max(w1, w2) + 70; t.height = dated ? 150 : 110; x.strokeStyle = x.fillStyle = col; x.lineWidth = 7; x.globalAlpha = .88;
  x.beginPath(); x.roundRect(6, 6, t.width - 12, t.height - 12, 18); x.stroke(); x.textAlign = "center"; x.textBaseline = "middle";
  x.font = "800 64px 'Segoe UI',Arial"; x.fillText(word, t.width / 2, dated ? 60 : t.height / 2 + 2); if (dated) { x.font = "600 28px 'Segoe UI',Arial"; x.fillText(date, t.width / 2, 113); } return t;
}
function stampDialog() {
  if (!S.pages.length) return SEC.toast("Open a PDF first.");
  const d = dialog(`<h3>🔖 Stamp</h3><label class="row"><input type="checkbox" id="stdate" checked> Add today's date</label>
    <div id="stl" style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:8px 0"></div>
    <div class="row"><input type="text" id="stc" placeholder="Your own words" style="flex:1"><button class="btn" id="stcb">Make it</button></div>
    <div class="btns"><button class="btn" id="st-x">Cancel</button></div>`);
  const draw = () => { $("#stl", d).innerHTML = ""; STAMPS.forEach(([w, c]) => { const cv = stampCanvas(w, c, $("#stdate", d).checked); cv.style.cssText = "width:100%;background:#fff;border-radius:8px;cursor:pointer;padding:4px"; cv.onclick = () => { closeDlg(); setTool("stamp"); startPlacing(cv, 130, "Stamp " + w); }; $("#stl", d).appendChild(cv); }); };
  $("#stdate", d).onchange = draw; draw();
  $("#stcb", d).onclick = () => { const w = $("#stc", d).value.trim().toUpperCase(); if (!w) return; const cv = stampCanvas(w, "#1d4ed8", $("#stdate", d).checked); closeDlg(); setTool("stamp"); startPlacing(cv, 130, "Stamp " + w); };
  $("#st-x", d).onclick = closeDlg;
}

// ------------------------------------------------------------------ saving: build the PDF (keep text) or shrink it (pages become pictures)
async function marksPng(p, g) {                                // the page's marks as one see-through picture in its own frame
  const c = document.createElement("canvas"), k = 2.5; c.width = Math.round(g.W * k); c.height = Math.round(g.H * k);
  const x = c.getContext("2d"); x.scale(k, k); p.anns.filter(a => a.t !== "edit").forEach(a => drawAnn(x, a)); return new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/png"))).arrayBuffer());
}
const STD = { Helvetica: ["Helvetica", "HelveticaBold", "HelveticaOblique", "HelveticaBoldOblique"], Times: ["TimesRoman", "TimesRomanBold", "TimesRomanItalic", "TimesRomanBoldItalic"], Courier: ["Courier", "CourierBold", "CourierOblique", "CourierBoldOblique"] };
const stdName = a => STD[a.fam || "Helvetica"][(a.bold ? 1 : 0) + (a.italic ? 2 : 0)];
const winAnsi = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7E -ÿ]/g, "?");
const hexRgb = h => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(h || "#000000"); return L.rgb(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255); };
async function buildKeep(pages, { flatten = true } = {}) {
  const out = await L.PDFDocument.create(), libs = new Map(), fonts = {}, font = async n => fonts[n] ||= await out.embedFont(L.StandardFonts[n]);
  exporting = true; try {
  for (const p of pages) {
    const s = S.src.get(p.src), g = await pageGeo(p); let page;
    if (p.anns.some(a => a.redact)) {                            // redaction: the whole page becomes a picture with the boxes burned in, so nothing is left underneath
      const c = document.createElement("canvas"), r = await renderPage(p, c, 200 / 72), swap = r.T % 180 !== 0, Wp = swap ? g.H : g.W, Hp = swap ? g.W : g.H;
      const x = c.getContext("2d"); x.globalCompositeOperation = "destination-over"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      const im = await out.embedJpg(new Uint8Array(await (await new Promise(res => c.toBlob(res, "image/jpeg", .9))).arrayBuffer())); out.addPage([Wp, Hp]).drawImage(im, { x: 0, y: 0, width: Wp, height: Hp });
      c.width = c.height = 0; continue;
    }
    if (s.kind === "pdf") {
      if (!libs.has(s.id)) {
        const d = await L.PDFDocument.load(s.bytes, { ignoreEncryption: true, updateMetadata: false });
        const vals = S.fields[s.id];
        if (vals && Object.keys(vals).length) { const form = d.getForm();
          for (const [n, v] of Object.entries(vals)) { try { const f = form.getField(n);
            if (f instanceof L.PDFTextField) f.setText(String(v)); else if (f instanceof L.PDFCheckBox) v ? f.check() : f.uncheck();
            else if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList) { if (v) f.select(String(v)); } else if (f instanceof L.PDFRadioGroup) { if (v) f.select(String(v)); } } catch (e) { console.warn("field", n, e); } }
          if (flatten) { try { form.flatten(); } catch (e) { console.warn("flatten", e); } } }
        libs.set(s.id, d); }
      [page] = await out.copyPages(libs.get(s.id), [p.i]); out.addPage(page); page.setRotation(L.degrees((g.base + p.rot) % 360));
    } else {
      page = out.addPage([g.W, g.H]);
      if (s.kind === "img") { const jpg = await toJpeg(s.img, 0.9); const im = await out.embedJpg(jpg); page.drawImage(im, { x: 0, y: 0, width: g.W, height: g.H }); }
      page.setRotation(L.degrees(p.rot));
    }
    const box = page.getCropBox(), edits = p.anns.filter(a => a.t === "edit");
    for (const a of edits) {                                     // retyped words stay real text: white box over the old words, the new words in the matching standard font
      page.drawRectangle({ x: box.x + a.x - .6, y: box.y + g.H - a.y - a.h - .6, width: a.w + 1.2, height: a.h + 1.2, color: L.rgb(1, 1, 1) });
      page.drawText(winAnsi(a.text), { x: box.x + a.x, y: box.y + g.H - a.y - a.h * .8, size: a.s, font: await font(stdName(a)), color: hexRgb(a.color) }); }
    if (p.ocr?.length) { const f = await font("Helvetica");      // scanned pages: the words read by OCR, invisible but selectable and searchable
      for (const w of p.ocr) { const t = winAnsi(w.t), u = f.widthOfTextAtSize(t, 1) || 1, size = Math.max(1, Math.min(w.h * 1.15, w.w / u)); page.drawText(t, { x: box.x + w.x, y: box.y + g.H - w.y - w.h * .85, size, font: f, opacity: 0 }); } }
    if (p.anns.some(a => a.t !== "edit")) { const png = await out.embedPng(await marksPng(p, g)); page.drawImage(png, { x: box.x, y: box.y, width: box.width, height: box.height }); }
  }
  } finally { exporting = false; }
  out.setTitle(S.name || "Document"); out.setProducer("Secretary (DPD Studio)"); out.setCreator("Secretary");
  return out.save({ useObjectStreams: true });
}
async function toJpeg(img, q) { const c = document.createElement("canvas"); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0); return new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/jpeg", q))).arrayBuffer()); }
async function buildShrink(pages, dpi, q, prog) { exporting = true; try { return await shrinkInner(pages, dpi, q, prog); } finally { exporting = false; } }
async function shrinkInner(pages, dpi, q, prog) {
  const out = await L.PDFDocument.create(), c = document.createElement("canvas");
  for (let k = 0; k < pages.length; k++) {
    prog?.(k, pages.length); const p = pages[k], r = await renderPage(p, c, dpi / 72), g = r.g, swap = r.T % 180 !== 0;
    const x = c.getContext("2d"); x.globalCompositeOperation = "destination-over"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = "source-over";
    const jpg = new Uint8Array(await (await new Promise(res => c.toBlob(res, "image/jpeg", q))).arrayBuffer()), im = await out.embedJpg(jpg);
    const W = swap ? g.H : g.W, H = swap ? g.W : g.H; out.addPage([W, H]).drawImage(im, { x: 0, y: 0, width: W, height: H });
  }
  out.setTitle(S.name || "Document"); out.setProducer("Secretary (DPD Studio)"); return out.save({ useObjectStreams: true });
}
const LEVELS = [{ n: "Best quality", sub: "keeps text you can select and search", keep: true }, { n: "Smaller", sub: "pages become pictures, 150 dpi", dpi: 150, q: .78 }, { n: "Small", sub: "110 dpi: good for email", dpi: 110, q: .66 }, { n: "Tiny", sub: "80 dpi: still readable on a screen", dpi: 80, q: .55 }];
function saveDialog(only) {
  if (!S.pages.length) return SEC.toast("Open a PDF first.");
  const nSel = S.sel.size > 1 ? S.sel.size : 0, orig = [...new Set(S.pages.map(p => p.src))].reduce((t, id) => t + (S.src.get(id)?.bytes?.length || 0), 0);
  const d = dialog(`<h3>💾 Save PDF</h3>
    <div class="row">Name <input type="text" id="sv-n" value="${esc(S.name || "document")}" style="flex:1">.pdf</div>
    <div class="row"><label><input type="radio" name="sv-w" value="all" ${only ? "" : "checked"}> All ${S.pages.length} pages</label>${nSel ? `<label><input type="radio" name="sv-w" value="sel" ${only ? "checked" : ""}> Only the ${nSel} picked pages</label>` : ""}</div>
    <div style="margin:12px 0 4px"><b>Size</b> <span class="dim">(what you opened: ${SEC.size(orig)})</span></div>
    <input type="range" id="sv-l" min="0" max="3" step="1" value="0" style="width:100%"><div id="sv-ld" class="dim"></div>
    ${Object.keys(S.fields).length ? `<label class="row"><input type="checkbox" id="sv-flat" checked> Lock the filled-in form (so nobody can change your answers)</label>` : ""}
    <div id="sv-out" style="margin-top:12px;padding:10px 12px;border-radius:10px;background:#0002;min-height:42px" class="dim">Press <b>Check size</b> to see exactly how big it will be.</div>
    <div class="btns"><button class="btn" id="sv-split" title="Each page becomes its own PDF">Split into pages…</button><span class="sp" style="flex:1"></span><button class="btn" id="sv-x">Cancel</button><button class="btn" id="sv-chk">Check size</button><button class="btn go" id="sv-go">Save</button></div>`);
  let built = null;
  const lvl = () => LEVELS[+$("#sv-l", d).value];
  const show = () => { const l = lvl(); $("#sv-ld", d).innerHTML = `<b>${l.n}</b>: ${l.sub}${l.keep ? "" : ". <i>Text can't be selected afterwards, but anything hidden under white-out is truly gone.</i>"}`; built = null; };
  $("#sv-l", d).oninput = show; show();
  const pages = () => d.querySelector("[name=sv-w]:checked")?.value === "sel" ? S.pages.filter(p => S.sel.has(p.id)) : S.pages;
  const make = async () => {
    const l = lvl(), out = $("#sv-out", d); out.textContent = "Making it…";
    try { const bytes = l.keep ? await buildKeep(pages(), { flatten: $("#sv-flat", d)?.checked ?? true }) : await buildShrink(pages(), l.dpi, l.q, (k, n) => out.textContent = `Making page ${k + 1} of ${n}…`);
      built = bytes; const mb = bytes.length / 1048576;
      out.innerHTML = `<b style="font-size:16px">${SEC.size(bytes.length)}</b> &nbsp; ${mb <= 10 ? "✅ fits in any email" : mb <= 25 ? "✅ fits in Gmail (25 MB), may be too big for some (10 MB)" : "⚠ too big for email: try a smaller size, or send it as a link"}`;
      out.classList.remove("dim"); return bytes; }
    catch (e) { console.error(e); out.innerHTML = `⚠ Couldn't make it: ${esc(e.message || e)}`; return null; } };
  $("#sv-chk", d).onclick = make;
  $("#sv-go", d).onclick = async () => { const b = built || await make(); if (!b) return; const n = ($("#sv-n", d).value.trim() || "document").replace(/[\\/:*?"<>|]/g, "_"); S.name = n; SEC.save(new Blob([b], { type: "application/pdf" }), n + ".pdf"); SEC.toast(`Saved <b>${esc(n)}.pdf</b> (${SEC.size(b.length)}) to your Downloads.`, 4000); closeDlg(); };
  $("#sv-x", d).onclick = closeDlg;
  $("#sv-split", d).onclick = async () => {
    const ps = pages(), every = +prompt(`Split ${ps.length} pages into files of how many pages each?`, "1"); if (!(every >= 1)) return;
    const n = ($("#sv-n", d).value.trim() || "document"), out = $("#sv-out", d); let k = 0;
    for (let i = 0; i < ps.length; i += every) { out.textContent = `Saving part ${++k}…`; const b = await buildKeep(ps.slice(i, i + every)); SEC.save(new Blob([b], { type: "application/pdf" }), `${n} - ${every === 1 ? "page " + (i + 1) : "pages " + (i + 1) + "-" + Math.min(i + every, ps.length)}.pdf`); await new Promise(r => setTimeout(r, 350)); }
    out.innerHTML = `Saved ${k} files to your Downloads. <span class="dim">(If the browser asks, allow several downloads.)</span>`; };
}

// ------------------------------------------------------------------ v2 (24 Nov): the page's own words: find them, retype them, read them off scans
const textCache = new Map();
async function textItems(p) {                                    // every run of words on a page, in the page's own frame (points, y down)
  const s = S.src.get(p.src); let items = [];
  if (s.kind === "pdf") { const k = p.src + ":" + p.i;
    if (!textCache.has(k)) { const g = await pageGeo(p), vp = g.page.getViewport({ scale: 1, rotation: 0 }), tc = await g.page.getTextContent(); await g.page.getOperatorList().catch(() => {});   // loads the fonts, so their names can be read
      textCache.set(k, tc.items.filter(i => i.str.trim()).map(i => { const [x0, y0] = vp.convertToViewportPoint(i.transform[4], i.transform[5]), h = Math.hypot(i.transform[2], i.transform[3]) || i.height || 10;
        let font = ""; try { const f = g.page.commonObjs.get(i.fontName); font = [f?.name, f?.loadedName].find(x => x && !/^g_d\d/.test(x)) || ""; } catch {} return { str: i.str, x: x0, y: y0 - h, w: i.width, h, font, fam: tc.styles[i.fontName]?.fontFamily || "" }; })); }
    items = textCache.get(k); }
  if (!items.length && p.ocr?.length) items = p.ocr.map(w => ({ str: w.t, x: w.x, y: w.y, w: w.w, h: w.h, font: "", fam: "", ocr: true }));
  return items;
}
function fontMatch(name, fam) {                                  // the page's font → the closest of the 14 standard PDF fonts, and how close it is
  const n = (name || "").replace(/^[A-Z]{6}\+/, ""), all = n + " " + fam;
  const f = /times|serif(?!.*sans)|georgia|garamond|cambria|book|roman|minion/i.test(all) && !/sans/i.test(all) ? "Times" : /courier|mono|consol|menlo/i.test(all) ? "Courier" : "Helvetica";
  const same = f === "Helvetica" ? /helvetica|arial|liberation ?sans|nimbus ?sans/i.test(n) : f === "Times" ? /times|liberation ?serif|nimbus ?rom/i.test(n) : /courier/i.test(n);
  return { fam: f, bold: /bold|black|heavy|semibold|demi/i.test(n), italic: /italic|oblique/i.test(n), same, clean: n };
}
async function editText(e, p, pt) {
  const items = await textItems(p), it = items.find(i => pt[0] >= i.x - 2 && pt[0] <= i.x + i.w + 2 && pt[1] >= i.y - 2 && pt[1] <= i.y + i.h + 2);
  if (!it) return SEC.toast(p.ocr?.length || S.src.get(p.src).kind === "pdf" ? "No text right there: click on a line of words." : "This page is a picture: use 🔍 Make searchable first, then you can edit its words.", 4000);
  const old = p.anns.find(a => a.t === "edit" && Math.abs(a.x - it.x) < .5 && Math.abs(a.y - it.y) < .5);
  $("#tbox")?.remove(); const r = ui.stage.getBoundingClientRect(), t = document.createElement("textarea"); t.id = "tbox";
  t.style.left = e.clientX - r.left - 20 + "px"; t.style.top = e.clientY - r.top - 14 + "px"; t.style.fontSize = Math.max(12, it.h * view.scale / view.dpr) + "px"; t.style.minWidth = Math.max(160, it.w * view.scale / view.dpr + 30) + "px"; t.value = old?.text ?? it.str; ui.stage.appendChild(t); setTimeout(() => { t.focus(); t.select(); });
  const done = () => { const v = t.value.replace(/\n/g, " ").trim(); t.remove(); if (v === (old?.text ?? it.str)) return; const m = fontMatch(it.font, it.fam);
    if (old) { old.text = v; } else p.anns.push({ t: "edit", x: it.x, y: it.y, w: it.w, h: it.h, s: it.h * .92, text: v, orig: it.str, color: "#000000", fam: m.fam, bold: m.bold, italic: m.italic, match: m.same ? "same" : "close", fontName: m.clean, std: stdName(m) });
    step(`Changed "${it.str.slice(0, 20)}"`); redrawMarks(); drawSide(); drawBoard(); };
  t.addEventListener("blur", done, { once: true }); t.addEventListener("keydown", k => { if (k.key === "Escape") { t.value = old?.text ?? it.str; t.blur(); } if (k.key === "Enter") { k.preventDefault(); t.blur(); } k.stopPropagation(); });
}
let ocrWorker = null;
async function ocrAll() {
  if (!S.pages.length) return SEC.toast("Open a PDF first.");
  const todo = []; for (const p of S.pages) { if (p.ocr?.length) continue; const s = S.src.get(p.src); if (s.kind === "img" || (s.kind === "pdf" && !(await textItems(p)).length)) todo.push(p); }
  if (!todo.length) return SEC.toast("Every page already has text you can search and select.");
  try {
    if (!window.Tesseract) await new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "vendor/tesseract-7.0.0/tesseract.min.js"; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
    const base = new URL("vendor/tesseract-7.0.0/", location.href).href; let cur = 0;
    ocrWorker ||= await window.Tesseract.createWorker("eng", 1, { workerPath: base + "worker.min.js", corePath: base + "core", langPath: base + "lang", gzip: true, logger: m => m.status === "recognizing text" && SEC.toast(`Reading page ${cur} of ${todo.length}… ${Math.round(m.progress * 100)}%`, 60000) });
    let words = 0; const c = document.createElement("canvas"), k = 3;
    for (const p of todo) { cur++; const g = await pageGeo(p), flat = { ...p, rot: (360 - g.base) % 360, anns: [] };            // read it upright, in the page's own frame
      await renderPage(flat, c, k, { marks: false }); const { data } = await ocrWorker.recognize(c, {}, { blocks: true }); p.ocr = [];
      for (const b of data.blocks || []) for (const pa of b.paragraphs || []) for (const ln of pa.lines || []) for (const w of ln.words || []) { const t = w.text.trim(); if (!t || w.confidence < 30) continue; const bb = w.bbox; p.ocr.push({ t, x: bb.x0 / k, y: bb.y0 / k, w: (bb.x1 - bb.x0) / k, h: (bb.y1 - bb.y0) / k }); }
      words += p.ocr.length; }
    c.width = c.height = 0; step(`Made ${todo.length} page${todo.length > 1 ? "s" : ""} searchable`); drawAll();
    SEC.toast(`Done: ${words.toLocaleString()} words read on ${todo.length} page${todo.length > 1 ? "s" : ""}. They're saved into the PDF as invisible text, so it can be searched and copied.`, 5500);
  } catch (er) { console.error(er); SEC.toast("Couldn't read the pages: " + esc(er.message || er), 5000); }
}
async function find(q) {
  q = q ?? prompt("Find in this PDF:", S.findQ || ""); if (q == null) return; S.findQ = q; S.hits = {}; if (!q.trim()) { redrawMarks(); return; }
  const w = q.toLowerCase(); let n = 0, first = null;
  for (const p of S.pages) { const rs = []; for (const it of await textItems(p)) { const i = it.str.toLowerCase().indexOf(w); if (i < 0) continue;
      const cw = it.w / Math.max(1, it.str.length); rs.push({ x: it.x + cw * i, y: it.y, w: cw * q.length, h: it.h }); }
    if (rs.length) { S.hits[p.id] = rs; n += rs.length; first ||= p; } }
  if (!n) { SEC.toast(`"${esc(q)}" isn't in this PDF${S.pages.some(p => !p.ocr && S.src.get(p.src).kind === "img") ? " (pictures and scans: 🔍 Make searchable first)" : ""}.`, 4000); redrawMarks(); return; }
  S.cur = first.id; drawAll(); SEC.toast(`Found "${esc(q)}" ${n} time${n > 1 ? "s" : ""} on page${Object.keys(S.hits).length > 1 ? "s" : ""} ${S.pages.map((p, i) => S.hits[p.id] ? i + 1 : 0).filter(Boolean).join(", ")}. Esc clears.`, 5000);
}

// ------------------------------------------------------------------ commands, keys, toolbar
function drawAll() { drawBoard(); drawView(); drawSide(); }
SEC.commands(TAB, [
  { id: "open", label: "Open PDFs or photos", short: "Open", icon: "📂", keys: "Ctrl+O", top: true, words: "add merge combine join file", run: () => { openAt = null; ui.pf?.click(); } },
  { id: "save", label: "Save / shrink / split", short: "Save", icon: "💾", keys: "Ctrl+S", top: true, words: "export compress smaller size email split download", run: () => saveDialog() },
  { id: "board", label: "Page board (put pages in order)", short: "Board", icon: "▦", top: true, sepBefore: true, words: "organize reorder arrange merge pages grid", run: () => toggleBoard() },
  { id: "rotl", label: "Turn page left", short: "", icon: "⟲", top: true, words: "rotate", run: () => rotate(targets(), -90) },
  { id: "rotr", label: "Turn page right", short: "", icon: "⟳", top: true, words: "rotate", run: () => rotate(targets(), 90) },
  { id: "del", label: "Remove page", short: "", icon: "🗑", top: true, words: "delete page", run: () => remove(targets()) },
  { id: "dup", label: "Copy page", icon: "⧉", words: "duplicate", run: () => duplicate(targets()) },
  { id: "blank", label: "Add a blank page", icon: "▭", words: "insert empty new page", run: blank },
  { id: "select", label: "Select and move marks", short: "", icon: "🖐", top: true, sepBefore: true, keys: "V", run: () => setTool("select") },
  { id: "pen", label: "Pen", short: "", icon: "✏", top: true, keys: "P", words: "draw ink annotate", run: () => setTool("pen") },
  { id: "hl", label: "Highlighter", short: "", icon: "🖍", top: true, keys: "H", words: "highlight mark", run: () => setTool("hl") },
  { id: "text", label: "Add text", short: "", icon: "T", top: true, keys: "T", words: "type write note", run: () => setTool("text") },
  { id: "box", label: "Box", icon: "▢", keys: "B", words: "rectangle frame", run: () => setTool("box") },
  { id: "white", label: "White-out (cover something)", short: "", icon: "⬜", top: true, keys: "W", words: "hide cover redact erase", run: () => setTool("white") },
  { id: "redact", label: "Redact (black out for good)", short: "", icon: "⬛", top: true, keys: "R", words: "remove private hide censor", run: () => setTool("redact") },
  { id: "edit", label: "Edit the PDF's own text", short: "Edit text", icon: "✎", top: true, keys: "E", words: "change fix typo retype words", run: () => setTool("edit") },
  { id: "ocr", label: "Make scanned pages searchable (read the words)", short: "Searchable", icon: "🔍", top: true, words: "ocr scan text recognize copy", run: ocrAll },
  { id: "find", label: "Find in this PDF", icon: "🔎", keys: "Ctrl+F", words: "search look for", run: () => find() },
  { id: "sign", label: "Sign", short: "Sign", icon: "✍", top: true, sepBefore: true, words: "signature initial", run: signDialog },
  { id: "stamp", label: "Stamp", short: "Stamp", icon: "🔖", top: true, words: "approved paid reviewed date", run: stampDialog },
  { id: "split", label: "Split into separate PDFs", icon: "✂", words: "extract pages separate", run: () => { saveDialog(); setTimeout(() => $("#sv-split")?.click(), 50); } },
  { id: "savesel", label: "Save only the picked pages", icon: "📑", words: "extract selected", run: () => saveDialog(true) },
  { id: "zin", label: "Zoom in", icon: "＋", keys: "Ctrl+wheel", run: () => setZoom(S.zoom * 1.25) },
  { id: "zout", label: "Zoom out", icon: "－", run: () => setZoom(S.zoom / 1.25) },
  { id: "zfit", label: "Fit page to window", icon: "⤢", words: "zoom reset", run: () => setZoom(1) },
  { id: "close", label: "Close this document", icon: "✕", words: "new clear start over", run: () => { if (S.pages.length && !confirm("Close this document? Anything not saved is lost.")) return; S.pages = []; S.cur = null; S.sel.clear(); S.fields = {}; S.name = ""; step("Closed the document"); drawAll(); } },   // sources stay in memory so Undo can bring the pages back
]);
const tool = {
  mount, snapshot: snap, restore,
  toolbar(el) { el.innerHTML = `<span id="zoomv"><button class="cb" data-z="-">－</button><span id="zl" style="min-width:44px;text-align:center">${Math.round(S.zoom * 100)}%</span><button class="cb" data-z="+">＋</button><button class="cb" data-z="f" title="Fit">⤢</button></span>`;
    el.onclick = e => { const z = e.target.closest("[data-z]")?.dataset.z; if (z) setZoom(z === "+" ? S.zoom * 1.25 : z === "-" ? S.zoom / 1.25 : 1); };
    SEC.mark(S.tool, true); SEC.mark("board", ui.w?.classList.contains("bigboard")); },
  key(e) {
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "o") { e.preventDefault(); ui.pf?.click(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "s") { e.preventDefault(); saveDialog(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === "f") { e.preventDefault(); find(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === "Escape" && S.hits && Object.keys(S.hits).length) { S.hits = {}; redrawMarks(); return; }
    if (k === "Delete" || k === "Backspace") { if (!deleteMark() && S.sel.size) remove(targets()); e.preventDefault(); return; }
    if (k === "Escape") { placing = null; selAnn = null; setTool("select"); redrawMarks(); return; }
    if (k === "PageDown" || k === "ArrowRight" || k === "ArrowDown") { const i = S.pages.findIndex(p => p.id === S.cur); if (i < S.pages.length - 1) { S.cur = S.pages[i + 1].id; S.sel.clear(); selAnn = null; drawAll(); } e.preventDefault(); return; }
    if (k === "PageUp" || k === "ArrowLeft" || k === "ArrowUp") { const i = S.pages.findIndex(p => p.id === S.cur); if (i > 0) { S.cur = S.pages[i - 1].id; S.sel.clear(); selAnn = null; drawAll(); } e.preventDefault(); return; }
    const m = { v: "select", p: "pen", h: "hl", t: "text", b: "box", w: "white", r: "redact", e: "edit" }[k.toLowerCase()]; if (m) setTool(m);
  },
};
SEC.ready(TAB, tool);
window.SEC_PDF = { S, openFiles, buildKeep, buildShrink, textItems, ocrAll, find, fontMatch, setTool };      // for testing
