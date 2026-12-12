// Secretary · Sheets tab v1 (24 Nov 2026). The user: "everything the big guys have… fun and easy… be as creative as you can".
// What people hate in Excel and our answer:
//  - Surprise conversions (1-2 becomes a date, 00123 loses its zeros): here what you type stays exactly as typed unless it's
//    plainly a number, money ($1,200) or a percent (15%).
//  - Cryptic errors: every error says in words what went wrong, and where.
//  - Formulas nobody can read: the line under the formula bar says what the formula does in plain words.
//  - Point, don't type: while writing a formula, click cells to put them in.
// Also: Σ quick sum, sort, bold/colours/number formats, column widths, many sheets, charts (bar/line/pie) you drag around,
// sum/average/count of what you pick, Excel and CSV files (SheetJS CE 0.20.3, Apache-2.0). Every change is a history step.
const SEC = window.SEC, esc = SEC.esc, TAB = "sheets";
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const DRAFT = "dpd.secretary.sheets.draft";

// ------------------------------------------------------------------ addresses
const colName = c => { let s = ""; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; } return s; };
const colNum = s => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const addr = (c, r) => colName(c) + (r + 1);
const parseAddr = a => { const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(a); return m ? [colNum(m[1]), +m[2] - 1] : null; };

// ------------------------------------------------------------------ the workbook
const newSheet = n => ({ id: uid(), name: n, cells: {}, cw: {}, rows: 100, cols: 26, charts: [] });
let D = { name: "Untitled sheet", sheets: [newSheet("Sheet1")], cur: 0 };
const sh = () => D.sheets[D.cur];
let sel = { a: [0, 0], b: [0, 0] }, editing = null;           // editing: {c, r, input}
const snap = () => structuredClone({ D, sel });
function restore(st) { D = structuredClone(st.D); sel = st.sel; editing = null; recalc(); drawAll(); }
function step(label) { SEC.hist.push(TAB, label, snap()); try { localStorage.setItem(DRAFT, JSON.stringify(D)); } catch {} }

// ------------------------------------------------------------------ what you type: kept as typed unless it is plainly a number
function typed(raw) {
  const s = String(raw ?? "").trim();
  if (s === "") return { k: "blank" };
  if (s[0] === "=") return { k: "f" };
  if (/^(TRUE|FALSE)$/i.test(s)) return { k: "v", v: /^t/i.test(s) };
  let m = /^([-+]?)\$\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)$/.exec(s); if (m) return { k: "v", v: +(m[1] + m[2].replace(/,/g, "")), nf: "cur" };
  m = /^([-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s?%$/.exec(s); if (m) return { k: "v", v: +m[1].replace(/,/g, "") / 100, nf: "pct" };
  if (/^[-+]?(?:0|[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)(?:\.\d+)?$/.test(s) || /^[-+]?0?\.\d+$/.test(s) || /^[-+]?\d+(\.\d+)?e[-+]?\d+$/i.test(s)) return { k: "v", v: +s.replace(/,/g, "") };
  return { k: "v", v: String(raw) };                              // "00123", "1-2", "3/4" stay text, exactly as typed
}

// ------------------------------------------------------------------ formulas: tokens -> tree -> value; errors carry plain words
class Err { constructor(code, msg) { this.code = code; this.msg = msg; } toString() { return this.code; } }
const isErr = v => v instanceof Err;
function tokens(src) {
  const t = [], re = /\s*(?:(\d+(?:\.\d+)?(?:[eE][-+]?\d+)?%?)|("(?:[^"]|"")*")|((?:'[^']+'|[A-Za-z_][\w.]*)!)?(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?)(?![\w(])|([A-Za-z_][\w.]*)\s*(?=\()|(TRUE|FALSE)\b|(<=|>=|<>|[-+*/^&=<>(),:%;]))/iy;
  let m, i = 0; src = src.trim();
  while (i < src.length) { re.lastIndex = i; m = re.exec(src); if (!m || m.index !== i) { if (/^\s+$/.test(src.slice(i))) break; throw new Err("#NAME?", `I don't understand "${src.slice(i, i + 12)}"`); }
    i = re.lastIndex;
    if (m[1]) t.push(m[1].endsWith("%") ? { t: "num", v: +m[1].slice(0, -1) / 100 } : { t: "num", v: +m[1] });
    else if (m[2]) t.push({ t: "str", v: m[2].slice(1, -1).replace(/""/g, '"') });
    else if (m[4]) t.push({ t: "ref", sheet: m[3] ? m[3].slice(0, -1).replace(/^'|'$/g, "") : null, v: m[4].toUpperCase() });
    else if (m[5]) t.push({ t: "fn", v: m[5].toUpperCase() });
    else if (m[6]) t.push({ t: "bool", v: m[6].toUpperCase() === "TRUE" });
    else if (m[7]) t.push({ t: "op", v: m[7] === ";" ? "," : m[7] });
    else if (/^[A-Za-z_]/.test(src.slice(m.index).trim())) throw new Err("#NAME?", `"${src.slice(m.index).trim().split(/\W/)[0]}" isn't a function or a cell I know`);
  }
  return t;
}
function parse(src) {
  const T = tokens(src); let p = 0;
  const peek = () => T[p], eat = v => { const x = T[p]; if (!x || (v && x.v !== v)) throw new Err("#VALUE!", v ? `Missing "${v}" in the formula` : "The formula ends too soon"); p++; return x; };
  const bin = (next, ops) => () => { let a = next(); while (peek()?.t === "op" && ops.includes(peek().v)) { const op = eat().v; a = { t: "bin", op, a, b: next() }; } return a; };
  const prim = () => {
    const x = peek(); if (!x) throw new Err("#VALUE!", "The formula ends too soon");
    if (x.t === "op" && x.v === "-") { eat(); return { t: "neg", a: pow() }; } if (x.t === "op" && x.v === "+") { eat(); return pow(); }
    if (x.t === "op" && x.v === "(") { eat(); const e = cmp(); eat(")"); return e; }
    if (x.t === "num" || x.t === "str" || x.t === "bool") { eat(); return x; }
    if (x.t === "ref") { eat(); const [a, b] = x.v.split(":"); return b ? { t: "range", sheet: x.sheet, a, b } : { t: "ref", sheet: x.sheet, a }; }
    if (x.t === "fn") { eat(); eat("("); const args = []; if (peek()?.v !== ")") { do { args.push(peek()?.v === "," || peek()?.v === ")" ? { t: "blank" } : cmp()); } while (peek()?.v === "," && eat()); } eat(")"); return { t: "fn", name: x.v, args }; }
    throw new Err("#VALUE!", `Unexpected "${x.v}"`);
  };
  const pct = () => { let a = prim(); while (peek()?.v === "%") { eat(); a = { t: "bin", op: "/", a, b: { t: "num", v: 100 } }; } return a; };
  const pow = bin(pct, ["^"]), mul = bin(pow, ["*", "/"]), add = bin(mul, ["+", "-"]), cat = bin(add, ["&"]), cmp = bin(cat, ["=", "<>", "<", ">", "<=", ">="]);
  const e = cmp(); if (p < T.length) throw new Err("#VALUE!", `Something extra after the formula: "${T[p].v}"`); return e;
}
const parsed = new Map();                                        // formula text -> tree (or Err)
function tree(f) { if (!parsed.has(f)) { try { parsed.set(f, parse(f.slice(1))); } catch (e) { parsed.set(f, isErr(e) ? e : new Err("#VALUE!", String(e.message || e))); } } return parsed.get(f); }

// values: number | string | boolean | Err | null (blank) | {range: 2D array}
let VAL = new Map(), BUSY = new Set();
const sheetBy = n => n ? D.sheets.find(s => s.name.toLowerCase() === n.toLowerCase()) : null;
function cellVal(s, a) {
  const key = s.id + "!" + a; if (VAL.has(key)) return VAL.get(key);
  const c = s.cells[a]; if (!c || c.v === "" || c.v == null) return null;
  const ty = typed(c.v); if (ty.k !== "f") return ty.v;
  if (BUSY.has(key)) return new Err("#CYCLE!", `${a} ends up depending on itself`);
  BUSY.add(key); let v;
  try { const t = tree(c.v); v = isErr(t) ? t : ev(t, s); if (v && v.range) v = v.range[0]?.[0] ?? null; } catch (e) { v = isErr(e) ? e : new Err("#VALUE!", String(e.message || e)); }
  BUSY.delete(key); VAL.set(key, v); return v;
}
function rangeVals(s, a, b) {
  const p = parseAddr(a), q = parseAddr(b); if (!p || !q) throw new Err("#REF!", `${a}:${b} isn't a range`);
  const out = []; for (let r = Math.min(p[1], q[1]); r <= Math.max(p[1], q[1]); r++) { const row = []; for (let c = Math.min(p[0], q[0]); c <= Math.max(p[0], q[0]); c++) row.push(cellVal(s, addr(c, r))); out.push(row); } return out;
}
const num = (v, where) => { if (isErr(v)) throw v; if (v == null || v === "") return 0; if (typeof v === "boolean") return +v; if (typeof v === "number") return v; const n = typed(v); if (typeof n.v === "number") return n.v; throw new Err("#VALUE!", `"${v}" is text, not a number${where ? " (" + where + ")" : ""}`); };
const str = v => { if (isErr(v)) throw v; if (v == null) return ""; if (typeof v === "boolean") return v ? "TRUE" : "FALSE"; if (typeof v === "number") return fmtNum(v, "gen"); return String(v); };
const flat = vs => vs.flatMap(v => v && v.range ? v.range.flat() : [v]);
const nums = vs => flat(vs).filter(v => { if (isErr(v)) throw v; return typeof v === "number"; });
function crit(c) { const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)); const op = m[1] || "=", rv = m[2], n = typed(rv).v; const isN = typeof n === "number" && rv !== "";
  return v => { if (v == null) v = ""; if (isN && typeof v === "number") return { "=": v === n, "<>": v !== n, "<": v < n, ">": v > n, "<=": v <= n, ">=": v >= n }[op];
    const a = String(v).toLowerCase(), b = rv.toLowerCase(); if (op === "=" && /[*?]/.test(b)) return new RegExp("^" + b.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$").test(a); return { "=": a === b, "<>": a !== b, "<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b }[op]; }; }
