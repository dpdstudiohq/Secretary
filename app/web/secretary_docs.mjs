// Secretary · Docs tab v1 (24 Nov 2026). The user: "everything MS Word does and more… don't copy Word, rebuild it better, more intuitive".
// White paper on the desk with page lines, styles you can SEE (X-ray shows every paragraph's style in the margin), Google Fonts (the
// studio's font picker), lists and checklists, tables, pictures (click one to size it), links, find & replace, word count.
// Files: opens Word (.docx, via mammoth 1.13.0, BSD-2), web pages and text; saves real Word files (our own small .docx writer below),
// web pages, and PDF (the print dialog's "Save as PDF"). Your draft is kept on this computer as you type.
// Every change is a step in the history strip; Ctrl+Z / Ctrl+Y in the page use it too.
const SEC = window.SEC, esc = SEC.esc, TAB = "docs";
const $ = (s, r = document) => r.querySelector(s);
const DRAFT = "dpd.secretary.docs.draft";
const STYLES = [["p", "Normal"], ["h1", "Title"], ["h2", "Heading 1"], ["h3", "Heading 2"], ["h4", "Heading 3"], ["blockquote", "Quote"], ["pre", "Code"]];
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
let ed = null, name = "Untitled", pend = null, fontBtn = null, zoom = 1;

const load = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });

// ------------------------------------------------------------------ history (one step per change; typing is grouped)
// v2 (24 Nov): header / footer with page numbers ({page}, {pages}), comments on selected words, a table of contents
const META0 = () => ({ header: "", footer: "Page {page} of {pages}", comments: {} });
let meta = META0();
const snap = () => ({ html: ed ? ed.innerHTML : "", name, meta: structuredClone(meta) });
function restore(st) { if (!ed) return; ed.innerHTML = st.html; name = st.name; meta = st.meta ? structuredClone(st.meta) : META0(); $("#dn").value = name; drawHF(); drawComments(); after(false); }
function flush() { if (pend) { clearTimeout(pend); pend = null; SEC.hist.push(TAB, "Typing", snap()); } }
function step(label) { clearTimeout(pend); pend = null; SEC.hist.push(TAB, label, snap()); after(); }
function after(save = true) { count(); if (save) { try { localStorage.setItem(DRAFT, JSON.stringify(snap())); } catch {} } }

