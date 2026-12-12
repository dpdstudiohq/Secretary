// Secretary · Payroll tab v1 (24 Nov 2026). The user: "track hours, payroll and everything that should go with it… print checks", and
// "if they have claude code they can also ask you to go get the latest rules and any changes that could effect the outcome".
// Company → People (W-4 and HW-4) → Run payroll (hours in, everything else worked out) → checks + pay stubs → reports (941 / HW-14
// quarter totals, W-2 / HW-2 year totals, register). The tax numbers live in a dated, sourced RULE PACK (secretary_payroll_rules_2026.json):
// federal Pub 15-T 2026 Worksheet 1A + annual tables, SS base $184,500, Medicare + 0.9%, FUTA 0.6% on $7,000, Hawaii Booklet A 2026
// annualized method, state unemployment bases. Employer-specific rates are typed in. It is a helper, not tax advice: the first
// payroll should be checked. Saved on this computer (IndexedDB); no bank numbers or full SSNs are stored.
const SEC = window.SEC, esc = SEC.esc, TAB = "payroll";
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const money = n => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SCHED = { weekly: ["Every week", 52], biweekly: ["Every 2 weeks", 26], semimonthly: ["Twice a month", 24], monthly: ["Once a month", 12] };

let RULES = null;
const rulesReady = fetch(new URL("./secretary_payroll_rules_2026.json", import.meta.url)).then(r => r.json()).then(j => RULES = j).catch(() => null);

