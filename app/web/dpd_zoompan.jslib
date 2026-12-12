// dpd_zoompan: zoom and pan for any page whose work sits on a big canvas (tiles, boards, sheets).
// The house rule: everything we build can be zoomed out to see all of it, and moved around with the hand.
//   Ctrl+wheel anywhere, or the wheel over empty canvas: zoom around the pointer
//   drag the empty canvas, hold the middle button, or hold Space and drag anywhere: pan
//   the little bar (bottom right): − % + and Fit (everything in view); double-click the % for 100%
// Use: dpdZoomPan.start({ view: "#canvas", world: "#world", items: ".tile", key: "aj" }) -> api { k, fit(), set(k) }
//   space: false where the page already uses Space (AJ Studio plays Deck A with it)
// The view must scroll (overflow:auto); the world is sized in its own pixels and grows with CSS zoom.
// Code that turns pointer moves into world moves divides by api.k.
(() => {
  if (window.dpdZoomPan) return;
  const CSS = `.dzp-bar{position:fixed;right:14px;bottom:14px;z-index:2147483000;display:flex;align-items:center;gap:2px;padding:4px;border-radius:12px;background:var(--t-panel,rgba(14,12,20,.92));border:1px solid var(--t-line,rgba(255,255,255,.12));box-shadow:0 10px 30px rgba(0,0,0,.5);font:700 13px "Segoe UI",system-ui;color:var(--t-ink,var(--t-ink,#e9e4f2));user-select:none}
.dzp-bar button{min-width:30px;height:30px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;cursor:pointer;padding:0 8px}
.dzp-bar button:hover{background:var(--t-line,rgba(255,255,255,.1))}
.dzp-bar .pc{min-width:58px;font-family:"JetBrains Mono",Consolas,monospace}
.dzp-grab,.dzp-grab *{cursor:grabbing!important}`;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const typing = () => { const a = document.activeElement; return a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable); };

  function start(o) {
    const view = typeof o.view === "string" ? document.querySelector(o.view) : o.view, world = typeof o.world === "string" ? document.querySelector(o.world) : o.world;
    if (!view || !world) return null;
    if (!document.getElementById("dzp-css")) { const s = document.createElement("style"); s.id = "dzp-css"; s.textContent = CSS; document.head.appendChild(s); }
    const min = o.min || .2, max = o.max || 3, store = `dpd.zoom.${o.key || "page"}.${screen.width}x${screen.height}`;
    const items = () => [...world.querySelectorAll(o.items || ":scope > *")].filter(e => e.offsetParent);
    const api = { k: 1 };
    const bar = document.createElement("div"); bar.className = "dzp-bar";
    bar.innerHTML = `<button data-z="-" title="Zoom out (Ctrl+wheel)">−</button><button class="pc" data-z="1" title="Double-click: 100%">100%</button><button data-z="+" title="Zoom in (Ctrl+wheel)">+</button><button data-z="fit" title="Fit everything in view">Fit</button>`;
    document.body.appendChild(bar);
    // zoom to k, keeping the world point under (cx, cy) where it is on the screen
    api.set = (k, cx, cy) => {
      k = clamp(k, min, max); const r = view.getBoundingClientRect();
      if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
      const wx = (view.scrollLeft + cx - r.left) / api.k, wy = (view.scrollTop + cy - r.top) / api.k;
      api.k = k; world.style.zoom = k;
      view.scrollLeft = wx * k - (cx - r.left); view.scrollTop = wy * k - (cy - r.top);
      bar.querySelector(".pc").textContent = Math.round(k * 100) + "%";
      try { localStorage.setItem(store, JSON.stringify({ k, x: view.scrollLeft, y: view.scrollTop })); } catch {}
      o.onZoom?.(k);
    };
    // everything shown in view, with a margin
    api.fit = () => {
      const els = items(); if (!els.length) return api.set(1);
      let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
      for (const e of els) { x0 = Math.min(x0, e.offsetLeft); y0 = Math.min(y0, e.offsetTop); x1 = Math.max(x1, e.offsetLeft + e.offsetWidth); y1 = Math.max(y1, e.offsetTop + e.offsetHeight); }
      const m = 16, k = clamp(Math.min(view.clientWidth / (x1 - x0 + 2 * m), view.clientHeight / (y1 - y0 + 2 * m)), min, max);
      api.k = k; world.style.zoom = k; view.scrollLeft = (x0 - m) * k; view.scrollTop = (y0 - m) * k;
      bar.querySelector(".pc").textContent = Math.round(k * 100) + "%";
      try { localStorage.setItem(store, JSON.stringify({ k, x: view.scrollLeft, y: view.scrollTop })); } catch {}
      o.onZoom?.(k);
    };
    bar.addEventListener("click", e => { const z = e.target.closest("[data-z]")?.dataset.z; if (z === "+") api.set(api.k * 1.2); else if (z === "-") api.set(api.k / 1.2); else if (z === "fit") api.fit(); });
    bar.querySelector(".pc").addEventListener("dblclick", () => api.set(1));
    // the wheel: Ctrl zooms anywhere (never the browser's page zoom); over empty canvas it zooms too
    const empty = t => t === view || t === world || (o.paper && t.matches?.(o.paper));
    view.addEventListener("wheel", e => {
      if (!e.ctrlKey && !empty(e.target)) return;
      e.preventDefault(); api.set(api.k * Math.pow(1.0015, -e.deltaY), e.clientX, e.clientY);
    }, { passive: false });
    // panning: empty canvas with the left button, the middle button anywhere, or Space + drag anywhere
    let space = false;
    addEventListener("keydown", e => { if (o.space !== false && e.code === "Space" && !typing()) { space = true; if (e.target === document.body) e.preventDefault(); } }, true);
    addEventListener("keyup", e => { if (e.code === "Space") space = false; }, true);
    addEventListener("blur", () => { space = false; });
    view.addEventListener("mousedown", e => { if (e.button === 1) e.preventDefault(); }, true);   // no auto-scroll arrows
    view.addEventListener("pointerdown", e => {
      if (!(e.button === 1 || (e.button === 0 && (space || empty(e.target))))) return;
      e.preventDefault(); e.stopPropagation();
      let x = e.clientX, y = e.clientY; document.body.classList.add("dzp-grab");
      const mv = m => { view.scrollLeft -= m.clientX - x; view.scrollTop -= m.clientY - y; x = m.clientX; y = m.clientY; };
      const up = () => { removeEventListener("pointermove", mv, true); removeEventListener("pointerup", up, true); document.body.classList.remove("dzp-grab"); api.set(api.k, null); };
      addEventListener("pointermove", mv, true); addEventListener("pointerup", up, true);
    }, true);
    // where you left it, or everything in view the first time
    let saved = null; try { saved = JSON.parse(localStorage.getItem(store) || "null"); } catch {}
    if (saved?.k) { api.k = saved.k; world.style.zoom = saved.k; bar.querySelector(".pc").textContent = Math.round(saved.k * 100) + "%"; requestAnimationFrame(() => { view.scrollLeft = saved.x || 0; view.scrollTop = saved.y || 0; }); }
    else requestAnimationFrame(() => api.fit());
    return api;
  }
  window.dpdZoomPan = { start };
})();