// ------------------------------------------------------------------ the page
function mount(el) {
  el.innerHTML = `<style>
  #dw{display:flex;flex-direction:column;width:100%;height:100%;min-height:0}
  #fmt{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24)}
  #fmt .cb{height:30px;padding:0 9px;min-width:30px;justify-content:center}#fmt select{height:30px}
  #fmt .fpb{height:30px;min-width:130px;max-width:170px;border-radius:8px;border:1px solid var(--t-line,#2c3646);background:var(--t-card,#1d2430);cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 9px}
  #desk{flex:1;overflow:auto;background:var(--t-bg,#0f1218);padding:28px 0 80px}
  #paper{width:816px;min-height:1056px;margin:0 auto;background:#fff;color:#111;padding:96px;box-shadow:0 8px 40px #0009;outline:none;position:relative;
    font:11pt/1.45 Arial,"Segoe UI",sans-serif;transform-origin:top center;
    background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 1055px,#8fa3bf 1055px,#8fa3bf 1056px)}
  #paper h1{font:700 26pt/1.2 Georgia,serif;margin:0 0 10pt}#paper h2{font:700 18pt/1.25 Arial,sans-serif;margin:16pt 0 6pt;color:#1f3b63}
  #paper h3{font:700 14pt/1.3 Arial,sans-serif;margin:12pt 0 4pt;color:#1f3b63}#paper h4{font:700 12pt/1.3 Arial,sans-serif;margin:10pt 0 4pt;color:#334}
  #paper p{margin:0 0 8pt}#paper blockquote{margin:8pt 0 8pt 18pt;padding-left:12pt;border-left:3pt solid #9ab;color:#345;font-style:italic}
  #paper pre{font:10pt/1.4 Consolas,monospace;background:#f3f5f8;padding:8pt 10pt;border-radius:4pt;white-space:pre-wrap}
  #paper ul,#paper ol{margin:0 0 8pt;padding-left:24pt}#paper li{margin:2pt 0}
  #paper ul.check{list-style:none;padding-left:6pt}#paper ul.check li{position:relative;padding-left:22pt}
  #paper ul.check li::before{content:"☐";position:absolute;left:0;font-size:13pt;line-height:1;cursor:pointer}#paper ul.check li.done::before{content:"☑";color:#15803d}#paper ul.check li.done{color:#778;text-decoration:line-through}
  #paper table{border-collapse:collapse;width:100%;margin:6pt 0 10pt}#paper td,#paper th{border:1px solid #9aa7b8;padding:5pt 7pt;vertical-align:top;min-width:30px}#paper th{background:#eef2f7}
  #paper img{max-width:100%;height:auto;cursor:pointer}#paper img.pick{outline:3px solid #39d0d8;outline-offset:2px}
  #paper hr{border:0;border-top:1.5pt solid #9aa7b8;margin:12pt 0}
  #paper .pb{break-after:page;height:0;border-top:2px dashed #39d0d8;margin:14pt 0;position:relative}#paper .pb::after{content:"page break";position:absolute;right:0;top:-9px;font:9px Segoe UI;color:#39d0d8;background:#fff;padding:0 4px}
  #paper a{color:#1d4ed8}
  #paper.xray>*{position:relative}#paper.xray>*::before{position:absolute;left:-88px;top:2px;width:80px;text-align:right;font:600 9px/1.2 "Segoe UI";color:#39a;letter-spacing:.04em;text-transform:uppercase;font-style:normal;white-space:nowrap}
  #paper.xray>p::before{content:"Normal"}#paper.xray>h1::before{content:"Title"}#paper.xray>h2::before{content:"Heading 1"}#paper.xray>h3::before{content:"Heading 2"}#paper.xray>h4::before{content:"Heading 3"}
  #paper.xray>blockquote::before{content:"Quote"}#paper.xray>pre::before{content:"Code"}#paper.xray>ul::before{content:"Bullets"}#paper.xray>ol::before{content:"Numbers"}#paper.xray>ul.check::before{content:"Checklist"}#paper.xray>table::before{content:"Table"}#paper.xray>div::before{content:"Block"}
  #paper.xray span[style],#paper.xray font{outline:1px dotted #e8b64c}#paper.xray>*{outline:1px dashed #cde}
  #wc{font-size:12px}
  #imgbar,#tblbar{display:none;gap:4px;align-items:center}
  </style>
  <div id="dw">
    <div id="fmt">
      <input type="text" id="dn" value="${esc(name)}" title="The document's name" style="width:150px;height:30px">
      <span class="sep"></span>
      <select id="dst" title="Paragraph style">${STYLES.map(([t, n]) => `<option value="${t}">${n}</option>`).join("")}</select>
      <span id="dfont"></span>
      <select id="dsz" title="Size">${SIZES.map(s => `<option ${s === 11 ? "selected" : ""}>${s}</option>`).join("")}</select>
      <button class="cb" data-x="bold" title="Bold (Ctrl+B)"><b>B</b></button><button class="cb" data-x="italic" title="Italic (Ctrl+I)"><i>I</i></button><button class="cb" data-x="underline" title="Underline (Ctrl+U)"><u>U</u></button><button class="cb" data-x="strikeThrough" title="Strike through"><s>S</s></button>
      <label class="cb" title="Text colour" data-swatch style="position:relative;flex-direction:column;gap:0;line-height:1"><b>A</b><i id="dcolbar" style="display:block;width:16px;height:4px;border-radius:2px;background:#c0392b"></i><input type="color" id="dcol" value="#c0392b" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
      <label class="cb" title="Highlight" id="dhlb" data-swatch style="position:relative;background:#fff59d!important;color:#111!important;font-weight:700">ab<input type="color" id="dhl" value="#fff59d" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
      <button class="cb" data-x="removeFormat" title="Clear formatting">⌫A</button>
      <span class="sep"></span>
      <button class="cb" data-x="justifyLeft" title="Left">⯇</button><button class="cb" data-x="justifyCenter" title="Centre">≡</button><button class="cb" data-x="justifyRight" title="Right">⯈</button><button class="cb" data-x="justifyFull" title="Justify">☰</button>
      <span class="sep"></span>
      <button class="cb" data-x="insertUnorderedList" title="Bullets">•</button><button class="cb" data-x="insertOrderedList" title="Numbers">1.</button><button class="cb" id="dchk" title="Checklist">☑</button>
      <button class="cb" data-x="outdent" title="Less indent">⇤</button><button class="cb" data-x="indent" title="More indent">⇥</button>
      <span class="sep"></span>
      <button class="cb" id="dlink" title="Link">🔗</button><button class="cb" id="dimg" title="Picture">🖼</button><button class="cb" id="dtbl" title="Table">▦</button><button class="cb" id="dhr" title="Line">―</button><button class="cb" id="dpb" title="Page break">⤓</button>
      <span id="imgbar"><span class="sep"></span>Picture <input type="range" id="dimw" min="10" max="100" value="50" style="width:110px"><button class="cb" id="dimx" title="Remove the picture">🗑</button></span>
      <span id="tblbar"><span class="sep"></span>Table <button class="cb" data-t="row">＋Row</button><button class="cb" data-t="col">＋Col</button><button class="cb" data-t="-row">−Row</button><button class="cb" data-t="-col">−Col</button></span>
      <span class="sep"></span><button class="cb" id="dcm" title="Comment on the selected words">💬</button><button class="cb" id="dtoc" title="Table of contents (from your headings)">📑</button><button class="cb" id="dhf" title="Header, footer and page numbers">▤ Header</button>
      <span class="sp"></span><button class="cb" id="dxr" title="X-ray: see every paragraph's style">👁 X-ray</button><span id="wc" class="dim"></span>
    </div>
    <div id="hfrow" style="display:none;gap:8px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--t-line,#2c3646);background:var(--t-card,#1d2430);flex-wrap:wrap">
      <b style="font-size:13px">Every page:</b> Header <input type="text" id="dhd" style="width:260px" placeholder="e.g. Kapiolani Lofts · Site report"> Footer <input type="text" id="dft" style="width:260px">
      <span class="dim" style="font-size:12px">Use <code>{page}</code> and <code>{pages}</code> for page numbers. They show in PDFs, printing and Word.</span></div>
    <div style="flex:1;display:flex;min-height:0"><div id="desk" style="flex:1"><div id="paper" contenteditable="true" spellcheck="true"></div></div><div id="cpanel"></div></div>
  </div>
  <style>#paper .cmt{background:#fff1a8;border-bottom:2px solid #e8b64c;cursor:pointer}#paper .cmt.done{background:none;border-bottom:1px dotted #bbb}#paper .cmt.flash{background:#ffd54a}
  #cpanel{width:280px;flex:none;border-left:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24);overflow:auto;padding:10px;display:none}#cpanel.on{display:block}
  #cpanel .cm{background:var(--t-card,#1d2430);border:1px solid var(--t-line,#2c3646);border-left:4px solid #e8b64c;border-radius:10px;padding:8px 10px;margin:0 0 9px;font-size:13px;cursor:pointer}#cpanel .cm.done{opacity:.55;border-left-color:#3fbf6f}
  #cpanel .q{font-style:italic;color:var(--t-dim,#93a0b4);margin-bottom:4px}#cpanel .cm textarea{width:100%;min-height:46px}
  #paper .toc{border:1px solid #cdd6e2;border-radius:6px;padding:8pt 12pt;margin:6pt 0 12pt;background:#f8fafc}#paper .toc p{margin:2pt 0}#paper .toc .t2{padding-left:14pt}#paper .toc .t3{padding-left:28pt}#paper .toc a{color:#1f3b63;text-decoration:none}#paper .toc b{font-size:12pt}</style>
  <input type="file" id="dfile" accept=".docx,.html,.htm,.txt,.md" hidden><input type="file" id="dpic" accept="image/*" hidden>`;
  ed = $("#paper");
  let d = null; try { d = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch {}
  if (d?.html) { ed.innerHTML = d.html; name = d.name || name; meta = d.meta || META0(); $("#dn").value = name; }
  else ed.innerHTML = `<h1>Untitled</h1><p>Start typing here. Pick a <b>style</b> on the left of the toolbar, or press <b>Ctrl+K</b> to find any command.</p>`;
  try { document.execCommand("styleWithCSS", false, true); document.execCommand("defaultParagraphSeparator", false, "p"); } catch {}
  SEC.hist.start(TAB, d?.html ? "Your draft" : "New document", snap());
  wire(); wireV2(); count();
  // the studio's font picker (Google Fonts + this computer's fonts); plain list if it can't load
  const fp = () => { fontBtn = window.DPDFonts.button("Arial", f => { applyFont(f); }, "Font"); $("#dfont").appendChild(fontBtn); };
  if (window.DPDFonts) fp(); else load("fonts.jslib").then(fp).catch(() => { $("#dfont").innerHTML = `<select id="dfs">${["Arial", "Georgia", "Segoe UI", "Times New Roman", "Courier New", "Verdana", "Garamond", "Calibri"].map(f => `<option>${f}</option>`).join("")}</select>`; $("#dfs").onchange = e => applyFont(e.target.value); });
}

// ------------------------------------------------------------------ formatting
function exec(cmd, v = null, label) { ed.focus(); restoreSel(); flush(); document.execCommand(cmd, false, v); step(label || cmd.replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase())); }
let saved = null;
const keepSel = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); };
const restoreSel = () => { if (!saved) return; const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode) && !s.isCollapsed) return; s.removeAllRanges(); s.addRange(saved); };
function wrapStyle(prop, val, label) {                          // put a CSS style on the selected text (size, font): mark it with fontSize 7, then swap
  ed.focus(); restoreSel(); flush(); const s = getSelection(); if (!s.rangeCount || s.isCollapsed) { SEC.toast("Select some text first."); return; }
  document.execCommand("styleWithCSS", false, false); document.execCommand("fontSize", false, "7"); document.execCommand("styleWithCSS", false, true);
  ed.querySelectorAll('font[size="7"]').forEach(f => { const sp = document.createElement("span"); sp.style[prop] = val; sp.innerHTML = f.innerHTML; f.replaceWith(sp); });
  ed.querySelectorAll('span[style*="xxx-large"]').forEach(sp => { sp.style.fontSize = ""; sp.style[prop] = val; });
  step(label); }
