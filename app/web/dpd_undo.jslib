// The suite's shared Undo / Redo, for every page that has no undo of its own (the user's rule, 14 Nov 2026: "everything should have a
// undo button or cancel ... on every page every tab every part of the studio"). The studio has no File/Edit menu, so this puts ↶ ↷ on
// screen and makes Ctrl+Z / Ctrl+Y work.
// What it undoes: every setting the person changes: sliders, number and text fields, ticks, menus, colour pickers, rings and dials
// built from inputs. It remembers the value from before a change and puts it back THROUGH THE PAGE'S OWN CONTROLS (input + change events),
// so whatever the page does with that setting happens again.
// Text boxes keep the browser's own typing-undo while you type in them; Ctrl+Z there undoes letters, as everywhere.
// A page with its own undo opts out: <html data-own-undo> or window.DPD_OWN_UNDO = true before this loads.
// Pages can also record their own steps: DPDUndo.push({undo() {...}, redo() {...}, label}).
(() => {
  if (window.DPDUndo || window.DPD_OWN_UNDO || document.documentElement.hasAttribute("data-own-undo")) return;
  const U = [], R = [], MAX = 200, before = new WeakMap(); let applying = false;
  const skip = el => !el || el.closest?.("[data-no-undo]") || (el.tagName === "INPUT" && /^(file|password|hidden|button|submit|reset|search)$/i.test(el.type));
  const isField = el => el && (el.tagName === "SELECT" || el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
  const valOf = el => el.isContentEditable ? el.innerHTML : (el.type === "checkbox" || el.type === "radio") ? el.checked : el.value;
  const setVal = (el, v) => { if (el.isContentEditable) el.innerHTML = v; else if (el.type === "checkbox" || el.type === "radio") el.checked = v; else el.value = v;
    applying = true; try { el.dispatchEvent(new Event("input", {bubbles: true})); el.dispatchEvent(new Event("change", {bubbles: true})); } finally { applying = false; } };
  const remember = e => { const el = e.target; if (!isField(el) || skip(el)) return; if (!before.has(el)) before.set(el, valOf(el)); };
  ["pointerdown", "focusin", "keydown"].forEach(t => document.addEventListener(t, remember, true));
  document.addEventListener("change", e => { if (applying) return; const el = e.target; if (!isField(el) || skip(el)) return;
    const old = before.has(el) ? before.get(el) : undefined, now = valOf(el); before.set(el, now); if (old === undefined || old === now) return;
    record({el, old, now, label: labelOf(el)}); }, true);
  document.addEventListener("focusout", e => { if (e.target.isContentEditable) e.target.dispatchEvent(new Event("change", {bubbles: true})); }, true);
  function labelOf(el) { const l = el.labels?.[0]?.textContent || el.getAttribute("aria-label") || el.title || el.name || el.id || ""; return l.trim().replace(/\s+/g, " ").slice(0, 40); }
  function record(step) { U.push(step); if (U.length > MAX) U.shift(); R.length = 0; paint(); }
  function step(from, to, redo) { const s = from.pop(); if (!s) { tell(redo ? "Nothing to redo" : "Nothing to undo"); return; }
    if (s.el) { if (!s.el.isConnected) { tell("That control has gone (the page changed); skipped it"); paint(); return step(from, to, redo); } setVal(s.el, redo ? s.now : s.old); before.set(s.el, valOf(s.el)); }
    else try { redo ? s.redo?.() : s.undo?.(); } catch (er) { console.warn("undo step failed", er); }
    to.push(s); paint(); tell(`${redo ? "Redone" : "Undone"}${s.label ? ": " + s.label : ""}`); }
  // the on-screen pill: bottom left, out of the way of the zoom bar (bottom right)
  const css = document.createElement("style"); css.textContent = `#dpd-undo{position:fixed;left:12px;bottom:12px;z-index:2147483000;display:flex;gap:2px;padding:3px;border-radius:999px;background:var(--t-panel,rgba(16,18,22,.86));border:1px solid var(--t-line,rgba(255,255,255,.14));box-shadow:0 6px 18px rgba(0,0,0,.4);backdrop-filter:blur(6px);font:600 13px "Segoe UI",system-ui,sans-serif}
    #dpd-undo button{all:unset;cursor:pointer;color:var(--t-blue,#13959e);font-weight:800;width:30px;height:26px;display:grid;place-items:center;border-radius:999px;font-size:15px}#dpd-undo button:hover:not([disabled]){background:var(--t-line,rgba(255,255,255,.12));color:#fff}#dpd-undo button[disabled]{opacity:.32;cursor:default}
    #dpd-undo-tip{position:fixed;left:12px;bottom:48px;z-index:2147483000;background:var(--t-panel,rgba(16,18,22,.92));color:var(--t-ink,var(--t-ink,#e9edf3));font:500 12px "Segoe UI",system-ui,sans-serif;padding:5px 9px;border-radius:7px;border:1px solid var(--t-line,rgba(255,255,255,.12));opacity:0;transition:opacity .2s;pointer-events:none}`;
  const pill = document.createElement("div"); pill.id = "dpd-undo"; pill.setAttribute("data-no-undo", ""); pill.innerHTML = `<button data-u="u" title="Undo your last change (Ctrl+Z)">↶</button><button data-u="r" title="Redo (Ctrl+Y)">↷</button>`;
  const tip = document.createElement("div"); tip.id = "dpd-undo-tip";
  const mount = () => { document.head.appendChild(css); document.body.appendChild(pill); document.body.appendChild(tip); paint(); };
  document.body ? mount() : addEventListener("DOMContentLoaded", mount);
  pill.addEventListener("click", e => { const b = e.target.closest("[data-u]"); if (b) b.dataset.u === "u" ? step(U, R, false) : step(R, U, true); });
  function paint() { const [u, r] = pill.querySelectorAll("button"); if (!u) return; u.disabled = !U.length; r.disabled = !R.length;
    u.title = U.length ? `Undo: ${U[U.length - 1].label || "your last change"} (Ctrl+Z)` : "Nothing to undo yet"; r.title = R.length ? `Redo: ${R[R.length - 1].label || "the change"} (Ctrl+Y)` : "Nothing to redo"; }
  function tell(t) { tip.textContent = t; tip.style.opacity = 1; clearTimeout(tell.t); tell.t = setTimeout(() => tip.style.opacity = 0, 1400); }
  addEventListener("keydown", e => { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase(), a = document.activeElement;
    const typing = a && (a.tagName === "TEXTAREA" || a.isContentEditable || (a.tagName === "INPUT" && /^(text|search|email|url|number|tel|)$/i.test(a.type)));
    if (typing) return;   // the browser's own letter-by-letter undo
    if (k === "z" && !e.shiftKey) { e.preventDefault(); step(U, R, false); } else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); step(R, U, true); } });
  window.DPDUndo = {push: s => record(s), undo: () => step(U, R, false), redo: () => step(R, U, true), get size() { return [U.length, R.length]; }};
})();
