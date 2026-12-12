// The tile puzzle, for every page: a page's buttons and squares as tiles you can rearrange. Press ✥ and every tile
// wiggles: pick one up and drop it in any of the page's boxes (its rails, its parts of the top bar) and the tiles
// around it slide aside. Drop one on the middle of another (it glows green) and the two stack, sharing one slot; pull a
// half out to unstack. ✓ Done goes back to clicking; ↺ Reset puts the page back the way it came. Each page keeps its
// own arrangement. Moving a tile never changes what it does: it's the same button, or it presses the same one.
// A page starts it with window.dpdTiles.start({...}): which boxes it has, which tiles, what each is called, and so on
// (rail_tiles.jslib for DPD Studio's picture pages, app_squares.jslib for the strator apps' top bars).
(() => {
const MOVE = 6, MERGE = .28;                                       // MERGE: how far in from a tile's edges a drop stacks instead of sitting beside
const css = document.createElement("style");
css.textContent = `
.tile-ctl{display:flex;gap:4px;pointer-events:auto}
.tile-ctl button{all:unset;box-sizing:border-box;height:28px;padding:0 10px;display:flex;align-items:center;gap:5px;border:1px solid var(--t-line,#4a4458);border-radius:999px;background:rgba(30,24,37,.96);color:var(--t-ink,#ededf2);font:600 12px "Segoe UI",sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.45);white-space:nowrap}
.tile-ctl button:hover{border-color:#e8b64c}
.tile-ctl .go{color:#e8b64c;font-size:15px;padding:0 9px}
.tile-ctl .done{background:linear-gradient(180deg,#f5c94f,#d9952a);border-color:#f0c050;color:#fff;text-shadow:0 1px 2px rgba(90,50,0,.55)}
.tile-ctl .reset,.tile-ctl .done{display:none}
body.tiles-on .tile-ctl .reset,body.tiles-on .tile-ctl .done{display:flex}
body.tiles-on .tile-ctl .go{display:none}
body.tiles-on .tile-box{outline:1px dashed rgba(232,182,76,.55);outline-offset:2px}
body.tiles-on .tile-stack{outline:1px solid rgba(232,182,76,.4);outline-offset:1px;border-radius:4px}
body.tiles-on .tile-box .tile-it{cursor:grab;animation:tile-wiggle .32s ease-in-out infinite alternate}
body.tiles-on .tile-box .tile-it:nth-of-type(2n){animation-delay:-.16s}
@keyframes tile-wiggle{from{transform:rotate(-1.4deg)}to{transform:rotate(1.4deg)}}
.tile-hole{opacity:.25;animation:none!important}
.tile-over{outline:2px solid #e8b64c!important;box-shadow:0 0 12px 2px rgba(232,182,76,.45)}
.tile-merge{outline:2px solid #3fcf74!important;outline-offset:2px;box-shadow:0 0 12px 3px rgba(63,207,116,.6)!important;animation:none!important}
.tile-ghost{position:fixed;z-index:99999;pointer-events:none;transform:rotate(-3deg) scale(1.06);box-shadow:0 12px 26px rgba(0,0,0,.6);transition:none;margin:0!important}`;
document.head.appendChild(css);

// cfg:
//   key()           where this page's arrangement is kept (a localStorage key)
//   boxes()         [[id, element], ...]: the boxes tiles can sit in
//   tiles(box)      the tiles directly in a box (not counting stacks)
//   pick(target)    the tile a pointer is on, if any
//   tileId(tile)    a tile's lasting name
//   canStack(a, b)  may b stack onto a (default: yes)
//   dress(tile)     reshape a tile for the box it's now in (optional)
//   settle(why)     after a move: let the page tidy up around it (optional). why is "start" when it's the page
//                   opening with a saved arrangement, before the page itself may be ready
//   press(tile)     press a tile that its own box no longer presses: away from home, or in a stack (optional; without
//                   it, tiles keep their own click handlers wherever they go)
//   home(id)        a tile's own box id (needed with press)
//   sweep()         clear away tiles that no longer belong (optional)
//   accepts(box, t) may this tile sit in this box (optional: default yes)
//   control()       the element the ✥ switch goes into (optional: a page with its own Arrange switch uses on() and reset())
//   reset()         extra clearing on Reset (optional)
window.dpdTiles = {
  start(cfg) {
    const boxOf = t => (stackOf(t) || t).parentElement;
    const boxId = el => { const b = cfg.boxes().find(([, e]) => e === el); return b ? b[0] : null; };
    const stackOf = t => t.parentElement?.classList.contains("tile-stack") ? t.parentElement : null;
    const slots = box => [...box.children].filter(x => x.classList.contains("tile-stack") || cfg.tiles(box).includes(x));
    const all = () => cfg.boxes().flatMap(([, b]) => [...cfg.tiles(b), ...[...b.querySelectorAll(":scope > .tile-stack")].flatMap(s => [...s.children])]).filter(cfg.tileId);
    const isTile = t => !!(t && boxId(boxOf(t)) && cfg.tileId(t));
    const dress = t => { t.classList.add("tile-it"); cfg.dress?.(t); };
    const settle = why => cfg.settle?.(why);
    const defaults = {};

    // stacks: two tiles in one slot. One left alone stops being a stack.
    function stackUp(under, t) {
      let s = stackOf(under);
      if (!s) { s = document.createElement("div"); s.className = "tile-stack"; under.before(s); s.appendChild(under); }
      s.appendChild(t); tidy(); dress(t); dress(under);
    }
    function tidy() {
      document.querySelectorAll(".tile-stack").forEach(s => {
        const kids = [...s.children];
        if (!kids.length) s.remove(); else if (kids.length === 1) { s.replaceWith(kids[0]); dress(kids[0]); }
      });
    }
    // what a box holds, as saved: tile names in order, a stack as the pair of them
    const snap = box => slots(box).map(x => x.classList.contains("tile-stack") ? [...x.children].map(cfg.tileId).filter(Boolean) : cfg.tileId(x)).filter(x => x && (!Array.isArray(x) || x.length));
    const load = () => { try { return JSON.parse(localStorage.getItem(cfg.key()) || "null"); } catch { return null; } };
    const save = () => { const lay = {}; cfg.boxes().forEach(([id, b]) => { lay[id] = snap(b); }); try { localStorage.setItem(cfg.key(), JSON.stringify(lay)); } catch {} };
    function apply(lay, why) {
      cfg.sweep?.(); tidy();
      const byId = new Map(all().map(t => [cfg.tileId(t), t]));
      cfg.boxes().forEach(([id, b]) => (lay[id] || []).forEach(t => {
        if (!Array.isArray(t)) { const el = byId.get(t); if (el) b.appendChild(el); return; }
        const pair = t.map(x => byId.get(x)).filter(Boolean); if (!pair.length) return;
        b.appendChild(pair[0]); if (pair[1]) stackUp(pair[0], pair[1]);
      }));
      tidy(); all().forEach(dress); settle(why);
    }
    // a box seen for the first time (DPD Studio builds its rails afresh on every visit): note how it came, then arrange
    function restore() {
      const fresh = cfg.boxes().filter(([, b]) => !b.dataset.tiles); if (!fresh.length) return;
      fresh.forEach(([id, b]) => { b.dataset.tiles = 1; b.classList.add("tile-box"); defaults[id] = snap(b); });
      all().forEach(dress);
      const lay = load(); if (lay) apply(lay, "start");
    }

    // the switch
    function control() {
      const at = cfg.control?.(); if (!at || at.querySelector(".tile-ctl")) return;
      const box = document.createElement("div"); box.className = "tile-ctl";
      box.innerHTML = `<button class="go" title="Arrange: drag any button into another place; drop one on another to stack them">✥</button><button class="reset" title="Put this page's buttons back the way they came">↺ Reset</button><button class="done" title="Back to clicking">✓ Done</button>`;
      ["pointerdown", "mousedown"].forEach(t => box.addEventListener(t, e => e.stopPropagation()));
      box.addEventListener("click", e => {
        e.stopPropagation();
        const b = e.target.closest("button"); if (!b) return;
        if (b.classList.contains("go")) document.body.classList.add("tiles-on");
        else if (b.classList.contains("done")) document.body.classList.remove("tiles-on");
        else if (b.classList.contains("reset")) { try { localStorage.removeItem(cfg.key()); } catch {} cfg.reset?.(); apply(defaults); }
      });
      at.appendChild(box);
    }

    // clicking: while arranging, nothing presses; a tile its own box no longer presses is pressed from here
    document.addEventListener("click", e => {
      const t = cfg.pick(e.target); if (!isTile(t)) return;
      if (document.body.classList.contains("tiles-on")) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (!cfg.press || (!stackOf(t) && boxId(boxOf(t)) === cfg.home(cfg.tileId(t)))) return;
      e.preventDefault(); e.stopImmediatePropagation(); cfg.press(t);
    }, true);

    // arranging: pick a tile up and drop it in any box, or on another tile to stack them
    document.addEventListener("pointerdown", e => {
      if (!document.body.classList.contains("tiles-on") || e.button !== 0) return;
      const t = cfg.pick(e.target); if (!isTile(t)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null, merge = null;
      const mark = h => { if (merge === h) return; merge?.classList.remove("tile-merge"); merge = h; merge?.classList.add("tile-merge"); };
      const move = m => {
        if (!ghost) {
          if (Math.hypot(m.clientX - x0, m.clientY - y0) < MOVE) return;
          const r = t.getBoundingClientRect(), cs = getComputedStyle(t);
          ghost = t.cloneNode(true); ghost.classList.add("tile-ghost");
          ["background", "color", "border", "borderRadius", "font", "padding", "display", "flexDirection", "alignItems", "justifyContent", "gap", "textShadow"].forEach(p => { ghost.style[p] = cs[p]; });
          Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px`, boxSizing: "border-box", left: `${r.left}px`, top: `${r.top}px` });
          ghost.dataset.dx = x0 - r.left; ghost.dataset.dy = y0 - r.top;
          document.body.appendChild(ghost); t.classList.add("tile-hole");
          if (stackOf(t)) slideAside(() => { stackOf(t).after(t); tidy(); dress(t); });   // pulled out of its stack
        }
        ghost.style.left = `${m.clientX - ghost.dataset.dx}px`; ghost.style.top = `${m.clientY - ghost.dataset.dy}px`;
        ghost.style.visibility = "hidden";
        const at = document.elementFromPoint(m.clientX, m.clientY);
        ghost.style.visibility = "";
        let target = at && cfg.boxes().map(([, b]) => b).find(b => b.contains(at)) || null;
        if (target && cfg.accepts && !cfg.accepts(boxId(target), t)) target = null;   // this box doesn't take this kind of tile
        if (over !== target) { over?.classList.remove("tile-over"); over = target; over?.classList.add("tile-over"); }
        if (!target) { mark(null); return; }
        // over the middle of a lone tile: they'll stack when let go
        const hit = cfg.pick(at);
        if (hit && hit !== t && isTile(hit) && !stackOf(hit) && (cfg.canStack?.(hit, t) ?? true)) {
          const r = hit.getBoundingClientRect(), f = (m.clientX - r.left) / r.width;
          if (f > MERGE && f < 1 - MERGE) { mark(hit); return; }
        }
        mark(null);
        // otherwise, where in the box: before the first slot whose middle is right of the pointer
        const others = slots(target).filter(x => x !== t);
        const before = others.find(x => { const r = x.getBoundingClientRect(); return m.clientX < r.left + r.width / 2; }) || null;
        if (t.parentElement === target && (before === t.nextElementSibling || (!before && !nextSlot(t)))) return;
        slideAside(() => { if (before) target.insertBefore(t, before); else target.appendChild(t); dress(t); });
      };
      const nextSlot = x => { let n = x.nextElementSibling; while (n && !slots(x.parentElement).includes(n)) n = n.nextElementSibling; return n; };
      const up = () => {
        removeEventListener("pointermove", move, true); removeEventListener("pointerup", up, true);
        over?.classList.remove("tile-over");
        if (!ghost) return;
        ghost.remove(); t.classList.remove("tile-hole");
        if (merge) { const h = merge; mark(null); slideAside(() => stackUp(h, t)); }
        save(); settle();
      };
      addEventListener("pointermove", move, true); addEventListener("pointerup", up, true);
    }, true);
    // every tile glides from where it was to where it lands, so the others slide aside like puzzle pieces
    function slideAside(change) {
      const list = all(), was = new Map(list.map(x => [x, x.getBoundingClientRect()]));
      change(); settle();
      list.forEach(x => {
        const a = was.get(x), z = x.getBoundingClientRect(), k = (x.offsetWidth ? z.width / x.offsetWidth : 1) || 1;
        const dx = (a.left - z.left) / k, dy = (a.top - z.top) / k; if (!dx && !dy) return;
        x.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: 220, easing: "cubic-bezier(.2,.85,.25,1)" });
      });
    }

    const tick = () => { restore(); control(); };
    new MutationObserver(tick).observe(document.documentElement, { childList: true, subtree: true });
    tick();
    return {
      save, tick,
      apply: () => { const lay = load(); apply(lay || defaults); },
      on: v => document.body.classList.toggle("tiles-on", !!v),
      reset: () => { try { localStorage.removeItem(cfg.key()); } catch {} cfg.reset?.(); apply(defaults); },
    };
  },
};
})();