function applyFont(f) { window.DPDFonts?.use?.(f); wrapStyle("fontFamily", `'${f}'`, "Font " + f); }
function block(tag) {
  flush(); ed.focus(); restoreSel(); document.execCommand("formatBlock", false, tag === "p" ? "P" : tag.toUpperCase());
  step("Style " + STYLES.find(s => s[0] === tag)[1]); }
function checklist() {
  ed.focus(); restoreSel(); flush();
  const li = getSelection().anchorNode?.parentElement?.closest("li"), ul = li?.closest("ul");
  if (ul) ul.classList.toggle("check"); else { document.execCommand("insertUnorderedList"); const u = getSelection().anchorNode?.parentElement?.closest("ul"); u?.classList.add("check"); }
  step("Checklist"); }
function link() { keepSel(); const u = prompt("Link to (web address):", "https://"); if (!u || u === "https://") return; if (!/^(https?:|mailto:|tel:)/i.test(u)) return SEC.toast("Use a web address starting with https://"); exec("createLink", u, "Link"); ed.querySelectorAll("a:not([target])").forEach(a => { a.target = "_blank"; a.rel = "noopener"; }); }
function picture() { keepSel(); $("#dpic").click(); }
function table() {
  keepSel(); const v = prompt("How many rows and columns? (for example 3 x 4)", "3 x 3"); const m = v?.match(/(\d+)\D+(\d+)/); if (!m) return;
  const r = Math.min(+m[1], 60), c = Math.min(+m[2], 12);
  exec("insertHTML", `<table><tr>${"<th><br></th>".repeat(c)}</tr>${`<tr>${"<td><br></td>".repeat(c)}</tr>`.repeat(Math.max(0, r - 1))}</table><p><br></p>`, `Table ${r}×${c}`); }
function tableEdit(op) {
  const cell = getSelection().anchorNode?.parentElement?.closest?.("td,th") || (getSelection().anchorNode?.closest?.("td,th")); if (!cell) return; const tr = cell.parentElement, tb = tr.closest("table"), ci = [...tr.children].indexOf(cell);
  flush();
  if (op === "row") { const n = tr.cloneNode(true); n.querySelectorAll("td,th").forEach(x => { const d = document.createElement("td"); d.innerHTML = "<br>"; x.replaceWith(d); }); tr.after(n); }
  if (op === "-row") { if (tb.rows.length > 1) tr.remove(); else tb.remove(); }
  if (op === "col") [...tb.rows].forEach(r => { const x = r.children[ci], d = document.createElement(x?.tagName === "TH" ? "th" : "td"); d.innerHTML = "<br>"; x ? x.after(d) : r.appendChild(d); });
  if (op === "-col") { [...tb.rows].forEach(r => r.children[ci]?.remove()); if (!tb.rows[0]?.children.length) tb.remove(); }
  step({ row: "Added a row", "-row": "Removed a row", col: "Added a column", "-col": "Removed a column" }[op]); }
function count() {
  if (!ed) return; const t = ed.innerText.trim(), w = t ? t.split(/\s+/).length : 0, pages = Math.max(1, Math.ceil(ed.scrollHeight / 1056));
  $("#wc") && ($("#wc").textContent = `${w.toLocaleString()} words · ${pages} page${pages > 1 ? "s" : ""} · ${Math.max(1, Math.round(w / 230))} min read`); }
function findReplace() {
  const f = prompt("Find:"); if (!f) return; const r = prompt(`Replace "${f}" with (leave empty to just count):`);
  const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let n = 0, node; const lc = f.toLowerCase();
  const nodes = []; while ((node = walker.nextNode())) nodes.push(node);
  for (const t of nodes) { const v = t.nodeValue, cnt = v.toLowerCase().split(lc).length - 1; if (!cnt) continue; n += cnt; if (r !== null && r !== "") t.nodeValue = v.replace(new RegExp(f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), r); }
  if (r !== null && r !== "" && n) { step(`Replaced ${n}× "${f}"`); SEC.toast(`Replaced ${n} time${n > 1 ? "s" : ""}.`); } else SEC.toast(n ? `Found "${esc(f)}" ${n} time${n > 1 ? "s" : ""}.` : `"${esc(f)}" isn't in the document.`); }

