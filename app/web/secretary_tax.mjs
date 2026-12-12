// Secretary · Tax tab v1 (24 Nov 2026): a friendly 2026 federal return organizer + live estimate. The user: "AI helps fill out and
// file taxes… these companies have gouged people… you are doing all the hard part, a few buttons to click by the user is easy",
// and "I will need your help with this in May". Plain questions in five cards → the result (refund or owe) with every step shown,
// mapped to the Form 1040 lines. It pulls charity / medical / taxes paid from Money, and W-2 numbers can be typed or come from Payroll.
// Numbers: secretary_tax_rules_2026.json (Rev. Proc. 2025-32; new 2025-law deductions flagged "law text"). The official 2026 forms come
// out in early 2027: then Secretary fills them (or Free File Fillable Forms / print-and-mail). Not tax advice; nothing is filed from here.
const SEC = window.SEC, esc = SEC.esc, TAB = "tax";
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const money = n => (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let RULES = null; const ready = fetch(new URL("./secretary_tax_rules_2026.json", import.meta.url)).then(r => r.json()).then(j => RULES = j).catch(() => null);
let dbp; const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open("secretary_tax", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = async (k, v) => { const d = await db(); return new Promise(ok => { const t = d.transaction("kv", v === undefined ? "readonly" : "readwrite"), s = t.objectStore("kv"), q = v === undefined ? s.get(k) : s.put(v, k); t.oncomplete = () => ok(q.result); t.onerror = () => ok(null); }); };
const blank = () => ({ status: "single", you65: false, youBlind: false, sp65: false, spBlind: false, kids: 0, otherDeps: 0, w2: [], se: { gross: 0, expenses: 0 }, interest: 0, taxExemptInt: 0, ordDiv: 0, qualDiv: 0, ltcg: 0, stcg: 0, unemployment: 0, ssBenefits: 0, retirement: 0, otherInc: 0,
  ira: 0, hsa: 0, studentLoan: 0, tips: 0, overtime: 0, carLoan: 0, mortgage: 0, propTax: 0, stateTax: 0, charity: 0, medical: 0, estPaid: 0, otherWithheld: 0 });
let T = blank();
const snap = () => structuredClone({ T }); function restore(s) { T = structuredClone(s.T); kv("t", T); draw(); }
function step(label) { SEC.hist.push(TAB, label, snap()); kv("t", T); }

// ------------------------------------------------------------------ the return, step by step (each step is shown to the person)
function lookup(rows, x) { for (const [lo, hi, base, pct, over] of rows) if (x >= lo && (hi == null || x <= hi)) return base + pct * (x - over); return 0; }
const fs = s => ({ single: "single", mfj: "mfj", hoh: "hoh", mfs: "mfs" })[s] || "single";
function compute(t = T) {
  const R = RULES, st = fs(t.status), mfj = st === "mfj", lines = [], L = (k, n, v, f) => { lines.push({ k, n, v: r2(v), f }); return r2(v); };
  const wages = L("wages", "Wages from jobs (W-2 box 1)", t.w2.reduce((a, w) => a + (+w.wages || 0), 0), "1040 line 1a");
  const ssWages = t.w2.reduce((a, w) => a + (+w.ssWages || +w.wages || 0), 0);
  // self-employment (Schedule C + SE)
  const seNet = Math.max(0, (+t.se.gross || 0) - (+t.se.expenses || 0)), seBase = seNet * R.other.se_factor;
  const seTax = seNet > 400 ? r2(Math.min(seBase, Math.max(0, R.other.ss_wage_base - ssWages)) * R.other.se_ss_rate + seBase * R.other.se_med_rate) : 0;
  if (seNet) L("se", "Self-employed profit (Schedule C)", seNet, "Schedule 1 line 3");
  const capNet = (+t.ltcg || 0) + (+t.stcg || 0), capCounted = Math.max(-R.other.capital_loss_limit / (st === "mfs" ? 2 : 1), capNet);
  const before = wages + (+t.interest || 0) + (+t.ordDiv || 0) + capCounted + seNet + (+t.unemployment || 0) + (+t.retirement || 0) + (+t.otherInc || 0);
  // Social Security benefits: the IRS worksheet (provisional income)
  const SSB = +t.ssBenefits || 0, b1 = R.other.ss_benefits.base1[mfj ? "mfj" : "other"], b2 = R.other.ss_benefits.base2[mfj ? "mfj" : "other"];
  const aboveLine0 = seTax / 2 + (+t.ira || 0) + (+t.hsa || 0) + Math.min(R.other.student_loan_interest_max, +t.studentLoan || 0);
  const prov = before - aboveLine0 + (+t.taxExemptInt || 0) + SSB / 2;
  const ssTaxable = !SSB ? 0 : prov <= b1 ? 0 : prov <= b2 ? Math.min(SSB / 2, (prov - b1) / 2) : Math.min(SSB * .85, .85 * (prov - b2) + Math.min(SSB / 2, (b2 - b1) / 2));
  if (t.interest) L("int", "Interest", +t.interest, "line 2b"); if (t.ordDiv) L("div", "Dividends", +t.ordDiv, "line 3b"); if (capNet) L("cap", "Capital gains (losses count up to $3,000)", capCounted, "line 7");
  if (t.unemployment) L("ui", "Unemployment", +t.unemployment, "Schedule 1 line 7"); if (SSB) L("ss", "Taxable part of Social Security", ssTaxable, "line 6b"); if (t.retirement) L("ret", "Retirement payouts (taxable part)", +t.retirement, "lines 4b/5b"); if (t.otherInc) L("oth", "Other income", +t.otherInc, "Schedule 1 line 8");
  const total = L("total", "Total income", before + ssTaxable, "line 9");
  const adj = L("adj", "Adjustments (½ self-employment tax, IRA, HSA, student loan interest)", -aboveLine0, "line 10"), agi = L("agi", "Adjusted gross income (AGI)", total + adj, "line 11");
  // deductions: the bigger of standard or itemized, and the new 2025-law deductions on top
  const boxes = [t.you65, t.youBlind, mfj && t.sp65, mfj && t.spBlind].filter(Boolean).length, unmarried = st === "single" || st === "hoh";
  const standard = R.standard[st] + boxes * (unmarried ? R.standard.aged_blind_unmarried : R.standard.aged_blind_married);
  const S = R.new_deductions_law_text.salt, saltCap = Math.max(S.floor, (st === "mfs" ? S.cap_mfs : S.cap) - Math.max(0, agi - S.phaseout_start) * S.phaseout_rate);
  const salt = Math.min(saltCap, (+t.propTax || 0) + (+t.stateTax || 0)), med = Math.max(0, (+t.medical || 0) - agi * R.other.medical_floor);
  const itemized = salt + (+t.mortgage || 0) + (+t.charity || 0) + med, useItem = itemized > standard;
  const ded = L("ded", useItem ? `Itemized deductions (SALT ${money(salt)}, mortgage, charity, medical over 7.5%)` : "Standard deduction" + (boxes ? ` (incl. ${boxes} age/blind box${boxes > 1 ? "es" : ""})` : ""), -(useItem ? itemized : standard), "line 12e");
  const N = R.new_deductions_law_text, key = mfj ? "mfj" : "other", over = (start, per) => Math.floor(Math.max(0, agi - start) / 1000) * per;
  const n65 = (t.you65 ? 1 : 0) + (mfj && t.sp65 ? 1 : 0), senior = n65 ? Math.max(0, n65 * N.senior.per_person_65 - Math.max(0, agi - N.senior.phaseout_start[key]) * N.senior.phaseout_rate) : 0;
  const tips = Math.max(0, Math.min(+t.tips || 0, N.tips.cap) - over(N.tips.phaseout_start[key], N.tips.reduce_per_1000));
  const ot = Math.max(0, Math.min(+t.overtime || 0, N.overtime.cap[key]) - over(N.overtime.phaseout_start[key], N.overtime.reduce_per_1000));
  const car = Math.max(0, Math.min(+t.carLoan || 0, N.car_loan_interest.cap) - over(N.car_loan_interest.phaseout_start[key], N.car_loan_interest.reduce_per_1000));
  const newDed = senior + tips + ot + car; if (newDed) L("new", `New 2025-law deductions (${[senior && "senior", tips && "tips", ot && "overtime", car && "car loan interest"].filter(Boolean).join(", ")})`, -newDed, "Schedule 1-A");
  const preQbi = Math.max(0, agi - (useItem ? itemized : standard) - newDed), qbiBase = Math.max(0, seNet - seTax / 2), qbi = Math.min(qbiBase, preQbi - Math.max(0, +t.qualDiv || 0) - Math.max(0, Math.min(+t.ltcg || 0, capNet))) * R.other.qbi_rate;
  if (qbi > 0) L("qbi", "Qualified business income deduction (20%, simplified)", -qbi, "line 13a");
  const taxable = L("taxable", "Taxable income", Math.max(0, preQbi - Math.max(0, qbi)), "line 15");
  // tax: capital gains and qualified dividends get their lower rates (Qualified Dividends and Capital Gain Tax Worksheet)
  const pref = Math.max(0, Math.min(taxable, (+t.qualDiv || 0) + Math.max(0, Math.min(+t.ltcg || 0, capNet)))), ord = taxable - pref;
  const z = R.capital_gains.zero_max[st], f = R.capital_gains.fifteen_max[st], at0 = Math.min(pref, Math.max(0, z - ord)), at15 = Math.min(pref - at0, Math.max(0, f - ord - at0)), at20 = pref - at0 - at15;
  const tax = L("tax", "Income tax" + (pref ? " (with the lower capital-gains rates)" : ""), Math.min(lookup(R.brackets[st], taxable), lookup(R.brackets[st], ord) + at15 * .15 + at20 * .20), "line 16");
  // credits: child tax credit (part can come back as a refund) and other dependents
  const C = R.child_tax_credit, ctcFull = (+t.kids || 0) * C.per_child + (+t.otherDeps || 0) * C.other_dependent, red = Math.ceil(Math.max(0, agi - C.phaseout_start[mfj ? "mfj" : "other"]) / 1000) * C.phaseout_per_1000;
  const ctc = Math.max(0, ctcFull - red), nonref = Math.min(tax, ctc), earned = wages + seNet - seTax / 2;
  const actc = Math.min(Math.max(0, ctc - nonref), (+t.kids || 0) * C.refundable_max, Math.max(0, earned - C.refund_earned_floor) * C.refund_rate);
  if (ctc) L("ctc", "Child and dependent credits (used against the tax)", -nonref, "line 19");
  if (seTax) L("set", "Self-employment tax (Social Security + Medicare)", seTax, "Schedule 2 line 4");
  const totalTax = L("tottax", "Total tax", tax - nonref + seTax, "line 24");
  const withheld = t.w2.reduce((a, w) => a + (+w.fed || 0), 0) + (+t.otherWithheld || 0);
  const paid = L("paid", "Already paid (withheld + estimates)" + (actc ? ` + refundable child credit ${money(actc)}` : ""), withheld + (+t.estPaid || 0) + actc, "lines 25–33");
  const result = r2(paid - totalTax);
  return { lines, result, agi, taxable, totalTax, useItem, itemized: r2(itemized), standard, effective: total > 0 ? totalTax / total : 0, bracket: (R.brackets[st].find(([lo, hi]) => taxable >= lo && (hi == null || taxable <= hi)) || [0, 0, 0, 0])[3] };
}

// ------------------------------------------------------------------ the page
const ui = {};
function mount(el) {
  el.innerHTML = `<style>
  #tw{width:100%;height:100%;overflow:auto;padding:18px 24px 80px}#tw .grid2{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(320px,1fr);gap:18px;align-items:start}@media(max-width:1100px){#tw .grid2{grid-template-columns:1fr}}
  .tc{background:var(--t-panel,#161b24);border:1px solid var(--t-line,#2c3646);border-radius:16px;padding:14px 18px;margin:0 0 14px}.tc h3{margin:0 0 10px;font-size:16px}
  .tf{display:grid;grid-template-columns:1fr 150px;gap:7px 12px;align-items:center}.tf label{font-size:13.5px}.tf input,.tf select{width:100%;text-align:right}.tf select{text-align:left}.tf .hint{grid-column:1/-1;font-size:12px;color:var(--t-dim,#93a0b4);margin-top:-4px}
  .res{position:sticky;top:0}.big{font-size:34px;font-weight:800;margin:4px 0}.walk{width:100%;border-collapse:collapse;font-size:13px}.walk td{padding:5px 4px;border-bottom:1px solid var(--t-line,#2c3646)}.walk td.v{text-align:right;white-space:nowrap}.walk td.f{color:var(--t-dim,#93a0b4);font-size:11.5px;white-space:nowrap}
  .walk tr.key td{font-weight:700}.w2{display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr 30px;gap:6px;margin:4px 0}.w2 input{width:100%}
  .chips{display:flex;gap:6px;flex-wrap:wrap}.chips label{border:1px solid var(--t-line,#2c3646);border-radius:999px;padding:4px 12px;cursor:pointer;font-size:13px}.chips input{display:none}.chips label.on{background:var(--t-acc,#39d0d8);color:#022;font-weight:700}
  </style><div id="tw"></div>`;
  ui.w = $("#tw");
  Promise.all([ready, kv("t")]).then(([, d]) => { if (d) T = { ...blank(), ...d }; SEC.hist.start(TAB, "Your 2026 taxes", snap()); draw(); });
}
const num = (k, label, hint = "") => { const v = k.split(".").reduce((o, p) => o?.[p], T); return `<label>${label}</label><input type="number" step="0.01" data-k="${k}" value="${v || ""}" placeholder="0">${hint ? `<div class="hint">${hint}</div>` : ""}`; };
function draw() {
  if (!RULES) { ui.w.innerHTML = "⚠ The tax rules file couldn't be loaded."; return; }
  const c = compute(), owe = c.result < 0;
  ui.w.innerHTML = `<div class="grid2"><div>
  <div class="tc" style="border-color:#e8b64c">⚠ <b>Your ${RULES.year} federal return, estimated.</b> Built on the IRS's official ${RULES.year} numbers (Rev. Proc. 2025-32). It's a helper, not tax advice, and nothing is filed from here. The official ${RULES.year} forms come out in January ${RULES.year + 1}: then Secretary fills them in for you to check and send.</div>
  <div class="tc"><h3>1 · About you</h3><div class="chips">${[["single", "Single"], ["mfj", "Married, filing together"], ["mfs", "Married, filing separately"], ["hoh", "Head of household"]].map(([k, n]) => `<label class="${T.status === k ? "on" : ""}"><input type="radio" name="st" value="${k}" ${T.status === k ? "checked" : ""}>${n}</label>`).join("")}</div>
    <div class="chips" style="margin-top:8px">${[["you65", "I'm 65 or older"], ["youBlind", "I'm blind"], ...(T.status === "mfj" ? [["sp65", "My spouse is 65+"], ["spBlind", "My spouse is blind"]] : [])].map(([k, n]) => `<label class="${T[k] ? "on" : ""}"><input type="checkbox" data-b="${k}" ${T[k] ? "checked" : ""}>${n}</label>`).join("")}</div>
    <div class="tf" style="margin-top:10px">${num("kids", "Children under 17 you support")}${num("otherDeps", "Other people you support (older kids, parents)")}</div></div>
  <div class="tc"><h3>2 · Money that came in</h3><b style="font-size:13.5px">Jobs (one row per W-2)</b><div class="w2 dim" style="font-size:11.5px"><span>Employer</span><span>Box 1 wages</span><span>Box 2 federal withheld</span><span>Box 3 SS wages</span><span></span></div>
    ${T.w2.map((w, i) => `<div class="w2"><input data-w="${i}|name" value="${esc(w.name || "")}" placeholder="Employer"><input type="number" step="0.01" data-w="${i}|wages" value="${w.wages || ""}"><input type="number" step="0.01" data-w="${i}|fed" value="${w.fed || ""}"><input type="number" step="0.01" data-w="${i}|ssWages" value="${w.ssWages || ""}"><button class="cb" data-wx="${i}">✕</button></div>`).join("")}
    <div style="display:flex;gap:6px;margin:6px 0 12px"><button class="cb" id="tw2">＋ A W-2</button>${window.SEC_PAYROLL?.P?.runs?.some(r => r.status === "done") ? `<button class="cb" id="tpay" title="If you're paid through this Secretary's Payroll">⇩ From Payroll</button>` : ""}</div>
    <div class="tf">${num("se.gross", "Self-employed / 1099 income (before expenses)")}${num("se.expenses", "Business expenses", window.SEC_MONEY ? `<a href="#" id="tfromrec">Use my receipts from Money</a>` : "")}
      ${num("interest", "Bank interest (1099-INT)")}${num("ordDiv", "Dividends (1099-DIV box 1a)")}${num("qualDiv", "…of which qualified (box 1b)")}${num("ltcg", "Gains on things held over a year (stocks, crypto)", "A loss: type it as a minus number.")}${num("stcg", "Gains on things held a year or less")}
      ${num("unemployment", "Unemployment benefits")}${num("ssBenefits", "Social Security benefits (SSA-1099 box 5)", "Only part of this is taxed: it's worked out for you.")}${num("retirement", "Retirement / pension / IRA payouts (taxable amount)")}${num("otherInc", "Any other income")}</div></div>
  <div class="tc"><h3>3 · Things that lower your tax</h3><div class="tf">
    ${num("tips", "Tips you earned (new for 2025–2028)", "Up to $25,000 off: the new no-tax-on-tips deduction.")}${num("overtime", "Overtime premium (the extra \"half\" in time-and-a-half)", "Up to $12,500 ($25,000 married together).")}${num("carLoan", "Interest on a loan for a new car bought for yourself", "Up to $10,000; the car must be made in the USA.")}
    ${num("ira", "Traditional IRA contributions")}${num("hsa", "HSA contributions you made yourself")}${num("studentLoan", "Student loan interest (1098-E)")}
    <div style="grid-column:1/-1;margin-top:8px;font-weight:700;font-size:13.5px">If you might itemize ${window.SEC_MONEY ? `<a href="#" id="tfrommoney" style="font-weight:400;font-size:12.5px">fill these from my Money tab</a>` : ""}</div>
    ${num("mortgage", "Mortgage interest (1098)")}${num("propTax", "Property tax")}${num("stateTax", "State / local income or sales tax")}${num("charity", "Gifts to charity")}${num("medical", "Medical and dental costs you paid")}</div>
    <p class="dim" style="font-size:12.5px;margin:8px 0 0">You get whichever is bigger: the standard deduction (${money(c.standard)}) or your itemized total (${money(c.itemized)}). Right now: <b>${c.useItem ? "itemizing" : "standard"}</b>.</p></div>
  <div class="tc"><h3>4 · Already paid</h3><div class="tf">${num("otherWithheld", "Other federal tax withheld (1099s, SSA-1099, pensions)")}${num("estPaid", "Estimated tax payments you sent")}</div></div>
  </div><div class="res"><div class="tc" style="border-color:${owe ? "#ff6b6b" : "#3fbf6f"}"><div class="dim">${owe ? "You'd owe" : "Your refund"}</div><div class="big" style="color:${owe ? "#ff6b6b" : "#3fbf6f"}">${money(Math.abs(c.result))}</div>
    <div class="dim" style="font-size:13px">Total tax ${money(c.totalTax)} · You pay ${(c.effective * 100).toFixed(1)}% of your income overall · Top bracket ${Math.round(c.bracket * 100)}%</div>
    <table class="walk" style="margin-top:10px">${c.lines.map(l => `<tr class="${/^(total|agi|taxable|tottax)$/.test(l.k) ? "key" : ""}"><td>${esc(l.n)}</td><td class="v">${money(l.v)}</td><td class="f">${esc(l.f)}</td></tr>`).join("")}<tr class="key"><td>${owe ? "To pay" : "Refund"}</td><td class="v">${money(Math.abs(c.result))}</td><td class="f">line ${owe ? "37" : "34"}</td></tr></table>
    <p class="dim" style="font-size:12px">The right-hand column shows where each number goes on Form 1040.</p></div>
   <div class="tc"><h3>5 · Getting it filed</h3><ol style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.6"><li>Keep adding papers as they arrive (W-2s and 1099s come by the end of January).</li><li>In early ${RULES.year + 1}, when the IRS publishes the final ${RULES.year} forms, Secretary fills them in from this page.</li>
   <li>Then you choose: <b>IRS Free File Fillable Forms</b> (free, online: copy the filled numbers across), a free guided program if your income qualifies, or <b>print, sign and mail</b>.</li><li>Due <b>April 15, ${RULES.year + 1}</b>. Need more time? An extension (Form 4868) moves it to October, but any tax owed is still due in April.</li></ol>
   <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><button class="cb" id="tsave">💾 Save my answers</button><button class="cb" id="tload">📂 Open saved answers</button><button class="cb" id="tclear">Start over</button></div></div></div></div>`;
  wire();
}
function wire() {
  ui.w.querySelectorAll("[data-k]").forEach(i => i.addEventListener("change", () => { const k = i.dataset.k, v = i.value === "" ? 0 : +i.value; if (k.startsWith("se.")) T.se[k.slice(3)] = v; else T[k] = v; step(k); draw(); }));
  ui.w.querySelectorAll("[name=st]").forEach(i => i.onchange = () => { T.status = i.value; step("Filing status"); draw(); });
  ui.w.querySelectorAll("[data-b]").forEach(i => i.onchange = () => { T[i.dataset.b] = i.checked; step(i.dataset.b); draw(); });
  ui.w.querySelectorAll("[data-w]").forEach(i => i.onchange = () => { const [n, k] = i.dataset.w.split("|"); T.w2[+n][k] = k === "name" ? i.value : +i.value || 0; step("W-2"); draw(); });
  ui.w.querySelectorAll("[data-wx]").forEach(b => b.onclick = () => { T.w2.splice(+b.dataset.wx, 1); step("Removed a W-2"); draw(); });
  $("#tw2").onclick = () => { T.w2.push({ name: "", wages: 0, fed: 0, ssWages: 0 }); step("Added a W-2"); draw(); };
  $("#tpay")?.addEventListener("click", () => SEC.toast("Payroll is for your employees' W-2s. For your own, type the numbers from the W-2 you receive."));
  $("#tfrommoney")?.addEventListener("click", e => { e.preventDefault(); const M = window.SEC_MONEY.M, y = String(RULES.year), sum = cat => r2(M.rows.filter(r => r.date.startsWith(y) && r.cat === cat && r.amount < 0).reduce((a, r) => a - r.amount, 0) + (M.docs || []).filter(d => (d.date || "").startsWith(y) && d.cat === cat && d.type === "receipt").reduce((a, d) => a + (d.total || 0), 0));
    T.charity = sum("Giving"); T.medical = sum("Health"); const taxes = sum("Taxes"); if (taxes) T.stateTax = taxes; step("Filled from Money"); draw(); SEC.toast(`From Money (${y}): charity ${money(T.charity)}, medical ${money(T.medical)}${taxes ? `, taxes ${money(taxes)}` : ""}. Check them against your receipts.`, 5000); });
  $("#tfromrec")?.addEventListener("click", e => { e.preventDefault(); const M = window.SEC_MONEY.M, y = String(RULES.year), tot = (M.docs || []).filter(d => (d.date || "").startsWith(y) && d.type === "receipt" && !["Eating out", "Entertainment"].includes(d.cat)).reduce((a, d) => a + (d.total || 0), 0);
    T.se.expenses = r2(tot); step("Expenses from receipts"); draw(); SEC.toast(`Business expenses from your ${y} receipts: ${money(tot)}. Only count real business costs.`, 5000); });
  $("#tsave").onclick = () => SEC.save(new Blob([JSON.stringify(T)], { type: "application/json" }), `My ${RULES.year} taxes.sectax`);
  $("#tload").onclick = () => { const i = document.createElement("input"); i.type = "file"; i.accept = ".sectax,.json"; i.onchange = async () => { try { T = { ...blank(), ...JSON.parse(await i.files[0].text()) }; step("Opened saved answers"); draw(); } catch { SEC.toast("That isn't a saved tax file."); } }; i.click(); };
  $("#tclear").onclick = () => { if (!confirm("Clear every answer? (Undo brings them back.)")) return; T = blank(); step("Started over"); draw(); };
}
SEC.commands(TAB, [{ id: "tw2c", label: "Add a W-2", icon: "＋", words: "job wages tax", run: () => { T.w2.push({ name: "", wages: 0, fed: 0, ssWages: 0 }); step("Added a W-2"); draw(); } }]);
SEC.ready(TAB, { mount, snapshot: snap, restore });
window.SEC_TAX = { compute, ready, get T() { return T; }, set: o => { T = { ...blank(), ...o }; }, draw };