// ------------------------------------------------------------------ storage
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("secretary_payroll", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = async (k, v) => { const d = await db(); return new Promise(ok => { const t = d.transaction("kv", v === undefined ? "readonly" : "readwrite"), s = t.objectStore("kv"), q = v === undefined ? s.get(k) : s.put(v, k); t.oncomplete = () => ok(q.result); t.onerror = () => ok(null); }); };
let P = { company: { name: "", address: "", ein: "", state: "HI", schedule: "biweekly", suiRate: "", etRate: "", nextCheck: 1001 }, people: [], runs: [], rulesOverride: null }, page = "run", openRun = null;
const snap = () => structuredClone({ P });
function restore(st) { P = structuredClone(st.P); kv("p", P); draw(); }
function step(label) { SEC.hist.push(TAB, label, snap()); kv("p", P); }
const R = () => P.rulesOverride || RULES;

// ------------------------------------------------------------------ the math (each line follows the official worksheet)
function lookup(rows, x) { for (const [lo, hi, base, pct, over] of rows) if (x >= lo && (hi == null || x < hi)) return base + pct * (x - over); return 0; }
function federal(w, per, wages) {                                      // Pub 15-T 2026 Worksheet 1A
  if (w.exempt) return 0; const F = R().federal;
  const l1e = wages * per + (+w.step4a || 0), l1g = w.step2 ? 0 : (w.status === "mfj" ? F.line1g.mfj : F.line1g.other), adj = Math.max(0, l1e - ((+w.step4b || 0) + l1g));
  const tbl = F.tables[`${w.status === "mfj" ? "mfj" : w.status === "hoh" ? "hoh" : "single"}_${w.step2 ? "checkbox" : "standard"}`];
  const tentative = lookup(tbl, adj) / per, afterCredit = Math.max(0, tentative - (+w.step3 || 0) / per);
  return r2(afterCredit + (+w.step4c || 0));
}
function hawaii(h, per, wages) {                                       // Booklet A 2026, Appendix Part 1 (annualized)
  if (h.exempt) return 0; const H = R().states.HI;
  const amt = wages * per - (+h.allowances || 0) * H.allowance - H.extra_lump_sum; if (amt <= 0) return r2(+h.extra || 0);
  const tax = lookup(H.tables[h.status === "married" ? "married" : "single"], amt) / per; const t = r2(tax); return r2((t < .10 ? 0 : t) + (+h.extra || 0));
}
function ytd(pid, year, beforeRun) { const t = { gross: 0, wages: 0, fed: 0, ss: 0, med: 0, state: 0, net: 0, ssw: 0, futaw: 0, suiw: 0 };
  for (const run of P.runs) { if (run.status !== "done" || !run.payDate?.startsWith(year) || run === beforeRun || (beforeRun && run.payDate > beforeRun.payDate)) continue;
    for (const l of run.lines) if (l.pid === pid) { t.gross += l.gross; t.wages += l.wages; t.fed += l.fed; t.ss += l.ss; t.med += l.med; t.state += l.state; t.net += l.net; t.ssw += l.ssw; t.futaw += l.futaw; t.suiw += l.suiw; } }
  return t; }
function calc(run, l) {
  const p = P.people.find(x => x.id === l.pid); if (!p) return l; const per = SCHED[P.company.schedule][1], year = (run.payDate || "").slice(0, 4), Y = ytd(p.id, year, run), F = R().fica, st = R().states[P.company.state];
  l.gross = r2(p.payType === "salary" ? (+p.rate || 0) / per : (+p.rate || 0) * (+l.hours || 0) + (+p.rate || 0) * 1.5 * (+l.ot || 0)) + r2(+l.bonus || 0);
  l.pretax = r2(Math.min(l.gross, +p.pretax || 0)); l.wages = r2(l.gross - l.pretax);
  l.fed = federal(p.w4 || {}, per, l.wages);
  l.ssw = r2(Math.max(0, Math.min(l.wages, F.ss_base - Y.ssw))); l.ss = r2(l.ssw * F.ss_rate);
  const over = Math.max(0, Y.wages + l.wages - F.addl_medicare_over) - Math.max(0, Y.wages - F.addl_medicare_over); l.med = r2(l.wages * F.medicare_rate + over * F.addl_medicare_rate);
  l.state = P.company.state === "HI" ? hawaii(p.hw4 || {}, per, l.wages) : 0;
  l.other = r2(+p.after || 0); l.net = r2(l.gross - l.pretax - l.fed - l.ss - l.med - l.state - l.other);
  const fb = R().futa; l.futaw = r2(Math.max(0, Math.min(l.wages, fb.base - Y.futaw))); l.suiw = r2(Math.max(0, Math.min(l.wages, (st?.sui_base || 0) - Y.suiw)));
  l.er = { ss: l.ss, med: r2(l.wages * F.medicare_rate), futa: r2(l.futaw * fb.rate), sui: r2(l.suiw * (+P.company.suiRate || 0) / 100), et: r2(l.suiw * (+P.company.etRate || 0) / 100) };
  return l;
}

// ------------------------------------------------------------------ the page
const ui = {};
function mount(el) {
  el.innerHTML = `<style>
  #pw{display:flex;width:100%;height:100%;min-height:0}#pnav{width:190px;flex:none;border-right:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24);padding:10px}
  #pnav button{display:block;width:100%;text-align:left;padding:9px 12px;border-radius:9px;border:0;background:none;cursor:pointer;margin-bottom:3px;font-size:14px}#pnav button.on{background:var(--t-acc,#39d0d8);color:#022;font-weight:700}
  #pbody{flex:1;overflow:auto;padding:18px 24px 80px}#pbody h2{margin:0 0 10px}
  .pf{display:grid;grid-template-columns:200px 1fr;gap:8px 14px;align-items:center;max-width:760px}.pf label{font-size:13px;color:var(--t-dim,#93a0b4)}.pf input,.pf select{width:100%}
  .warn{border:2px solid #e8b64c;border-radius:12px;padding:10px 14px;margin:0 0 14px;font-size:13.5px;max-width:980px}
  #pt{border-collapse:collapse;width:100%;font-size:13.5px}#pt th{text-align:right;padding:7px 6px;font:700 12px "Segoe UI";color:var(--t-dim,#93a0b4);border-bottom:1px solid var(--t-line,#2c3646)}#pt th:first-child{text-align:left}
  #pt td{padding:6px;border-bottom:1px solid var(--t-line,#2c3646);text-align:right}#pt td:first-child{text-align:left}#pt input{width:70px;text-align:right}#pt tfoot td{font-weight:700}
  .net{color:#3fbf6f;font-weight:700}.pc2{background:var(--t-panel,#161b24);border:1px solid var(--t-line,#2c3646);border-radius:14px;padding:12px 16px;margin:0 0 12px;max-width:980px}
  .runs{display:flex;flex-direction:column;gap:8px;max-width:980px}.runs .pc2{display:flex;gap:12px;align-items:center;cursor:pointer;margin:0}
  </style><div id="pw"><div id="pnav"></div><div id="pbody"></div></div>`;
  ui.nav = $("#pnav"); ui.body = $("#pbody");
  Promise.all([rulesReady, kv("p")]).then(([, d]) => { if (d?.company) P = { ...P, ...d }; SEC.hist.start(TAB, P.people.length ? "Your payroll" : "Start", snap()); if (!P.company.name) page = "company"; draw(); });
}
function draw() {
  if (!R()) { ui.body.innerHTML = `<p>⚠ The payroll rules file couldn't be loaded.</p>`; return; }
  ui.nav.innerHTML = [["run", "💵 Run payroll"], ["people", "👥 People"], ["company", "🏢 Company"], ["reports", "📊 Reports"], ["rules", "📘 Tax rules"]].map(([k, n]) => `<button class="${page === k ? "on" : ""}" data-pg="${k}">${n}</button>`).join("") +
    `<div class="dim" style="font-size:11.5px;margin-top:14px;padding:0 6px">Rules: ${R().year}, checked ${R().checked}</div>`;
  ui.nav.onclick = e => { const k = e.target.closest("[data-pg]")?.dataset.pg; if (k) { page = k; openRun = null; draw(); } };
  ({ run: drawRuns, people: drawPeople, company: drawCompany, reports: drawReports, rules: drawRules })[page]();
}
const warnBox = () => `<div class="warn">⚠ <b>A helper, not tax advice.</b> Numbers follow the official ${R().year} IRS and ${R().states[P.company.state]?.name || "state"} rules (see 📘 Tax rules). Check your first payroll against the <a href="https://apps.irs.gov/app/tax-withholding-estimator" target="_blank" rel="noopener">IRS estimator</a> or your accountant, and keep filing deadlines yourself.</div>`;

// ---- company
function drawCompany() {
  const c = P.company; ui.body.innerHTML = `<h2>🏢 Company</h2><div class="pf">
    <label>Business name</label><input data-c="name" value="${esc(c.name)}"><label>Address (prints on checks)</label><input data-c="address" value="${esc(c.address)}">
    <label>Federal EIN</label><input data-c="ein" value="${esc(c.ein)}" placeholder="12-3456789"><label>State</label><select data-c="state">${Object.entries(R().states).map(([k, s]) => `<option value="${k}" ${c.state === k ? "selected" : ""}>${s.name}</option>`).join("")}</select>
    <label>Pay schedule</label><select data-c="schedule">${Object.entries(SCHED).map(([k, [n]]) => `<option value="${k}" ${c.schedule === k ? "selected" : ""}>${n}</option>`).join("")}</select>
    <label>Your state unemployment rate (%)</label><input data-c="suiRate" type="number" step="0.01" value="${esc(c.suiRate)}" placeholder="from your state's yearly rate notice">
    ${c.state === "HI" ? `<label>Hawaii E&T assessment (%)</label><input data-c="etRate" type="number" step="0.001" value="${esc(c.etRate)}" placeholder="from the same notice">` : ""}
    <label>Next check number</label><input data-c="nextCheck" type="number" value="${esc(c.nextCheck)}"></div>
    <p class="dim" style="max-width:760px;font-size:13px">No bank account numbers are stored here. Print checks on your bank's pre-printed check paper (with the bank line already on it), or on blank check stock with the printing your bank set up.${c.state === "HI" ? " Hawaii TDI and Prepaid Health Care depend on your plans: add them per person as an after-tax deduction for now." : ""}</p>`;
  ui.body.querySelectorAll("[data-c]").forEach(i => i.onchange = () => { P.company[i.dataset.c] = i.type === "number" && i.dataset.c === "nextCheck" ? +i.value : i.value; step("Company: " + i.dataset.c); if (i.tagName === "SELECT") draw(); });
}
// ---- people
function drawPeople() {
  ui.body.innerHTML = `<h2>👥 People <button class="btn go" id="padd" style="margin-left:10px">＋ Add a person</button></h2>${P.people.map(p => `<div class="pc2" data-p="${p.id}"><div class="pf">
    <label>Name</label><input data-k="name" value="${esc(p.name)}"><label>Address</label><input data-k="address" value="${esc(p.address || "")}">
    <label>Paid by</label><select data-k="payType"><option value="hourly" ${p.payType === "hourly" ? "selected" : ""}>The hour</option><option value="salary" ${p.payType === "salary" ? "selected" : ""}>Salary (per year)</option></select>
    <label>${p.payType === "salary" ? "Salary per year ($)" : "Pay per hour ($)"}</label><input data-k="rate" type="number" step="0.01" value="${esc(p.rate)}">
    <label>Before-tax deduction each pay ($)</label><input data-k="pretax" type="number" step="0.01" value="${esc(p.pretax || "")}" placeholder="e.g. health plan (Section 125)">
    <label>After-tax deduction each pay ($)</label><input data-k="after" type="number" step="0.01" value="${esc(p.after || "")}" placeholder="e.g. TDI share, garnishment">
    <label><b>Federal W-4</b> filing status</label><select data-w="status">${[["single", "Single or married filing separately"], ["mfj", "Married filing jointly"], ["hoh", "Head of household"]].map(([k, n]) => `<option value="${k}" ${p.w4.status === k ? "selected" : ""}>${n}</option>`).join("")}</select>
    <label>Step 2 box checked (two jobs)</label><input type="checkbox" data-w="step2" ${p.w4.step2 ? "checked" : ""} style="width:auto">
    <label>Step 3 (dependents, $ per year)</label><input data-w="step3" type="number" value="${esc(p.w4.step3 || "")}"><label>Step 4(a) other income ($/yr)</label><input data-w="step4a" type="number" value="${esc(p.w4.step4a || "")}">
    <label>Step 4(b) deductions ($/yr)</label><input data-w="step4b" type="number" value="${esc(p.w4.step4b || "")}"><label>Step 4(c) extra each pay ($)</label><input data-w="step4c" type="number" value="${esc(p.w4.step4c || "")}">
    <label>Exempt from federal withholding</label><input type="checkbox" data-w="exempt" ${p.w4.exempt ? "checked" : ""} style="width:auto">
    ${P.company.state === "HI" ? `<label><b>Hawaii HW-4</b> status</label><select data-h="status"><option value="single" ${p.hw4.status !== "married" ? "selected" : ""}>Single (or head of household)</option><option value="married" ${p.hw4.status === "married" ? "selected" : ""}>Married</option></select>
    <label>HW-4 allowances</label><input data-h="allowances" type="number" value="${esc(p.hw4.allowances ?? 0)}"><label>HW-4 extra each pay ($)</label><input data-h="extra" type="number" value="${esc(p.hw4.extra || "")}">
    <label>Exempt from Hawaii withholding</label><input type="checkbox" data-h="exempt" ${p.hw4.exempt ? "checked" : ""} style="width:auto">` : ""}
    <label>Still working here</label><input type="checkbox" data-k="active" ${p.active !== false ? "checked" : ""} style="width:auto"></div></div>`).join("") || `<p class="dim">Nobody yet. Add each person with what's on their W-4${P.company.state === "HI" ? " and HW-4" : ""}.</p>`}`;
  $("#padd").onclick = () => { P.people.push({ id: uid(), name: "New person", payType: "hourly", rate: "", w4: { status: "single" }, hw4: { status: "single", allowances: 0 }, active: true }); step("Added a person"); draw(); };
  ui.body.querySelectorAll(".pc2").forEach(card => { const p = P.people.find(x => x.id === card.dataset.p);
    card.querySelectorAll("[data-k],[data-w],[data-h]").forEach(i => i.onchange = () => { const v = i.type === "checkbox" ? i.checked : i.type === "number" ? (i.value === "" ? "" : +i.value) : i.value;
      if (i.dataset.k) p[i.dataset.k] = v; if (i.dataset.w) p.w4[i.dataset.w] = v; if (i.dataset.h) p.hw4[i.dataset.h] = v; step(`${p.name}: ${i.dataset.k || i.dataset.w || i.dataset.h}`); if (i.dataset.k === "payType") draw(); }); });
}
// ---- runs
function nextPeriod() { const per = P.company.schedule, last = P.runs.filter(r => r.end).sort((a, b) => b.end.localeCompare(a.end))[0]; const d = s => new Date(s + "T12:00"), f = x => x.toLocaleDateString("en-CA");
  let start = last ? d(last.end) : new Date(); if (last) start.setDate(start.getDate() + 1); const end = new Date(start);
  if (per === "weekly") end.setDate(end.getDate() + 6); else if (per === "biweekly") end.setDate(end.getDate() + 13); else if (per === "monthly") { end.setMonth(end.getMonth() + 1); end.setDate(end.getDate() - 1); } else end.setDate(end.getDate() + (start.getDate() <= 15 ? 15 - start.getDate() : new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate() - start.getDate()));
  const pay = new Date(end); pay.setDate(pay.getDate() + 5); return { start: f(start), end: f(end), payDate: f(pay) }; }
function drawRuns() {
  if (openRun) return drawRun(P.runs.find(r => r.id === openRun));
  ui.body.innerHTML = `<h2>💵 Run payroll</h2>${warnBox()}<button class="btn go" id="pnew" ${P.people.some(p => p.active !== false) ? "" : "disabled"}>＋ Start the next payroll</button>${P.people.length ? "" : ` <span class="dim">Add people first (👥 People).</span>`}
    <div class="runs" style="margin-top:14px">${P.runs.slice().reverse().map(r => { const t = r.lines.reduce((a, l) => (a.g += l.gross || 0, a.n += l.net || 0, a), { g: 0, n: 0 }); return `<div class="pc2" data-r="${r.id}"><b style="flex:1">${r.start} → ${r.end}</b><span>Pay day ${r.payDate}</span><span>${money(t.g)} gross</span><span class="net">${money(t.n)} take-home</span><span>${r.status === "done" ? "✅ done" : "✏ draft"}</span></div>`; }).join("")}</div>`;
  $("#pnew").onclick = () => { const r = { id: uid(), ...nextPeriod(), status: "draft", lines: P.people.filter(p => p.active !== false).map(p => ({ pid: p.id, hours: p.payType === "hourly" ? (P.company.schedule === "weekly" ? 40 : P.company.schedule === "biweekly" ? 80 : P.company.schedule === "monthly" ? 173.33 : 86.67) : 0, ot: 0, bonus: 0 })) };
    r.lines.forEach(l => calc(r, l)); P.runs.push(r); openRun = r.id; step("New payroll " + r.start); draw(); };
  ui.body.querySelectorAll("[data-r]").forEach(c => c.onclick = () => { openRun = c.dataset.r; draw(); });
}
function totals(lines) { return lines.reduce((a, l) => { for (const k of ["gross", "pretax", "fed", "ss", "med", "state", "other", "net"]) a[k] = r2((a[k] || 0) + (l[k] || 0)); for (const k in l.er || {}) a["er_" + k] = r2((a["er_" + k] || 0) + l.er[k]); return a; }, {}); }
function drawRun(r) {
  const done = r.status === "done"; if (!done) r.lines.forEach(l => calc(r, l)); const T = totals(r.lines), name = id => P.people.find(p => p.id === id)?.name || "?";
  const st = P.company.state === "HI";
  ui.body.innerHTML = `<h2><a href="#" id="pback">← Payrolls</a> · ${r.start} → ${r.end}</h2>${done ? "" : warnBox()}
    <div class="row" style="display:flex;gap:10px;align-items:center;margin:0 0 10px;flex-wrap:wrap">Pay period <input type="date" id="rs" value="${r.start}" ${done ? "disabled" : ""}> to <input type="date" id="re" value="${r.end}" ${done ? "disabled" : ""}> · Pay day <input type="date" id="rp" value="${r.payDate}" ${done ? "disabled" : ""}></div>
    <table id="pt"><tr><th>Person</th><th>Hours</th><th>Overtime</th><th>Bonus</th><th>Gross</th><th>Federal</th><th>Social Sec.</th><th>Medicare</th>${st ? "<th>Hawaii</th>" : ""}<th>Other</th><th>Take-home</th>${done ? "<th>Check #</th>" : ""}</tr>
    ${r.lines.map((l, i) => { const p = P.people.find(x => x.id === l.pid); return `<tr data-i="${i}"><td>${esc(name(l.pid))}${p?.payType === "salary" ? ` <span class="dim">(salary)</span>` : ""}</td>
      <td>${p?.payType === "salary" ? "" : `<input type="number" step="0.25" data-f="hours" value="${l.hours}" ${done ? "disabled" : ""}>`}</td><td>${p?.payType === "salary" ? "" : `<input type="number" step="0.25" data-f="ot" value="${l.ot || 0}" ${done ? "disabled" : ""}>`}</td><td><input type="number" step="0.01" data-f="bonus" value="${l.bonus || 0}" ${done ? "disabled" : ""}></td>
      <td>${money(l.gross)}</td><td>${money(l.fed)}</td><td>${money(l.ss)}</td><td>${money(l.med)}</td>${st ? `<td>${money(l.state)}</td>` : ""}<td>${money(r2((l.pretax || 0) + (l.other || 0)))}</td><td class="net">${money(l.net)}</td>${done ? `<td>${l.checkNo || ""}</td>` : ""}</tr>`; }).join("")}
    <tfoot><tr><td>Total</td><td></td><td></td><td></td><td>${money(T.gross)}</td><td>${money(T.fed)}</td><td>${money(T.ss)}</td><td>${money(T.med)}</td>${st ? `<td>${money(T.state)}</td>` : ""}<td>${money(r2(T.pretax + T.other))}</td><td class="net">${money(T.net)}</td>${done ? "<td></td>" : ""}</tr></tfoot></table>
    <div class="pc2" style="margin-top:14px"><b>What the business pays on top</b> (not taken from anyone's pay): Social Security ${money(T.er_ss)} · Medicare ${money(T.er_med)} · Federal unemployment (FUTA) ${money(T.er_futa)} · State unemployment ${money(T.er_sui)}${P.company.suiRate ? "" : ` <span style="color:#e8b64c">(type your rate in 🏢 Company)</span>`}${st ? ` · E&T ${money(T.er_et)}` : ""}
      <br>To send the IRS for this payroll (withheld + both halves of FICA): <b>${money(r2(T.fed + T.ss + T.er_ss + T.med + T.er_med))}</b>${st ? ` · To Hawaii (withheld): <b>${money(T.state)}</b>` : ""}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">${done ? `<button class="btn go" id="pchk">🖨 Print checks</button><button class="btn" id="pstub">🖨 Print pay stubs</button><button class="btn" id="preopen">↩ Reopen to fix</button>` : `<button class="btn go" id="papprove">✅ Approve and finish</button><button class="btn" id="pdelrun">🗑 Throw away this draft</button>`}</div>`;
  $("#pback").onclick = e => { e.preventDefault(); openRun = null; draw(); };
  ui.body.querySelectorAll("#pt input").forEach(i => i.onchange = () => { const l = r.lines[+i.closest("tr").dataset.i]; l[i.dataset.f] = +i.value || 0; calc(r, l); step(`${name(l.pid)}: ${i.dataset.f} ${i.value}`); drawRun(r); });
  for (const [id, k] of [["rs", "start"], ["re", "end"], ["rp", "payDate"]]) $("#" + id)?.addEventListener("change", e => { r[k] = e.target.value; step("Dates"); drawRun(r); });
  $("#papprove")?.addEventListener("click", () => { if (r.lines.some(l => l.net < 0)) return SEC.toast("Someone's take-home is below zero: check their deductions."); r.lines.forEach(l => { calc(r, l); l.checkNo = P.company.nextCheck++; }); r.status = "done"; step("Approved payroll " + r.start); drawRun(r); SEC.toast("Done. Print the checks and pay stubs when you're ready."); });
  $("#pdelrun")?.addEventListener("click", () => { P.runs = P.runs.filter(x => x !== r); openRun = null; step("Threw away a draft"); draw(); });
  $("#preopen")?.addEventListener("click", () => { if (!confirm("Reopen this payroll? Checks already printed should be voided.")) return; r.status = "draft"; step("Reopened payroll"); drawRun(r); });
  $("#pchk")?.addEventListener("click", () => print(r.lines.map(l => checkHtml(r, l)).join(""), "Checks"));
  $("#pstub")?.addEventListener("click", () => print(r.lines.map(l => `<div class="pg">${stubHtml(r, l)}</div>`).join(""), "Pay stubs"));
}

// ------------------------------------------------------------------ checks and pay stubs (printed)
const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"], TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function words(n) { const h = x => x < 20 ? ONES[x] : x < 100 ? TENS[Math.floor(x / 10)] + (x % 10 ? "-" + ONES[x % 10] : "") : ONES[Math.floor(x / 100)] + " hundred" + (x % 100 ? " " + h(x % 100) : "");
  const d = Math.floor(n), c = Math.round((n - d) * 100); let s = ""; const th = Math.floor(d / 1000), rest = d % 1000; if (th) s += h(th) + " thousand" + (rest ? " " : ""); if (rest || !th) s += rest ? h(rest) : "zero";
  s = s.charAt(0).toUpperCase() + s.slice(1); return `${s} and ${String(c).padStart(2, "0")}/100`; }