function wire() {
  ed.addEventListener("input", () => { clearTimeout(pend); pend = setTimeout(() => { pend = null; SEC.hist.push(TAB, "Typing", snap()); after(); }, 700); count(); });
  ed.addEventListener("keyup", keepSel); ed.addEventListener("mouseup", keepSel);
  ed.addEventListener("keydown", e => {
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (c && k === "z" && !e.shiftKey) { e.preventDefault(); flush(); SEC.hist.undo(); return; }
    if (c && (k === "y" || (k === "z" && e.shiftKey))) { e.preventDefault(); SEC.hist.redo(); return; }
    if (c && k === "s") { e.preventDefault(); SEC.run("dsave"); return; }
    if (c && k === "h") { e.preventDefault(); findReplace(); return; }
    if (c && k === "b") { e.preventDefault(); exec("bold"); return; } if (c && k === "i") { e.preventDefault(); exec("italic"); return; } if (c && k === "u") { e.preventDefault(); exec("underline"); return; }
    if (e.key === "Tab" && getSelection().anchorNode?.parentElement?.closest?.("li")) { e.preventDefault(); exec(e.shiftKey ? "outdent" : "indent"); }
  });
  ed.addEventListener("click", e => {
    ed.querySelectorAll("img.pick").forEach(i => i.classList.remove("pick"));
    const li = e.target.closest("ul.check > li"); if (li && e.offsetX < 20) { li.classList.toggle("done"); step(li.classList.contains("done") ? "Ticked" : "Unticked"); }
    const img = e.target.closest("img"); $("#imgbar").style.display = img ? "flex" : "none";
    if (img) { img.classList.add("pick"); $("#dimw").value = parseInt(img.style.width) || Math.round(img.getBoundingClientRect().width / ed.clientWidth * 100); }
    syncBar(); });
  document.addEventListener("selectionchange", () => { if (SEC.cur === TAB && ed.contains(getSelection().anchorNode)) syncBar(); });
  ed.addEventListener("paste", e => {                           // pictures paste in; other pasted text keeps only simple formatting
    const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith("image/")); if (f) { e.preventDefault(); addPic(f); return; }
    const h = e.clipboardData?.getData("text/html"); if (h) { e.preventDefault(); document.execCommand("insertHTML", false, clean(h)); } });
  ed.addEventListener("drop", e => { const f = [...(e.dataTransfer?.files || [])].find(f => f.type.startsWith("image/")); if (f) { e.preventDefault(); addPic(f); } });
  $("#fmt").addEventListener("mousedown", e => { if (e.target.closest("button,label") && !e.target.closest("input")) e.preventDefault(); keepSel(); });
  $("#fmt").addEventListener("click", e => { const x = e.target.closest("[data-x]")?.dataset.x; if (x) exec(x); const t = e.target.closest("[data-t]")?.dataset.t; if (t) tableEdit(t); });
  $("#dst").onchange = e => block(e.target.value);
  $("#dsz").onchange = e => wrapStyle("fontSize", e.target.value + "pt", "Size " + e.target.value);
  $("#dcol").onchange = e => { $("#dcolbar").style.background = e.target.value; exec("foreColor", e.target.value, "Text colour"); };
  $("#dhl").onchange = e => { $("#dhlb").style.setProperty("background", e.target.value, "important"); exec("hiliteColor", e.target.value, "Highlight"); };
  $("#dchk").onclick = checklist; $("#dlink").onclick = link; $("#dimg").onclick = picture; $("#dtbl").onclick = table;
  $("#dhr").onclick = () => exec("insertHorizontalRule", null, "Line"); $("#dpb").onclick = () => exec("insertHTML", `<div class="pb" contenteditable="false"></div><p><br></p>`, "Page break");
  $("#dxr").onclick = () => { ed.classList.toggle("xray"); $("#dxr").classList.toggle("on"); };
  $("#dn").onchange = e => { name = e.target.value.trim() || "Untitled"; step("Renamed"); };
  $("#dpic").onchange = () => { const f = $("#dpic").files[0]; $("#dpic").value = ""; if (f) addPic(f); };
  $("#dimw").oninput = e => { const i = ed.querySelector("img.pick"); if (i) { i.style.width = e.target.value + "%"; i.style.height = "auto"; } };
  $("#dimw").onchange = () => step("Picture size");
  $("#dimx").onclick = () => { ed.querySelector("img.pick")?.remove(); $("#imgbar").style.display = "none"; step("Removed a picture"); };
  $("#dfile").onchange = () => { const f = $("#dfile").files[0]; $("#dfile").value = ""; if (f) openFile(f); };
  $("#desk").addEventListener("wheel", e => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
}
function syncBar() {
  const n = getSelection().anchorNode, el = n?.nodeType === 3 ? n.parentElement : n; if (!el || !ed.contains(el)) return;
  const b = [...ed.children].find(c => c.contains(el)); const tag = b?.tagName.toLowerCase(); if (STYLES.some(s => s[0] === tag)) $("#dst").value = tag; else $("#dst").value = "p";
  const cs = getComputedStyle(el), pt = Math.round(parseFloat(cs.fontSize) * .75); if (SIZES.includes(pt)) $("#dsz").value = pt;
  const fam = cs.fontFamily.split(",")[0].replace(/['"]/g, "").trim(); if (fontBtn && fontBtn.value !== fam) { fontBtn.value = fam; fontBtn.textContent = fam; }
  $("#tblbar").style.display = el.closest("td,th") ? "flex" : "none";
}
function setZoom(z) { zoom = Math.min(3, Math.max(.4, z)); ed.style.transform = `scale(${zoom})`; ed.style.marginBottom = (zoom - 1) * ed.offsetHeight + "px"; $("#dzl") && ($("#dzl").textContent = Math.round(zoom * 100) + "%"); }
async function addPic(f) {
  if (f.size > 15e6) return SEC.toast("That picture is very big; it may make the document slow.");
  const url = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
  ed.focus(); restoreSel(); flush(); document.execCommand("insertHTML", false, `<img src="${url}" style="width:50%" alt="${esc(f.name)}">`); step("Picture"); }
// pasted web/Word HTML: keep the words, headings, lists, tables, links, bold/italic; drop scripts, classes and odd styles
function clean(html) {
  const d = new DOMParser().parseFromString(html, "text/html"), ok = new Set(["P", "H1", "H2", "H3", "H4", "UL", "OL", "LI", "TABLE", "TBODY", "THEAD", "TR", "TD", "TH", "B", "STRONG", "I", "EM", "U", "S", "A", "BR", "BLOCKQUOTE", "PRE", "IMG", "SPAN", "SUB", "SUP", "HR"]);
  const walk = n => { [...n.children].forEach(c => { walk(c); if (!ok.has(c.tagName)) { c.replaceWith(...c.childNodes); return; }
    [...c.attributes].forEach(a => { if (!(c.tagName === "A" && a.name === "href" && /^(https?:|mailto:)/i.test(a.value)) && !(c.tagName === "IMG" && a.name === "src" && /^(data:image|https?:)/.test(a.value)) && !(a.name === "colspan" || a.name === "rowspan")) c.removeAttribute(a.name); }); }); };
  walk(d.body); return d.body.innerHTML; }

// ------------------------------------------------------------------ files
async function openFile(f) {
  try {
    let html;
    if (/\.docx$/i.test(f.name)) {
      if (!window.mammoth) await load("vendor/mammoth-1.13.0/mammoth.browser.min.js");
      const r = await window.mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() }, { styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Heading 1'] => h2:fresh", "p[style-name='Heading 2'] => h3:fresh", "p[style-name='Heading 3'] => h4:fresh",
        "p[style-name='heading 1'] => h2:fresh", "p[style-name='heading 2'] => h3:fresh", "p[style-name='heading 3'] => h4:fresh", "p[style-name='Quote'] => blockquote:fresh", "p[style-name='Intense Quote'] => blockquote:fresh", "p[style-name='Code'] => pre:fresh"] });
      html = r.value; if (r.messages?.length) console.info("docx notes", r.messages);
    } else if (/\.html?$/i.test(f.name)) html = clean(await f.text());
    else if (/\.md$/i.test(f.name) && window.DPDmd) html = window.DPDmd(await f.text());
    else html = (await f.text()).split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
    flush(); ed.innerHTML = html || "<p><br></p>"; name = f.name.replace(/\.[^.]+$/, ""); $("#dn").value = name; step("Opened " + f.name); SEC.toast(`Opened <b>${esc(f.name)}</b>.`);
  } catch (e) { console.error(e); SEC.toast(`Couldn't open "${esc(f.name)}".`, 4000); }
}
// ------------------------------------------------------------------ v2: header/footer, comments, contents
function drawHF() { if (!$("#dhd")) return; $("#dhd").value = meta.header; $("#dft").value = meta.footer; }
function drawComments() {
  const P = $("#cpanel"); if (!P) return; const ids = [...ed.querySelectorAll(".cmt")].map(s => s.dataset.c).filter((v, i, a) => a.indexOf(v) === i && meta.comments[v]);
  P.classList.toggle("on", ids.length > 0);
  P.innerHTML = `<b style="font-size:13px">💬 Comments</b> <span class="dim" style="font-size:12px">${ids.filter(i => !meta.comments[i].done).length} open</span>` + ids.map(id => { const c = meta.comments[id], q = [...ed.querySelectorAll(`.cmt[data-c="${id}"]`)].map(s => s.textContent).join(" ").slice(0, 80);
    return `<div class="cm ${c.done ? "done" : ""}" data-cm="${id}"><div class="q">“${esc(q)}”</div><textarea data-ct="${id}" placeholder="Your comment">${esc(c.text)}</textarea><div class="dim" style="font-size:11.5px;display:flex;gap:6px;align-items:center">${esc(c.by)} · ${new Date(c.at).toLocaleDateString()}<span style="flex:1"></span><a href="#" data-cr="${id}">${c.done ? "Reopen" : "✓ Resolve"}</a><a href="#" data-cx="${id}">Delete</a></div></div>`; }).join("");
  P.querySelectorAll("[data-ct]").forEach(t => t.onchange = () => { meta.comments[t.dataset.ct].text = t.value; step("Comment"); });
  P.querySelectorAll("[data-cr]").forEach(a => a.onclick = e => { e.preventDefault(); const c = meta.comments[a.dataset.cr]; c.done = !c.done; ed.querySelectorAll(`.cmt[data-c="${a.dataset.cr}"]`).forEach(s => s.classList.toggle("done", c.done)); step(c.done ? "Resolved a comment" : "Reopened a comment"); drawComments(); });
  P.querySelectorAll("[data-cx]").forEach(a => a.onclick = e => { e.preventDefault(); ed.querySelectorAll(`.cmt[data-c="${a.dataset.cx}"]`).forEach(s => s.replaceWith(...s.childNodes)); delete meta.comments[a.dataset.cx]; step("Deleted a comment"); drawComments(); });
  P.querySelectorAll(".cm").forEach(c => c.addEventListener("click", e => { if (e.target.closest("textarea,a")) return; const s = ed.querySelector(`.cmt[data-c="${c.dataset.cm}"]`); if (!s) return; s.scrollIntoView({ block: "center", behavior: "smooth" }); ed.querySelectorAll(`.cmt[data-c="${c.dataset.cm}"]`).forEach(x => { x.classList.add("flash"); setTimeout(() => x.classList.remove("flash"), 1200); }); }));
}
function addComment() {
  ed.focus(); restoreSel(); const s = getSelection(); if (!s.rangeCount || s.isCollapsed || !ed.contains(s.anchorNode)) return SEC.toast("Select the words you want to comment on first.");
  const id = "c" + Math.random().toString(36).slice(2, 8), r = s.getRangeAt(0), sp = document.createElement("span"); sp.className = "cmt"; sp.dataset.c = id;
  try { sp.appendChild(r.extractContents()); r.insertNode(sp); } catch { return SEC.toast("Select words within one paragraph."); }
  meta.comments[id] = { text: "", by: "You", at: new Date().toISOString(), done: false }; flush(); step("Added a comment"); drawComments(); setTimeout(() => $(`#cpanel [data-ct="${id}"]`)?.focus(), 30);
}
function tocHtml() {
  const hs = [...ed.querySelectorAll("h2, h3, h4")]; if (!hs.length) return null;
  hs.forEach((h, i) => { if (!h.id) h.id = "h" + i + "-" + Math.random().toString(36).slice(2, 6); });
  return `<p><b>Contents</b></p>${hs.map(h => `<p class="t${+h.tagName[1] - 1}"><a href="#${h.id}">${esc(h.textContent)}</a></p>`).join("")}`;
}
function insertToc() {
  const inner = tocHtml(); if (!inner) return SEC.toast("Add some headings first (style: Heading 1, 2 or 3): the contents are built from them.", 4500);
  const old = ed.querySelectorAll(".toc"); if (old.length) { old.forEach(t => t.innerHTML = inner); step("Updated the contents"); SEC.toast("Contents updated."); return; }
  ed.focus(); restoreSel(); flush(); document.execCommand("insertHTML", false, `<div class="toc" contenteditable="false">${inner}</div><p><br></p>`); step("Table of contents");
}
function wireV2() {
  $("#dcm").onclick = addComment; $("#dtoc").onclick = insertToc;
  $("#dhf").onclick = () => { const r = $("#hfrow"); r.style.display = r.style.display === "none" ? "flex" : "none"; $("#dhf").classList.toggle("on", r.style.display !== "none"); };
  $("#dhd").onchange = e => { meta.header = e.target.value; step("Header"); }; $("#dft").onchange = e => { meta.footer = e.target.value; step("Footer"); };
  ed.addEventListener("click", e => { const c = e.target.closest(".cmt"); if (c) { const card = $(`#cpanel [data-cm="${c.dataset.c}"]`); card?.scrollIntoView({ block: "nearest" }); card?.animate?.([{ outline: "2px solid #e8b64c" }, { outline: "0" }], 1200); } });
  drawHF(); drawComments();
}
const cssContent = t => { const parts = String(t || "").split(/(\{page\}|\{pages\})/).filter(Boolean); return parts.length ? parts.map(p => p === "{page}" ? "counter(page)" : p === "{pages}" ? "counter(pages)" : JSON.stringify(p)).join(" ") : '""'; };
function fileName() { return (name || "document").replace(/[\\/:*?"<>|]/g, "_"); }
function pageHtml(forPrint) {
  const css = [...document.querySelectorAll("#pane-docs style")].map(s => s.textContent).join("\n").replace(/#paper/g, ".doc");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(name)}</title><style>${css}
  @page{size:letter;margin:1in;${meta.header ? `@top-center{content:${cssContent(meta.header)};font:9pt Arial;color:#555}` : ""}${meta.footer ? `@bottom-center{content:${cssContent(meta.footer)};font:9pt Arial;color:#555}` : ""}}
  .doc .cmt{background:none!important;border:0!important}.doc .toc{background:none}html,body{margin:0;background:#fff}.doc{width:auto;min-height:0;padding:${forPrint ? 0 : "1in"};box-shadow:none;background-image:none;max-width:${forPrint ? "none" : "8.5in"};margin:0 auto}
  .doc .pb{border:0;margin:0}.doc .pb::after{content:none}.doc img.pick{outline:0}</style></head><body><div class="doc">${ed.innerHTML}</div></body></html>`; }
function printPdf() {
  let f = $("#dprint"); f?.remove(); f = document.createElement("iframe"); f.id = "dprint"; f.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"; document.body.appendChild(f);
  f.srcdoc = pageHtml(true); f.onload = () => { SEC.toast("In the print window, choose <b>Save as PDF</b> as the printer.", 5000); f.contentWindow.focus(); f.contentWindow.print(); }; }
function saveDialog() {
  let d = $("#secdlg"); if (!d) { d = document.createElement("div"); d.id = "secdlg"; d.className = "dlg"; document.body.appendChild(d); }
  d.innerHTML = `<div class="box"><h3>💾 Save "${esc(name)}"</h3>
    <div class="row" style="flex-direction:column;align-items:stretch">
    <button class="btn go" data-s="docx">Word document (.docx): opens in Word, Google Docs, Pages</button>
    <button class="btn" data-s="pdf">PDF: through the print window ("Save as PDF")</button>
    <button class="btn" data-s="html">Web page (.html): opens in any browser</button>
    <button class="btn" data-s="txt">Plain text (.txt)</button></div><div class="btns"><button class="btn" data-s="x">Cancel</button></div></div>`;
  d.classList.add("on"); d.onclick = async e => { const s = e.target.closest("[data-s]")?.dataset.s; if (e.target === d || s === "x") return d.classList.remove("on"); if (!s) return; d.classList.remove("on");
    if (s === "docx") { try { const b = await toDocx(ed, name); SEC.save(new Blob([b], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), fileName() + ".docx"); SEC.toast(`Saved <b>${esc(fileName())}.docx</b> (${SEC.size(b.length)}) to your Downloads.`, 4000); } catch (er) { console.error(er); SEC.toast("Couldn't make the Word file: " + esc(er.message), 5000); } }
    if (s === "pdf") printPdf();
    if (s === "html") SEC.save(new Blob([pageHtml(false)], { type: "text/html" }), fileName() + ".html");
    if (s === "txt") SEC.save(new Blob([ed.innerText], { type: "text/plain" }), fileName() + ".txt"); };
}

// ------------------------------------------------------------------ our own small .docx writer (paragraphs, headings, runs with their look,
// lists with real Word numbering, checklists, tables, pictures, lines, page breaks). Reads the page's computed look, so it saves what you see.
const X = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hex = c => { const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/); if (!m || (m[4] !== undefined && +m[4] === 0)) return null; return [m[1], m[2], m[3]].map(v => (+v).toString(16).padStart(2, "0")).join("").toUpperCase(); };
async function toDocx(root, title) {
  const media = [], rels = [], nums = [], cmIds = []; let body = "", relN = 10, picN = 1;
  const BLOCK = { P: "Normal", DIV: "Normal", H1: "Title", H2: "Heading1", H3: "Heading2", H4: "Heading3", BLOCKQUOTE: "Quote", PRE: "Code" };
  const align = el => ({ center: "center", right: "right", end: "right", justify: "both" })[getComputedStyle(el).textAlign] || "";
  async function imgRun(img) {
    let src = img.src, type = "png", bytes;
    const r = img.getBoundingClientRect(), z = zoom || 1, wpx = Math.max(8, r.width / z), hpx = Math.max(8, r.height / z);
    try { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext("2d");
      const jpg = /^data:image\/jpe?g/.test(src); if (jpg) { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); } x.drawImage(img, 0, 0); type = jpg ? "jpeg" : "png";
      bytes = new Uint8Array(await (await new Promise(ok => c.toBlob(ok, "image/" + type, .9))).arrayBuffer()); } catch { return ""; }
    const id = "rId" + relN++, fn = `image${picN}.${type === "jpeg" ? "jpg" : "png"}`; media.push({ name: "word/media/" + fn, data: bytes }); rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${fn}"/>`);
    const cx = Math.round(wpx * 9525), cy = Math.round(hpx * 9525), n = picN++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="${fn}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
  async function runs(el, blockEl) {
    let out = "";
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { if (!n.nodeValue) continue; const p = n.parentElement, cs = getComputedStyle(p), bcs = getComputedStyle(blockEl);
        // Word wants these in a fixed order: rFonts, b, i, strike, color, sz, u, shd, vertAlign
        const fam = cs.fontFamily.split(",")[0].replace(/['"]/g, "").trim(), bfam = bcs.fontFamily.split(",")[0].replace(/['"]/g, "").trim();
        let und = false, str = false, a = p; while (a && a !== blockEl.parentElement) { const d = getComputedStyle(a).textDecorationLine || ""; if (d.includes("underline")) und = true; if (d.includes("line-through")) str = true; if (a === blockEl) break; a = a.parentElement; }
        let hl = null, q = p; while (q && q !== blockEl) { const h = hex(getComputedStyle(q).backgroundColor); if (h) { hl = h; break; } q = q.parentElement; }
        const col = hex(cs.color), sz = Math.round(parseFloat(cs.fontSize) * .75 * 2);
        let pr = "";
        if (fam && (fam !== bfam || BLOCK[blockEl.tagName] === "Normal" || blockEl.tagName === "LI" || /^T[DH]$/.test(blockEl.tagName))) pr += `<w:rFonts w:ascii="${X(fam)}" w:hAnsi="${X(fam)}" w:cs="${X(fam)}"/>`;
        if (+cs.fontWeight >= 600) pr += "<w:b/>"; if (cs.fontStyle === "italic") pr += "<w:i/>"; if (str) pr += "<w:strike/>";
        if (col && col !== "111111") pr += `<w:color w:val="${col}"/>`;
        if (sz) pr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
        if (und) pr += `<w:u w:val="single"/>`; if (hl) pr += `<w:shd w:val="clear" w:color="auto" w:fill="${hl}"/>`;
        if (p.closest("sup")) pr += `<w:vertAlign w:val="superscript"/>`; else if (p.closest("sub")) pr += `<w:vertAlign w:val="subscript"/>`;
        const parts = n.nodeValue.replace(/\s+/g, blockEl.tagName === "PRE" ? "$&" : " ").split("\n");
        parts.forEach((t, k) => { if (k) out += "<w:r><w:br/></w:r>"; if (t) out += `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ""}<w:t xml:space="preserve">${X(t)}</w:t></w:r>`; });
      } else if (n.nodeType === 1) {
        if (n.tagName === "BR") out += "<w:r><w:br/></w:r>";
        else if (n.tagName === "IMG") out += await imgRun(n);
        else if (n.classList?.contains("cmt") && meta.comments[n.dataset.c]) { const k = cmIds.indexOf(n.dataset.c) >= 0 ? cmIds.indexOf(n.dataset.c) : cmIds.push(n.dataset.c) - 1;   // a real Word comment
          out += `<w:commentRangeStart w:id="${k}"/>${await runs(n, blockEl)}<w:commentRangeEnd w:id="${k}"/><w:r><w:commentReference w:id="${k}"/></w:r>`; }
        else if (!["UL", "OL", "TABLE"].includes(n.tagName)) out += await runs(n, blockEl);
      }
    }
    return out;
  }
  const para = (style, inner, extra = "") => `<w:p><w:pPr>${style && style !== "Normal" ? `<w:pStyle w:val="${style}"/>` : ""}${extra}</w:pPr>${inner}</w:p>`;
  async function list(el, lvl, numId) {
    let out = ""; const check = el.classList.contains("check"), ordered = el.tagName === "OL";
    if (numId == null && !check) { numId = nums.length + 3; nums.push(ordered ? 1 : 0); }
    for (const li of el.children) { if (li.tagName !== "LI") continue;
      const pre = check ? `<w:r><w:t xml:space="preserve">${li.classList.contains("done") ? "☑" : "☐"} </w:t></w:r>` : "";
      out += para("ListParagraph", pre + await runs(li, li), check ? `<w:ind w:left="${360 + lvl * 360}"/>` : `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${numId}"/></w:numPr>`);
      for (const sub of li.children) if (sub.tagName === "UL" || sub.tagName === "OL") out += await list(sub, Math.min(lvl + 1, 2), sub.tagName === el.tagName && !sub.classList.contains("check") ? numId : null); }
    return out;
  }
  async function blocks(parent) {
    let out = "";
    for (const el of parent.children) {
      const t = el.tagName;
      if (t === "UL" || t === "OL") out += await list(el, 0, null);
      else if (t === "TABLE") {
        const rows = [...el.rows], cols = Math.max(...rows.map(r => r.cells.length), 1), w = Math.round(9360 / cols);
        out += `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(b => `<w:${b} w:val="single" w:sz="4" w:color="9AA7B8"/>`).join("")}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>`;
        for (const r of rows) { out += "<w:tr>"; for (const c of r.cells) { const sh = c.tagName === "TH" ? `<w:shd w:val="clear" w:color="auto" w:fill="EEF2F7"/>` : ""; const span = c.colSpan > 1 ? `<w:gridSpan w:val="${c.colSpan}"/>` : "";
            const inner = c.querySelector("p,h1,h2,h3,h4,ul,ol") ? await blocks(c) : para("", await runs(c, c), align(c) ? `<w:jc w:val="${align(c)}"/>` : "");
            out += `<w:tc><w:tcPr><w:tcW w:w="${w * (c.colSpan || 1)}" w:type="dxa"/>${span}${sh}</w:tcPr>${inner || "<w:p/>"}</w:tc>`; } out += "</w:tr>"; }
        out += "</w:tbl>" + para("", "");
      }
      else if (t === "HR") out += para("", "", `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="1" w:color="9AA7B8"/></w:pBdr>`);
      else if (el.classList.contains("pb")) out += `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
      else if (t === "IMG") out += para("", await imgRun(el));
      else { const st = BLOCK[t] || "Normal", a = align(el), ind = parseFloat(el.style.marginLeft) || parseFloat(el.style.paddingLeft) || 0;
        if (t === "DIV" && el.querySelector(":scope > p, :scope > h1, :scope > h2, :scope > ul, :scope > table")) { out += await blocks(el); continue; }
        out += para(st, await runs(el, el), (ind ? `<w:ind w:left="${Math.round(ind * 15)}"/>` : "") + (a ? `<w:jc w:val="${a}"/>` : "")); }
    }
    return out;
  }
  body = await blocks(root);
  // header / footer with real Word page-number fields, and the comments
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const fld = code => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const hfp = t => `<w:p><w:pPr><w:jc w:val="center"/></w:pPr>${String(t).split(/(\{page\}|\{pages\})/).filter(Boolean).map(s => s === "{page}" ? fld("PAGE") : s === "{pages}" ? fld("NUMPAGES") : `<w:r><w:rPr><w:color w:val="555555"/><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve">${X(s)}</w:t></w:r>`).join("")}</w:p>`;
  const extra = [], ctypes = []; let refs = "";
  if (meta.header) { extra.push({ name: "word/header1.xml", data: new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${W}>${hfp(meta.header)}</w:hdr>`) }); rels.push(`<Relationship Id="rIdHdr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>`); ctypes.push(`<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`); refs += `<w:headerReference w:type="default" r:id="rIdHdr"/>`; }
  if (meta.footer) { extra.push({ name: "word/footer1.xml", data: new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${W}>${hfp(meta.footer)}</w:ftr>`) }); rels.push(`<Relationship Id="rIdFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>`); ctypes.push(`<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>`); refs += `<w:footerReference w:type="default" r:id="rIdFtr"/>`; }
  if (cmIds.length) { extra.push({ name: "word/comments.xml", data: new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments ${W}>${cmIds.map((id, k) => { const c = meta.comments[id]; return `<w:comment w:id="${k}" w:author="${X(c.by || "Secretary")}" w:date="${X(c.at.replace(/\.\d+Z$/, "Z"))}" w:initials="${X((c.by || "S")[0])}"><w:p><w:r><w:t xml:space="preserve">${X(c.text || "(no words yet)")}${c.done ? " (resolved)" : ""}</w:t></w:r></w:p></w:comment>`; }).join("")}</w:comments>`) });
    rels.push(`<Relationship Id="rIdCm" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>`); ctypes.push(`<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>`); }
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr>${refs}<w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const sty = (id, nm, rpr, ppr = "", basedOn = "Normal") => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nm}"/><w:basedOn w:val="${basedOn}"/><w:next w:val="Normal"/><w:qFormat/>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}<w:rPr>${rpr}</w:rPr></w:style>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
  ${sty("Title", "Title", `<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:b/><w:sz w:val="52"/>`, `<w:spacing w:after="200"/>`)}
  ${sty("Heading1", "heading 1", `<w:b/><w:color w:val="1F3B63"/><w:sz w:val="36"/>`, `<w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/>`)}
  ${sty("Heading2", "heading 2", `<w:b/><w:color w:val="1F3B63"/><w:sz w:val="28"/>`, `<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>`)}
  ${sty("Heading3", "heading 3", `<w:b/><w:color w:val="333344"/><w:sz w:val="24"/>`, `<w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/>`)}
  ${sty("Quote", "Quote", `<w:i/><w:color w:val="334455"/>`, `<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="99AABB"/></w:pBdr><w:ind w:left="360"/>`)}
  ${sty("Code", "Code", `<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/>`, `<w:shd w:val="clear" w:color="auto" w:fill="F3F5F8"/>`)}
  ${sty("ListParagraph", "List Paragraph", "", `<w:spacing w:after="40"/><w:contextualSpacing/>`)}</w:styles>`;
  const lvl = (i, fmt, txt) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${txt}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr>${fmt === "bullet" ? `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr>` : ""}</w:lvl>`;
  const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvl(0, "bullet", "•")}${lvl(1, "bullet", "◦")}${lvl(2, "bullet", "▪")}</w:abstractNum>
  <w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvl(0, "decimal", "%1.")}${lvl(1, "lowerLetter", "%2.")}${lvl(2, "lowerRoman", "%3.")}</w:abstractNum>
  ${nums.map((a, k) => `<w:num w:numId="${k + 3}"><w:abstractNumId w:val="${a}"/>${a === 1 ? `<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>` : ""}</w:num>`).join("")}</w:numbering>`;
  const enc = s => new TextEncoder().encode(s);
  const files = [
    { name: "[Content_Types].xml", data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>${ctypes.join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`) },
    { name: "_rels/.rels", data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`) },
    { name: "docProps/core.xml", data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(title)}</dc:title><dc:creator>Secretary</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</dcterms:created></cp:coreProperties>`) },
    { name: "word/_rels/document.xml.rels", data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>${rels.join("")}</Relationships>`) },
    { name: "word/document.xml", data: enc(doc) }, { name: "word/styles.xml", data: enc(styles) }, { name: "word/numbering.xml", data: enc(numbering) }, ...media, ...extra];
  return zip(files);
}
// a plain (stored) zip: Word reads it fine
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const parts = [], central = []; let off = 0; const enc = new TextEncoder();
  for (const f of files) { const nm = enc.encode(f.name), c = crc32(f.data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true); h.setUint32(14, c, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(h.buffer), nm, f.data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint32(16, c, true); ch.setUint32(20, f.data.length, true); ch.setUint32(24, f.data.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nm); off += 30 + nm.length + f.data.length; }
  const cs = central.reduce((t, p) => t + p.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((t, p) => t + p.length, 0)); let k = 0; for (const p of all) { out.set(p, k); k += p.length; } return out;
}

// ------------------------------------------------------------------ commands
SEC.commands(TAB, [
  { id: "dnew", label: "New document", short: "New", icon: "📄", top: true, words: "blank start", run: () => { if (!confirm("Start a new document? (Undo brings this one back.)")) return; flush(); ed.innerHTML = "<h1>Untitled</h1><p><br></p>"; name = "Untitled"; $("#dn").value = name; step("New document"); } },
  { id: "dopen", label: "Open a Word file, web page or text", short: "Open", icon: "📂", top: true, keys: "Ctrl+O", words: "docx word import load", run: () => $("#dfile").click() },
  { id: "dsave", label: "Save as Word, PDF, web page or text", short: "Save", icon: "💾", top: true, keys: "Ctrl+S", words: "export docx pdf download", run: saveDialog },
  { id: "dprint", label: "Print or save as PDF", short: "", icon: "🖨", top: true, words: "pdf print", run: printPdf },
  { id: "dfind", label: "Find and replace", short: "", icon: "🔎", top: true, sepBefore: true, keys: "Ctrl+H", words: "search replace", run: findReplace },
  { id: "dxray", label: "X-ray: see the style of every paragraph", short: "", icon: "👁", words: "styles reveal formatting", run: () => $("#dxr").click() },
  { id: "dtable", label: "Insert a table", icon: "▦", words: "grid", run: table },
  { id: "dpic", label: "Insert a picture", icon: "🖼", words: "image photo", run: picture },
  { id: "dlink", label: "Insert a link", icon: "🔗", words: "url web", run: link },
  { id: "dcheck", label: "Checklist", icon: "☑", words: "todo tasks tick", run: checklist },
  ...STYLES.map(([t, n]) => ({ id: "dst-" + t, label: "Style: " + n, icon: "¶", words: "heading paragraph format", run: () => block(t) })),
  { id: "dzin", label: "Zoom in", icon: "＋", run: () => setZoom(zoom * 1.15) }, { id: "dzout", label: "Zoom out", icon: "－", run: () => setZoom(zoom / 1.15) }, { id: "dzfit", label: "Zoom 100%", icon: "⤢", run: () => setZoom(1) },
]);
SEC.ready(TAB, {
  mount, snapshot: snap, restore,
  toolbar(el) { el.innerHTML = `<button class="cb" data-z="-">－</button><span id="dzl" style="min-width:44px;text-align:center">${Math.round(zoom * 100)}%</span><button class="cb" data-z="+">＋</button>`; el.onclick = e => { const z = e.target.closest("[data-z]")?.dataset.z; if (z) setZoom(z === "+" ? zoom * 1.15 : zoom / 1.15); }; },
  key(e) { const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === "o") { e.preventDefault(); $("#dfile").click(); } if ((e.ctrlKey || e.metaKey) && k === "s") { e.preventDefault(); saveDialog(); } if ((e.ctrlKey || e.metaKey) && k === "h") { e.preventDefault(); findReplace(); } },
});
window.SEC_DOCS = { toDocx: () => toDocx(ed, name), ed: () => ed };