const serial = d => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5;
const fromSerial = n => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5);
const FN = {
  SUM: a => nums(a).reduce((t, x) => t + x, 0), AVERAGE: a => { const n = nums(a); if (!n.length) throw new Err("#DIV/0!", "AVERAGE has no numbers to average"); return n.reduce((t, x) => t + x, 0) / n.length; },
  MIN: a => { const n = nums(a); return n.length ? Math.min(...n) : 0; }, MAX: a => { const n = nums(a); return n.length ? Math.max(...n) : 0; },
  MEDIAN: a => { const n = nums(a).sort((x, y) => x - y); if (!n.length) throw new Err("#NUM!", "MEDIAN has no numbers"); const k = n.length >> 1; return n.length % 2 ? n[k] : (n[k - 1] + n[k]) / 2; },
  COUNT: a => nums(a).length, COUNTA: a => flat(a).filter(v => v != null && v !== "").length, COUNTBLANK: a => flat(a).filter(v => v == null || v === "").length,
  ROUND: ([x, d]) => { const k = 10 ** num(d ?? 0); return Math.round(num(x) * k) / k; }, ROUNDUP: ([x, d]) => { const k = 10 ** num(d ?? 0), v = num(x); return Math.sign(v) * Math.ceil(Math.abs(v) * k) / k; }, ROUNDDOWN: ([x, d]) => { const k = 10 ** num(d ?? 0), v = num(x); return Math.sign(v) * Math.floor(Math.abs(v) * k) / k; },
  INT: ([x]) => Math.floor(num(x)), ABS: ([x]) => Math.abs(num(x)), SQRT: ([x]) => { const v = num(x); if (v < 0) throw new Err("#NUM!", "Can't take the square root of a negative number"); return Math.sqrt(v); },
  POWER: ([x, y]) => num(x) ** num(y), MOD: ([x, y]) => { const d = num(y); if (!d) throw new Err("#DIV/0!", "MOD divides by zero"); const v = num(x); return v - d * Math.floor(v / d); }, PI: () => Math.PI,
  IF: ([c, a, b]) => (c && c.range ? c.range[0][0] : c) && !isErr(c) ? (a ?? true) : (b ?? false), IFERROR: ([v, alt]) => isErr(v) ? alt : v,
  AND: a => flat(a).every(v => !!num(v)), OR: a => flat(a).some(v => !!num(v)), NOT: ([x]) => !num(x),
  SUMIF: ([r, c, s]) => { const f = crit(c), rv = r.range.flat(), sv = (s || r).range.flat(); return rv.reduce((t, v, i) => t + (f(v) && typeof sv[i] === "number" ? sv[i] : 0), 0); },
  COUNTIF: ([r, c]) => { const f = crit(c); return r.range.flat().filter(f).length; },
  AVERAGEIF: ([r, c, s]) => { const f = crit(c), rv = r.range.flat(), sv = (s || r).range.flat(), n = sv.filter((v, i) => f(rv[i]) && typeof v === "number"); if (!n.length) throw new Err("#DIV/0!", "AVERAGEIF found nothing to average"); return n.reduce((t, x) => t + x, 0) / n.length; },
  VLOOKUP: ([v, r, k, approx]) => { const rows = r.range, col = num(k) - 1; if (col < 0 || col >= rows[0].length) throw new Err("#REF!", `VLOOKUP asks for column ${col + 1} but the range has ${rows[0].length}`);
    if (approx === true || (typeof approx === "number" && approx)) { let hit = null; for (const row of rows) { if (row[0] != null && row[0] <= v) hit = row; else if (row[0] != null) break; } if (!hit) throw new Err("#N/A", `Nothing at or below ${str(v)}`); return hit[col]; }
    const row = rows.find(row => String(row[0] ?? "").toLowerCase() === String(v ?? "").toLowerCase()); if (!row) throw new Err("#N/A", `"${str(v)}" isn't in the first column`); return row[col]; },
  XLOOKUP: ([v, a, b, nf]) => { const av = a.range.flat(), bv = b.range.flat(), i = av.findIndex(x => String(x ?? "").toLowerCase() === String(v ?? "").toLowerCase()); if (i < 0) { if (nf !== undefined) return nf; throw new Err("#N/A", `"${str(v)}" wasn't found`); } return bv[i]; },
  CONCAT: a => flat(a).map(str).join(""), CONCATENATE: a => flat(a).map(str).join(""), TEXTJOIN: ([sep, skip, ...r]) => flat(r).filter(v => !(skip && (v == null || v === ""))).map(str).join(str(sep)),
  LEN: ([x]) => str(x).length, UPPER: ([x]) => str(x).toUpperCase(), LOWER: ([x]) => str(x).toLowerCase(), PROPER: ([x]) => str(x).toLowerCase().replace(/\b\w/g, c => c.toUpperCase()), TRIM: ([x]) => str(x).trim().replace(/\s+/g, " "),
  LEFT: ([x, n]) => str(x).slice(0, n == null ? 1 : num(n)), RIGHT: ([x, n]) => { const s = str(x), k = n == null ? 1 : num(n); return k ? s.slice(-k) : ""; }, MID: ([x, s, n]) => str(x).substr(num(s) - 1, num(n)),
  FIND: ([f, x, s]) => { const i = str(x).indexOf(str(f), (s ? num(s) : 1) - 1); if (i < 0) throw new Err("#VALUE!", `"${str(f)}" isn't in the text`); return i + 1; }, SUBSTITUTE: ([x, a, b]) => str(x).split(str(a)).join(str(b)),
  VALUE: ([x]) => num(x), TEXT: ([x, f]) => { const v = num(x), F = str(f); if (/%/.test(F)) return fmtNum(v, "pct"); if (/\$/.test(F)) return fmtNum(v, "cur"); if (/0\.00/.test(F)) return fmtNum(v, "num2"); if (/y/i.test(F)) return fmtNum(v, "date"); return fmtNum(v, "gen"); },
  TODAY: () => serial(new Date()), NOW: () => (Date.now() - Date.UTC(1899, 11, 30) - new Date().getTimezoneOffset() * 6e4) / 864e5,
  YEAR: ([x]) => fromSerial(num(x)).getUTCFullYear(), MONTH: ([x]) => fromSerial(num(x)).getUTCMonth() + 1, DAY: ([x]) => fromSerial(num(x)).getUTCDate(),
  DATE: ([y, m, d]) => serial(new Date(num(y), num(m) - 1, num(d))),
  PMT: ([r, n, pv, fv, ty]) => { const R = num(r), N = num(n), P = num(pv), F = num(fv ?? 0), T = num(ty ?? 0); if (!R) return -(P + F) / N; const q = (1 + R) ** N; return -(R * (P * q + F)) / ((1 + R * T) * (q - 1)); },
};
const LAZY = new Set(["IF", "IFERROR"]);
function ev(n, s) {
  switch (n.t) {
    case "num": case "str": case "bool": return n.v;
    case "blank": return null;
    case "ref": { const S = n.sheet ? sheetBy(n.sheet) : s; if (!S) throw new Err("#REF!", `There's no sheet called "${n.sheet}"`); const a = n.a.replace(/\$/g, ""); if (!parseAddr(a)) throw new Err("#REF!", `${a} isn't a cell`); const v = cellVal(S, a); if (isErr(v)) throw v; return v; }
    case "range": { const S = n.sheet ? sheetBy(n.sheet) : s; if (!S) throw new Err("#REF!", `There's no sheet called "${n.sheet}"`); return { range: rangeVals(S, n.a.replace(/\$/g, ""), n.b.replace(/\$/g, "")) }; }
    case "neg": return -num(ev(n.a, s));
    case "bin": { const a = ev(n.a, s), b = ev(n.b, s), A = a && a.range ? a.range[0][0] : a, B = b && b.range ? b.range[0][0] : b;
      switch (n.op) { case "+": return num(A) + num(B); case "-": return num(A) - num(B); case "*": return num(A) * num(B);
        case "/": { const d = num(B); if (!d) throw new Err("#DIV/0!", "Dividing by zero (or by an empty cell)"); return num(A) / d; }
        case "^": return num(A) ** num(B); case "&": return str(A) + str(B);
        default: { const x = typeof A === "string" ? A.toLowerCase() : A ?? 0, y = typeof B === "string" ? B.toLowerCase() : B ?? 0; return { "=": x === y, "<>": x !== y, "<": x < y, ">": x > y, "<=": x <= y, ">=": x >= y }[n.op]; } } }
    case "fn": { const f = FN[n.name]; if (!f) throw new Err("#NAME?", `There's no function called ${n.name}`);
      if (LAZY.has(n.name)) { if (n.name === "IF") { const c = ev(n.args[0], s); return (c && c.range ? c.range[0][0] : c) ? (n.args[1] ? ev(n.args[1], s) : true) : (n.args[2] ? ev(n.args[2], s) : false); }
        try { return ev(n.args[0], s); } catch (e) { if (isErr(e)) return ev(n.args[1], s); throw e; } }
      return f(n.args.map(a => ev(a, s))); }
  }
}
function recalc() { VAL = new Map(); BUSY = new Set(); for (const s of D.sheets) for (const a in s.cells) cellVal(s, a); }

