// The suite's font library: every app picks from the same fonts, with live previews, search and favourites.
// Three kinds, one list: Google Fonts already on this PC (the helper's offline library, real .ttf files), the rest of
// Google's catalogue (all 1,959 families, kit/google_fonts.json, loaded from Google's web service when picked) and the
// fonts installed on this computer (Chrome's Local Font Access, after the person says yes once).
// Also: the weights a family has, its variable axes, matching a Photoshop font name to the nearest family here, and
// the font file itself (for turning type into vector outlines).
(() => {
const API = window.PS_BRIDGE || "http://127.0.0.1:8797";
const KIT = (document.currentScript && document.currentScript.src ? new URL("kit/", document.currentScript.src).href : "/extensions/ComfyUI-LongTake/studio/kit/");
const SYSTEM_FONTS = ["Georgia", "Segoe UI", "Arial", "Arial Black", "Impact", "Times New Roman", "Courier New", "Segoe Script", "Comic Sans MS"];
let index = null, ready = null, catalog = [], catReady = null, locals = null; const live = new Set();
const store = (k, v) => { try { if (v !== undefined) localStorage.setItem(k, JSON.stringify(v)); return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };
function load() { return ready || (ready = fetch(API + "/fonts/index").then(r => r.json()).then(j => { index = j.fonts || []; return index; }).catch(() => { index = []; return index; })); }
function loadCatalog() { return catReady || (catReady = fetch(KIT + "google_fonts.json").then(r => r.json()).then(j => { catalog = j.fonts || []; return catalog; }).catch(() => (catalog = []))); }
const rec = f => index && index.find(x => x.family === f);
const cat = f => catalog.find(x => x.f === f);
const loc = f => locals && locals.get(f);
const url = (r, face) => `${API}/fonts/file/${encodeURIComponent(r.dir)}/${face.file}`;
function faces(r, base) { return r.faces.map(fc => `@font-face{font-family:'${r.family}';font-style:${fc.style};font-weight:${fc.weight};font-display:swap;src:url(${base ? base + "/" + encodeURIComponent(r.dir) + "/" + fc.file : url(r, fc)}) format('truetype')}`).join(""); }
// Google's web service: every weight and italic the family has, or the whole range of a variable font
function googleCss(family) {
  const c = cat(family), q = encodeURIComponent(family).replace(/%20/g, "+");
  if (!c) return `https://fonts.googleapis.com/css2?family=${q}:wght@400;700&display=swap`;
  const wa = (c.a || []).find(a => a[0] === "wght");
  if (wa) return `https://fonts.googleapis.com/css2?family=${q}:${c.i ? "ital," : ""}wght@${c.i ? `0,${wa[1]}..${wa[2]};1,${wa[1]}..${wa[2]}` : `${wa[1]}..${wa[2]}`}&display=swap`;
  const w = c.w.length ? c.w : [400];
  return `https://fonts.googleapis.com/css2?family=${q}:${c.i ? "ital," : ""}wght@${(c.i ? [...w.map(x => `0,${x}`), ...w.map(x => `1,${x}`)] : w.map(String)).join(";")}&display=swap`;
}
async function useLocal(family, doc) {   // an installed font: each of its faces, straight from the file
  for (const fd of loc(family) || []) {
    const st = /italic|oblique/i.test(fd.style) ? "italic" : "normal", wt = weightOf(fd.style);
    try { const ff = new FontFace(family, await (await fd.blob()).arrayBuffer(), { style: st, weight: String(wt) }); doc.fonts.add(await ff.load()); } catch {}
  }
}
function use(family, doc = document) {       // makes a font drawable right now
  if (!family || SYSTEM_FONTS.includes(family)) return Promise.resolve();
  const key = family;
  if (!live.has(key)) { live.add(key); const r = rec(family), c = cat(family), thin = r && c && (c.a || []).some(a => a[0] === "wght") && new Set(r.faces.map(f => f.weight)).size < 3;   // a variable font kept here as one weight: Google's own file has them all
    if (r && !thin) { const s = doc.createElement("style"); s.textContent = faces(r); doc.head.appendChild(s); }
    else if (loc(family) && !cat(family)) return useLocal(family, doc).then(() => doc.fonts.load(`32px '${family}'`)).catch(() => {});
    else { const l = doc.createElement("link"); l.rel = "stylesheet"; l.href = googleCss(family); doc.head.appendChild(l);
      return new Promise(ok => { l.onload = ok; l.onerror = ok; setTimeout(ok, 4000); }).then(() => doc.fonts.load(`32px '${family}'`)).catch(() => {}); } }
  return doc.fonts.load(`32px '${family}'`).catch(() => {});
}
// ---- what a family has
const WEIGHT_WORDS = [[/hairline|thin/i, 100], [/extra ?light|ultra ?light/i, 200], [/light/i, 300], [/semi ?bold|demi ?bold/i, 600], [/extra ?bold|ultra ?bold/i, 800], [/black|heavy/i, 900], [/medium/i, 500], [/bold/i, 700]];
function weightOf(s) { for (const [re, w] of WEIGHT_WORDS) if (re.test(s || "")) return w; return 400; }
function weights(family) {
  const c = cat(family), wa = c && (c.a || []).find(a => a[0] === "wght");
  if (wa) return [100, 200, 300, 400, 500, 600, 700, 800, 900].filter(w => w >= wa[1] && w <= wa[2]);   // a variable font: every weight in its range
  const r = rec(family); if (r) return [...new Set(r.faces.map(f => f.weight))].sort((a, b) => a - b);
  if (c) return c.w;
  const l = loc(family); if (l) return [...new Set(l.map(fd => weightOf(fd.style)))].sort((a, b) => a - b);
  return family === "Arial Black" || family === "Impact" ? [400] : [400, 700];
}
const hasItalic = family => { const r = rec(family); if (r) return r.faces.some(f => f.style === "italic"); const c = cat(family); if (c) return !!c.i; const l = loc(family); return l ? l.some(fd => /italic|oblique/i.test(fd.style)) : true; };
const axes = family => (cat(family) || {}).a || [];
const where = family => rec(family) ? "pc" : SYSTEM_FONTS.includes(family) || (loc(family) && !cat(family)) ? "installed" : cat(family) ? "google" : "";

// ---- a Photoshop (PostScript) font name, matched to a family here: "Montserrat-SemiBoldItalic" → Montserrat 600 italic
const LOOKALIKE = { "myriad pro": "Source Sans 3", "minion pro": "Crimson Pro", "helvetica": "Arial", "helvetica neue": "Inter", "arial mt": "Arial", "futura": "Jost", "futura pt": "Jost", "gotham": "Montserrat", "proxima nova": "Figtree", "avenir": "Nunito Sans", "avenir next": "Nunito Sans", "garamond": "EB Garamond", "adobe garamond pro": "EB Garamond", "bodoni": "Bodoni Moda", "trajan pro": "Cinzel", "baskerville": "Libre Baskerville", "century gothic": "Questrial", "didot": "Playfair Display", "brush script": "Dancing Script", "brush script mt": "Dancing Script", "courier new ps": "Courier New", "courier": "Courier Prime", "times": "Times New Roman", "times new roman ps": "Times New Roman", "franklin gothic": "Libre Franklin", "gill sans": "Lato", "din": "Barlow", "segoe": "Segoe UI", "calibri": "Carlito", "cambria": "Caladea", "optima": "Marcellus", "rockwell": "Arvo", "cooper black": "Cooper Black", "bebas": "Bebas Neue", "kozuka gothic pr6n": "Noto Sans JP", "kozuka mincho pr6n": "Noto Serif JP" };
const squash = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
async function match(psName) {
  await Promise.all([load(), loadCatalog()]);
  const raw = String(psName || "").replace(/(PSMT|MT|PS|Std|Pro)?$/i, m => m), [fam0, sty0 = ""] = raw.split("-");
  const style = sty0 || (/(Bold|Light|Black|Medium|Italic|Thin|Heavy|Semibold)/i.exec(fam0) || [""])[0];
  const familyWords = fam0.replace(/(PSMT|MT|PS)$/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").trim();
  const weight = weightOf(style.replace(/italic|oblique/i, "")), italic = /italic|oblique/i.test(style);
  const all = [...SYSTEM_FONTS, ...(index || []).map(x => x.family), ...catalog.map(x => x.f), ...(locals ? [...locals.keys()] : [])];
  const want = squash(familyWords), wantRaw = squash(fam0);
  let family = all.find(f => squash(f) === want || squash(f) === wantRaw), exact = !!family;
  if (!family) { const alike = LOOKALIKE[familyWords.toLowerCase()] || LOOKALIKE[familyWords.toLowerCase().replace(/ (pro|std|mt|ps)$/, "")]; if (alike) family = alike; }
  if (!family) family = all.find(f => want.startsWith(squash(f)) && squash(f).length > 3) || all.find(f => squash(f).startsWith(want) && want.length > 3);
  if (!family) family = /serif|roman|times|garamond|mincho|book/i.test(raw) && !/sans/i.test(raw) ? "Noto Serif" : /mono|courier|code/i.test(raw) ? "Courier Prime" : /script|hand|brush/i.test(raw) ? "Dancing Script" : "Inter";
  return { family, weight, italic, exact, asked: psName };
}
// ---- the font file itself (for vector outlines): the offline .ttf, the installed file, or Google's own repository
async function bytes(family, weight = 400, italic = false) {
  await load();
  const r = rec(family);
  if (r) { const best = r.faces.slice().sort((a, b) => ((a.style === "italic") !== italic) - ((b.style === "italic") !== italic) || Math.abs(a.weight - weight) - Math.abs(b.weight - weight))[0];
    return fetch(url(r, best)).then(x => x.ok ? x.arrayBuffer() : null).catch(() => null); }
  const l = loc(family);
  if (l) { const best = l.slice().sort((a, b) => (/italic/i.test(a.style) !== italic) - (/italic/i.test(b.style) !== italic) || Math.abs(weightOf(a.style) - weight) - Math.abs(weightOf(b.style) - weight))[0]; return best.blob().then(b => b.arrayBuffer()).catch(() => null); }
  if (cat(family)) {     // google/fonts on GitHub: ofl/ (nearly all), apache/ or ufl/, folder = the family squashed
    for (const lic of ["ofl", "apache", "ufl"]) {
      const list = await fetch(`https://api.github.com/repos/google/fonts/contents/${lic}/${squash(family)}`).then(x => x.ok ? x.json() : null).catch(() => null);
      if (!Array.isArray(list)) continue;
      const ttfs = list.filter(x => /\.ttf$/i.test(x.name)), pick = ttfs.find(x => /italic/i.test(x.name) === italic && (/\[/.test(x.name) || new RegExp(["Thin", "ExtraLight", "Light", "Regular", "Medium", "SemiBold", "Bold", "ExtraBold", "Black"][Math.round(weight / 100) - 1] + "(Italic)?\\.ttf$", "i").test(x.name))) || ttfs[0];
      if (pick) return fetch(pick.download_url).then(x => x.arrayBuffer()).catch(() => null);
    }
  }
  return null;
}
// ---- the fonts installed on this PC (Chrome asks once)
async function localFonts() {
  if (locals) return locals;
  if (!window.queryLocalFonts) throw new Error("This browser can't list the fonts on this PC (Chrome or Edge can).");
  const list = await window.queryLocalFonts(); locals = new Map();
  for (const fd of list) { if (!locals.has(fd.family)) locals.set(fd.family, []); locals.get(fd.family).push(fd); }
  return locals;
}

const css = document.createElement("style");
css.textContent = `#fp{position:fixed;z-index:95;width:380px;max-height:min(600px,86vh);display:none;flex-direction:column;background:var(--t-card,#1e1825);border:1px solid #e8b64c;border-radius:12px;box-shadow:0 14px 44px #000b;color:var(--t-ink,#f3edf7);font:13px "Segoe UI",sans-serif}#fp input{background:var(--t-panel,#120e17);color:var(--t-ink,#f3edf7);border:1px solid var(--t-line,#3a2f47);border-radius:7px;padding:6px 9px;font:13px "Segoe UI";width:100%}#fp .cats{display:flex;flex-wrap:wrap;gap:3px;padding:6px 8px 0}#fp .cats button{border:0;border-radius:7px;padding:3px 8px;font:600 11px "Segoe UI";background:var(--t-line,#2f2639);color:var(--t-ink,#f3edf7);cursor:pointer}#fp .cats button.on{background:#e8b64c;color:var(--t-panel,#201400)}#fp .list{flex:1;overflow:auto;padding:6px 6px 8px;min-height:120px}#fp .it{display:flex;align-items:center;gap:6px;padding:5px 7px;border-radius:7px;cursor:pointer}#fp .it:hover,#fp .it.on{background:#3a2e43}#fp .it .nm{flex:1;min-width:0;font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#fp .it small{color:var(--t-ink2,#a99db6);font:10.5px "Segoe UI";text-align:right;white-space:nowrap}#fp .it small i{font-style:normal;color:#7fd3a8}#fp .st{border:0;background:none;color:var(--t-ink2,#a99db6);cursor:pointer;font-size:14px}#fp .st.fav{color:#e8b64c}#fp .ft{padding:6px 9px;border-top:1px solid var(--t-line,#3a2f47);color:var(--t-ink2,#a99db6);font-size:11px;display:flex;gap:6px;align-items:center}#fp .ft button{border:0;border-radius:6px;padding:3px 8px;font:600 11px "Segoe UI";background:var(--t-line,#2f2639);color:var(--t-ink,#f3edf7);cursor:pointer;margin-left:auto}
.fpb{background:var(--t-panel,#120e17);color:var(--t-ink,#f3edf7);border:1px solid var(--t-line,#3a2f47);border-radius:6px;padding:3px 7px;font:12px "Segoe UI";cursor:pointer;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:90px;max-width:100%}`;
document.head.appendChild(css);
let box, cb, current, cat_ = "All", q = "", seen;
function build() {
  box = document.createElement("div"); box.id = "fp";
  box.innerHTML = `<div style="padding:8px 8px 0"><input id="fp-q" placeholder="Search 1,959 Google Fonts and your own…" spellcheck="false"></div><div class="cats" id="fp-c"></div><div class="list" id="fp-l"></div><div class="ft" id="fp-f"></div>`;
  document.body.appendChild(box);
  box.querySelector("#fp-q").oninput = e => { q = e.target.value.toLowerCase(); draw(); };
  box.querySelector("#fp-q").onkeydown = e => { e.stopPropagation(); if (e.key === "Escape") close(); };
  box.querySelector("#fp-c").onclick = e => { if (e.target.dataset.c) { cat_ = e.target.dataset.c; draw(); } };
  // ＋ ADD YOUR FONT (15 Nov): a .ttf/.otf/.woff/.woff2 goes into the library through the studio (it stays on this PC: font licences), then every app lists it under Yours
  box.querySelector("#fp-f").addEventListener("change", async e => { const f = e.target.files?.[0]; if (!f || !e.target.dataset.up) return; const msg = box.querySelector("#fp-upmsg"); if (msg) msg.textContent = "Adding…";
    for (const base of [location.protocol.startsWith("http") ? location.origin : null, "http://127.0.0.1:8188"].filter(Boolean)) { try { const r = await fetch(`${base}/dpd/fonts/upload?name=${encodeURIComponent(f.name)}`, {method: "POST", body: f}), j = await r.json(); if (!r.ok) throw new Error(j.error || r.status);
        ready = null; await load(); cat_ = "Yours"; draw(); const fam = j.family; if (msg) msg.textContent = `Added ${fam}${j.restricted ? " (licence: this PC only)" : ""}`; if (fam && cb) { store("dpd.fonts.recent", [fam, ...store("dpd.fonts.recent").filter(x => x !== fam)].slice(0, 12)); close(); use(fam).then(() => cb(fam)); } return; } catch (er) { if (msg) msg.textContent = `Couldn't add it: ${er.message}`; } } });
  box.querySelector("#fp-f").onclick = async e => { if (e.target.dataset.do !== "local") return; try { await localFonts(); cat_ = "On This PC"; draw(); } catch (er) { e.target.textContent = er.message; } };
  box.querySelector("#fp-l").onclick = e => { const it = e.target.closest(".it"); if (!it) return; const f = it.dataset.f;
    if (e.target.classList.contains("st")) { const favs = store("dpd.fonts.fav"); store("dpd.fonts.fav", favs.includes(f) ? favs.filter(x => x !== f) : [f, ...favs]); return draw(); }
    store("dpd.fonts.recent", [f, ...store("dpd.fonts.recent").filter(x => x !== f)].slice(0, 12)); close(); use(f).then(() => cb && cb(f)); };
  document.addEventListener("mousedown", e => { if (box.style.display === "flex" && !box.contains(e.target) && !e.target.closest(".fpb")) close(); }, true);
  seen = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { const n = x.target; seen.unobserve(n); use(n.dataset.ff).then(() => { n.style.fontFamily = `'${n.dataset.ff}',sans-serif`; }); } }), { root: box.querySelector("#fp-l"), rootMargin: "120px" });
}
function close() { box.style.display = "none"; }
function everything() {   // one list: on this PC first, then installed, then the rest of Google's catalogue (most popular first)
  const have = new Set(), out = [];
  const add = (family, category, src) => { if (have.has(family)) return; have.add(family); out.push({ family, category, src }); };
  (index || []).forEach(x => add(x.family, x.category, "pc"));
  SYSTEM_FONTS.forEach(f => add(f, "On This PC", "installed"));
  if (locals) [...locals.keys()].sort().forEach(f => add(f, "On This PC", "installed"));
  catalog.forEach(x => add(x.f, x.c, "google"));
  return out;
}
function draw() {
  const favs = store("dpd.fonts.fav"), recent = store("dpd.fonts.recent"), all = everything();
  const cats = ["All", "★ Favourites", "Recent", "Yours", "Serif", "Sans Serif", "Display", "Handwriting", "Monospace", "Variable", "On This PC"];
  box.querySelector("#fp-c").innerHTML = cats.map(c => `<button data-c="${c}" class="${c === cat_ ? "on" : ""}">${c}</button>`).join("");
  let L = all;
  if (cat_ === "★ Favourites") L = all.filter(f => favs.includes(f.family)); else if (cat_ === "Recent") L = recent.map(f => all.find(x => x.family === f) || { family: f, category: "" });
  else if (cat_ === "Variable") L = all.filter(f => axes(f.family).length); else if (cat_ === "Yours") L = all.filter(f => f.category === "Uploaded"); else if (cat_ !== "All") L = all.filter(f => f.category === cat_);
  if (q) L = L.filter(f => f.family.toLowerCase().includes(q));
  const list = box.querySelector("#fp-l"); seen.disconnect();
  const show = L.slice(0, 250), tag = f => { const a = axes(f.family), w = weights(f.family); return `${f.category === "Uploaded" ? "<i>yours · stays on this PC</i>" : f.src === "google" ? "Google" : f.src === "pc" ? "<i>on this PC</i>" : "installed"}${a.length ? ` · variable ${a.map(x => x[0]).join(" ")}` : w.length > 1 ? ` · ${w.length} weights` : ""}`; };
  list.innerHTML = show.map(f => `<div class="it ${f.family === current ? "on" : ""}" data-f="${f.family}" title="${f.family} · ${f.category || ""}"><span class="nm" data-ff="${f.family}">${f.family}</span><small>${tag(f)}</small><button class="st ${favs.includes(f.family) ? "fav" : ""}" title="Favourite">★</button></div>`).join("") || `<div style="padding:18px;text-align:center;color:var(--t-ink2,#a99db6)">No fonts match.</div>`;
  list.querySelectorAll(".nm").forEach(n => seen.observe(n));
  box.querySelector("#fp-f").innerHTML = `<label class="fpb" style="min-width:0;flex:none;cursor:pointer" title="Add a font file (.ttf, .otf, .woff, .woff2). It stays on this PC.">＋ Add your font<input type="file" data-up="1" accept=".ttf,.otf,.woff,.woff2" hidden></label><span id="fp-upmsg"></span><span>${(index || []).length} Google Fonts on this PC · ${catalog.length.toLocaleString()} in Google's catalogue${locals ? ` · ${locals.size} installed` : ""}${L.length > 250 ? ` · search for more` : ""}</span>${locals || !window.queryLocalFonts ? "" : `<button data-do="local" title="Chrome asks once, then your own fonts are in the list">＋ My installed fonts</button>`}`;
}
async function open(anchor, value, onPick) {
  await Promise.all([load(), loadCatalog()]); if (!box) build(); cb = onPick; current = value; cat_ = "All"; q = ""; box.querySelector("#fp-q").value = ""; box.style.display = "flex"; draw();
  const r = anchor.getBoundingClientRect(), h = box.offsetHeight, w = box.offsetWidth; box.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left)) + "px"; box.style.top = (r.bottom + h + 6 < innerHeight ? r.bottom + 4 : Math.max(6, r.top - h - 4)) + "px"; box.querySelector("#fp-q").focus();
}
// a button that works like a <select data-font>: value, change event, the current font's own look
function button(value, onPick, title) {
  const b = document.createElement("button"); b.type = "button"; b.className = "fpb"; b.title = title || "Choose a font"; const set = f => { b.value = f; b.textContent = f; b.dataset.v = f; use(f).then(() => { b.style.fontFamily = `'${f}',"Segoe UI",sans-serif`; }); };
  set(value || "Georgia"); b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); open(b, b.value, f => { set(f); onPick && onPick(f); }); }); b.setValue = set; return b;
}
window.DPDFonts = { load, loadCatalog, use, open, button, faces: f => { const r = rec(f); return r || null; }, rec, facesCss: faces, system: SYSTEM_FONTS, weights, hasItalic, axes, where, match, bytes, localFonts, weightOf };
load(); loadCatalog();
if (typeof LIVE !== "undefined") {            // the Loader's card: choose which set lives on this PC
  const prevNav = window.navExtra;
  window.navExtra = () => { if (prevNav) prevNav(); const board = typeof stage !== "undefined" && stage.firstElementChild; if (!board || current2() !== "loader-layout-v1" || board.querySelector("#font-card")) return;
    [...board.children].forEach(k => { if (k.offsetTop >= 3020 && k.id !== "shelf-card") k.style.top = `${k.offsetTop + 118}px`; }); board.style.height = `${board.offsetHeight + 118}px`;
    const c = document.createElement("div"); c.id = "font-card"; c.style.cssText = "position:absolute;left:52px;top:3022px;width:856px;height:106px;background:var(--t-card,#1c1b24);border:1px solid var(--t-line,#33323e);border-radius:10px;padding:10px 14px;color:var(--t-ink,#e8e6ef);font:12.5px 'Segoe UI',sans-serif;box-sizing:border-box";
    c.innerHTML = `<div style="font-weight:700;letter-spacing:.04em;margin-bottom:8px">FONTS · GOOGLE FONTS ON THIS PC, FOR THE WHOLE SUITE</div><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">${[["lite", "Lite · top 100"], ["popular", "Popular · top 500"], ["all", "Everything · all 1,900+"]].map(([k, t]) => `<button data-set="${k}" style="border:0;border-radius:8px;padding:7px 12px;font:700 12px 'Segoe UI';background:var(--t-blue,#4a7bff);color:#fff;cursor:pointer">⬇ ${t}</button>`).join("")}<span id="font-st" style="color:var(--t-ink2,#a29fb3);font-size:11.5px;margin-left:6px"></span></div><div style="color:var(--t-ink2,#a29fb3);font-size:11px;margin-top:6px">You can stop and resume any time. Downloads stop by themselves if the drive gets low.</div>`;
    board.appendChild(c);
    const st = c.querySelector("#font-st"); const show = async () => { const s = await fetch(API + "/fonts/status").then(r => r.json()).catch(() => null); if (!s) return void (st.textContent = "Helper not running."); st.textContent = s.state === "running" ? `Downloading ${s.set}: ${s.done} of ${s.total}…` : `${s.families ?? 0} fonts installed${s.note ? " · " + s.note : ""}`; if (s.state === "running" && document.contains(st)) setTimeout(show, 2000); };
    c.onclick = async e => { const k = e.target.dataset.set; if (!k) return; await fetch(API + "/fonts/get", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ set: k }) }).catch(() => {}); ready = null; setTimeout(show, 600); }; show(); };
}
function current2() { try { return current_(); } catch { return null; } }
function current_() { return window.eval("current"); }
})();
