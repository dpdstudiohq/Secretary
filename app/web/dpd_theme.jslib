// DPD Theme (17 Nov 2026, the user's list: "every page gets a Night/Day switch plus 3 style switches, with one unified design").
// One palette for the whole studio, in three styles (Glass, Forest, Forge) by Day or Night, kept in localStorage dpd.theme
// ({mode, style}). Every page's own colour variables (--bg, --panel/--tile/--card, --line/--edge, --ink/--text, --dim/--mute,
// --gold/--acc/--accent, --glass…) are set from it on <html>, so the pages share one look without being rewritten, and
// html.night follows the mode for pages that key on it. A change anywhere (a page, a framed tab, the ComfyUI bar) reaches
// every open page at once (the storage event). A small switch sits in the bottom-left corner of each page; inside the
// ComfyUI sheets the studio bar has it instead. ComfyUI's own page gets only the --t-* tokens (window.dpdTheme.apply(true)).
(() => {
if (window.dpdTheme) return;
const KEY = "dpd.theme";
const PAL = {
  glass: {
    night: { bg: "#0b0a0f", bg2: "#121118", panel: "#1c1b24", card: "#22202a", field: "#14131a", line: "#3a3644", line2: "#2c2b37", ink: "#ededf2", ink2: "#cfcad8", dim: "#9a97a8", acc: "#e8b64c", accInk: "#1a1408", blue: "#4a7bff", acc2: "#9b6bff", glass: "rgba(40,34,56,.55)", glass2: "rgba(44,38,62,.92)", shadow: "0 10px 34px rgba(0,0,0,.5)" },
    day:   { bg: "#eef0f5", bg2: "#e4e7ee", panel: "#ffffff", card: "#f6f7fa", field: "#ffffff", line: "#d3d7e0", line2: "#e1e4ea", ink: "#22252d", ink2: "#3b3f4a", dim: "#6d7383", acc: "#b88214", accInk: "#ffffff", blue: "#3b6ef0", acc2: "#6a4cf0", glass: "rgba(255,255,255,.6)", glass2: "rgba(255,255,255,.9)", shadow: "0 10px 34px rgba(60,70,90,.16)" } },
  forest: {
    night: { bg: "#08100a", bg2: "#0e1910", panel: "#15251a", card: "#1c3021", field: "#0e1811", line: "#2d4a2b", line2: "#233a24", ink: "#eef3e8", ink2: "#d2dcc9", dim: "#97aa92", acc: "#c9c08a", accInk: "#1a1c0c", blue: "#79b88a", acc2: "#7fc99a", glass: "rgba(30,52,32,.55)", glass2: "rgba(26,46,29,.92)", shadow: "0 10px 34px rgba(0,0,0,.5)" },
    day:   { bg: "#eef3ea", bg2: "#e2eadc", panel: "#fbfdf8", card: "#f3f7ef", field: "#ffffff", line: "#c8d6c2", line2: "#dbe5d5", ink: "#1c2a1b", ink2: "#2f3f2d", dim: "#5d6f59", acc: "#5f7f3a", accInk: "#ffffff", blue: "#3f7a4f", acc2: "#2d4a2b", glass: "rgba(255,255,255,.62)", glass2: "rgba(250,253,247,.92)", shadow: "0 10px 34px rgba(40,60,40,.14)" } },
  forge: {
    night: { bg: "#0e1013", bg2: "#14171c", panel: "#181c22", card: "#1d222a", field: "#12151a", line: "#303744", line2: "#262c35", ink: "#e6ebf2", ink2: "#c5ceda", dim: "#8a94a3", acc: "#39d0d8", accInk: "#031416", blue: "#39d0d8", acc2: "#ff3fa4", glass: "rgba(24,28,34,.6)", glass2: "rgba(29,34,42,.94)", shadow: "0 10px 34px rgba(0,0,0,.55)" },
    day:   { bg: "#eef1f4", bg2: "#e3e8ed", panel: "#ffffff", card: "#f5f7f9", field: "#ffffff", line: "#cfd6de", line2: "#e0e5ea", ink: "#1b222b", ink2: "#36404c", dim: "#667180", acc: "#13959e", accInk: "#ffffff", blue: "#13959e", acc2: "#e0307f", glass: "rgba(255,255,255,.62)", glass2: "rgba(255,255,255,.92)", shadow: "0 10px 34px rgba(40,50,60,.15)" } },
};
const NAMES = { glass: "Glass", forest: "Forest", forge: "Forge" };
const get = () => { let t = {}; try { t = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {} return { mode: t.mode === "day" ? "day" : "night", style: PAL[t.style] ? t.style : "glass" }; };
// every page's own names for the same few colours
const MAP = { bg: ["--bg", "--page", "--desk"], bg2: ["--bg2", "--win"], panel: ["--panel", "--tile", "--card"], card: ["--panel2", "--tile2", "--card2"], line: ["--line", "--edge", "--border"], line2: ["--line2"],
  ink: ["--ink", "--text"], dim: ["--dim", "--mute", "--muted"], acc: ["--gold", "--acc", "--accent"], acc2: ["--acc2", "--accent2"], glass: ["--glass"], glass2: ["--glass2"], shadow: ["--shadow"] };
let comfy = false;
function apply(isComfy) {
  if (isComfy) comfy = true;
  const t = get(), p = PAL[t.style][t.mode], h = document.documentElement;
  for (const [k, v] of Object.entries(p)) h.style.setProperty(`--t-${k}`, v);
  h.dataset.dpdMode = t.mode; h.dataset.dpdStyle = t.style;
  if (!comfy) {
    for (const [k, names] of Object.entries(MAP)) for (const n of names) h.style.setProperty(n, p[k]);
    h.classList.toggle("night", t.mode === "night"); h.style.colorScheme = t.mode === "night" ? "dark" : "light";
  }
  document.querySelectorAll(".dpd-theme").forEach(paint);
  try { window.dispatchEvent(new CustomEvent("dpd-theme", { detail: t })); } catch {}
}
function set(ch) { const t = { ...get(), ...ch }; try { localStorage.setItem(KEY, JSON.stringify(t)); } catch {} apply(); }
// the switch: ☀ Day · ☾ Night, then the three styles as swatches
const css = document.createElement("style");
css.textContent = `.dpd-theme{display:inline-flex;align-items:center;gap:4px;padding:4px;border-radius:999px;background:var(--t-panel);border:1px solid var(--t-line);box-shadow:var(--t-shadow);font:600 12px Karla,"Segoe UI",sans-serif;color:var(--t-ink);user-select:none}
.dpd-theme button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;color:var(--t-dim);white-space:nowrap}
.dpd-theme button:hover{color:var(--t-ink)}.dpd-theme button.on{background:var(--t-acc);color:var(--t-accInk)}
.dpd-theme i{width:12px;height:12px;border-radius:50%;display:inline-block;box-shadow:inset 0 0 0 1px #0004}.dpd-theme .sep{width:1px;height:16px;background:var(--t-line);margin:0 2px}
.dpd-theme.compact button{padding:0 7px}.dpd-theme.float{position:fixed;left:50%;transform:translateX(-50%);bottom:12px;z-index:99990;opacity:.55;transition:opacity .2s}.dpd-theme.float:hover{opacity:1}
.dpd-theme.float.folded button:not(.fold){display:none}.dpd-theme.float.folded .sep{display:none}
/* Day: the space around a video (the letterbox bars and its frame) is light too (17 Nov, the user's idea: "it would stop people in their tracks") */
html[data-dpd-mode="day"] video{background-color:var(--t-card)!important}
html[data-dpd-mode="day"] :is(div,figure,section):has(> video){background-color:var(--t-card)!important}
/* Day: words over a picture or a stage (Draft's CAM 1, time, hints) get a soft white glow behind them: a 40 % white patch,
   blurred so far that only the words show, lifted off the scene (17 Nov, the user) */
html[data-dpd-mode="day"] :is([data-name="viewport-main"],[data-name^="viewport-"],[data-name="stage-viewport"]) .pp-text .pp-line{position:relative;isolation:isolate}
html[data-dpd-mode="day"] :is([data-name="viewport-main"],[data-name^="viewport-"],[data-name="stage-viewport"]) .pp-text .pp-line::before{content:"";position:absolute;inset:-5px -12px;background:rgba(255,255,255,.4);filter:blur(9px);border-radius:12px;z-index:-1;pointer-events:none}
/* Day: the opening animation's role words (DIRECTOR, PRODUCER, DESIGNER) are bright colours made for a dark box; on the light
   box they deepen so they read (web bar and ComfyUI bar) */
html[data-dpd-mode="day"] :is(#dpd-intro .word, #dpd-intro .stack span, #dsb .intro .w, #dsb .intro .stack span){filter:brightness(.62) saturate(1.35)}
/* ticked boxes draw a white tick on the accent */
input[type="checkbox"]{accent-color:var(--t-blue,#13959e)}
/* Day: the Draft stage's solid preview (a dark Blender render) shown light: brightness flipped, hues turned back, so the stand-ins keep their colours */
html[data-dpd-mode="day"] video.live-media:is([data-view="solid"],[data-view="wire"],[data-view="preview"]){filter:invert(1) hue-rotate(180deg) saturate(2.2) contrast(1.12) brightness(1.02)}`;
document.head.appendChild(css);
function paint(el) {
  const t = get();
  if (el.classList.contains("compact")) { el.innerHTML = `<button data-m="day" class="${t.mode === "day" ? "on" : ""}" title="Day">☀</button><button data-m="night" class="${t.mode === "night" ? "on" : ""}" title="Night">☾</button><span class="sep"></span>` + Object.keys(PAL).map(k => `<button data-s="${k}" class="${t.style === k ? "on" : ""}" title="${NAMES[k]} style"><i style="background:linear-gradient(135deg,${PAL[k].night.panel} 50%,${PAL[k].night.acc} 50%)"></i></button>`).join(""); return; }
  el.innerHTML = `${el.classList.contains("float") ? `<button class="fold" title="Hide or show the look switch">◐</button>` : ""}<button data-m="day" class="${t.mode === "day" ? "on" : ""}" title="Day">☀ Day</button><button data-m="night" class="${t.mode === "night" ? "on" : ""}" title="Night">☾ Night</button><span class="sep"></span>`
    + Object.keys(PAL).map(k => `<button data-s="${k}" class="${t.style === k ? "on" : ""}" title="${NAMES[k]} style"><i style="background:linear-gradient(135deg,${PAL[k].night.panel} 50%,${PAL[k].night.acc} 50%)"></i>${NAMES[k]}</button>`).join("");
}
function mount(where, opts = {}) {
  const el = document.createElement("span"); el.className = "dpd-theme" + (opts.float ? " float" : "") + (opts.compact ? " compact" : "");
  el.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; e.stopPropagation();
    if (b.classList.contains("fold")) { el.classList.toggle("folded"); try { localStorage.setItem("dpd.theme.folded", el.classList.contains("folded") ? "1" : "0"); } catch {} return; }
    if (b.dataset.m) set({ mode: b.dataset.m }); if (b.dataset.s) set({ style: b.dataset.s }); });
  paint(el); (where || document.body).appendChild(el);
  if (opts.float) try { if (localStorage.getItem("dpd.theme.folded") === "1") el.classList.add("folded"); } catch {}
  return el;
}
addEventListener("storage", e => { if (e.key === KEY) apply(); });
window.dpdTheme = { get, set, apply, mount, PAL };
// contrast guard (17 Nov, the user: "this button's text is too dark for the day mode"): a button whose words are hard to
// read on its own colour (a gradient, an accent fill) gets white or dark words, whichever reads; checked again after every
// theme change and when new buttons appear. Only buttons and button-like links; never the user's content.
const rgbOf = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v[3] ?? 1 }; };
const lumOf = ({ r, g, b }) => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lumOf(a), lumOf(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
function guard(root) {
  const scope = comfy ? [...document.querySelectorAll(".dpd-drop, #dsb")] : [root || document];
  for (const sc of scope) for (const el of sc.querySelectorAll('button, a, [role="button"], .btn, .go')) {
    if (el.dataset.dpdfix) { el.style.removeProperty("color"); delete el.dataset.dpdfix; }
    if (!el.offsetWidth) continue;
    const cs = getComputedStyle(el); let bg = rgbOf(cs.backgroundColor);
    if (cs.backgroundImage && cs.backgroundImage !== "none") { const m = cs.backgroundImage.match(/rgba?\([^)]+\)/g); if (m) { const cols = m.map(rgbOf).filter(Boolean); bg = cols.reduce((A, c) => ({ r: A.r + c.r / cols.length, g: A.g + c.g / cols.length, b: A.b + c.b / cols.length, a: 1 }), { r: 0, g: 0, b: 0, a: 1 }); } }
    if (!bg || bg.a < .6) continue;
    const fg = rgbOf(cs.color); if (!fg) continue;
    const want = pick(fg, bg); if (!want) continue;
    el.style.setProperty("color", want, "important"); el.dataset.dpdfix = "1";
  }
}
// board words (the studio's design boards: Draft's tool row, section titles…): white words that ended up on a light panel,
// or dark words on a dark one, take whichever reads, against the first real colour behind them
const behind = el => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); let c = rgbOf(cs.backgroundColor);
  if (cs.backgroundImage && cs.backgroundImage !== "none") { const m = cs.backgroundImage.match(/rgba?\([^)]+\)/g); if (m) c = rgbOf(m[0]); }
  if (c && c.a > .55) return c; } return rgbOf(getComputedStyle(document.body).backgroundColor); };