// plain words for a formula (the line under the formula bar)
const SAY = { SUM: "adds up", AVERAGE: "the average of", MIN: "the smallest of", MAX: "the biggest of", COUNT: "how many numbers are in", COUNTA: "how many cells are filled in", ROUND: "rounds", IF: "if", VLOOKUP: "looks up", XLOOKUP: "looks up", SUMIF: "adds up the cells matching", COUNTIF: "counts cells matching", CONCAT: "joins", TODAY: "today's date", PMT: "the payment for a loan", MEDIAN: "the middle value of", AVERAGEIF: "the average of cells matching", IFERROR: "uses", LEN: "the length of", UPPER: "capitals of", LOWER: "small letters of" };
function say(n) {
  if (!n || isErr(n)) return ""; const r = x => { const p = parseAddr(x.replace(/\$/g, "")); return p ? x.replace(/\$/g, "") : x; };
  switch (n.t) { case "num": return String(n.v); case "str": return `"${n.v}"`; case "bool": return n.v ? "true" : "false"; case "blank": return "nothing";
    case "ref": return (n.sheet ? n.sheet + "'s " : "") + r(n.a); case "range": return (n.sheet ? n.sheet + "'s " : "") + `${r(n.a)} to ${r(n.b)}`; case "neg": return "minus " + say(n.a);
    case "bin": return `${say(n.a)} ${{ "+": "plus", "-": "minus", "*": "times", "/": "divided by", "^": "to the power of", "&": "joined with", "=": "equals", "<>": "isn't", "<": "is less than", ">": "is more than", "<=": "is at most", ">=": "is at least" }[n.op]} ${say(n.b)}`;
    case "fn": if (n.name === "IF") return `if ${say(n.args[0])}, then ${say(n.args[1])}, otherwise ${say(n.args[2])}`;
      if (n.name === "IFERROR") return `${say(n.args[0])}, or ${say(n.args[1])} if that fails`;
      if (n.name === "VLOOKUP") return `finds ${say(n.args[0])} in the first column of ${say(n.args[1])} and gives column ${say(n.args[2])}`;
      return `${SAY[n.name] || n.name.toLowerCase()} ${n.args.map(say).join(", ")}`.trim(); }
}

// ------------------------------------------------------------------ showing values
function fmtNum(v, nf) {
  if (nf === "cur") return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (nf === "pct") return (v * 100).toLocaleString(undefined, { maximumFractionDigits: 2 }) + "%";
  if (nf === "num2") return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (nf === "int") return Math.round(v).toLocaleString();
  if (nf === "date") return fromSerial(v).toLocaleDateString(undefined, { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });
  if (Number.isInteger(v)) return String(v); return String(+v.toPrecision(10));
}
function shown(s, a) {
  const c = s.cells[a]; if (!c) return { t: "" }; const v = cellVal(s, a);
  if (isErr(v)) return { t: v.code, err: v.msg };
  if (v == null) return { t: "" }; if (typeof v === "boolean") return { t: v ? "TRUE" : "FALSE", al: "center" };
  if (typeof v === "number") { const ty = typed(c.v); return { t: fmtNum(v, c.s?.nf || ty.nf || "gen"), al: "right" }; }
  return { t: v };
}