function stubHtml(r, l) { const p = P.people.find(x => x.id === l.pid) || {}, Y = ytd(l.pid, r.payDate.slice(0, 4), null), st = P.company.state === "HI";
  const row = (n, c, y) => `<tr><td>${n}</td><td class="n">${money(c)}</td><td class="n">${money(y)}</td></tr>`;
  return `<div class="stub"><div class="sh"><b>${esc(P.company.name)}</b> · Pay stub · ${esc(p.name)}<span>Period ${r.start} – ${r.end} · Paid ${r.payDate}${l.checkNo ? ` · Check ${l.checkNo}` : ""}</span></div>
  <table><tr><th></th><th>This pay</th><th>Year to date</th></tr>${row(p.payType === "salary" ? "Salary" : `Hours ${l.hours}${l.ot ? ` + ${l.ot} overtime` : ""} @ ${money(+p.rate)}`, l.gross, Y.gross)}
  ${l.pretax ? row("Before-tax deduction", -l.pretax, 0) : ""}${row("Federal income tax", -l.fed, -Y.fed)}${row("Social Security", -l.ss, -Y.ss)}${row("Medicare", -l.med, -Y.med)}${st ? row("Hawaii income tax", -l.state, -Y.state) : ""}${l.other ? row("After-tax deduction", -l.other, 0) : ""}
  <tr class="tot"><td>Take-home</td><td class="n">${money(l.net)}</td><td class="n">${money(Y.net)}</td></tr></table></div>`; }