// what is really under a word: on the boards the coloured shape (a teal circle, a pill, a bar) is a sibling drawn
// beneath the text, not its parent, so look at the stack of elements at the word's centre
const bgOfEl = e => { const cs = getComputedStyle(e); let c = rgbOf(cs.backgroundColor);
  if (cs.backgroundImage && cs.backgroundImage !== "none") { const m = cs.backgroundImage.match(/rgba?\([^)]+\)/g); if (m) { const cols = m.map(rgbOf).filter(Boolean); c = cols.reduce((A, x) => ({ r: A.r + x.r / cols.length, g: A.g + x.g / cols.length, b: A.b + x.b / cols.length, a: 1 }), { r: 0, g: 0, b: 0, a: 1 }); } }
  return c && c.a > .55 ? c : null; };
const under = el => { const r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) return null;
  const own = bgOfEl(el); if (own) return own;
  for (const e of document.elementsFromPoint(Math.min(innerWidth - 1, r.left + Math.min(r.width / 2, 40)), r.top + r.height / 2)) { if (e === el || el.contains(e)) continue; if (/^(CANVAS|VIDEO|IMG|IFRAME)$/.test(e.tagName)) return null; const c = bgOfEl(e); if (c) return c; }   // over a 3D view, a video or a picture: its colours can't be read, so the page's own colour stands (18 Nov)
  return behind(el.parentElement || el); };