// ------------------------------------------------------------------ the page
const ui = {};
function mount(el) {
  el.innerHTML = `<style>
  #shw{display:flex;flex-direction:column;width:100%;height:100%;min-height:0}
  #shfmt{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px 12px;border-bottom:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24)}
  #shfmt .cb{height:30px;padding:0 9px;min-width:30px;justify-content:center}
  #fbar{display:flex;gap:6px;align-items:center;padding:5px 12px;border-bottom:1px solid var(--t-line,#2c3646);background:var(--t-card,#1d2430)}
  #fname{width:74px;text-align:center;font:600 13px Consolas,monospace}#finput{flex:1;font:13px Consolas,monospace}
  #fsay{padding:3px 14px 5px;font-size:12.5px;min-height:22px;color:var(--t-dim,#93a0b4);background:var(--t-card,#1d2430);border-bottom:1px solid var(--t-line,#2c3646)}
  #fsay.err{color:#ff8a80}
  #gridw{flex:1;overflow:auto;position:relative;background:#fff}
  #grid{border-collapse:separate;border-spacing:0;table-layout:fixed;font:13px "Segoe UI",Arial;color:#111}
  #grid td,#grid th{height:24px;padding:0 6px;border-right:1px solid #e1e5ea;border-bottom:1px solid #e1e5ea;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #grid th{position:sticky;top:0;background:#f3f5f8;color:#556;font:600 12px "Segoe UI";z-index:2;text-align:center;user-select:none}
  #grid tr.frz td{position:sticky;top:25px;z-index:2;background:#eaf5f6;box-shadow:inset 0 -2px 0 #7cc4c9;font-weight:600}#grid tr.frz td.rh{z-index:4}#grid th.flt{background:#cdeef0;color:#033}
  #grid td.fh{position:relative}#grid td.fh::after{content:"▾";position:absolute;right:4px;top:3px;font-size:12px;color:#0a8f96;cursor:pointer}
  #grid th.rh{position:sticky;left:0;z-index:3;width:46px}#grid td.rh{position:sticky;left:0;background:#f3f5f8;color:#556;font:600 12px "Segoe UI";text-align:center;z-index:1;user-select:none}
  #grid th .rz{position:absolute;right:-3px;top:0;bottom:0;width:7px;cursor:col-resize}
  #grid td.in{background:#d7f3f5}#grid td.cur{outline:2px solid #0aa2ab;outline-offset:-2px}#grid th.hi,#grid td.rh.hi{background:#cdeef0;color:#033}
  #grid td.er{color:#c62828;font-weight:600}
  #ced{position:absolute;z-index:6;border:2px solid #0aa2ab;font:13px "Segoe UI",Arial;padding:0 5px;outline:none;box-shadow:0 4px 14px #0003;background:#fff;color:#111}
  #shtabs{display:flex;gap:4px;align-items:center;padding:4px 12px;border-top:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24)}
  #shtabs button{height:28px;padding:0 12px;border-radius:7px;border:1px solid var(--t-line,#2c3646);background:none;cursor:pointer}#shtabs button.on{background:var(--t-acc,#39d0d8);color:#032;font-weight:700}
  #shstat{margin-left:auto;font-size:12.5px;color:var(--t-dim,#93a0b4)}
  .chart{box-sizing:border-box;position:absolute;background:#fff;border:1px solid #c9d2dd;border-radius:10px;box-shadow:0 8px 26px #0003;z-index:4;resize:both;overflow:hidden;min-width:220px;min-height:160px}
  .chart .ct{display:flex;align-items:center;gap:6px;padding:4px 8px;cursor:move;background:#f3f5f8;color:#223;font:600 12px "Segoe UI";border-bottom:1px solid #e1e5ea}
  .chart .ct button{border:0;background:none;cursor:pointer;font-size:13px;color:#445}.chart canvas{display:block}
  </style>
  <div id="shw">
    <div id="shfmt">
      <input type="text" id="shn" value="${esc(D.name)}" style="width:150px;height:30px" title="The workbook's name"><span class="sep"></span>
      <button class="cb" data-f="b" title="Bold (Ctrl+B)"><b>B</b></button><button class="cb" data-f="i" title="Italic (Ctrl+I)"><i>I</i></button>
      <button class="cb" data-f="al:left" title="Left">⯇</button><button class="cb" data-f="al:center" title="Centre">≡</button><button class="cb" data-f="al:right" title="Right">⯈</button>
      <label class="cb" title="Fill colour" style="position:relative">▧<input type="color" id="shbg" value="#fff3b0" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
      <label class="cb" title="Text colour" style="position:relative">A<input type="color" id="shfg" value="#c0392b" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
      <select id="shnf" title="How numbers look"><option value="">Number look…</option><option value="gen">As typed</option><option value="num2">1,234.50</option><option value="int">1,235</option><option value="cur">$1,234.50</option><option value="pct">12.5%</option><option value="date">Date</option></select>
      <button class="cb" data-f="clear" title="Clear the look (keeps the contents)">⌫</button><span class="sep"></span>
      <button class="cb" id="shsum" title="Quick sum: adds up the numbers above (or to the left)">Σ Sum</button>
      <button class="cb" id="shaz" title="Sort the picked rows A→Z by the first picked column">A→Z</button><button class="cb" id="shza" title="Sort Z→A">Z→A</button>
      <button class="cb" id="shch" title="Chart the picked cells">📊 Chart</button><span class="sep"></span><button class="cb" id="shfrz" title="Keep the top row in view while you scroll">📌 Freeze top row</button><button class="cb" id="shflt" title="Filter: click a column's ▾ in row 1">⏷ Filter</button><span id="shfst" class="dim" style="font-size:12.5px"></span>
      <span class="sp"></span><button class="cb" id="shmore" title="More rows">＋100 rows</button><button class="cb" id="shmorec" title="More columns">＋col</button>
    </div>
    <div id="fbar"><input id="fname" title="The picked cell (type an address like B12 to jump)"><span class="dim">ƒx</span><input id="finput" placeholder="Type a value, or = to start a formula (click cells to put them in)"></div>
    <div id="fsay"></div>
    <div id="gridw"><table id="grid"></table></div>
    <div id="shtabs"><span id="shtl" style="display:flex;gap:4px"></span><button id="shadd" title="Add a sheet">＋</button><span id="shstat"></span></div>
  </div>
  <input type="file" id="shfile" accept=".xlsx,.xls,.xlsm,.ods,.csv,.tsv,.txt" hidden>`;
  Object.assign(ui, { w: $("#gridw"), g: $("#grid"), fname: $("#fname"), fin: $("#finput"), say: $("#fsay"), tabs: $("#shtl"), stat: $("#shstat") });
  let d = null; try { d = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch {}
  if (d?.sheets?.length) D = d;
  SEC.hist.start(TAB, d ? "Your draft" : "New workbook", snap());
  recalc(); wire(); drawAll();
}

// ------------------------------------------------------------------ drawing the grid
let tds = [];
function drawAll() { drawGrid(); drawTabs(); drawSel(); drawCharts(); $("#shn") && ($("#shn").value = D.name); }
function drawGrid() {
  const s = sh(); let h = `<colgroup><col style="width:46px">${Array.from({ length: s.cols }, (_, c) => `<col style="width:${s.cw[colName(c)] || 100}px">`).join("")}</colgroup>`;
  h += `<tr><th class="rh"></th>${Array.from({ length: s.cols }, (_, c) => `<th data-c="${c}">${colName(c)}<span class="rz" data-rz="${c}"></span></th>`).join("")}</tr>`;
  for (let r = 0; r < s.rows; r++) { h += `<tr><td class="rh" data-r="${r}">${r + 1}</td>`; for (let c = 0; c < s.cols; c++) h += `<td data-a="${addr(c, r)}"></td>`; h += "</tr>"; }
  ui.g.innerHTML = h; tds = [...ui.g.querySelectorAll("td[data-a]")]; paintCells(); applyView();
}
// ------------------------------------------------------------------ v2 (24 Nov): freeze the top row, filters, formulas in plain English
function lastRow(s) { let m = 0; for (const a in s.cells) { const p = parseAddr(a); if (p && s.cells[a].v !== "" && s.cells[a].v != null) m = Math.max(m, p[1]); } return m; }
function applyView() {
  const s = sh(), rows = ui.g.rows; if (!rows?.length) return; const F = s.filters || {}, act = Object.keys(F).filter(k => F[k]?.length), last = lastRow(s); let shown = 0, total = 0;
  for (let r = 0; r < s.rows; r++) { const tr = rows[r + 1]; if (!tr) continue; tr.classList.toggle("frz", !!s.freeze && r === 0);
    let hide = false; if (act.length && r >= 1 && r <= last) { total++; for (const c of act) { const v = shown_(s, addr(+c, r)); if (F[c].includes(v)) { hide = true; break; } } if (!hide) shown++; }
    tr.style.display = hide ? "none" : ""; }
  rows[0].querySelectorAll("th[data-c]").forEach(th => th.classList.toggle("flt", !!F[th.dataset.c]?.length));
  const st = $("#shfst"); if (st) st.innerHTML = act.length ? `Filtered: showing ${shown} of ${total} rows · <a href="#" id="shfclr">clear filters</a>` : "";
  $("#shfclr")?.addEventListener("click", e => { e.preventDefault(); s.filters = {}; step("Cleared filters"); applyView(); });
  $("#shfrz")?.classList.toggle("on", !!s.freeze); $("#shflt")?.classList.toggle("on", !!s.filterMode);
  ui.g.querySelectorAll("tr:nth-child(2) td[data-a]").forEach(td => td.classList.toggle("fh", !!s.filterMode));
}
const shown_ = (s, a) => { const v = cellVal(s, a); return v == null ? "" : isErr(v) ? v.code : typeof v === "number" ? fmtNum(v, s.cells[a]?.s?.nf || typed(s.cells[a]?.v).nf || "gen") : String(v); };
function filterMenu(c, x, y) {
  const s = sh(), last = lastRow(s), vals = [...new Set(Array.from({ length: Math.max(0, last) }, (_, i) => shown_(s, addr(c, i + 1))))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), hid = new Set((s.filters ||= {})[c] || []);
  $("#fmenu")?.remove(); const m = document.createElement("div"); m.id = "fmenu"; m.style.cssText = `position:fixed;left:${x}px;top:${y}px;z-index:30;background:var(--t-card,#1d2430);border:1px solid var(--t-line,#2c3646);border-radius:10px;padding:8px;box-shadow:0 10px 30px #0009;min-width:220px;max-height:360px;overflow:auto;color:var(--t-ink,#e6ecf4)`;
  m.innerHTML = `<b style="font-size:13px">Show rows where ${esc(shown_(s, addr(c, 0)) || colName(c))} is:</b><input type="search" id="fmq" placeholder="Find…" style="width:100%;margin:6px 0"><div><a href="#" data-all="1">all</a> · <a href="#" data-all="0">none</a></div><div id="fml">${vals.map(v => `<label style="display:block;font-size:13px;padding:2px 0"><input type="checkbox" value="${esc(v)}" ${hid.has(v) ? "" : "checked"}> ${esc(v === "" ? "(empty)" : v)}</label>`).join("")}</div><div style="display:flex;gap:6px;margin-top:8px"><button class="btn go" id="fmok">Apply</button><button class="btn" id="fmx">Cancel</button></div>`;
  document.body.appendChild(m);
  $("#fmq", m).oninput = e => m.querySelectorAll("#fml label").forEach(l => l.style.display = l.textContent.toLowerCase().includes(e.target.value.toLowerCase()) ? "" : "none");
  m.querySelectorAll("[data-all]").forEach(a => a.onclick = e => { e.preventDefault(); m.querySelectorAll("#fml input").forEach(i => i.checked = a.dataset.all === "1"); });
  $("#fmx", m).onclick = () => m.remove();
  $("#fmok", m).onclick = () => { s.filters[c] = [...m.querySelectorAll("#fml input")].filter(i => !i.checked).map(i => i.value); m.remove(); step(`Filter ${colName(c)}`); applyView(); };
  setTimeout(() => document.addEventListener("mousedown", function off(e) { if (!m.contains(e.target)) { m.remove(); document.removeEventListener("mousedown", off); } }), 0);
}
// "=total of Price", "=average of C2:C9", "=B2 times C2", "=15 percent of D4" → the real formula
function english(src) {
  const s = sh(), t = src.trim().replace(/\s+/g, " "), head = n => { for (let c = 0; c < s.cols; c++) { const v = String(cellVal(s, addr(c, 0)) ?? "").trim().toLowerCase(); if (v && v === n.toLowerCase().trim()) return c; } return -1; };
  const range = w => { w = w.trim().replace(/^(the )?(column )?/i, ""); if (/^[A-Z]{1,3}\d+(:[A-Z]{1,3}\d+)?$/i.test(w)) return w.toUpperCase();
    let c = head(w); if (c < 0) c = head(w.replace(/s$/i, "")); if (c < 0 && /^[A-Z]{1,2}$/i.test(w)) c = colNum(w); if (c < 0) return null; const last = Math.max(1, lastRow(s)); return `${colName(c)}2:${colName(c)}${last + 1}`; };
  const ref = w => { w = w.trim(); if (/^[A-Z]{1,3}\d+$/i.test(w)) return w.toUpperCase(); if (/^-?\d+(\.\d+)?$/.test(w)) return w; return null; };
  let m = t.match(/^(total|sum|add up|the total|the sum)( of| up)? (.+)$/i); if (m && range(m[3])) return `=SUM(${range(m[3])})`;
  m = t.match(/^(average|mean|the average)( of)? (.+)$/i); if (m && range(m[3])) return `=AVERAGE(${range(m[3])})`;
  m = t.match(/^(biggest|largest|highest|max(imum)?)( of| in)? (.+)$/i); if (m && range(m[4])) return `=MAX(${range(m[4])})`;
  m = t.match(/^(smallest|lowest|min(imum)?)( of| in)? (.+)$/i); if (m && range(m[4])) return `=MIN(${range(m[4])})`;
  m = t.match(/^(count|how many)( of| in)? (.+)$/i); if (m && range(m[3])) return `=COUNTA(${range(m[3])})`;
  m = t.match(/^(.+?) percent of (.+)$/i); if (m && ref(m[1]) && ref(m[2])) return `=${ref(m[1])}%*${ref(m[2])}`;
  m = t.match(/^(.+?) (times|multiplied by|plus|minus|divided by|over) (.+)$/i); if (m && ref(m[1]) && ref(m[3])) return `=${ref(m[1])}${{ times: "*", "multiplied by": "*", plus: "+", minus: "-", "divided by": "/", over: "/" }[m[2].toLowerCase()]}${ref(m[3])}`;
  return null;
}
function paintCells(only) {
  const s = sh(), list = only ? only.map(a => ui.g.querySelector(`td[data-a="${a}"]`)).filter(Boolean) : tds;
  for (const td of list) { const a = td.dataset.a, c = s.cells[a];
    if (!c) { if (td.textContent || td.getAttribute("style") || td.className.includes("er")) { td.textContent = ""; td.removeAttribute("style"); td.classList.remove("er"); td.removeAttribute("title"); } continue; }
    const v = shown(s, a), st = c.s || {}; td.textContent = v.t; td.classList.toggle("er", !!v.err); if (v.err) td.title = v.err; else td.removeAttribute("title");
    td.style.cssText = `${st.b ? "font-weight:700;" : ""}${st.i ? "font-style:italic;" : ""}text-align:${st.al || v.al || "left"};${st.bg ? "background:" + st.bg + ";" : ""}${st.fg ? "color:" + st.fg + ";" : ""}`; }
}
const rect = () => ({ c1: Math.min(sel.a[0], sel.b[0]), c2: Math.max(sel.a[0], sel.b[0]), r1: Math.min(sel.a[1], sel.b[1]), r2: Math.max(sel.a[1], sel.b[1]) });
const rectAddr = R => R.c1 === R.c2 && R.r1 === R.r2 ? addr(R.c1, R.r1) : `${addr(R.c1, R.r1)}:${addr(R.c2, R.r2)}`;
function drawSel() {
  ui.g.querySelectorAll(".in,.cur,.hi").forEach(x => x.classList.remove("in", "cur", "hi"));
  const R = rect(), s = sh();
  for (let r = R.r1; r <= R.r2; r++) for (let c = R.c1; c <= R.c2; c++) ui.g.rows[r + 1]?.cells[c + 1]?.classList.add("in");
  const cur = ui.g.rows[sel.b[1] + 1]?.cells[sel.b[0] + 1]; cur?.classList.add("cur"); cur?.classList.remove("in");
  for (let c = R.c1; c <= R.c2; c++) ui.g.rows[0].cells[c + 1]?.classList.add("hi"); for (let r = R.r1; r <= R.r2; r++) ui.g.rows[r + 1]?.cells[0]?.classList.add("hi");
  const a = addr(...sel.b), c = s.cells[a]; ui.fname.value = rectAddr(R); if (!editing) ui.fin.value = c?.v ?? "";
  explain(c?.v ?? "", a);
  // sum / average / count of what is picked
  let n = 0, sum = 0, cnt = 0; for (let r = R.r1; r <= R.r2; r++) for (let cc = R.c1; cc <= R.c2; cc++) { const v = cellVal(s, addr(cc, r)); if (v != null && v !== "") cnt++; if (typeof v === "number") { n++; sum += v; } }
  ui.stat.textContent = cnt > 1 || n > 1 ? `Sum ${fmtNum(sum, "gen")} · Average ${n ? fmtNum(sum / n, "gen") : "–"} · Count ${cnt}` : "";
  cur?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function explain(v, a) {
  ui.say.classList.remove("err"); const s = sh();
  if (String(v).startsWith("=")) { const t = tree(v), val = cellVal(s, a);
    if (isErr(t)) { const en = /^=\s*\S/.test(String(v)) ? english(String(v).slice(1)) : null; if (en) { ui.say.textContent = `✨ Press Enter: “${String(v).slice(1).trim()}” becomes ${en}`; return; } ui.say.classList.add("err"); ui.say.textContent = "⚠ " + t.msg + " (or say it in words, like =total of Price)"; return; }
    if (isErr(val)) { ui.say.classList.add("err"); ui.say.textContent = `⚠ ${val.msg}. (This formula ${say(t)}.)`; return; }
    const w = say(t); ui.say.textContent = w ? "This " + (/^(adds|rounds|joins|counts|looks|finds|uses|if )/.test(w) ? "" : "is ") + w.replace(/^is /, "") + "." : ""; return; }
  const ty = typed(v); ui.say.textContent = v === "" ? "" : typeof ty.v === "string" && /^\d/.test(v) && v !== String(+v) ? "Kept exactly as you typed it (text)." : "";
}
function drawTabs() { ui.tabs.innerHTML = D.sheets.map((s, i) => `<button data-sh="${i}" class="${i === D.cur ? "on" : ""}" title="Double-click to rename">${esc(s.name)}</button>`).join(""); }

// ------------------------------------------------------------------ editing a cell
function startEdit(seed) {
  if (editing) return; const [c, r] = sel.b, td = ui.g.rows[r + 1]?.cells[c + 1]; if (!td) return; const s = sh(), a = addr(c, r);
  const inp = document.createElement("input"); inp.id = "ced"; const box = td.getBoundingClientRect(), wr = ui.w.getBoundingClientRect();
  inp.style.left = box.left - wr.left + ui.w.scrollLeft + "px"; inp.style.top = box.top - wr.top + ui.w.scrollTop + "px"; inp.style.width = Math.max(box.width, 140) + "px"; inp.style.height = box.height + "px";
  inp.value = seed ?? (s.cells[a]?.v ?? ""); ui.w.appendChild(inp); editing = { c, r, inp }; inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  ui.fin.value = inp.value;
  inp.addEventListener("input", () => { ui.fin.value = inp.value; explain(inp.value, a); });
  inp.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); commit(); move(0, e.shiftKey ? -1 : 1); }
    else if (e.key === "Tab") { e.preventDefault(); commit(); move(e.shiftKey ? -1 : 1, 0); }
    else if (e.key === "Escape") { e.preventDefault(); cancel(); }
    e.stopPropagation(); });
}
function commit(val) {
  if (!editing) return; const { c, r, inp } = editing, s = sh(), a = addr(c, r), old = s.cells[a]?.v ?? ""; let v = val ?? inp.value;
  if (/^=\s*\S/.test(v) && isErr(tree(v))) { const en = english(v.slice(1)); if (en) { SEC.toast(`Understood “${esc(v.slice(1).trim())}” as <b>${esc(en)}</b>`, 3500); v = en; } }   // plain English → a real formula
  inp.remove(); editing = null;
  if (v === old) return drawSel();
  if (v === "") { if (s.cells[a]?.s) s.cells[a].v = ""; else delete s.cells[a]; } else (s.cells[a] ||= {}).v = v;
  recalc(); paintCells(); drawCharts(); step(`${v.startsWith("=") ? "Formula" : "Typed"} in ${a}`); drawSel();
}
function cancel() { if (!editing) return; editing.inp.remove(); editing = null; drawSel(); }
function move(dc, dr, extend) { const s = sh(); const b = [Math.max(0, Math.min(s.cols - 1, sel.b[0] + dc)), Math.max(0, Math.min(s.rows - 1, sel.b[1] + dr))]; sel = extend ? { a: sel.a, b } : { a: b, b }; drawSel(); }
// while writing a formula, clicking a cell (or dragging a range) puts it in
function insertRef(text) { const inp = editing?.inp || ui.fin; const i = inp.selectionStart ?? inp.value.length, j = inp.selectionEnd ?? i; inp.value = inp.value.slice(0, i) + text + inp.value.slice(j); inp.setSelectionRange(i + text.length, i + text.length); inp.focus(); if (editing) ui.fin.value = inp.value; explain(inp.value, addr(...sel.b)); }

