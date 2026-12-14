/* ═══════════════════════════════════════════════════════════
   لوحة إدارة الموقف — Station dashboard (pure frontend, no backend)
   - reads real purchases from localStorage (saved by index.html)
   - seeds a realistic 7-day history locally (deterministic)
   - optional live simulation of incoming operations
   ═══════════════════════════════════════════════════════════ */

"use strict";

/* ── Shared data (mirrors app.js) ──────────────────────────── */
const ROUTES = {
  delga:     { name: "دلجا",       fare: 11 },
  tannouf:   { name: "تنوف",       fare: 5 },
  zorabi:    { name: "زرابي تنوف", fare: 6 },
  abukhalqa: { name: "أبوخلقة",    fare: 7 },
  mergan:    { name: "مرجان",      fare: 8 },
  nasriya:   { name: "الناصرية",   fare: 9 },
};
const ROUTE_KEYS = Object.keys(ROUTES);

const PAY_LABEL = { vodafone: "فودافون كاش", instapay: "إنستاباي" };

const VEHICLES = [
  { plate: "M-402", routeKey: "tannouf",   driver: "محمود عبدالله", status: "ok"  },
  { plate: "M-117", routeKey: "delga",     driver: "سيد إبراهيم",   status: "ok"  },
  { plate: "M-619", routeKey: "delga",     driver: "عادل جاد",      status: "ok"  },
  { plate: "M-305", routeKey: "zorabi",    driver: "فتحي منصور",    status: "ok"  },
  { plate: "K-219", routeKey: "abukhalqa", driver: "رشدي أحمد",     status: "ok"  },
  { plate: "K-088", routeKey: "mergan",    driver: "كمال شعبان",    status: "ok"  },
  { plate: "N-641", routeKey: "nasriya",   driver: "نبيل سيد",      status: "ok"  },
  { plate: "N-502", routeKey: "nasriya",   driver: "حسن مرسي",      status: "fix" },
];

const TX_STORE_KEY = "dmm_app_tx"; // written by index.html
const SIM_INTERVAL = 15000;
const RENDER_CAP = 200;