const WHITE = { r: 255, g: 255, b: 255 }, DARK = { r: 27, g: 34, b: 43 };
const pick = (fg, bg) => { const sat = (Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b)) / 255;
  if (sat > .3 && ratio(WHITE, bg) >= 2.4) return lumOf(fg) > .6 ? null : "#fff";   // on a strong colour (the studio's teal, a gradient): white
  if (ratio(fg, bg) >= 2.6) return null;
  return ratio(WHITE, bg) >= ratio(DARK, bg) ? "#fff" : "#1b222b"; };
// every word on the page (17 Nov audit): on a strong colour, white; otherwise the word keeps its own hue and is deepened
// (on a light ground) or lifted (on a dark one) just until it reads: cyan stays cyan, only darker on white
const mix = (c, t, k) => ({ r: c.r + (t.r - c.r) * k, g: c.g + (t.g - c.g) * k, b: c.b + (t.b - c.b) * k });
const css3 = c => `rgb(${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)})`;
function fixFor(fg, bg, big) {
  const need = big ? 2.4 : 3.2, sat = (Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b)) / 255;
  if (sat > .3 && ratio(WHITE, bg) >= 2.4) return lumOf(fg) > .6 ? null : "#fff";
  if (ratio(fg, bg) >= need) return null;
  const toward = lumOf(bg) > .35 ? { r: 0, g: 0, b: 0 } : WHITE;
  for (let k = .15; k <= 1.001; k += .15) { const c = mix(fg, toward, k); if (ratio(c, bg) >= need + .3) return css3(c); }
  return ratio(WHITE, bg) >= ratio(DARK, bg) ? "#fff" : "#1b222b";
}
const SKIPSEL = "svg, canvas, video, iframe, .dpd-theme, input, textarea, select, option, [contenteditable=\"true\"], .herovid, script, style, [data-swatch]";   // [data-swatch]: a colour sample (24 Nov): never repainted
// only words on screen can be measured (what's under them is found by looking at that spot). A word off screen keeps the
// colour it was last given (17 Nov: it used to lose it and flash black on teal as it scrolled back in); a full pass marks
// the off-screen ones to be measured again as they come into view (onlyNew: the scroll pass, just those)
function guardText(root, onlyNew) {
  for (const el of (root || document.body || document).querySelectorAll("*")) {
    if (onlyNew && el.dataset.dpdseen) continue;
    if (!el.offsetWidth || el.closest(SKIPSEL)) continue;
    let own = false; for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim().length > 1) { own = true; break; } if (!own) continue;
    const r = el.getBoundingClientRect(), off = r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth;
    // off screen, only a button (or a word with its own colour behind it) can be judged: its colour goes wherever it goes
    let offBg = null; if (off) { if (onlyNew) continue; delete el.dataset.dpdseen; offBg = bgOfEl(el) || (el.closest("button, a, .btn") ? behind(el) : null); if (!offBg) continue; }
    else el.dataset.dpdseen = "1";
    if (el.dataset.dpdfix) { el.style.removeProperty("color"); delete el.dataset.dpdfix; }
    const cs = getComputedStyle(el); if (cs.visibility === "hidden" || +cs.opacity < .3) continue;
    const fg = rgbOf(cs.color); if (!fg || fg.a < .3) continue;
    const bg = offBg || under(el); if (!bg) continue;
    // a bright fill that even white can't read on (19 Nov night sweep: Night's cyan-teal, gold): deepen that one button's fill,
    // keep the words white. Darkening the words instead is what used to give black on teal.
    const bsat = (Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b)) / 255;
    if (bsat > .3 && ratio(WHITE, bg) < 2.4 && lumOf(bg) > .2) {
      let host = null; for (let e = el, i = 0; e && i < 4; e = e.parentElement, i++) { const c = bgOfEl(e); if (c && Math.abs(c.r - bg.r) + Math.abs(c.g - bg.g) + Math.abs(c.b - bg.b) < 12) { host = e; break; } }
      if (host && host.offsetWidth * host.offsetHeight < 90000 && !host.closest(SKIPSEL)) {
        let d = bg; for (let k = .1; k <= .75; k += .05) { d = mix(bg, { r: 0, g: 0, b: 0 }, k); if (ratio(WHITE, d) >= 3.6) break; }
        host.style.setProperty("background-color", css3(d), "important"); host.style.setProperty("background-image", "none", "important"); host.dataset.dpdbg = "1";
        el.style.setProperty("color", "#fff", "important"); el.dataset.dpdfix = "1"; continue; } }
    const want = fixFor(fg, bg, parseFloat(cs.fontSize) >= 20); if (!want) continue;
    el.style.setProperty("color", want, "important"); el.dataset.dpdfix = "1";
  }
}
let gS = 0; addEventListener("scroll", () => { if (gS) return; gS = setTimeout(() => { gS = 0; try { if (!comfy) guardText(null, true); } catch {} }, 60); }, true);
// a steady beat, not a wait-for-quiet (17 Nov: on pages that never stop changing, a clock or a log, the wait never ended
// and the words were never checked)
let gT = 0; const guardSoon = () => { if (gT) return; gT = setTimeout(() => { gT = 0; try { guard(); if (!comfy) guardText(); } catch {} }, 300); };
addEventListener("dpd-theme", () => { for (const e of document.querySelectorAll("[data-dpdbg]")) { e.style.removeProperty("background-color"); e.style.removeProperty("background-image"); delete e.dataset.dpdbg; } guardSoon(); });   // a new look: deepened fills are measured afresh
// a button that turns teal when it's chosen is recoloured in place, with nothing added to the page (17 Nov, the user: "I don't
// want to see one more teal button with black text"): so the words are checked again after every click, key and pick, and
// whenever something's class changes (throttled, so a playing timeline can't keep it busy)
let gQ = 0; const guardQuick = () => { clearTimeout(gQ); gQ = setTimeout(() => { try { guard(); if (!comfy) guardText(); } catch {} }, 90); setTimeout(guardSoon, 700); };
for (const ev of ["click", "change", "keyup"]) addEventListener(ev, guardQuick, true);
let gC = 0; const guardClass = () => { if (gC) return; gC = setTimeout(() => { gC = 0; try { guard(); if (!comfy) guardText(); } catch {} }, 1200); };
const startGuard = () => { guardSoon(); try { new MutationObserver(m => { if (m.some(x => x.addedNodes.length)) guardSoon(); else if (m.some(x => x.type === "attributes")) guardClass(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] }); } catch {} };
if (document.body) startGuard(); else addEventListener("DOMContentLoaded", startGuard);
window.dpdTheme.guard = guard; window.dpdTheme.guardText = r => { try { guardText(r); } catch {} };
// the user's own cast lives in private settings (17 Nov release sweep): on his PC and home network the backend hands them
// over (GET /dpd/private/cast, local only); each key is filled only when it's empty here. Anywhere else: a quiet 404.
(async () => { try {
  const K = { names: "dpd.private.names", cast: "dpd.private.cast", castnames: "dpd.private.castnames", haircol: "dpd.private.haircol", height: "dpd.private.height" };
  const empty = Object.entries(K).filter(([, k]) => { const v = localStorage.getItem(k); return !v || v === "{}" || v === "[]" || v === "null"; });
  if (!empty.length || sessionStorage.getItem("dpd.private.asked")) return; sessionStorage.setItem("dpd.private.asked", "1");
  const r = await fetch("/dpd/private/cast", { cache: "no-store" }); if (!r.ok) return;
  const j = await r.json();
  for (const [f, k] of empty) { const v = j[f]; if (v && (Array.isArray(v) ? v.length : Object.keys(v).length)) localStorage.setItem(k, JSON.stringify(v)); }
} catch {} })();
apply();
// every page gets the switch, unless it's framed inside a ComfyUI sheet (the studio bar has it there) or asks not to
const embedded = (() => { try { return window.top !== window; } catch { return true; } })();
const go = () => { if (!embedded && !window.dpdThemeNoFloat && !window.comfyAPI && !document.querySelector(".dpd-theme") && !document.documentElement.hasAttribute("data-no-theme-switch")) mount(document.body, { float: true }); };
if (document.body) go(); else addEventListener("DOMContentLoaded", go);
// a way back, always (RULE, 25 Nov; the user: "please make sure we always have a way back home or the previous page"): a page
// reached from another studio page gets a Back square, framed in a sheet or not
const BACK_NAMES = { "daily.html": "Daily", "index.html": "Studio", "gallery.html": "Gallery", "apps.html": "Apps", "secretary.html": "Secretary" };
const back = () => { try {
  if (document.getElementById("dpd-back") || document.documentElement.hasAttribute("data-no-back") || window.comfyAPI || !location.pathname.includes("/extensions/")) return;
  const r = document.referrer ? new URL(document.referrer) : null;
  if (!r || r.origin !== location.origin || !r.pathname.includes("/extensions/") || r.pathname === location.pathname) return;
  const file = r.pathname.split("/").pop(), name = BACK_NAMES[file] || file.replace(/\.html?$/, "").replace(/[_-]+/g, " ").replace(/^./, c => c.toUpperCase());
  const b = document.createElement("button"); b.id = "dpd-back"; b.type = "button"; b.textContent = "‹ Back to " + name; b.title = "Back to the page you came from (Alt+Left)";
  b.style.cssText = "position:fixed;left:14px;bottom:" + (embedded ? 14 : 72) + "px;z-index:2147483000;font:600 14px/1 system-ui,sans-serif;padding:10px 16px;border-radius:10px;border:1px solid rgba(255,255,255,.35);background:#147a6e;color:#fff;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.3)";
  b.onclick = () => { const here = location.href; if (history.length > 1) history.back(); setTimeout(() => { if (location.href === here) location.href = r.href; }, 500); };
  document.body.appendChild(b);
} catch {} };
if (document.body) back(); else addEventListener("DOMContentLoaded", back);
})();