// ------------------------------------------------------------------ copy / paste / fill: formulas move their cell names along
function shiftF(f, dc, dr) { return f.replace(/(^|[^A-Za-z0-9_!$'"])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(A-Za-z_])/g, (m, pre, d1, col, d2, row) => pre + d1 + (d1 ? col : colName(Math.max(0, colNum(col) + dc))) + d2 + (d2 ? row : Math.max(1, +row + dr))); }
let clip = null;
function copy(cut) { const R = rect(), s = sh(), rows = [];
  for (let r = R.r1; r <= R.r2; r++) { const row = []; for (let c = R.c1; c <= R.c2; c++) row.push(structuredClone(s.cells[addr(c, r)] || null)); rows.push(row); }
  clip = { rows, c: R.c1, r: R.r1, cut, text: rows.map((row, i) => row.map((x, j) => shown(s, addr(R.c1 + j, R.r1 + i)).t).join("\t")).join("\n") };
  navigator.clipboard?.writeText(clip.text).catch(() => {}); SEC.toast(cut ? "Cut. Pick where it goes and paste." : "Copied.", 1500); }
async function paste() {
  const s = sh(), [c0, r0] = [rect().c1, rect().r1]; let txt = ""; try { txt = await navigator.clipboard.readText(); } catch {}
  if (clip && (!txt || txt === clip.text)) { clip.rows.forEach((row, i) => row.forEach((x, j) => { const a = addr(c0 + j, r0 + i); if (!x) { delete s.cells[a]; return; } const y = structuredClone(x); if (String(y.v).startsWith("=") && !clip.cut) y.v = shiftF(y.v, c0 - clip.c, r0 - clip.r); s.cells[a] = y; }));
    if (clip.cut) { clip.rows.forEach((row, i) => row.forEach((x, j) => { const a = addr(clip.c + j, clip.r + i); const inside = clip.c + j >= c0 && clip.c + j < c0 + row.length && clip.r + i >= r0 && clip.r + i < r0 + clip.rows.length; if (!inside) delete s.cells[a]; })); clip = null; } }
  else if (txt) txt.replace(/\r/g, "").replace(/\n$/, "").split("\n").forEach((line, i) => line.split("\t").forEach((v, j) => { const a = addr(c0 + j, r0 + i); if (v === "") delete s.cells[a]; else (s.cells[a] ||= {}).v = v; }));
  else return;
  recalc(); paintCells(); drawCharts(); step("Pasted"); drawSel(); }
function fill(down) { const R = rect(), s = sh();
  if (down) { for (let c = R.c1; c <= R.c2; c++) { const src = s.cells[addr(c, R.r1)]; for (let r = R.r1 + 1; r <= R.r2; r++) { const a = addr(c, r); if (!src) delete s.cells[a]; else { const y = structuredClone(src); if (String(y.v).startsWith("=")) y.v = shiftF(y.v, 0, r - R.r1); s.cells[a] = y; } } } }
  else { for (let r = R.r1; r <= R.r2; r++) { const src = s.cells[addr(R.c1, r)]; for (let c = R.c1 + 1; c <= R.c2; c++) { const a = addr(c, r); if (!src) delete s.cells[a]; else { const y = structuredClone(src); if (String(y.v).startsWith("=")) y.v = shiftF(y.v, c - R.c1, 0); s.cells[a] = y; } } } }
  recalc(); paintCells(); drawCharts(); step(down ? "Filled down" : "Filled right"); drawSel(); }
function clearSel() { const R = rect(), s = sh(); for (let r = R.r1; r <= R.r2; r++) for (let c = R.c1; c <= R.c2; c++) { const a = addr(c, r); if (s.cells[a]?.s) s.cells[a].v = ""; else delete s.cells[a]; } recalc(); paintCells(); drawCharts(); step("Cleared " + rectAddr(R)); drawSel(); }
function style(fn, label) { const R = rect(), s = sh(); for (let r = R.r1; r <= R.r2; r++) for (let c = R.c1; c <= R.c2; c++) { const x = (s.cells[addr(c, r)] ||= { v: "" }); x.s = x.s || {}; fn(x.s); if (!Object.keys(x.s).length) delete x.s; if (!x.s && x.v === "") delete s.cells[addr(c, r)]; } paintCells(); step(label); drawSel(); }
function quickSum() {
  const s = sh(), [c, r] = sel.b; let r1 = r - 1; while (r1 >= 0 && typeof cellVal(s, addr(c, r1)) === "number") r1--;
  if (r1 < r - 1) { (s.cells[addr(c, r)] ||= {}).v = `=SUM(${addr(c, r1 + 1)}:${addr(c, r - 1)})`; }
  else { let c1 = c - 1; while (c1 >= 0 && typeof cellVal(s, addr(c1, r)) === "number") c1--; if (c1 === c - 1) return SEC.toast("Pick the empty cell under (or beside) a column of numbers."); (s.cells[addr(c, r)] ||= {}).v = `=SUM(${addr(c1 + 1, r)}:${addr(c - 1, r)})`; }
  recalc(); paintCells(); drawCharts(); step("Quick sum in " + addr(c, r)); drawSel(); }
function sortSel(desc) {
  const R = rect(), s = sh(); let r1 = R.r1, r2 = R.r2, c1 = R.c1, c2 = R.c2;
  if (r1 === r2) { r1 = 0; r2 = Math.max(0, ...Object.keys(s.cells).map(a => parseAddr(a)[1])); c1 = 0; c2 = Math.max(0, ...Object.keys(s.cells).map(a => parseAddr(a)[0])); if (typeof cellVal(s, addr(R.c1, 0)) === "string" && typeof cellVal(s, addr(R.c1, 1)) !== "string" || confirm("Is row 1 a header row (keep it at the top)?")) r1 = 1; }
  const key = R.c1, rows = []; for (let r = r1; r <= r2; r++) { const row = []; for (let c = c1; c <= c2; c++) row.push(s.cells[addr(c, r)] || null); rows.push({ k: cellVal(s, addr(key, r)), row }); }
  rows.sort((x, y) => { const a = x.k, b = y.k; if (a == null) return 1; if (b == null) return -1; const r = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true }); return desc ? -r : r; });
  rows.forEach((x, i) => x.row.forEach((cell, j) => { const a = addr(c1 + j, r1 + i); if (cell) s.cells[a] = cell; else delete s.cells[a]; }));
  recalc(); paintCells(); drawCharts(); step(`Sorted by ${colName(key)} ${desc ? "Z→A" : "A→Z"}`); drawSel(); }

// ------------------------------------------------------------------ charts (bar / line / pie) that float on the sheet
const PAL = ["#2563eb", "#e8b64c", "#16a34a", "#dc2626", "#9333ea", "#0891b2", "#ea580c", "#64748b"];
function chartData(s, range) {
  const [a, b] = range.split(":"), v = rangeVals(s, a, b); if (!v.length) return null;
  const hasHead = v[0].some(x => typeof x === "string") && v.slice(1).some(r => r.some(x => typeof x === "number"));
  const rows = hasHead ? v.slice(1) : v, heads = hasHead ? v[0] : null, labelCol = rows.every(r => typeof r[0] !== "number") ? 0 : -1;
  const labels = rows.map((r, i) => labelCol === 0 ? str(r[0]) : String(i + 1)), series = [];
  for (let c = labelCol + 1; c < v[0].length; c++) series.push({ name: heads ? str(heads[c]) : "Series " + (series.length + 1), vals: rows.map(r => typeof r[c] === "number" ? r[c] : 0) });
  return { labels, series };
}
function drawChartCanvas(cv, ch, s) {
  const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; const x = cv.getContext("2d"); x.scale(dpr, dpr); x.clearRect(0, 0, w, h);
  let d; try { d = chartData(s, ch.range); } catch { d = null; } if (!d || !d.series.length) { x.fillStyle = "#889"; x.font = "13px Segoe UI"; x.fillText("No numbers in " + ch.range, 14, 30); return; }
  x.font = "11px Segoe UI"; x.textBaseline = "middle";
  if (ch.type === "pie") { const vals = d.series[0].vals, tot = vals.reduce((t, v) => t + Math.max(0, v), 0) || 1, R = Math.min(w * .32, h / 2 - 16), cx = R + 16, cy = h / 2; let a0 = -Math.PI / 2;
    vals.forEach((v, i) => { const a1 = a0 + Math.max(0, v) / tot * Math.PI * 2; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, a0, a1); x.closePath(); x.fillStyle = PAL[i % PAL.length]; x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 2; x.stroke(); a0 = a1; });
    d.labels.forEach((l, i) => { const y = 18 + i * 18; if (y > h - 8) return; x.fillStyle = PAL[i % PAL.length]; x.fillRect(cx + R + 18, y - 5, 10, 10); x.fillStyle = "#223"; x.fillText(`${l} · ${Math.round(Math.max(0, vals[i]) / tot * 100)}%`, cx + R + 34, y); }); return; }
  const all = d.series.flatMap(s => s.vals), mx = Math.max(0, ...all), mn = Math.min(0, ...all), L = 46, B = 26, T = d.series.length > 1 ? 24 : 10, PW = w - L - 12, PH = h - T - B, Y = v => T + PH - (v - mn) / ((mx - mn) || 1) * PH;
  x.strokeStyle = "#e3e7ee"; x.fillStyle = "#667"; for (let k = 0; k <= 4; k++) { const v = mn + (mx - mn) * k / 4, y = Y(v); x.beginPath(); x.moveTo(L, y); x.lineTo(L + PW, y); x.stroke(); x.textAlign = "right"; x.fillText(fmtNum(+v.toPrecision(3), "gen"), L - 6, y); }
  const n = d.labels.length, gw = PW / n; x.textAlign = "center"; d.labels.forEach((l, i) => { if (n <= 16 || i % Math.ceil(n / 16) === 0) x.fillText(l.length > 10 ? l.slice(0, 9) + "…" : l, L + gw * (i + .5), h - B / 2); });
  if (ch.type === "line") d.series.forEach((se, k) => { x.strokeStyle = PAL[k % PAL.length]; x.lineWidth = 2.5; x.beginPath(); se.vals.forEach((v, i) => { const px = L + gw * (i + .5), py = Y(v); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); se.vals.forEach((v, i) => { x.fillStyle = PAL[k % PAL.length]; x.beginPath(); x.arc(L + gw * (i + .5), Y(v), 3, 0, 7); x.fill(); }); });
  else { const bw = gw * .78 / d.series.length; d.series.forEach((se, k) => { x.fillStyle = PAL[k % PAL.length]; se.vals.forEach((v, i) => { const px = L + gw * i + gw * .11 + bw * k, y0 = Y(0), y1 = Y(v); x.fillRect(px, Math.min(y0, y1), bw - 2, Math.abs(y1 - y0)); }); }); }
  if (d.series.length > 1) { let lx = L; x.textAlign = "left"; d.series.forEach((se, k) => { x.fillStyle = PAL[k % PAL.length]; x.fillRect(lx, 8, 10, 10); x.fillStyle = "#223"; x.fillText(se.name, lx + 14, 13); lx += x.measureText(se.name).width + 30; }); }
}
const RO = [];
function drawCharts() {
  while (RO.length) RO.pop().disconnect(); ui.w?.querySelectorAll(".chart").forEach(c => c.remove()); const s = sh(); if (!ui.w) return;
  for (const ch of s.charts) {
    const el = document.createElement("div"); el.className = "chart"; el.dataset.ch = ch.id; el.style.cssText = `left:${ch.x}px;top:${ch.y}px;width:${ch.w}px;height:${ch.h}px`;
    el.innerHTML = `<div class="ct"><span style="flex:1">${esc(ch.title || "Chart of " + ch.range)}</span><select data-ty>${["bar", "line", "pie"].map(t => `<option ${t === ch.type ? "selected" : ""}>${t}</option>`).join("")}</select><button data-png title="Save as a picture">⇩</button><button data-x title="Remove">✕</button></div><canvas style="width:100%;height:calc(100% - 29px)"></canvas>`;
    ui.w.appendChild(el); const cv = el.querySelector("canvas"); drawChartCanvas(cv, ch, s);
    let first = true; const ro = new ResizeObserver(() => { if (first) { first = false; drawChartCanvas(cv, ch, s); return; } const r = el.getBoundingClientRect(); if (Math.abs(r.width - ch.w) > 2 || Math.abs(r.height - ch.h) > 2) { ch.w = Math.round(r.width); ch.h = Math.round(r.height); drawChartCanvas(cv, ch, s); clearTimeout(drawCharts.t); drawCharts.t = setTimeout(() => step("Resized chart"), 600); } }); ro.observe(el); RO.push(ro);
    el.querySelector("[data-ty]").onchange = e => { ch.type = e.target.value; drawChartCanvas(cv, ch, s); step("Chart type " + ch.type); };
    el.querySelector("[data-x]").onclick = () => { s.charts = s.charts.filter(c => c !== ch); el.remove(); step("Removed chart"); };
    el.querySelector("[data-png]").onclick = () => cv.toBlob(b => SEC.save(b, (ch.title || "chart") + ".png"));
    el.querySelector(".ct").addEventListener("pointerdown", e => { if (e.target.closest("select,button")) return; const sx = e.clientX - ch.x, sy = e.clientY - ch.y; el.setPointerCapture(e.pointerId);
      const mv = ev => { ch.x = Math.max(0, ev.clientX - sx); ch.y = Math.max(0, ev.clientY - sy); el.style.left = ch.x + "px"; el.style.top = ch.y + "px"; };
      const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); step("Moved chart"); }; el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); });
  }
}
function addChart() { const R = rect(); if (R.c1 === R.c2 && R.r1 === R.r2) return SEC.toast("Pick the cells to chart first (drag over them, labels and numbers together)."); const s = sh();
  const ch = { id: uid(), range: rectAddr(R), type: R.c2 - R.c1 === 1 && R.r2 - R.r1 < 8 ? "pie" : "bar", x: ui.w.scrollLeft + 420, y: ui.w.scrollTop + 40, w: 460, h: 300, title: "" };
  const h = cellVal(s, addr(R.c1 + 1, R.r1)); if (typeof h === "string") ch.title = h; s.charts.push(ch); drawCharts(); step("Added a chart"); }

