// Secretary · Make an App tab v1 (24 Nov 2026). The user: "build what we can for it now and add to it Thursday… think of all the ways
// and things a company would want and need". A builder, not a coding tool: company details + logo + colour + the team, a starting pack
// for the kind of business, a library of ~30 ready lists (clients, jobs, tasks, quotes, invoices, time, stock, inspections, RFIs…),
// fields you can rename/retype/reorder, and a live preview (phone or laptop). It saves ONE .html file: the whole app, which works
// offline on any phone, tablet or computer, keeps its records on that device, prints branded PDFs, and has Backup/Restore to share.
// Next: the owner's-rep specials (Pay-App Checker, spall map, photo sorter), their report layout, file home.
import { runApp, TYPES } from "./secretary_apprt.mjs?v=4";
const SEC = window.SEC, esc = SEC.esc, TAB = "apps", KEY = "dpd.secretary.apps.design";
const $ = (s, r = document) => r.querySelector(s);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || "f";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// a list in one line: "Label:type*" (* = must fill), "=a|b|c" options, ">list" links to another list
function fields(spec) { return spec.split(/,\s*(?=[^,:|=]+:\w+)/).map(p => { const m = p.trim().match(/^(.+?):(\w+)(\*)?(?:=(.+?))?(?:>(\w+))?$/); if (!m) throw new Error("bad field " + p);
  return { k: slug(m[1]), l: m[1], t: m[2], ...(m[3] ? { req: true } : {}), ...(m[4] ? { opts: m[4].split("|") } : {}), ...(m[5] ? { link: m[5] } : {}) }; }); }