/* ── Helpers ───────────────────────────────────────────────── */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const toAr = (s) => String(s).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
const num = (n) => Number(n).toLocaleString("ar-EG");
const money = (n) => `${num(n)} <small>جنيه</small>`;

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
const isToday = (ts) => startOfDay(ts) === startOfDay(Date.now());
const dayDiff = (ts) => Math.floor((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);

const fmtTime = (ts) =>
  new Date(ts).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
const fmtDate = (ts) => {
  const d = dayDiff(ts);
  if (d === 0) return "النهارده";
  if (d === 1) return "إمبارح";
  return new Date(ts).toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
};
const fmtFull = (ts) =>
  new Date(ts).toLocaleString("ar-EG", {
    year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

/* ── Deterministic PRNG for the seeded demo history ────────── */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROUTE_WEIGHTS = [
  ["tannouf", 0.28], ["delga", 0.24], ["zorabi", 0.16],
  ["abukhalqa", 0.12], ["mergan", 0.10], ["nasriya", 0.10],
];
function pickRoute(rng) {
  let r = rng(), acc = 0;
  for (const [k, w] of ROUTE_WEIGHTS) { acc += w; if (r < acc) return k; }
  return "tannouf";
}
const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];

const PH_PREFIXES = ["010", "011", "012", "015"];
const randPhone = (rng) =>
  pick(PH_PREFIXES, rng) + String(Math.floor(rng() * 100000000)).padStart(8, "0");

const NAME_FIRST = ["محمد", "أحمد", "علي", "محمود", "سيد", "عادل", "فتحي", "رشدي", "كمال", "نبيل", "حسن", "مصطفى", "خالد", "يوسف", "إبراهيم", "سامي"];
const NAME_MID   = ["أحمد", "علي", "محمد", "سيد", "إبراهيم", "حسن", "مصطفى", "شعبان", "جاد", "منصور"];
const NAME_FAM   = ["عبدالله", "إبراهيم", "جاد", "منصور", "الشناوي", "مرسي", "فتحي", "عبدالرحمن", "السقا", "طاهر"];
const randName = (rng) =>
  `${pick(NAME_FIRST, rng)} ${pick(NAME_MID, rng)} ${pick(NAME_FAM, rng)}`;
const fmtPhone = (p) =>
  typeof p === "string" && /^01\d{9}$/.test(p)
    ? p.replace(/^(\d{3})(\d{4})(\d{4})$/, "$1 $2 $3")
    : "—";

function makeTx(rng, at, routeKey) {
  const key = routeKey || pickRoute(rng);
  const plates = VEHICLES.filter((v) => v.routeKey === key).map((v) => v.plate);
  return {
    id: 10000 + Math.floor(rng() * 90000),
    at,
    routeKey: key,
    routeName: ROUTES[key].name,
    fare: ROUTES[key].fare,
    vehicle: plates.length ? pick(plates, rng) : "M-402",
    payment: rng() < 0.75 ? "vodafone" : "instapay",
    phone: randPhone(rng), // demo history includes customer phones
    name: randName(rng),
    source: "seed",
  };
}

/* 7 days of history, stable per calendar day */
function buildSeed() {
  const out = [];
  const now = new Date();
  for (let back = 6; back >= 0; back--) {
    const day = new Date(now);
    day.setDate(now.getDate() - back);
    const rng = mulberry32(day.getFullYear() * 10000 + (day.getMonth() + 1) * 100 + day.getDate());
    const count = 46 + Math.floor(rng() * 26); // 46–71 trips / day
    const isToday = back === 0;
    const lastHour = isToday ? now.getHours() + now.getMinutes() / 60 : 22;
    for (let i = 0; i < count; i++) {
      const hour = 6 + rng() * Math.max(0.5, lastHour - 6);
      const t = new Date(day);
      t.setHours(Math.floor(hour), Math.floor((hour % 1) * 60), 0, 0);
      if (isToday && t.getTime() > Date.now()) continue;
      out.push(makeTx(rng, t.getTime()));
    }
  }
  return out;
}

/* ── Data sources ──────────────────────────────────────────── */
const seedTxs = buildSeed();
let liveTxs = [];
let knownAppIds = new Set();
let lastSeenStore = "";

function readAppTxs() {
  try {
    const raw = window.localStorage.getItem(TX_STORE_KEY) || "[]";
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((t) => t && t.at && t.routeKey) : [];
  } catch (e) { return []; }
}

function allTxs() {
  return [...seedTxs, ...readAppTxs(), ...liveTxs].sort((a, b) => b.at - a.at);
}

/* ── Live simulation (clearly labelled demo toggle) ────────── */
let simTimer = null;
function simulateOne() {
  const rng = mulberry32(Date.now() % 2147483647);
  liveTxs.push(makeTx(rng, Date.now()));
  render();
}
function setSim(on) {
  if (simTimer) { clearInterval(simTimer); simTimer = null; }
  if (on) simTimer = setInterval(simulateOne, SIM_INTERVAL);
}

/* ── Stats ─────────────────────────────────────────────────── */
function renderStats(txs) {
  const today = txs.filter((t) => isToday(t.at));
  const week = txs.filter((t) => Date.now() - t.at < 7 * 86400000);
  const revenue = today.reduce((s, t) => s + t.fare, 0);
  const fleet = getFleet(txs);
  const inService = fleet.filter((v) => v.status === "ok").length;

  $("#st-today").textContent = num(today.length);
  $("#st-revenue").innerHTML = money(revenue);
  $("#st-buses").textContent = num(inService);
  $("#st-week").textContent = num(week.length);
  $("#cnt-ops").textContent = num(txs.length);
  $("#cnt-buses").textContent = num(fleet.length);
  $("#cnt-lines").textContent = num(ROUTE_KEYS.length);
}

/* ── Fleet: seed + any vehicle that appeared in real app txs ─ */
function getFleet(txs) {
  const fleet = VEHICLES.map((v) => ({ ...v, auto: false }));
  const seen = new Set(fleet.map((v) => v.plate));
  for (const t of readAppTxs()) {
    if (!t.vehicle || seen.has(t.vehicle)) continue;
    seen.add(t.vehicle);
    fleet.push({ plate: t.vehicle, routeKey: t.routeKey, driver: "—", status: "ok", auto: true });
  }
  // enrich with activity
  for (const v of fleet) {
    const mine = txs.filter((t) => t.vehicle === v.plate);
    v.tripsToday = mine.filter((t) => isToday(t.at)).length;
    v.lastSeen = mine.length ? Math.max(...mine.map((t) => t.at)) : null;
  }
  return fleet;
}

/* ── Hourly chart (today) ──────────────────────────────────── */
function renderHourBars(txs) {
  const buckets = new Array(17).fill(0); // 06:00 → 22:00
  for (const t of txs) {
    if (!isToday(t.at)) continue;
    const h = new Date(t.at).getHours();
    if (h >= 6 && h <= 22) buckets[h - 6]++;
  }
  const max = Math.max(1, ...buckets);
  $("#hour-bars").innerHTML = buckets
    .map((v, i) => {
      const h = i + 6;
      const pct = Math.round((v / max) * 100);
      return (
        `<div class="bar-wrap" title="${toAr(h)}:00 — ${num(v)} معاملة">` +
        `<span class="bar-val">${v ? num(v) : ""}</span>` +
        `<div class="bar ${v ? "" : "zero"}" style="height:${v ? Math.max(6, pct) : 4}%"></div>` +
        `<span class="bar-lbl">${toAr(h)}</span></div>`
      );
    })
    .join("");
}

/* ── Route distribution (week revenue) ─────────────────────── */
function renderRouteBars(txs) {
  const week = txs.filter((t) => Date.now() - t.at < 7 * 86400000);
  const rev = ROUTE_KEYS.map((k) => ({
    key: k,
    name: ROUTES[k].name,
    total: week.filter((t) => t.routeKey === k).reduce((s, t) => s + t.fare, 0),
  })).sort((a, b) => b.total - a.total);
  const max = Math.max(1, ...rev.map((r) => r.total));
  $("#route-bars").innerHTML = rev
    .map(
      (r) =>
        `<div class="rb-row">` +
        `<div class="rb-top"><span>${r.name}</span><span class="rb-amt">${num(r.total)} ج</span></div>` +
        `<div class="rb-track"><div class="rb-fill" style="width:${Math.round((r.total / max) * 100)}%"></div></div>` +
        `</div>`
    )
    .join("");
}

/* ── Operations list ───────────────────────────────────────── */
function filteredTxs(txs) {
  const period = $("#f-period").value;
  const routeF = $("#f-route").value;
  const q = $("#f-search").value.trim().toLowerCase();

  return txs.filter((t) => {
    if (period === "today" && !isToday(t.at)) return false;
    if (period === "week" && Date.now() - t.at >= 7 * 86400000) return false;
    if (routeF !== "all" && t.routeKey !== routeF) return false;
    if (q) {
      const hay = `${t.id} ${t.vehicle} ${t.routeName} ${t.phone || ""} ${t.name || ""} ${PAY_LABEL[t.payment] || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderOps(txs, markNew) {
  const list = filteredTxs(txs);
  const shown = list.slice(0, RENDER_CAP);
  const newIds = new Set(
    markNew ? readAppTxs().filter((t) => !knownAppIds.has(t.id)).map((t) => t.id) : []
  );

  $("#ops-empty").hidden = list.length > 0;
  $("#ops-list").innerHTML = shown
    .map((t) => {
      const today = isToday(t.at);
      const dateLine = today ? "" : `<small class="op-date">${fmtDate(t.at)}</small>`;
      const isNew = newIds.has(t.id);
      return (
        `<div class="op-item ops-row ${isNew ? "is-new" : ""}" title="${fmtFull(t.at)}">` +
        `<span class="op-time">${fmtTime(t.at)}${dateLine}</span>` +
        `<span class="op-id">#${t.id}</span>` +
        `<span class="op-route"><i class="dot"></i><span>${t.routeName}</span></span>` +
        `<span class="op-veh" dir="ltr">${t.vehicle}</span>` +
        `<span class="op-cust">` +
        `<span class="op-phone" dir="ltr">${fmtPhone(t.phone)}</span>` +
        (t.name ? `<span class="op-name">${t.name}</span>` : "") +
        `</span>` +
        `<span class="op-pay">${PAY_LABEL[t.payment] || "—"}</span>` +
        `<span class="op-amt">${num(t.fare)} <small>ج</small></span>` +
        `<span class="op-status">مكتملة</span>` +
        `</div>`
      );
    })
    .join("") +
    (list.length > RENDER_CAP
      ? `<div class="empty-state">عرض أحدث ${toAr(RENDER_CAP)} عملية من ${num(list.length)} — استخدم الفلاتر لتضييق النتائج</div>`
      : "");
}

/* ── Buses ─────────────────────────────────────────────────── */
function renderBuses(txs) {
  const fleet = getFleet(txs);
  $("#buses-grid").innerHTML = fleet
    .map((v) => {
      const ok = v.status === "ok";
      const last = v.lastSeen
        ? `${fmtTime(v.lastSeen)}${isToday(v.lastSeen) ? "" : ` • ${fmtDate(v.lastSeen)}`}`
        : "لسه ماشىش";
      return (
        `<div class="bus-card">` +
        `<div class="bus-top">` +
        `<span class="bus-plate">${v.plate}</span>` +
        `<span class="bus-status ${ok ? "ok" : "fix"}"><i class="s-dot"></i>${ok ? "في الخدمة" : "صيانة"}</span>` +
        `</div>` +
        `<div class="bus-trips"><b>${num(v.tripsToday)}</b><span>رحلة النهارده</span></div>` +
        `<div class="bus-line"><span class="k">الخط</span><span class="v">${ROUTES[v.routeKey] ? ROUTES[v.routeKey].name : "—"}</span></div>` +
        `<div class="bus-driver"><span>السواق: ${v.driver}</span><span>${v.auto ? "مسجلة تلقائياً" : `آخر ظهور: ${last}`}</span></div>` +
        `</div>`
      );
    })
    .join("");
}

/* ── Lines ─────────────────────────────────────────────────── */
function renderLines(txs) {
  const week = txs.filter((t) => Date.now() - t.at < 7 * 86400000);
  const rows = ROUTE_KEYS.map((k) => {
    const mine = week.filter((t) => t.routeKey === k);
    const rev = mine.reduce((s, t) => s + t.fare, 0);
    const plates = {};
    mine.forEach((t) => { plates[t.vehicle] = (plates[t.vehicle] || 0) + 1; });
    const top = Object.entries(plates).sort((a, b) => b[1] - a[1])[0];
    return { key: k, name: ROUTES[k].name, trips: mine.length, rev, top: top ? top[0] : "—" };
  }).sort((a, b) => b.trips - a.trips);

  $("#lines-list").innerHTML = rows
    .map(
      (r) =>
        `<div class="line-card">` +
        `<div class="line-name"><b>${r.name}</b><span>أكتر عربية: <span dir="ltr">${r.top}</span></span></div>` +
        `<div class="line-metric"><span class="m-k">رحلات الأسبوع</span><span class="m-v">${num(r.trips)}</span></div>` +
        `<div class="line-metric"><span class="m-k">إيراد الأسبوع</span><span class="m-v">${num(r.rev)} <small>ج</small></span></div>` +
        `<div class="line-metric"><span class="m-k">متوسط الأجرة</span><span class="m-v">${r.trips ? num(Math.round(r.rev / r.trips)) : "٠"} <small>ج</small></span></div>` +
        `</div>`
    )
    .join("");
}

/* ── Live driver trip (14 seats) ───────────────────────────── */
const SEATS = 14;
let liveBus = "";
let prevLive = { paid: -1, money: -1 };

function renderLive(txs) {
  const fleet = getFleet(txs);
  const sel = $("#live-bus");
  if (!liveBus || !fleet.some((v) => v.plate === liveBus)) {
    // default: busiest bus today
    const busiest = [...fleet].sort((a, b) => b.tripsToday - a.tripsToday)[0];
    liveBus = busiest ? busiest.plate : "";
    sel.innerHTML = fleet
      .map((v) => `<option value="${v.plate}">${v.plate} — ${ROUTES[v.routeKey] ? ROUTES[v.routeKey].name : ""}</option>`)
      .join("");
    sel.value = liveBus;
  }

  const bus = fleet.find((v) => v.plate === liveBus);
  const mine = txs.filter((t) => t.vehicle === liveBus && isToday(t.at)).sort((a, b) => b.at - a.at);
  const paid = mine.length;
  const moneyIn = mine.reduce((s, t) => s + t.fare, 0);
  const last = mine[0];

  $("#live-sub").textContent = bus
    ? `${ROUTES[bus.routeKey] ? ROUTES[bus.routeKey].name : "—"} • ${bus.driver} • ${bus.status === "ok" ? "في الخدمة" : "صيانة"}`
    : liveBus;
  $("#live-paid").innerHTML = `${num(paid)} <small>/ ${toAr(SEATS)}</small>`;
  $("#live-money").innerHTML = `${num(moneyIn)} <small>جنيه</small>`;
  $("#live-last").textContent = last ? `${num(last.fare)} ج • ${fmtTime(last.at)}` : "—";

  const pct = Math.min(100, Math.round((paid / SEATS) * 100));
  const fill = $("#live-fill");
  fill.style.width = pct + "%";
  fill.classList.toggle("full", paid >= SEATS);

  $("#live-note").textContent =
    paid === 0 ? "مفيش مدفوعات لسه النهارده… أول ما حد يدفع بتظهر هنا فوراً"
    : paid < SEATS ? `فاضل ${toAr(SEATS - paid)} راكب والعربية تكمل ${toAr(SEATS)} — آخر دفعة ${fmtTime(last.at)}`
    : paid === SEATS ? `العربية كاملة ${toAr(SEATS)}/${toAr(SEATS)} ✓ — اتحسب ${num(moneyIn)} جنيه`
    : `عملت ${toAr(Math.floor(paid / SEATS))} رحلة كاملة + ${toAr(paid % SEATS)} راكب في اللي بعدها — إجمالي ${num(moneyIn)} جنيه`;

  if (paid !== prevLive.paid) { bump("#lm-paid-box"); }
  if (moneyIn !== prevLive.money) { bump("#lm-money-box"); }
  if (last && prevLive.paid >= 0 && paid > prevLive.paid) { bump("#lm-last-box"); }
  prevLive = { paid, money: moneyIn };
}

function bump(sel) {
  const el = $(sel);
  if (!el) return;
  el.classList.remove("bump");
  void el.offsetWidth;
  el.classList.add("bump");
}

/* ── Drivers: who collected how much, op by op ─────────────── */
function renderDrivers(txs) {
  const fleet = getFleet(txs);
  const rows = fleet
    .map((v) => {
      const mine = txs.filter((t) => t.vehicle === v.plate && isToday(t.at)).sort((a, b) => b.at - a.at);
      return {
        ...v,
        paid: mine.length,
        revenue: mine.reduce((s, t) => s + t.fare, 0),
        last: mine[0] || null,
        ops: mine,
      };
    })
    .sort((a, b) => b.revenue - a.revenue || b.paid - a.paid);

  $("#cnt-drivers").textContent = num(rows.filter((r) => r.status === "ok").length);

  $("#drivers-list").innerHTML = rows
    .map((r) => {
      const shown = r.ops.slice(0, 8);
      const rest = r.ops.length - shown.length;
      return (
        `<div class="driver-card">` +
        `<div class="driver-top">` +
        `<span class="bus-plate">${r.plate}</span>` +
        `<span class="driver-name">${r.driver}</span>` +
        `<span class="driver-line">${ROUTES[r.routeKey] ? ROUTES[r.routeKey].name : "—"}</span>` +
        `</div>` +
        `<div class="driver-stats">` +
        `<div><b>${num(r.paid)}</b><span>راكب دفع النهارده</span></div>` +
        `<div><b>${num(r.revenue)} <small>ج</small></b><span>دخل النهارده</span></div>` +
        `<div><b>${r.last ? fmtTime(r.last.at) : "—"}</b><span>آخر دفعة</span></div>` +
        `</div>` +
        `<div class="driver-ops-title">كل عملية بوقتها${r.paid ? ` (${num(r.paid)})` : ""}</div>` +
        `<div class="driver-ops">` +
        (shown.length
          ? shown
              .map(
                (t) =>
                  `<div class="dop">` +
                  `<span class="dop-time">${fmtTime(t.at)}</span>` +
                  `<span class="dop-id">#${t.id}</span>` +
                  `<span class="dop-pay">${PAY_LABEL[t.payment] || "—"}</span>` +
                  `<span class="dop-amt">${num(t.fare)} ج</span>` +
                  `</div>`
              )
              .join("")
          : `<div class="dop"><span class="dop-time">لسه ما دفعش حد</span><span class="dop-id"></span><span class="dop-pay"></span><span class="dop-amt">٠ ج</span></div>`) +
        (rest > 0 ? `<div class="dop-more">+ ${num(rest)} عملية تانية</div>` : "") +
        `</div></div>`
      );
    })
    .join("");
}

/* ── Master render ─────────────────────────────────────────── */
function render(markNew = false) {
  const txs = allTxs();
  renderStats(txs);
  renderLive(txs);
  renderHourBars(txs);
  renderRouteBars(txs);
  renderOps(txs, markNew);
  renderBuses(txs);
  renderDrivers(txs);
  renderLines(txs);
  $("#last-update").textContent = fmtTime(Date.now());

  // remember which app transactions we have already shown
  readAppTxs().forEach((t) => knownAppIds.add(t.id));
}

/* ── Tabs ──────────────────────────────────────────────────── */
$$(".tab").forEach((tab) =>
  tab.addEventListener("click", () => {
    $$(".tab").forEach((t) => {
      const on = t === tab;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", String(on));
    });
    $$(".tab-panel").forEach((p) =>
      p.classList.toggle("active", p.id === `tab-${tab.dataset.tab}`)
    );
  })
);

/* ── Filters & toolbar ─────────────────────────────────────── */
["#f-search", "#f-route", "#f-period"].forEach((sel) =>
  $(sel).addEventListener("input", () => render())
);
$("#live-bus").addEventListener("change", (e) => {
  liveBus = e.target.value;
  prevLive = { paid: -1, money: -1 };
  render();
});
$("#btn-refresh").addEventListener("click", () => render());
$("#live-sim").addEventListener("change", (e) => setSim(e.target.checked));

/* ── CSV export ────────────────────────────────────────────── */
$("#btn-csv").addEventListener("click", () => {
  if (typeof URL.createObjectURL !== "function") return; // unsupported environment
  const rows = filteredTxs(allTxs());
  const head = ["الوقت", "رقم العملية", "الخط", "العربية", "التليفون", "اسم الراكب", "طريقة الدفع", "المبلغ", "الحالة"];
  const body = rows.map((t) => [
    fmtFull(t.at), `#${t.id}`, t.routeName, t.vehicle,
    t.phone || "", t.name || "", PAY_LABEL[t.payment] || "", `${t.fare} جنيه`, "مكتملة",
  ]);
  const csv =
    "\uFEFF" + [head, ...body].map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `معاملات-دير-مواس-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

/* ── Clock ─────────────────────────────────────────────────── */
function tickClock() {
  $("#dash-clock").textContent = new Date().toLocaleTimeString("ar-EG", {
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}
setInterval(tickClock, 1000);
tickClock();

/* ── Live sync: storage events + light polling ─────────────── */
window.addEventListener("storage", (e) => {
  if (e.key === TX_STORE_KEY) render(true);
});
setInterval(() => {
  try {
    const raw = window.localStorage.getItem(TX_STORE_KEY) || "";
    if (raw !== lastSeenStore) {
      lastSeenStore = raw;
      render(true);
    }
  } catch (e) { /* ignore */ }
}, 2000); // fast poll so the live panels stay fresh

/* ── Boot ──────────────────────────────────────────────────── */
try { lastSeenStore = window.localStorage.getItem(TX_STORE_KEY) || ""; } catch (e) {}
render();
setSim($("#live-sim").checked);