// ------------------------------------------------------------------ mouse + keys
function wire() {
  let dragging = false, refStart = null;
  ui.g.addEventListener("mousedown", e => {
    const rz = e.target.closest("[data-rz]"); if (rz) { const c = +rz.dataset.rz, x0 = e.clientX, w0 = sh().cw[colName(c)] || 100, col = ui.g.querySelectorAll("col")[c + 1];
      const mv = ev => { const w = Math.max(30, w0 + ev.clientX - x0); sh().cw[colName(c)] = w; col.style.width = w + "px"; }; const up = () => { removeEventListener("mousemove", mv); removeEventListener("mouseup", up); step(`Column ${colName(c)} width`); };
      addEventListener("mousemove", mv); addEventListener("mouseup", up); e.preventDefault(); return; }
    const td = e.target.closest("td[data-a]"), th = e.target.closest("th[data-c]"), rh = e.target.closest("td.rh");
    const formulaOpen = (editing && editing.inp.value.startsWith("=")) || (document.activeElement === ui.fin && ui.fin.value.startsWith("="));
    if (formulaOpen && td) { e.preventDefault(); refStart = parseAddr(td.dataset.a); insertRef(td.dataset.a); refStart.len = td.dataset.a.length; return; }
    if (editing) commit();
    if (td) { const p = parseAddr(td.dataset.a); sel = e.shiftKey ? { a: sel.a, b: p } : { a: p, b: p }; dragging = true; }
    else if (th) { const c = +th.dataset.c; sel = { a: [c, 0], b: [c, sh().rows - 1] }; }
    else if (rh) { const r = +rh.dataset.r; sel = { a: [0, r], b: [sh().cols - 1, r] }; }
    else return;
    drawSel(); e.preventDefault(); ui.w.focus({ preventScroll: true }); });
  ui.g.addEventListener("mouseover", e => {
    const td = e.target.closest("td[data-a]"); if (!td || e.buttons !== 1) return;
    if (refStart) { const inp = editing?.inp || ui.fin, p = parseAddr(td.dataset.a), txt = p[0] === refStart[0] && p[1] === refStart[1] ? addr(...refStart) : `${addr(Math.min(refStart[0], p[0]), Math.min(refStart[1], p[1]))}:${addr(Math.max(refStart[0], p[0]), Math.max(refStart[1], p[1]))}`;
      const i = inp.selectionStart; inp.value = inp.value.slice(0, i - refStart.len) + txt + inp.value.slice(i); inp.setSelectionRange(i - refStart.len + txt.length, i - refStart.len + txt.length); refStart.len = txt.length; if (editing) ui.fin.value = inp.value; return; }
    if (dragging) { sel.b = parseAddr(td.dataset.a); drawSel(); } });
  addEventListener("mouseup", () => { dragging = false; refStart = null; });
  ui.g.addEventListener("dblclick", e => { if (e.target.closest("td[data-a]")) startEdit(); });
  ui.w.tabIndex = 0;
  ui.fin.addEventListener("focus", () => { if (editing) return; });
  ui.fin.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); editing ||= { c: sel.b[0], r: sel.b[1], inp: { value: ui.fin.value, remove() {} } }; editing.inp.value = ui.fin.value; commit(ui.fin.value); move(0, 1); ui.w.focus(); } if (e.key === "Escape") { ui.fin.value = sh().cells[addr(...sel.b)]?.v ?? ""; ui.w.focus(); } e.stopPropagation(); });
  ui.fin.addEventListener("input", () => { if (editing?.inp?.tagName) editing.inp.value = ui.fin.value; explain(ui.fin.value, addr(...sel.b)); });
  ui.fname.addEventListener("keydown", e => { if (e.key !== "Enter") return; e.preventDefault(); const [a, b] = ui.fname.value.trim().toUpperCase().split(":"), p = parseAddr(a || ""), q = b ? parseAddr(b) : p; if (!p || !q) return SEC.toast("Type a cell like B12 or a range like A1:C5."); const s = sh(); s.rows = Math.max(s.rows, Math.max(p[1], q[1]) + 1); s.cols = Math.min(Math.max(s.cols, Math.max(p[0], q[0]) + 1), 702); if (!ui.g.rows[s.rows]) drawGrid(); sel = { a: p, b: q }; drawSel(); ui.w.focus(); });
  $("#shfmt").addEventListener("click", e => { const f = e.target.closest("[data-f]")?.dataset.f; if (!f) return;
    if (f === "b") style(s => s.b = !s.b || undefined, "Bold"); else if (f === "i") style(s => s.i = !s.i || undefined, "Italic");
    else if (f === "clear") style(s => { for (const k in s) delete s[k]; }, "Cleared the look"); else if (f.startsWith("al:")) style(s => s.al = f.slice(3), "Align"); });
  $("#shbg").onchange = e => style(s => s.bg = e.target.value, "Fill colour"); $("#shfg").onchange = e => style(s => s.fg = e.target.value, "Text colour");
  $("#shnf").onchange = e => { const v = e.target.value; e.target.value = ""; if (v) style(s => s.nf = v === "gen" ? undefined : v, "Number look"); };
  $("#shsum").onclick = quickSum; $("#shaz").onclick = () => sortSel(false); $("#shza").onclick = () => sortSel(true); $("#shch").onclick = addChart;
  $("#shfrz").onclick = () => { sh().freeze = !sh().freeze; step(sh().freeze ? "Froze the top row" : "Unfroze the top row"); applyView(); };
  $("#shflt").onclick = () => { const s = sh(); s.filterMode = !s.filterMode; if (s.filterMode && !s.freeze) s.freeze = true; step(s.filterMode ? "Filters on" : "Filters off"); applyView(); if (s.filterMode) SEC.toast("Click the ▾ in a column's top cell to choose which rows to show.", 3500); };
  ui.g.addEventListener("click", e => { const td = e.target.closest("td.fh"); if (!td) return; const r = td.getBoundingClientRect(); if (e.clientX < r.right - 18) return; e.stopPropagation(); filterMenu(parseAddr(td.dataset.a)[0], r.right - 220, r.bottom + 2); }, true);
  $("#shmore").onclick = () => { sh().rows += 100; drawGrid(); drawSel(); step("More rows"); }; $("#shmorec").onclick = () => { if (sh().cols >= 702) return; sh().cols++; drawGrid(); drawSel(); step("More columns"); };
  $("#shn").onchange = e => { D.name = e.target.value.trim() || "Untitled sheet"; step("Renamed"); };
  $("#shtabs").addEventListener("click", e => { const b = e.target.closest("[data-sh]"); if (b) { if (editing) commit(); D.cur = +b.dataset.sh; sel = { a: [0, 0], b: [0, 0] }; drawAll(); } });
  $("#shtabs").addEventListener("dblclick", e => { const b = e.target.closest("[data-sh]"); if (!b) return; const s = D.sheets[+b.dataset.sh], n = prompt("Name this sheet:", s.name); if (n && n.trim()) { s.name = n.trim(); step("Renamed sheet"); drawTabs(); } });
  $("#shadd").onclick = () => { let k = D.sheets.length + 1; while (D.sheets.some(s => s.name === "Sheet" + k)) k++; D.sheets.push(newSheet("Sheet" + k)); D.cur = D.sheets.length - 1; sel = { a: [0, 0], b: [0, 0] }; step("Added a sheet"); drawAll(); };
  $("#shfile").onchange = () => { const f = $("#shfile").files[0]; $("#shfile").value = ""; if (f) openFile(f); };
  ui.w.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }); ui.w.addEventListener("drop", e => { const f = e.dataTransfer.files[0]; if (f) { e.preventDefault(); openFile(f); } });
}
function key(e) {
  if (editing) return; const k = e.key, c = e.ctrlKey || e.metaKey;
  if (c && k.toLowerCase() === "c") { e.preventDefault(); copy(false); return; } if (c && k.toLowerCase() === "x") { e.preventDefault(); copy(true); return; }
  if (c && k.toLowerCase() === "v") { e.preventDefault(); paste(); return; } if (c && k.toLowerCase() === "d") { e.preventDefault(); fill(true); return; } if (c && k.toLowerCase() === "r") { e.preventDefault(); fill(false); return; }
  if (c && k.toLowerCase() === "b") { e.preventDefault(); style(s => s.b = !s.b || undefined, "Bold"); return; } if (c && k.toLowerCase() === "i") { e.preventDefault(); style(s => s.i = !s.i || undefined, "Italic"); return; }
  if (c && k.toLowerCase() === "s") { e.preventDefault(); saveDialog(); return; } if (c && k.toLowerCase() === "o") { e.preventDefault(); $("#shfile").click(); return; }
  if (c && k.toLowerCase() === "a") { e.preventDefault(); sel = { a: [0, 0], b: [sh().cols - 1, sh().rows - 1] }; drawSel(); return; }
  if (c && k === "=") { e.preventDefault(); quickSum(); return; }
  if (c) return;
  const mv = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], Enter: [0, e.shiftKey ? -1 : 1], Tab: [e.shiftKey ? -1 : 1, 0] }[k];
  if (mv) { e.preventDefault(); move(...mv, e.shiftKey && k.startsWith("Arrow")); return; }
  if (k === "PageDown") { e.preventDefault(); move(0, 25, e.shiftKey); return; } if (k === "PageUp") { e.preventDefault(); move(0, -25, e.shiftKey); return; }
  if (k === "Delete" || k === "Backspace") { e.preventDefault(); clearSel(); return; }
  if (k === "F2") { e.preventDefault(); startEdit(); return; }
  if (k.length === 1) { e.preventDefault(); startEdit(k); }
}