const L = (id, name, one, icon, group, spec, extra = {}) => ({ id, name, one, icon, group, spec, ...extra });
const LIB = [
  L("clients", "Clients & contacts", "Contact", "👥", "Everyday", "Name:text*, Company:text, Phone:phone, Email:email, Address:address, Kind:choice=Client|Supplier|Partner|Board member|Other, Notes:long"),
  L("projects", "Projects & jobs", "Project", "📁", "Everyday", "Project:text*, Client:link>clients, Status:choice=Lead|Planned|Active|On hold|Done, Start:date, Due:date, Budget:money, Lead person:person, Address:address, Notes:long, Photos:photo"),
  L("tasks", "Tasks", "Task", "✅", "Everyday", "Task:text*, Project:link>projects, Who:person, Due:date, Status:choice=To do|Doing|Waiting|Done, Priority:choice=Low|Normal|High|Urgent, Notes:long"),
  L("visits", "Schedule & visits", "Visit", "📅", "Everyday", "What:text*, When:date, Time:time, Where:address, Who:person, Project:link>projects, Notes:long"),
  L("photos", "Photo log", "Photo set", "📷", "Everyday", "Caption:text*, Project:link>projects, Taken:date, Where:text, Photos:photo, Tags:text"),
  L("docs", "Documents & expiry dates", "Document", "📎", "Everyday", "Document:text*, Kind:choice=Contract|Permit|Insurance|License|Warranty|Policy|Other, Expires:date, Files:file, Project:link>projects, Notes:long"),
  L("notes", "Meetings & notes", "Meeting", "🗒", "Everyday", "Title:text*, Date:date, People:text, Project:link>projects, Notes:long, Action items:long"),
  L("quotes", "Quotes & estimates", "Quote", "🧮", "Money", "Quote:text*, Client:link>clients, Date:date, Valid until:date, Items:lines, Status:choice=Draft|Sent|Accepted|Declined, Notes:long"),
  L("invoices", "Invoices", "Invoice", "🧾", "Money", "Invoice:text*, Client:link>clients, Project:link>projects, Date:date, Due:date, Items:lines, Status:choice=Draft|Sent|Paid|Overdue, Paid on:date"),
  L("expenses", "Expenses & receipts", "Expense", "💳", "Money", "What:text*, Amount:money, Date:date, Category:choice=Materials|Fuel|Tools|Meals|Office|Subcontract|Other, Project:link>projects, Paid by:person, Receipt:photo"),
  L("time", "Time sheets", "Time entry", "⏱", "Money", "Work done:text*, Who:person, Date:date, Hours:number, Project:link>projects, Billable:check"),
  L("leads", "Sales pipeline", "Lead", "🎯", "Money", "Lead:text*, Contact:link>clients, Value:money, Stage:choice=New|Talking|Quote sent|Won|Lost, Next step:text, Next date:date, Source:choice=Referral|Website|Phone|Walk-in|Other"),
  L("inventory", "Stock & inventory", "Item", "📦", "Operations", "Item:text*, SKU:text, On hand:number, Reorder at:number, Location:text, Cost:money, Supplier:link>vendors, Photo:photo"),
  L("equipment", "Equipment & check-out", "Tool", "🧰", "Operations", "Item:text*, Serial:text, Status:choice=Available|Checked out|In repair|Retired, With:person, Due back:date, Last service:date, Photo:photo"),
  L("vehicles", "Vehicles & mileage", "Trip", "🚚", "Operations", "Trip:text*, Vehicle:text, Date:date, Miles:number, Driver:person, Project:link>projects, Purpose:text"),
  L("inspections", "Inspections & checklists", "Inspection", "📋", "Operations", "Inspection:text*, Date:date, Inspector:person, Project:link>projects, Checklist:checks=Area safe and clear|Work matches the drawings|Materials approved|Photos taken|Site cleaned up, Result:choice=Pass|Pass with notes|Fail, Notes:long, Photos:photo, Signed:signature", { report: true }),
  L("incidents", "Incidents & safety", "Incident", "⚠", "Operations", "What happened:text*, Date:date, Where:text, People involved:text, Severity:choice=Near miss|Minor|Serious, Actions taken:long, Photos:photo, Reported by:person"),
  L("vendors", "Vendors & subcontractors", "Vendor", "🏗", "Operations", "Company:text*, Trade:text, Contact:text, Phone:phone, Email:email, Insurance expires:date, License number:text, Rating:choice=★|★★|★★★|★★★★|★★★★★, Notes:long"),
  L("staff", "Team directory", "Person", "🪪", "People", "Name:text*, Role:text, Phone:phone, Email:email, Started:date, Emergency contact:text, Photo:photo"),
  L("training", "Training & certificates", "Certificate", "🎓", "People", "Certificate:text*, Who:person, Earned:date, Expires:date, File:file"),
  L("shifts", "Staff schedule (Shifts)", "Shift", "🗓", "People", "Notes:text", { kind: "shifts", about: "Fair schedules with every pick explained, time off, call-out cover, holidays, and a phone app for the team" }),
  L("timeoff", "Time off requests", "Request", "🌴", "People", "Reason:text*, Who:person, From:date, To:date, Kind:choice=Vacation|Sick|Personal|Other, Status:choice=Asked|Approved|Declined"),
  L("tickets", "Customer requests", "Request", "🎫", "People", "Request:text*, Customer:link>clients, Date:date, Status:choice=New|Working|Waiting on them|Solved, Who:person, Details:long, Photos:photo"),
  L("buildings", "Buildings & units", "Building", "🏢", "Construction", "Building or unit:text*, Association (AOAO):text, Address:address, Floors:number, Units:number, Property manager:text, Phone:phone, Notes:long, Photos:photo"),
  L("fieldreports", "Site visits & field reports", "Field report", "📝", "Construction", "Visit:text*, Date:date, Project:link>projects, Building:link>buildings, Weather:choice=Sunny|Cloudy|Rain|Wind, Crew on site:number, Work seen:long, Problems:long, Photos:photo, By:person", { report: true }),
  L("punch", "Issues & punch list", "Issue", "📌", "Construction", "Issue:text*, Project:link>projects, Where (unit / floor / elevation):text, Trade:text, Status:choice=Open|Fixed, please check|Closed, Due:date, Photos:photo, Notes:long", { report: true }),
  L("rfis", "RFIs", "RFI", "❓", "Construction", "RFI number:text*, Subject:text, Project:link>projects, Asked:date, Answer due:date, From:text, To:text, Question:long, Answer:long, Status:choice=Open|Answered|Closed"),
  L("submittals", "Submittals", "Submittal", "📤", "Construction", "Submittal number:text*, Item:text, Project:link>projects, Received:date, Returned:date, Result:choice=Pending|Approved|Approved as noted|Revise and resubmit|Rejected, Files:file, Notes:long"),
  L("changeorders", "Change orders", "Change order", "🔁", "Construction", "CO number:text*, Project:link>projects, Description:long, Amount:money, Days added:number, Status:choice=Proposed|Pending|Approved|Rejected, Date:date, Files:file"),
  L("payapps", "Pay applications & lien waivers", "Pay app", "💰", "Construction", "Pay app number:text*, Project:link>projects, Period to:date, Claimed this period:money, Percent complete claimed:number, Percent seen on site:number, Lien waivers in:check, Status:choice=Received|Checking|Approved|Sent back, Files:file, Notes:long"),
  L("notices", "Resident & unit-access notices", "Notice", "📣", "Construction", "Notice:text*, Building:link>buildings, Units:text, Work date:date, Hours:text, What to expect:long, Sent:date, Status:choice=Draft|Sent|Done"),
  L("budget", "Quantities & budget", "Budget line", "📊", "Construction", "Line:text*, Project:link>projects, Unit:text, Budget quantity:number, Used quantity:number, Unit price:money, Notes:long"),
];
const PACKS = [
  { id: "oversight", n: "Construction oversight (owner's rep)", d: "Owner's-rep firms: buildings, field reports with photos, punch list, RFIs, submittals, change orders, pay apps, resident notices", mods: ["projects", "buildings", "fieldreports", "punch", "photos", "rfis", "submittals", "changeorders", "payapps", "budget", "notices", "docs", "vendors", "clients", "tasks", "visits", "shifts"] },
  { id: "trades", n: "Trades & home services", d: "Plumbers, electricians, cleaners, landscapers: jobs, visits, quotes, invoices, time, receipts, the van", mods: ["shifts", "clients", "projects", "visits", "quotes", "invoices", "expenses", "time", "inventory", "vehicles", "photos", "inspections"] },
  { id: "office", n: "Office, studio or agency", d: "Clients, projects, tasks, sales pipeline, quotes, invoices, time, meetings", mods: ["clients", "leads", "projects", "tasks", "quotes", "invoices", "time", "notes", "docs", "staff"] },
  { id: "bar", n: "Bar, restaurant or cafe", d: "Staff schedule with fair shifts and a phone app for the team, stock, suppliers, expenses, incidents, licences", mods: ["shifts", "staff", "inventory", "vendors", "expenses", "incidents", "docs"] },
  { id: "shop", n: "Shop & stock", d: "Inventory with reorder points, suppliers, invoices, expenses, customer requests", mods: ["inventory", "vendors", "clients", "invoices", "expenses", "tickets", "staff"] },
  { id: "club", n: "Nonprofit, club or church", d: "Members and donors, events, tasks, expenses, meetings, volunteers", mods: ["clients", "visits", "tasks", "expenses", "notes", "staff", "docs"] },
  { id: "blank", n: "Start small", d: "Just projects and tasks; add more any time", mods: ["projects", "tasks"] },
];
const WORDS = [[/shift|schedul|roster|rota|staffing|who.?s working|waiter|server|bartend|restaurant|\bbar\b|cafe|crew/i, ["shifts", "staff"]], [/invoice|bill(ing)?|paid|payment/i, ["invoices", "clients"]], [/quote|estimate|bid/i, ["quotes", "clients"]], [/stock|inventor|warehouse|parts|sku/i, ["inventory", "vendors"]], [/hour|time ?sheet|clock/i, ["time"]],
  [/receipt|expense|spend/i, ["expenses"]], [/photo|picture/i, ["photos"]], [/inspect|checklist|audit/i, ["inspections"]], [/safety|incident|accident|injur/i, ["incidents"]], [/van|truck|vehicle|mileage|drive/i, ["vehicles"]],
  [/tool|equipment|rental/i, ["equipment"]], [/lead|sales|pipeline|prospect/i, ["leads"]], [/customer (request|support)|ticket|complain|repair request/i, ["tickets"]], [/staff|employee|team|crew/i, ["staff"]], [/train|certif|licen[cs]e/i, ["training"]],
  [/vacation|time off|leave/i, ["timeoff"]], [/meeting|minutes/i, ["notes"]], [/contract|permit|insurance|expir/i, ["docs"]], [/appointment|schedule|visit|calendar/i, ["visits"]], [/task|to.?do/i, ["tasks"]],
  [/roof|plumb|electric|hvac|landscap|clean|paint|repair|handyman|install/i, ["projects", "visits", "photos", "quotes", "invoices"]], [/spall|repipe|renovation oversight|condo|aoao|owner'?s rep|pay app|rfi|submittal|change order/i, ["projects", "buildings", "fieldreports", "punch", "rfis", "submittals", "changeorders", "payapps", "notices", "vendors"]], [/resident|tenant|notice/i, ["notices"]], [/subcontract|vendor|supplier/i, ["vendors"]]];
const modOf = id => { const l = LIB.find(x => x.id === id); const { spec, group, ...m } = l; return { ...structuredClone(m), fields: fields(spec), views: null }; };
function viewsFor(m) { const v = ["list"]; if (m.fields.some(f => f.t === "choice")) v.push("board"); if (m.fields.some(f => f.t === "date")) v.push("calendar"); if (m.fields.some(f => f.t === "photo")) v.push("gallery");
  return m.views ? m.views.filter(x => v.includes(x)) : (m.fields.some(f => f.t === "choice" && /status|stage/i.test(f.l)) ? ["board", ...v.filter(x => x !== "board")] : v); }

let A = null, pick = null, app = null, phone = false;
const fresh = () => ({ id: uid(), name: "", tagline: "", logo: "", color: "#2563eb", dark: false, address: "", phone: "", email: "", people: [{ name: "", role: "Owner" }], pack: null, modules: [] });
const live = () => ({ ...A, people: A.people.filter(p => p.name.trim()), modules: A.modules.map(m => ({ ...m, views: viewsFor(m) })) });
const snap = () => structuredClone({ A, pick });
function restore(s) { A = structuredClone(s.A); pick = s.pick; drawAll(); }
function step(label) { SEC.hist.push(TAB, label, snap()); try { localStorage.setItem(KEY, JSON.stringify(A)); } catch { SEC.toast("The design is too big to keep as a draft (a big logo?): use Save the design."); } preview(); }

function mount(el) {
  el.innerHTML = `<style>
  #aw{display:flex;width:100%;height:100%;min-height:0}#ab{width:470px;flex:none;overflow:auto;padding:12px 14px 40px;border-right:1px solid var(--t-line,#2c3646);background:var(--t-panel,#161b24)}
  #ab details{background:var(--t-card,#1d2430);border:1px solid var(--t-line,#2c3646);border-radius:12px;margin-bottom:10px;padding:0 12px}#ab details[open]{padding-bottom:12px}
  #ab summary{cursor:pointer;padding:11px 0;font-weight:700;font-size:15px}#ab summary .dim{font-weight:400;font-size:12.5px;margin-left:6px}
  #ab .row{display:flex;gap:6px;align-items:center;margin:6px 0;flex-wrap:wrap}#ab .row>label{min-width:84px;font-size:13px;color:var(--t-dim,#93a0b4)}#ab input[type=text],#ab input[type=email],#ab input[type=tel],#ab select,#ab textarea{flex:1;min-width:0}
  .pk{display:block;width:100%;text-align:left;border:1px solid var(--t-line,#2c3646);background:none;border-radius:10px;padding:8px 10px;margin:6px 0;cursor:pointer}.pk.on{border-color:var(--t-acc,#39d0d8);box-shadow:0 0 0 1px var(--t-acc,#39d0d8)}.pk small{display:block;color:var(--t-dim,#93a0b4)}
  .lg{font:700 11px "Segoe UI";letter-spacing:.12em;color:var(--t-dim,#93a0b4);margin:12px 0 4px}.mods{display:grid;grid-template-columns:1fr 1fr;gap:5px}
  .mods label{display:flex;gap:6px;align-items:center;border:1px solid var(--t-line,#2c3646);border-radius:8px;padding:5px 7px;cursor:pointer;font-size:13px}.mods label.on{border-color:var(--t-acc,#39d0d8)}
  .fl{display:grid;grid-template-columns:1fr 128px 26px 26px 26px;gap:4px;align-items:center;margin:3px 0}.fl input,.fl select{min-width:0;width:100%}.fl button{height:28px;padding:0;border-radius:6px;border:1px solid var(--t-line,#2c3646);background:none;cursor:pointer}
  .fx{grid-column:1/-1;display:flex;gap:6px;align-items:center;font-size:12.5px;color:var(--t-dim,#93a0b4);margin:-1px 0 5px}.fx input[type=text]{flex:1}
  #ap{flex:1;min-width:0;display:flex;flex-direction:column;background:var(--t-bg,#0f1218)}#apbar{display:flex;gap:6px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--t-line,#2c3646);flex-wrap:wrap}
  #apwrap{flex:1;min-height:0;overflow:auto;display:flex;justify-content:center;padding:14px}#apbox{width:100%;height:100%;border-radius:12px;overflow:hidden;box-shadow:0 10px 40px #0008}
  #apwrap.ph #apbox{width:390px;height:780px;max-height:100%;border:10px solid #111;border-radius:34px}
  #auseit{position:fixed;inset:0;z-index:90;background:#000;display:none}#auseit.on{display:block}#auseit>button{position:absolute;right:12px;top:10px;z-index:5}
  .thu{border:1px dashed var(--t-acc,#39d0d8);border-radius:10px;padding:8px 10px;font-size:13px;margin-top:8px}
  </style>
  <div id="aw"><div id="ab"></div><div id="ap"><div id="apbar"><b>Live preview</b><span class="dim" style="font-size:12.5px">try it: add things, click around</span><span style="flex:1"></span>
    <button class="cb" id="aph">📱 Phone</button><button class="cb" id="aseed">✨ Fill with samples</button><button class="cb" id="aclr">🧹 Empty it</button></div><div id="apwrap"><div id="apbox"></div></div></div></div>
  <div id="auseit"><button class="btn" id="auclose">✕ Back to the builder</button><div id="auhost" style="position:absolute;inset:0"></div></div>
  <input type="file" id="aopen" accept=".secapp,.json" hidden><input type="file" id="alogo" accept="image/*" hidden>`;
  try { A = JSON.parse(localStorage.getItem(KEY) || "null"); } catch {}
  if (!A?.modules) A = fresh(); SEC.hist.start(TAB, A.modules.length ? "Your app design" : "New app", snap());
  $("#aph").onclick = () => { phone = !phone; $("#apwrap").classList.toggle("ph", phone); $("#aph").classList.toggle("on", phone); };
  $("#aseed").onclick = async () => { if (!app) return; await app.seed(); SEC.toast("Filled with 3 sample things per list (only in this preview)."); };
  $("#aclr").onclick = async () => { if (!app || !app.records.length) return; if (!confirm("Empty the preview's things? (Only the preview; your design stays.)")) return; await app.clear(); };
  $("#auclose").onclick = () => { $("#auseit").classList.remove("on"); $("#auhost").innerHTML = ""; };
  $("#aopen").onchange = async () => { const f = $("#aopen").files[0]; $("#aopen").value = ""; if (!f) return; try { const d = JSON.parse(await f.text()); if (!d.modules) throw 0; A = d; pick = null; step("Opened " + f.name); drawAll(); } catch { SEC.toast("That isn't a Secretary app design."); } };
  $("#alogo").onchange = async () => { const f = $("#alogo").files[0]; $("#alogo").value = ""; if (!f) return; const u = URL.createObjectURL(f), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
    const k = Math.min(1, 360 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    A.logo = c.toDataURL("image/png"); step("Logo"); drawAll(); };
  drawAll();
}

function drawAll() { drawBuilder(); preview(); }
let pv = null;
function preview() { clearTimeout(pv); pv = setTimeout(() => { const box = $("#apbox"); if (!box) return; if (!A.modules.length) { box.innerHTML = `<div style="height:100%;display:flex;align-items:center;justify-content:center;color:var(--t-dim,#93a0b4);padding:30px;text-align:center">Pick a starting point on the left (step 2) and your app appears here.</div>`; app = null; return; }
  app = runApp(box, live(), { preview: true }); }, 250); }

function drawBuilder() {
  const B = $("#ab"), open = B.dataset.open || (A.modules.length ? "3" : "1"), groups = [...new Set(LIB.map(l => l.group))], m = A.modules.find(x => x.id === pick) || A.modules[0];
  const sec = (n, t, d, body) => `<details data-s="${n}" ${open === n ? "open" : ""}><summary>${n}. ${t}<span class="dim">${d}</span></summary>${body}</details>`;
  B.innerHTML = `<a href="#sitebook" onclick="event.preventDefault();window.SEC?.show?window.SEC.show('sitebook'):document.querySelector('[data-tab=sitebook]')?.click()" style="display:flex;gap:12px;align-items:center;text-decoration:none;color:inherit;border:1px solid #d4ae3a;background:linear-gradient(135deg,#173f5c,#1f5577);border-radius:12px;padding:12px 14px;margin-bottom:12px"><span style="font-size:28px">📸</span><span><b style="color:#f0d27a">SiteBook: a ready-made field app for site reports ›</b><small style="display:block;color:#dfe6ec;margin-top:2px">photos filed by building › project › area › unit, Outlook emails with attachments, mark-up, plans with pins, reports in their layout, spall & paint pay-app check, close-out to OneDrive. One file, works offline on iPhone and Mac.</small></span></a><div class="row" style="margin-bottom:10px"><b style="font-size:17px">🧩 Make an App</b><span style="flex:1"></span><button class="cb" data-a="open">📂 Open</button><button class="cb" data-a="new">New</button></div>` +
  sec("1", "Your company", A.name ? esc(A.name) : "name, logo, colour, team",
    `<div class="row"><label>Name</label><input type="text" data-p="name" value="${esc(A.name)}" placeholder="Pacific Owner's Rep LLC"></div>
     <div class="row"><label>Tagline</label><input type="text" data-p="tagline" value="${esc(A.tagline)}" placeholder="Building renovation oversight"></div>
     <div class="row"><label>Logo</label>${A.logo ? `<img src="${A.logo}" style="height:36px;max-width:120px;object-fit:contain;background:#fff;border-radius:6px;padding:2px">` : ""}<button class="cb" data-a="logo">${A.logo ? "Change" : "Add a logo"}</button>${A.logo ? `<button class="cb" data-a="nologo">✕</button>` : ""}</div>
     <div class="row"><label>Colour</label><input type="color" data-p="color" value="${esc(A.color)}" data-swatch style="width:44px;height:30px;padding:0;border:0;background:none">${["#2563eb", "#0f766e", "#b45309", "#be123c", "#7c3aed", "#334155"].map(c => `<button class="cb" data-col="${c}" data-swatch style="width:26px;padding:0;background:${c}!important;border-color:${c}"></button>`).join("")}<label style="min-width:0;display:flex;gap:5px;align-items:center"><input type="checkbox" data-p="dark" ${A.dark ? "checked" : ""}> Dark</label></div>
     <div class="row"><label>Address</label><input type="text" data-p="address" value="${esc(A.address)}"></div>
     <div class="row"><label>Phone</label><input type="tel" data-p="phone" value="${esc(A.phone)}"><label style="min-width:0">Email</label><input type="email" data-p="email" value="${esc(A.email)}"></div>
     <div class="lg">THE TEAM (they appear in “Who”, sign their changes, and get tasks)</div>
     ${A.people.map((p, i) => `<div class="row"><input type="text" data-pp="${i}:name" value="${esc(p.name)}" placeholder="Name"><input type="text" data-pp="${i}:role" value="${esc(p.role || "")}" placeholder="Role" style="max-width:130px"><button class="cb" data-a="rmp" data-i="${i}">✕</button></div>`).join("")}
     <button class="cb" data-a="addp">＋ Person</button>`) +
  sec("2", "Start from", A.pack ? esc(PACKS.find(p => p.id === A.pack)?.n || "") : "the kind of business",
    `<div class="row"><input type="text" id="adesc" placeholder="Or say what you do: “we fix roofs and send invoices”"><button class="cb" data-a="desc">Suggest</button></div>
     ${PACKS.map(p => `<button class="pk ${A.pack === p.id ? "on" : ""}" data-pack="${p.id}"><b>${esc(p.n)}</b><small>${esc(p.d)}</small></button>`).join("")}
     <div class="dim" style="font-size:12.5px">Picking a start replaces the lists below (Undo brings yours back).</div>`) +
  sec("3", "Pick the lists", `${A.modules.length} in your app`,
    groups.map(g => `<div class="lg">${esc(g.toUpperCase())}</div><div class="mods">${LIB.filter(l => l.group === g).map(l => { const on = A.modules.some(x => x.id === l.id); return `<label class="${on ? "on" : ""}"><input type="checkbox" data-mod="${l.id}" ${on ? "checked" : ""}> ${l.icon} ${esc(l.name)}</label>`; }).join("")}</div>`).join("") +
    `<div class="row" style="margin-top:10px"><button class="cb" data-a="own">＋ Make your own list</button></div>
     <div class="thu"><b>Coming next:</b> a Pay-App Checker that reads G702/G703 forms and re-adds them, a spall map (pins on the building with a budget meter), a photo sorter for the 200 contractor photos, his report layout, and team sharing through the drive he already uses.</div>`) +
  (m ? sec("4", "Fine-tune a list", esc(m.name),
    `<div class="row"><select data-a="pickm">${A.modules.map(x => `<option value="${x.id}" ${x.id === m.id ? "selected" : ""}>${x.icon} ${esc(x.name)}</option>`).join("")}</select><button class="cb" data-a="mup" title="Move up in the menu">↑</button><button class="cb" data-a="mdn" title="Move down">↓</button></div>
     <div class="row"><label>Name</label><input type="text" data-m="name" value="${esc(m.name)}"><input type="text" data-m="icon" value="${esc(m.icon || "")}" style="max-width:46px;text-align:center" title="An emoji for the menu"></div>
     <div class="row"><label>One is a…</label><input type="text" data-m="one" value="${esc(m.one || "")}" placeholder="Job"></div>
     <div class="row"><label style="min-width:0;display:flex;gap:6px;align-items:center;color:inherit"><input type="checkbox" data-m="report" ${m.report ? "checked" : ""}> Goes in Today's report (with its photos)</label></div>
     <div class="lg">FIELDS (the first one is the name it's shown by)</div>
     ${m.fields.map((f, i) => `<div class="fl"><input type="text" data-f="${i}:l" value="${esc(f.l)}"><select data-f="${i}:t">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${f.t === k ? "selected" : ""}>${esc(v)}</option>`).join("")}</select><button data-fa="up" data-i="${i}" title="Up">↑</button><button data-fa="dn" data-i="${i}" title="Down">↓</button><button data-fa="rm" data-i="${i}" title="Remove">✕</button>
       ${f.t === "choice" || f.t === "checks" ? `<div class="fx">${f.t === "choice" ? "Choices" : "Items"} <input type="text" data-f="${i}:opts" value="${esc((f.opts || []).join(" | "))}" placeholder="One | Two | Three"></div>` : ""}
       ${f.t === "link" ? `<div class="fx">Links to <select data-f="${i}:link">${A.modules.filter(x => x.id !== m.id).map(x => `<option value="${x.id}" ${f.link === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>` : ""}
       ${i === 0 || f.req ? `<div class="fx"><label style="display:flex;gap:5px;align-items:center"><input type="checkbox" data-f="${i}:req" ${f.req ? "checked" : ""}> must be filled in</label></div>` : ""}</div>`).join("")}
     <div class="row"><button class="cb" data-a="addf">＋ Field</button><span style="flex:1"></span><button class="cb" data-a="rmm">Remove this list</button></div>
     <div class="dim" style="font-size:12.5px">Views it gets: ${viewsFor(m).map(v => ({ list: "☰ list", board: "▥ board", calendar: "📅 calendar", gallery: "🖼 photos" })[v]).join(", ")} (from its fields).</div>`) : "") +
  sec("5", "Save the app", "one file that works anywhere",
    `<p style="margin:4px 0 8px;font-size:13.5px">Saves your app as <b>one .html file</b>. Open it on any computer, tablet or phone (email it, or put it in your shared drive). It works <b>with no internet</b>, keeps its records on that device, prints branded PDFs, and has Backup to share records with the team.</p>
     <div class="row"><button class="btn go" data-a="export">⇩ Save the app (.html)</button><button class="btn" data-a="use">▶ Use it here, full screen</button></div>
     <div class="row"><button class="cb" data-a="design">💾 Save the design (.secapp)</button><span class="dim" style="font-size:12.5px">to change it later, or for Thursday</span></div>`);
  B.querySelectorAll("details").forEach(d => d.addEventListener("toggle", () => { if (d.open) { B.dataset.open = d.dataset.s; B.querySelectorAll("details").forEach(o => o !== d && o.removeAttribute("open")); } }));
  wireBuilder(B, m);
}

function wireBuilder(B, m) {
  let t = null; const later = (label, fn) => { fn(); clearTimeout(t); t = setTimeout(() => step(label), 600); };
  B.oninput = e => { const x = e.target;
    if (x.dataset.p) later("Company", () => { A[x.dataset.p] = x.type === "checkbox" ? x.checked : x.value; });
    if (x.dataset.pp) later("Team", () => { const [i, k] = x.dataset.pp.split(":"); A.people[+i][k] = x.value; });
    if (x.dataset.m && m) later("List " + m.name, () => { m[x.dataset.m] = x.type === "checkbox" ? x.checked : x.value; });
    if (x.dataset.f && m && x.tagName === "INPUT" && x.type === "text") later("Field", () => { const [i, k] = x.dataset.f.split(":"), f = m.fields[+i]; if (k === "opts") f.opts = x.value.split("|").map(s => s.trim()).filter(Boolean); else { f.l = x.value; } }); };
  B.onchange = e => { const x = e.target;
    if (x.dataset.mod) { const id = x.dataset.mod; if (x.checked) { A.modules.push(modOf(id)); pick = id; fixLinks(); } else A.modules = A.modules.filter(y => y.id !== id); step((x.checked ? "Added " : "Removed ") + LIB.find(l => l.id === id).name); drawBuilder(); }
    if (x.dataset.f && m && (x.tagName === "SELECT" || x.type === "checkbox")) { const [i, k] = x.dataset.f.split(":"), f = m.fields[+i];
      if (k === "t") { f.t = x.value; if ((f.t === "choice" || f.t === "checks") && !f.opts) f.opts = ["One", "Two"]; if (f.t === "link") f.link = A.modules.find(y => y.id !== m.id)?.id; } else if (k === "req") f.req = x.checked; else f[k] = x.value; step("Field " + f.l); drawBuilder(); }
    if (x.dataset.a === "pickm") { pick = x.value; drawBuilder(); }
    if (x.dataset.m === "report" && m) { m.report = x.checked; step("Report"); }
    if (x.dataset.p === "color" || x.dataset.p === "dark") { clearTimeout(t); step("Colour"); } };
  B.onclick = e => { const x = e.target.closest("[data-a],[data-pack],[data-col],[data-fa]"); if (!x) return; const a = x.dataset.a;
    if (x.dataset.col) { A.color = x.dataset.col; step("Colour"); return drawBuilder(); }
    if (x.dataset.pack) { const p = PACKS.find(y => y.id === x.dataset.pack); A.pack = p.id; A.modules = p.mods.map(modOf); fixLinks(); pick = A.modules[0].id; B.dataset.open = "3"; step("Start: " + p.n); return drawBuilder(); }
    if (x.dataset.fa && m) { const i = +x.dataset.i, f = m.fields; if (x.dataset.fa === "rm") { if (f.length < 2) return SEC.toast("A list needs at least one field."); f.splice(i, 1); } else { const j = i + (x.dataset.fa === "up" ? -1 : 1); if (j < 0 || j >= f.length) return; [f[i], f[j]] = [f[j], f[i]]; } step("Fields"); return drawBuilder(); }
    if (a === "open") $("#aopen").click(); if (a === "logo") $("#alogo").click(); if (a === "nologo") { A.logo = ""; step("Logo"); drawBuilder(); }
    if (a === "new") { if (!confirm("Start a new app design? (Undo brings this one back.)")) return; A = fresh(); pick = null; B.dataset.open = "1"; step("New app"); drawAll(); }
    if (a === "addp") { A.people.push({ name: "", role: "" }); step("Team"); drawBuilder(); } if (a === "rmp") { A.people.splice(+x.dataset.i, 1); step("Team"); drawBuilder(); }
    if (a === "desc") { const s = $("#adesc").value; const want = new Set(); WORDS.forEach(([re, ids]) => re.test(s) && ids.forEach(i => want.add(i))); if (!want.size) return SEC.toast("I didn't catch what you do; try words like jobs, invoices, stock, photos, inspections, roofs.");
      ["clients", "projects", "tasks"].forEach(i => want.add(i)); const order = LIB.map(l => l.id).filter(i => want.has(i)); A.pack = null; A.modules = order.map(modOf); fixLinks(); pick = A.modules[0].id; B.dataset.open = "3";
      step("From your words"); drawBuilder(); SEC.toast(`Suggested ${A.modules.length} lists: ${A.modules.map(y => y.name).join(", ")}. Tick or untick any.`, 6000); }
    if (a === "own") { const id = "own_" + uid(); A.modules.push({ id, name: "My list", one: "Thing", icon: "⭐", fields: [{ k: "name", l: "Name", t: "text", req: true }, { k: "date", l: "Date", t: "date" }, { k: "notes", l: "Notes", t: "long" }] }); pick = id; B.dataset.open = "4"; step("Own list"); drawBuilder(); }
    if (a === "addf" && m) { let n = 2; while (m.fields.some(f => f.l === "New field " + n)) n++; m.fields.push({ k: slug("New field " + n) + "_" + uid().slice(-3), l: "New field " + n, t: "text" }); step("Field"); drawBuilder(); }
    if (a === "rmm" && m) { A.modules = A.modules.filter(y => y !== m); pick = A.modules[0]?.id; step("Removed " + m.name); drawBuilder(); }
    if ((a === "mup" || a === "mdn") && m) { const i = A.modules.indexOf(m), j = i + (a === "mup" ? -1 : 1); if (j < 0 || j >= A.modules.length) return; [A.modules[i], A.modules[j]] = [A.modules[j], A.modules[i]]; step("Menu order"); drawBuilder(); }
    if (a === "export") exportApp(); if (a === "design") SEC.save(new Blob([JSON.stringify(A)], { type: "application/json" }), fname() + ".secapp");
    if (a === "use") { if (!A.modules.length) return SEC.toast("Pick some lists first."); $("#auseit").classList.add("on"); runApp($("#auhost"), live(), {}); } };
}
function fixLinks() { for (const m of A.modules) for (const f of m.fields) if (f.t === "link" && !A.modules.some(y => y.id === f.link)) { const alt = { clients: ["staff"], vendors: ["clients"], projects: ["buildings"] }[f.link]?.find(id => A.modules.some(y => y.id === id)); if (alt) f.link = alt; } }
const fname = () => (A.name || "Our app").replace(/[\\/:*?"<>|]/g, "_").trim();

async function exportApp() {
  if (!A.modules.length) return SEC.toast("Pick some lists first (step 3).");
  const src = (await (await fetch("secretary_apprt.mjs?v=" + Date.now())).text()).replace(/<\/script/gi, "<\\/script");
  const L0 = live(); if (L0.modules.some(m => m.kind === "shifts")) L0.shiftsHtml = await (await fetch("shifts.html?v=" + Date.now())).text();   // the whole scheduler travels inside the app
  const def = JSON.stringify(L0).replace(/</g, "\\u003c");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; frame-src 'self' blob: about:; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="${esc(A.color)}"><title>${esc(A.name || "Our app")}</title>${A.logo ? `<link rel="icon" href="${A.logo}">` : ""}
<style>html,body{margin:0;height:100%}#app{height:100vh;height:100dvh}</style></head><body><div id="app"></div>
<!-- Made with Secretary · Make an App (MIT). Your records stay in this browser on this device; use Backup & data to keep or share them. -->
<script type="module">
${src}
runApp(document.getElementById("app"), ${def});
</script></body></html>`;
  SEC.save(new Blob([html], { type: "text/html" }), fname() + ".html");
  SEC.toast(`Saved <b>${esc(fname())}.html</b> (${SEC.size(html.length)}). Double-click it to open; send it to the team's phones by email or your shared drive.`, 7000);
  return html;
}

SEC.commands(TAB, [
  { id: "aexp", label: "Save the app (one .html file)", short: "Save app", icon: "⇩", top: true, keys: "Ctrl+S", words: "export download html build", run: exportApp },
  { id: "ause", label: "Use the app here, full screen", short: "Use it", icon: "▶", top: true, words: "run open try", run: () => $('[data-a="use"]')?.click() },
  { id: "aopen2", label: "Open an app design", short: "Open", icon: "📂", top: true, words: "load secapp", run: () => $("#aopen").click() },
  { id: "adesign", label: "Save the design (.secapp)", icon: "💾", words: "keep", run: () => SEC.save(new Blob([JSON.stringify(A)], { type: "application/json" }), fname() + ".secapp") },
  { id: "aphone", label: "Preview as a phone", icon: "📱", words: "mobile", run: () => $("#aph").click() },
]);
SEC.ready(TAB, { mount, snapshot: snap, restore, key(ev) { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") { ev.preventDefault(); exportApp(); } if (ev.key === "Escape") $("#auclose")?.click(); } });
window.SEC_APPS = { get A() { return A; }, set A(v) { A = v; drawAll(); }, exportApp, LIB, PACKS, fields, get app() { return app; } };
