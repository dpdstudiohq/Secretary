// dpd_md.jslib: Claude's words, formatted the way they read in the Claude app (24 Nov, the user: "can you figure out some way to have it
// beautifully formatted like it is here… line breaks and bullet points… just your text").
// window.DPDmd(text) -> safe HTML. Everything is escaped first; then a small Markdown subset is turned on:
//   # / ## / ### headings · - * • bullets (indent two spaces to nest) · 1. numbered lists · blank line = new paragraph · single line break kept
//   **bold** · *italic* · `code` · [words](https://link) · > quote · --- rule · simple | tables |
// Use: el.innerHTML = DPDmd(text), inside an element with class "dpdmd" (the styles below).
(() => {
  if (window.DPDmd) return;
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const inline = s => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s.,;:!?)]|$)/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|\.\/)[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

  function md(text) {
    const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
    let out = "", para = [], stack = [];               // stack of open lists: {type, indent}
    const flushPara = () => { if (para.length) { out += `<p>${para.map(inline).join("<br>")}</p>`; para = []; } };
    const closeLists = (to = 0) => { while (stack.length > to) { const l = stack.pop(); out += `</li></${l.type}>`; } };
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i], line = raw.trimEnd();
      if (!line.trim()) { flushPara(); continue; }
      let m;
      if ((m = line.match(/^\s*(#{1,3})\s+(.*)$/))) { flushPara(); closeLists(); out += `<h${m[1].length + 2}>${inline(m[2])}</h${m[1].length + 2}>`; continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { flushPara(); closeLists(); out += "<hr>"; continue; }
      if ((m = line.match(/^\s*>\s?(.*)$/))) { flushPara(); closeLists(); out += `<blockquote>${inline(m[1])}</blockquote>`; continue; }
      if (/^\s*\|.*\|\s*$/.test(line)) {                 // table: header row, |---| row, body rows
        flushPara(); closeLists();
        const rows = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]); i--;
        const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
        const body = rows.filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r));
        out += `<table>${body.map((r, k) => `<tr>${cells(r).map(c => k ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join("")}</tr>`).join("")}</table>`;
        continue; }
      if ((m = raw.match(/^(\s*)([-*•]|\d+[.)])\s+(.*)$/))) {
        flushPara();
        const indent = m[1].replace(/\t/g, "  ").length, type = /\d/.test(m[2]) ? "ol" : "ul";
        while (stack.length && stack[stack.length - 1].indent > indent) closeLists(stack.length - 1);
        const top = stack[stack.length - 1];
        if (!top || indent > top.indent) { const start = type === "ol" ? parseInt(m[2], 10) : 1; out += `<${type}${start > 1 ? ` start="${start}"` : ""}><li>`; stack.push({ type, indent }); }
        else if (top.type !== type) { closeLists(stack.length - 1); out += `<${type}><li>`; stack.push({ type, indent }); }
        else out += "</li><li>";
        out += inline(m[3]); continue; }
      if (stack.length && /^\s{2,}\S/.test(raw)) { out += "<br>" + inline(line.trim()); continue; }   // a wrapped list line
      closeLists(); para.push(line.trim());
    }
    flushPara(); closeLists();
    return out;
  }
  window.DPDmd = md;

  const st = document.createElement("style");
  st.textContent = `.dpdmd{font:15px/1.6 "Segoe UI",system-ui,sans-serif;color:inherit}
.dpdmd p{margin:0 0 .7em}.dpdmd p:last-child{margin-bottom:0}
.dpdmd ul,.dpdmd ol{margin:.2em 0 .8em;padding-left:1.5em}.dpdmd li{margin:.28em 0;padding-left:.15em}
.dpdmd li>ul,.dpdmd li>ol{margin:.25em 0 .3em}.dpdmd ul{list-style:disc}.dpdmd ul ul{list-style:circle}
.dpdmd h3,.dpdmd h4,.dpdmd h5{margin:.9em 0 .4em;font-weight:700;line-height:1.3}.dpdmd h3{font-size:1.15em}.dpdmd h4{font-size:1.05em}.dpdmd h5{font-size:1em}
.dpdmd>:first-child{margin-top:0}.dpdmd b{font-weight:700}
.dpdmd code{font:13px Consolas,monospace;background:#8882;padding:1px 5px;border-radius:5px}
.dpdmd a{color:var(--acc,#39d0d8)}.dpdmd hr{border:0;border-top:1px solid var(--t-line,#2c3646);margin:.9em 0}
.dpdmd blockquote{margin:.4em 0 .8em;padding:.2em .9em;border-left:3px solid var(--acc,#39d0d8);opacity:.9}
.dpdmd table{border-collapse:collapse;margin:.3em 0 .9em;font-size:.93em}.dpdmd th,.dpdmd td{border:1px solid var(--t-line,#2c3646);padding:5px 9px;text-align:left;vertical-align:top}
.dpdmd th{background:#8881}`;
  document.head.appendChild(st);
})();