// ------------------------------------------------------------------ files: Excel / CSV via SheetJS; our own workbook draft
async function lib() { if (!window.XLSX) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "vendor/sheetjs-0.20.3/xlsx.full.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); return window.XLSX; }
async function openFile(f) {
  try {
    if (/\.secsheet$|\.json$/i.test(f.name)) { const d = JSON.parse(await f.text()); if (!d.sheets) throw 0; D = d; }
    else { const X = await lib(), wb = X.read(await f.arrayBuffer(), { cellFormula: true, cellDates: true, cellNF: true });
      D = { name: f.name.replace(/\.[^.]+$/, ""), cur: 0, sheets: wb.SheetNames.map(n => { const ws = wb.Sheets[n], s = newSheet(n), ref = ws["!ref"] ? X.utils.decode_range(ws["!ref"]) : null;
        for (const a in ws) { if (a[0] === "!") continue; const c = ws[a]; let v;
          if (c.f) v = "=" + c.f; else if (c.t === "n") v = String(c.v); else if (c.t === "b") v = c.v ? "TRUE" : "FALSE"; else if (c.t === "d") v = c.v.toISOString().slice(0, 10); else if (c.t === "e") v = c.w || "#N/A"; else v = String(c.v ?? "");
          const x = { v }; if (c.t === "n" && c.z) { if (/%/.test(c.z)) x.s = { nf: "pct" }; else if (/\$/.test(c.z)) x.s = { nf: "cur" }; else if (/0\.00/.test(c.z)) x.s = { nf: "num2" }; else if (/[dmy]{2}/i.test(c.z)) x.s = { nf: "date" }; } s.cells[a] = x; }
        if (ref) { s.rows = Math.max(100, ref.e.r + 20); s.cols = Math.min(702, Math.max(26, ref.e.c + 2)); }
        (ws["!cols"] || []).forEach((c, i) => { if (c?.wpx) s.cw[colName(i)] = Math.round(c.wpx); else if (c?.wch) s.cw[colName(i)] = Math.round(c.wch * 7 + 10); });
        return s; }) }; }
    sel = { a: [0, 0], b: [0, 0] }; parsed.clear(); recalc(); step("Opened " + f.name); drawAll(); SEC.toast(`Opened <b>${esc(f.name)}</b>.`);
  } catch (e) { console.error(e); SEC.toast(`Couldn't open "${esc(f.name)}".`, 4000); }
}
const NFZ = { cur: '"$"#,##0.00', pct: "0.00%", num2: "#,##0.00", int: "#,##0", date: "yyyy-mm-dd" };
async function toXlsx() {
  const X = await lib(), wb = X.utils.book_new();
  for (const s of D.sheets) { const ws = {}; let mc = 0, mr = 0;
    for (const a in s.cells) { const c = s.cells[a]; if (c.v === "" || c.v == null) continue; const p = parseAddr(a); mc = Math.max(mc, p[0]); mr = Math.max(mr, p[1]); const ty = typed(c.v), nf = c.s?.nf || ty.nf;
      if (ty.k === "f") { const v = cellVal(s, a); ws[a] = { f: c.v.slice(1), t: typeof v === "number" ? "n" : typeof v === "boolean" ? "b" : isErr(v) ? "e" : "s", v: isErr(v) ? 0x07 : v ?? "" }; }
      else ws[a] = typeof ty.v === "number" ? { t: "n", v: ty.v } : typeof ty.v === "boolean" ? { t: "b", v: ty.v } : { t: "s", v: ty.v };
      if (nf && NFZ[nf]) ws[a].z = NFZ[nf]; }
    ws["!ref"] = X.utils.encode_range({ s: { c: 0, r: 0 }, e: { c: mc, r: mr } }); ws["!cols"] = Array.from({ length: mc + 1 }, (_, i) => ({ wpx: s.cw[colName(i)] || 100 }));
    X.utils.book_append_sheet(wb, ws, s.name.slice(0, 31)); }
  return new Uint8Array(X.write(wb, { bookType: "xlsx", type: "array" }));
}
function toCsv() { const s = sh(); let mc = 0, mr = 0; for (const a in s.cells) { const p = parseAddr(a); mc = Math.max(mc, p[0]); mr = Math.max(mr, p[1]); }
  const q = t => /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; let out = ""; for (let r = 0; r <= mr; r++) { const row = []; for (let c = 0; c <= mc; c++) { const v = cellVal(s, addr(c, r)); row.push(q(v == null ? "" : isErr(v) ? v.code : typeof v === "number" ? String(v) : str(v))); } out += row.join(",") + "\n"; } return out; }
const fname = () => (D.name || "sheet").replace(/[\\/:*?"<>|]/g, "_");
function saveDialog() {
  let d = $("#secdlg"); if (!d) { d = document.createElement("div"); d.id = "secdlg"; d.className = "dlg"; document.body.appendChild(d); }
  d.innerHTML = `<div class="box"><h3>💾 Save "${esc(D.name)}"</h3><div class="row" style="flex-direction:column;align-items:stretch">
    <button class="btn go" data-s="xlsx">Excel (.xlsx): opens in Excel, Google Sheets, Numbers, with formulas</button>
    <button class="btn" data-s="csv">CSV: just this sheet's values, for any program</button>
    <button class="btn" data-s="sec">Secretary workbook: keeps everything here (colours, charts)</button></div>
    <p class="dim" style="font-size:12.5px;max-width:460px">Excel files keep the numbers, formulas, number looks and column widths. Bold, colours and charts stay in the Secretary workbook for now.</p>
    <div class="btns"><button class="btn" data-s="x">Cancel</button></div></div>`;
  d.classList.add("on"); d.onclick = async e => { const s = e.target.closest("[data-s]")?.dataset.s; if (e.target === d || s === "x") return d.classList.remove("on"); if (!s) return; d.classList.remove("on");
    if (s === "xlsx") { try { const b = await toXlsx(); SEC.save(new Blob([b], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fname() + ".xlsx"); SEC.toast(`Saved <b>${esc(fname())}.xlsx</b> (${SEC.size(b.length)}).`, 4000); } catch (er) { console.error(er); SEC.toast("Couldn't make the Excel file: " + esc(er.message), 5000); } }
    if (s === "csv") SEC.save(new Blob([toCsv()], { type: "text/csv" }), `${fname()} - ${sh().name}.csv`);
    if (s === "sec") SEC.save(new Blob([JSON.stringify(D)], { type: "application/json" }), fname() + ".secsheet"); };
}

// ------------------------------------------------------------------ commands
SEC.commands(TAB, [
  { id: "shnew", label: "New workbook", short: "New", icon: "▦", top: true, run: () => { if (!confirm("Start a new workbook? (Undo brings this one back.)")) return; D = { name: "Untitled sheet", sheets: [newSheet("Sheet1")], cur: 0 }; sel = { a: [0, 0], b: [0, 0] }; recalc(); step("New workbook"); drawAll(); } },
  { id: "shopen", label: "Open Excel, CSV or a Secretary workbook", short: "Open", icon: "📂", top: true, keys: "Ctrl+O", words: "xlsx import csv", run: () => $("#shfile").click() },
  { id: "shsave", label: "Save as Excel, CSV or workbook", short: "Save", icon: "💾", top: true, keys: "Ctrl+S", words: "export xlsx download", run: saveDialog },
  { id: "shsumc", label: "Quick sum", short: "", icon: "Σ", top: true, sepBefore: true, keys: "Ctrl+=", words: "total autosum add", run: quickSum },
  { id: "shchart", label: "Chart the picked cells", short: "", icon: "📊", top: true, words: "graph bar line pie", run: addChart },
  { id: "shfilld", label: "Fill down", icon: "⇓", keys: "Ctrl+D", words: "copy down", run: () => fill(true) },
  { id: "shfillr", label: "Fill right", icon: "⇒", keys: "Ctrl+R", run: () => fill(false) },
  { id: "shsorta", label: "Sort A→Z", icon: "↓", words: "order ascending", run: () => sortSel(false) }, { id: "shsortz", label: "Sort Z→A", icon: "↑", words: "order descending", run: () => sortSel(true) },
  { id: "shaddsh", label: "Add a sheet", icon: "＋", words: "tab new", run: () => $("#shadd").click() },
  { id: "shdelsh", label: "Remove this sheet", icon: "🗑", words: "delete tab", run: () => { if (D.sheets.length < 2) return SEC.toast("A workbook needs at least one sheet."); D.sheets.splice(D.cur, 1); D.cur = Math.max(0, D.cur - 1); recalc(); step("Removed a sheet"); drawAll(); } },
  { id: "shfns", label: "Which functions can I use?", icon: "ƒ", words: "help formula list", run: () => SEC.toast("Functions: " + Object.keys(FN).sort().join(", "), 9000) },
]);
SEC.ready(TAB, { mount, snapshot: snap, restore, key });
window.SEC_SHEETS = { get D() { return D; },
  load(d, quiet) { D = structuredClone(d); sel = { a: [0, 0], b: [0, 0] }; parsed.clear(); recalc(); if (quiet) return; if (ui.g) { step("Opened " + D.name); drawAll(); } else { try { localStorage.setItem(DRAFT, JSON.stringify(D)); } catch {} } }, cellVal: (a, s = sh()) => cellVal(s, a), recalc, toXlsx, set: (a, v) => { (sh().cells[a] ||= {}).v = v; recalc(); paintCells(); }, typed, shiftF };