function checkHtml(r, l) { const p = P.people.find(x => x.id === l.pid) || {};
  return `<div class="pg"><div class="check"><div class="co"><b>${esc(P.company.name)}</b><br>${esc(P.company.address)}</div><div class="no">${l.checkNo || ""}</div><div class="dt">Date ${new Date(r.payDate + "T12:00").toLocaleDateString()}</div>
  <div class="pay">Pay to the order of <b>${esc(p.name)}</b></div><div class="amt">${money(l.net).replace("$", "$ ")}</div><div class="wd">${words(l.net)} <span>Dollars</span></div>
  <div class="addr">${esc(p.address || "")}</div><div class="memo">Memo: Pay ${r.start} – ${r.end}</div><div class="sig">Signature</div></div>${stubHtml(r, l)}${stubHtml(r, l)}</div>`; }
function print(body, title) {
  let f = $("#pprint"); f?.remove(); f = document.createElement("iframe"); f.id = "pprint"; f.style.cssText = "position:fixed;width:0;height:0;border:0"; document.body.appendChild(f);
  f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>@page{size:letter;margin:.4in}body{font:12px Arial,sans-serif;color:#000;margin:0}.pg{break-after:page}
  .check{position:relative;height:3.3in;border-bottom:1px dashed #999}.co{position:absolute;left:.1in;top:.15in}.no{position:absolute;right:.2in;top:.15in;font-size:14px}.dt{position:absolute;right:.2in;top:.55in}
  .pay{position:absolute;left:.1in;top:1.05in;font-size:13px}.amt{position:absolute;right:.3in;top:1.0in;border:1px solid #000;padding:3px 10px;font-size:15px;font-weight:bold}.wd{position:absolute;left:.1in;top:1.45in;font-size:13px;border-bottom:1px solid #000;width:6.4in}.wd span{float:right}
  .addr{position:absolute;left:.5in;top:1.85in}.memo{position:absolute;left:.1in;top:2.55in}.sig{position:absolute;right:.3in;top:2.55in;border-top:1px solid #000;width:2.6in;text-align:center;font-size:10px}
  .stub{height:3.2in;border-bottom:1px dashed #999;padding:.12in .1in;box-sizing:border-box}.sh{display:flex;justify-content:space-between;margin-bottom:6px}.sh span{color:#444}.stub table{width:100%;border-collapse:collapse}.stub th,.stub td{padding:2px 6px;text-align:left;border-bottom:1px solid #eee}.stub .n,.stub th{text-align:right}.stub th:first-child{text-align:left}.stub .tot td{font-weight:bold;border-top:1px solid #000}</style></head><body>${body}</body></html>`;
  f.onload = () => { SEC.toast("Load your check paper (checks) or plain paper (stubs), then print. Or choose Save as PDF.", 5000); f.contentWindow.print(); };
}

// ------------------------------------------------------------------ reports
function drawReports() {
  const year = new Date().getFullYear().toString(), runs = P.runs.filter(r => r.status === "done" && r.payDate.startsWith(year)), st = P.company.state === "HI";
  const q = n => runs.filter(r => Math.ceil(+r.payDate.slice(5, 7) / 3) === n), sumL = rs => totals(rs.flatMap(r => r.lines)), wagesOf = rs => rs.flatMap(r => r.lines).reduce((a, l) => ({ w: a.w + l.wages, ssw: a.ssw + l.ssw }), { w: 0, ssw: 0 });
  let h = `<h2>📊 Reports · ${year}</h2>${warnBox()}<div class="pc2"><b>Each quarter</b> (what goes on IRS Form 941${st ? " and Hawaii HW-14" : ""})<table id="pt" style="margin-top:6px"><tr><th>Quarter</th><th>Wages</th><th>Federal withheld</th><th>SS wages</th><th>SS tax (both)</th><th>Medicare tax (both)</th><th>Total to IRS</th>${st ? "<th>HI withheld</th>" : ""}</tr>`;
  for (const n of [1, 2, 3, 4]) { const rs = q(n), T = sumL(rs), W = wagesOf(rs); h += `<tr><td>Q${n}</td><td>${money(W.w)}</td><td>${money(T.fed || 0)}</td><td>${money(W.ssw)}</td><td>${money((T.ss || 0) + (T.er_ss || 0))}</td><td>${money((T.med || 0) + (T.er_med || 0))}</td><td><b>${money((T.fed || 0) + (T.ss || 0) + (T.er_ss || 0) + (T.med || 0) + (T.er_med || 0))}</b></td>${st ? `<td>${money(T.state || 0)}</td>` : ""}</tr>`; }
  const TY = sumL(runs); h += `</table><p class="dim" style="font-size:12.5px">FUTA for the year (Form 940): ${money(TY.er_futa || 0)} · State unemployment: ${money(TY.er_sui || 0)}</p></div>`;
  h += `<div class="pc2"><b>Each person this year</b> (for W-2${st ? " and HW-2" : ""})<table id="pt" style="margin-top:6px"><tr><th>Person</th><th>Wages (box 1)</th><th>Federal withheld</th><th>SS wages</th><th>SS tax</th><th>Medicare wages</th><th>Medicare tax</th>${st ? "<th>HI wages</th><th>HI withheld</th>" : ""}</tr>`;
  for (const p of P.people) { const Y = ytd(p.id, year, null); if (!Y.gross) continue; h += `<tr><td>${esc(p.name)}</td><td>${money(Y.wages)}</td><td>${money(Y.fed)}</td><td>${money(Y.ssw)}</td><td>${money(Y.ss)}</td><td>${money(Y.wages)}</td><td>${money(Y.med)}</td>${st ? `<td>${money(Y.wages)}</td><td>${money(Y.state)}</td>` : ""}</tr>`; }
  h += `</table></div><button class="btn go" id="pxl">⇩ Payroll register as Excel</button>`; ui.body.innerHTML = h;
  $("#pxl").onclick = async () => { if (!window.SEC_SHEETS?.load) return; const cells = {}, hd = ["Pay day", "Period", "Person", "Check", "Gross", "Before-tax", "Federal", "Social Security", "Medicare", "State", "After-tax", "Take-home"]; hd.forEach((v, i) => cells[String.fromCharCode(65 + i) + "1"] = { v, s: { b: true, bg: "#eef2f7" } }); let k = 2;
    for (const r of runs) for (const l of r.lines) { [r.payDate, r.start + " – " + r.end, P.people.find(p => p.id === l.pid)?.name || "", String(l.checkNo || ""), l.gross, l.pretax, l.fed, l.ss, l.med, l.state, l.other, l.net].forEach((v, i) => cells[String.fromCharCode(65 + i) + k] = typeof v === "number" ? { v: String(v), s: { nf: "cur" } } : { v }); k++; }
    const keep = window.SEC_SHEETS.D; window.SEC_SHEETS.load({ name: "Payroll " + year, cur: 0, sheets: [{ id: uid(), name: "Register", cells, cw: { A: 100, B: 170, C: 160 }, rows: k + 20, cols: 26, charts: [] }] }, true);
    try { SEC.save(new Blob([await window.SEC_SHEETS.toXlsx()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `Payroll register ${year}.xlsx`); } finally { window.SEC_SHEETS.load(keep, true); } };
}
// ------------------------------------------------------------------ the rules, where they came from, and how to update them
function drawRules() {
  const Rr = R(), st = Rr.states[P.company.state];
  ui.body.innerHTML = `<h2>📘 Tax rules for ${Rr.year}</h2><p>Checked <b>${Rr.checked}</b>. ${esc(Rr.note)}</p>
  <div class="pc2"><b>Federal income tax</b><br>${esc(Rr.federal.source)}<br><span class="dim">Step 2 not checked: subtract $${Rr.federal.line1g.mfj.toLocaleString()} (married jointly) or $${Rr.federal.line1g.other.toLocaleString()} (everyone else) before the table.</span></div>
  <div class="pc2"><b>Social Security & Medicare</b><br>${esc(Rr.fica.source)}</div><div class="pc2"><b>Federal unemployment</b><br>${esc(Rr.futa.source)}</div>
  ${st ? `<div class="pc2"><b>${esc(st.name)}</b><br>${esc(st.source)}${st.allowance ? `<br><span class="dim">$${st.allowance.toLocaleString()} per allowance, plus a $${st.extra_lump_sum.toLocaleString()} extra allowance; head of household uses the single table.</span>` : ""}<br>${esc(st.sui_base_source || "")}</div>` : ""}
  <div class="pc2"><b>Keep it up to date</b><br>Rules change every January (and sometimes mid-year).
   <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn go" id="pask">🤖 Ask Claude Code for the latest rules</button><button class="btn" id="pload">📂 Load a newer rules file</button>${P.rulesOverride ? `<button class="btn" id="preset">↺ Back to the built-in ${RULES.year} rules</button>` : ""}</div>
   <p class="dim" style="font-size:12.5px">"Ask Claude Code" copies a request you can paste to Claude Code: it reads the newest IRS Publication 15-T, the ${esc(st?.name || "state")} employer guide and the wage bases, makes a new rules file, and checks it against the official worked examples before you use it.</p></div>`;
  $("#pask").onclick = () => { const txt = `Please update the Secretary payroll rule pack (Secretary's app/web folder: secretary_payroll_rules_${Rr.year}.json) for the current year. Read the newest IRS Publication 15-T (Worksheet 1A line 1g amounts and every Annual Percentage Method table, standard and Step 2 checkbox), the SSA Social Security wage base, FUTA, the ${st?.name || "state"} employer withholding guide (Hawaii: Booklet A Appendix Part 1), and the state unemployment wage base. Copy every number exactly with its source, keep the same JSON shape, save it as a new file for the new year, and test it against the official worked examples before I use it. Also tell me about any law changes that affect payroll (e.g. tips/overtime rules).`;
    navigator.clipboard.writeText(txt).then(() => SEC.toast("Copied. Paste it to Claude Code (in the studio: Studio Chat or a Claude Code session).", 6000)).catch(() => SEC.toast("Couldn't copy: " + esc(txt.slice(0, 80)) + "…")); };
  $("#pload").onclick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = ".json"; i.onchange = async () => { try { const j = JSON.parse(await i.files[0].text()); if (!j.federal?.tables || !j.fica) throw 0; P.rulesOverride = j; step("Loaded rules " + j.year); draw(); SEC.toast(`Using the ${j.year} rules (checked ${j.checked}).`); } catch { SEC.toast("That isn't a payroll rules file."); } }; i.click(); };
  $("#preset")?.addEventListener("click", () => { P.rulesOverride = null; step("Built-in rules"); draw(); });
}

SEC.commands(TAB, [
  { id: "prun", label: "Run payroll", short: "Run", icon: "💵", top: true, words: "pay employees wages", run: () => { page = "run"; openRun = null; draw(); } },
  { id: "ppeople", label: "People (W-4, HW-4, pay)", short: "People", icon: "👥", top: true, words: "employee staff add", run: () => { page = "people"; draw(); } },
  { id: "preports", label: "Payroll reports (941, W-2)", short: "Reports", icon: "📊", top: true, words: "quarter 941 w2 hw14 register", run: () => { page = "reports"; draw(); } },
  { id: "prules", label: "Payroll tax rules", short: "Rules", icon: "📘", top: true, words: "tables update latest", run: () => { page = "rules"; draw(); } },
]);
SEC.ready(TAB, { mount, snapshot: snap, restore });
window.SEC_PAYROLL = { federal: (w, per, wages) => federal(w, per, wages), hawaii: (h, per, wages) => hawaii(h, per, wages), words, get P() { return P; }, rulesReady, calc, draw };
