/* ═══════════════════════════════════════════════════════════
   مواصلات دير مواس — Dayr Mawas Microbus Pay (Vanilla JS SPA)
   ═══════════════════════════════════════════════════════════ */

"use strict";

/* ── Data ──────────────────────────────────────────────────── */
const ROUTES = {
  delga:     { name: "دلجا",       fare: 11, meta: "١٢ دقيقة" },
  tannouf:   { name: "تنوف",       fare: 5,  meta: "١٥ دقيقة" },
  zorabi:    { name: "زرابي تنوف", fare: 6,  meta: "٢٠ دقيقة • الطريق الرئيسي" },
  abukhalqa: { name: "أبوخلقة",    fare: 7,  meta: "١٠ دقيقة" },
  mergan:    { name: "مرجان",      fare: 8,  meta: "١٨ دقيقة" },
  nasriya:   { name: "الناصرية",   fare: 9,  meta: "٢٤ دقيقة" },
};

const PAYMENTS = {
  vodafone: { label: "فودافون كاش" },
  instapay: { label: "إنستاباي" },
};

const DEPARTURE = "موقف دير مواس المركزي";

/* ── App state (flows 1 → 4) ───────────────────────────────── */
const state = {
  routeKey: "tannouf",   // Screen 1
  vehicle: "",           // Screen 2
  payment: "vodafone",   // Screen 3
  pin: "",               // wallet password (4 digits)
  txId: null,            // Screen 4
  paidAt: null,
};

/* ── Helpers ───────────────────────────────────────────────── */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const toAr = (str) => String(str).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);

const fareDecimal = (n) => toAr(Number(n).toFixed(2)); // 5 → ٥.٠٠
const fareShort   = (n) => toAr(String(n));            // 5 → ٥

const route = () => ROUTES[state.routeKey];
const routeLine = () => `دير مواس ← ${route().name}`;

const vehicleValid = () => state.vehicle.trim().length >= 3;

/* ── Screen transitions (opacity + transform, native feel) ── */
let currentScreen = "screen-1";

function showScreen(id) {
  if (id === currentScreen) return;
  const from = document.getElementById(currentScreen);
  const to   = document.getElementById(id);

  from.classList.remove("active");
  from.classList.add("leaving");
  window.setTimeout(() => from.classList.remove("leaving"), 360);

  to.classList.add("active");
  to.scrollTop = 0;
  currentScreen = id;

  if (id === "screen-2") syncScreen2();
  if (id === "screen-3") syncScreen3();
  if (id === "screen-4") playSuccess();
}

/* ── Screen 1: destination selection ───────────────────────── */
$$(".route-card").forEach((card) => {
  card.addEventListener("click", () => {
    state.routeKey = card.dataset.route;
    $$(".route-card").forEach((c) => {
      const on = c === card;
      c.classList.toggle("selected", on);
      c.setAttribute("aria-checked", String(on));
    });
  });
});

$("#btn-next-route").addEventListener("click", () => showScreen("screen-2"));

/* ── Screen 2: vehicle verification ────────────────────────── */
const vehicleInput = $("#vehicle-input");
const inputCheck   = $("#input-check");
const statusLine   = $("#status-line");
const btnConfirm   = $("#btn-confirm-vehicle");

function syncScreen2() {
  $("#strip-route-2").textContent = routeLine();
  $("#strip-fare-2").textContent  = `${fareDecimal(route().fare)} جنيه`;
  renderVehicle();
}

function renderVehicle() {
  const valid = vehicleValid();
  vehicleInput.classList.toggle("valid", valid);
  inputCheck.style.opacity = valid ? "1" : "";
  btnConfirm.disabled = !valid;

  if (valid) {
    statusLine.hidden = false;
    statusLine.textContent = `✓ عربية معتمدة • خط ${route().name} • ١٤ راكب`;
  } else {
    statusLine.hidden = true;
  }
}

vehicleInput.addEventListener("input", () => {
  const clean = vehicleInput.value.replace(/[^a-zA-Z0-9-]/g, "").toUpperCase().slice(0, 8);
  vehicleInput.value = clean;
  state.vehicle = clean;
  renderVehicle();
});

/* on-screen keypad */
$("#keypad").addEventListener("click", (e) => {
  const key = e.target.closest(".key");
  if (!key) return;
  const k = key.dataset.key;
  if (k === "DEL") {
    state.vehicle = state.vehicle.slice(0, -1);
  } else if (state.vehicle.length < 8) {
    state.vehicle += k;
  }
  vehicleInput.value = state.vehicle;
  renderVehicle();
});

$("#sample-chip").addEventListener("click", () => {
  state.vehicle = "M-402";
  vehicleInput.value = state.vehicle;
  renderVehicle();
});

btnConfirm.addEventListener("click", () => {
  if (!vehicleValid()) return;
  showScreen("screen-3");
});

/* ── Screen 3: payment ─────────────────────────────────────── */
function syncScreen3() {
  $("#ctx-route").textContent   = routeLine();
  $("#ctx-vehicle").textContent = `عربية ${state.vehicle}`;
  $("#fare-total").textContent  = `${fareDecimal(route().fare)} جنيه`;
}

$$(".pay-card").forEach((card) => {
  card.addEventListener("click", () => {
    state.payment = card.dataset.pay;
    $$(".pay-card").forEach((c) => {
      const on = c === card;
      c.classList.toggle("selected", on);
      c.setAttribute("aria-checked", String(on));
    });
  });
});

const btnPay = $("#btn-pay");

/* ── Wallet password sheet (must confirm before sending) ──── */
const pinSheet       = $("#pin-sheet");
const pinDots        = $$("#pin-dots i");
const btnPinConfirm  = $("#btn-pin-confirm");

function openPinSheet() {
  state.pin = "";
  renderPin();
  pinSheet.classList.add("open");
}

function closePinSheet() {
  pinSheet.classList.remove("open");
}

function renderPin() {
  pinDots.forEach((d, i) => d.classList.toggle("on", i < state.pin.length));
  btnPinConfirm.disabled = state.pin.length !== 4;
}

function pinKey(k) {
  if (k === "DEL") state.pin = state.pin.slice(0, -1);
  else if (state.pin.length < 4) state.pin += k;
  renderPin();
}

$("#pin-pad").addEventListener("click", (e) => {
  const key = e.target.closest(".pin-key");
  if (key) pinKey(key.dataset.k);
});

$("#btn-pin-cancel").addEventListener("click", closePinSheet);
pinSheet.addEventListener("click", (e) => { if (e.target === pinSheet) closePinSheet(); });

// physical keyboard support while the sheet is open
document.addEventListener("keydown", (e) => {
  if (!pinSheet.classList.contains("open")) return;
  if (/^[0-9]$/.test(e.key)) pinKey(e.key);
  else if (e.key === "Backspace") { e.preventDefault(); pinKey("DEL"); }
  else if (e.key === "Escape") closePinSheet();
});

btnPinConfirm.addEventListener("click", () => {
  if (state.pin.length !== 4) return;
  closePinSheet();
  startPayment();
});

btnPay.addEventListener("click", () => {
  if (btnPay.classList.contains("loading")) return;
  openPinSheet(); // password required before the payment is sent
});

/* every completed payment is saved locally so the station
   dashboard (dashboard.html) can show it — no backend needed */
const TX_STORE_KEY = "dmm_app_tx";

function recordTransaction() {
  try {
    const list = JSON.parse(window.localStorage.getItem(TX_STORE_KEY) || "[]");
    list.push({
      id: state.txId,
      at: state.paidAt.getTime(),
      routeKey: state.routeKey,
      routeName: route().name,
      fare: route().fare,
      vehicle: state.vehicle,
      payment: state.payment,
    });
    window.localStorage.setItem(TX_STORE_KEY, JSON.stringify(list));
  } catch (e) { /* storage unavailable — app keeps working */ }
}

function startPayment() {
  if (btnPay.classList.contains("loading")) return;
  btnPay.classList.add("loading");
  btnPay.disabled = true;
  $(".btn-label", btnPay).textContent = "جاري الدفع...";

  window.setTimeout(() => {
    state.txId  = 10000 + Math.floor(Math.random() * 90000); // random 5-digit
    state.paidAt = new Date();
    recordTransaction();

    btnPay.classList.remove("loading");
    btnPay.disabled = false;
    $(".btn-label", btnPay).textContent = "ادفع الآن";

    buildTicket();
    showScreen("screen-4");
  }, 1200);
}

/* ── Screen 4: ticket ──────────────────────────────────────── */
function buildTicket() {
  $("#t-vehicle").textContent = state.vehicle;
  $("#t-route").textContent   = routeLine();
  $("#t-tx").textContent      = `#${state.txId}`;
  $("#t-amount").textContent  =
    `${fareDecimal(route().fare)} جنيه • ${PAYMENTS[state.payment].label}`;

  const d = state.paidAt;
  const time = d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
  const date = d.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" });
  $("#t-time").textContent = `تم الدفع: ${date} — ${time}`;

  // QR encodes a compact receipt payload
  const payload = `DMM|${state.txId}|${state.vehicle}|${state.routeKey}|${route().fare}|${state.payment}`;
  $("#qr-box").innerHTML = buildQR(payload);
}

function playSuccess() {
  const scr = $("#screen-4");
  scr.classList.remove("play");
  void scr.offsetWidth; // force reflow so animations restart
  scr.classList.add("play");
}

$("#btn-reset").addEventListener("click", () => {
  // soft reset — keep the chosen destination for a fast re-booking
  state.vehicle = "";
  state.pin = "";
  state.txId = null;
  state.paidAt = null;
  closePinSheet();
  vehicleInput.value = "";
  renderVehicle();
  $("#screen-4").classList.remove("play");
  showScreen("screen-1");
});

/* ── Back buttons ──────────────────────────────────────────── */
$$("[data-back]").forEach((btn) =>
  btn.addEventListener("click", () => {
    if (btnPay.classList.contains("loading")) return; // no back mid-payment
    showScreen(btn.dataset.back);
  })
);

/* ═══════════════════════════════════════════════════════════
   Minimal QR generator (byte mode, EC level M, versions 1–3)
   Self-contained — no libraries, crisp SVG output.
   ═══════════════════════════════════════════════════════════ */
function buildQR(text) {
  const data = Array.from(new TextEncoder().encode(text));

  // ── version selection (capacity in data codewords, EC level M) ──
  // v1-M: 16 data cw (14 usable bytes), v2-M: 28 (26), v3-M: 44 (42)
  let version, totalCw, ecPerBlock, blocks;
  if (data.length <= 14)      { version = 1; totalCw = 26; ecPerBlock = 10; blocks = 1; }
  else if (data.length <= 26) { version = 2; totalCw = 44; ecPerBlock = 16; blocks = 1; }
  else                        { version = 3; totalCw = 70; ecPerBlock = 26; blocks = 1; }

  const dataCw = totalCw - ecPerBlock * blocks;

  // ── bit stream: mode 0100 + length (8 bits) + bytes ──
  const bits = [];
  const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  push(0b0100, 4);
  push(data.length, 8);
  data.forEach((b) => push(b, 8));
  // terminator
  for (let i = 0; i < 4 && bits.length < dataCw * 8; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  // pad bytes
  const padBytes = [0xEC, 0x11];
  let padIdx = 0;
  while (bits.length < dataCw * 8) { push(padBytes[padIdx++ % 2], 8); }

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    codewords.push(b);
  }

  // ── Reed–Solomon over GF(256) ──
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x; LOG[x] = i;
    x <<= 1; if (x & 0x100) x ^= 0x11D;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

  const gen = [1];
  for (let i = 0; i < ecPerBlock; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= mul(gen[j], EXP[i]);
    }
    gen.splice(0, gen.length, ...next);
  }

  const remainder = codewords.concat(new Array(ecPerBlock).fill(0));
  for (let i = 0; i < codewords.length; i++) {
    const factor = remainder[i];
    if (factor === 0) continue;
    for (let j = 0; j < gen.length; j++) remainder[i + j] ^= mul(gen[j], factor);
  }
  const ec = remainder.slice(codewords.length);
  const allCw = codewords.concat(ec);

  // ── matrix ──
  const size = 17 + version * 4;
  const m = Array.from({ length: size }, () => new Array(size).fill(null)); // null = free
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  const placeFinder = (r, c) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const inRing =
          (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6)) ||
          (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6));
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        m[rr][cc] = inRing || inCore ? 1 : 0;
        reserved[rr][cc] = true;
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // alignment pattern (version ≥ 2): centers at (size-7, size-7) area
  if (version >= 2) {
    const cr = size - 7, cc = size - 7;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        m[cr + dr][cc + dc] = Math.max(Math.abs(dr), Math.abs(dc)) !== 1 ? 1 : 0;
        reserved[cr + dr][cc + dc] = true;
      }
    }
  }

  // timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (m[6][i] === null) { m[6][i] = i % 2 === 0 ? 1 : 0; reserved[6][i] = true; }
    if (m[i][6] === null) { m[i][6] = i % 2 === 0 ? 1 : 0; reserved[i][6] = true; }
  }

  // dark module + reserve format areas
  m[size - 8][8] = 1; reserved[size - 8][8] = true;
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { reserved[8][i] = true; reserved[i][8] = true; }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }

  // ── data placement (zigzag) ──
  const bitList = [];
  allCw.forEach((b) => { for (let i = 7; i >= 0; i--) bitList.push((b >> i) & 1); });

  let bitIdx = 0, upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--; // skip timing column
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (let c = 0; c < 2; c++) {
        const cc = col - c;
        if (reserved[row][cc]) continue;
        m[row][cc] = bitIdx < bitList.length ? bitList[bitIdx++] : 0;
      }
    }
    upward = !upward;
  }

  // ── masking (choose lowest penalty among 4 practical masks) ──
  const maskFn = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
  ];

  const penalty = (g) => {
    let p = 0;
    // runs of 5+
    for (let i = 0; i < size; i++) {
      let rr = 1, cc = 1;
      for (let j = 1; j < size; j++) {
        rr = g[i][j] === g[i][j - 1] ? rr + 1 : 1;
        if (rr === 5) p += 3; else if (rr > 5) p += 1;
        cc = g[j][i] === g[j - 1][i] ? cc + 1 : 1;
        if (cc === 5) p += 3; else if (cc > 5) p += 1;
      }
    }
    // 2x2 blocks
    for (let r = 0; r < size - 1; r++)
      for (let c = 0; c < size - 1; c++) {
        const v = g[r][c];
        if (v === g[r][c + 1] && v === g[r + 1][c] && v === g[r + 1][c + 1]) p += 3;
      }
    return p;
  };

  let best = null, bestScore = Infinity;
  for (let mk = 0; mk < maskFn.length; mk++) {
    const g = m.map((row) => row.slice());
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++)
        if (!reserved[r][c] && maskFn[mk](r, c)) g[r][c] ^= 1;

    // format info: EC level M (00) + mask, BCH(15,5)
    let fmt = (0b00 << 3) | mk;
    let rem = fmt << 10;
    for (let i = 4; i >= 0; i--) if (rem & (1 << (i + 10))) rem ^= 0x537 << i;
    const bitsF = ((fmt << 10) | (rem & 0x3FF)) ^ 0x5412;

    // standard format-info placement (15 bits, LSB-first)
    for (let i = 0; i < 15; i++) {
      const b = (bitsF >> i) & 1;
      // vertical copy — column 8
      if (i < 6)      g[i][8] = b;
      else if (i < 8) g[i + 1][8] = b;
      else            g[size - 15 + i][8] = b;
      // horizontal copy — row 8
      if (i < 8)      g[8][size - 1 - i] = b;
      else if (i === 8) g[8][7] = b;
      else            g[8][14 - i] = b;
    }
    g[size - 8][8] = 1; // dark module

    const s = penalty(g);
    if (s < bestScore) { bestScore = s; best = g; }
  }

  // ── render SVG ──
  const quiet = 2;
  const dim = size + quiet * 2;
  let rects = "";
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (best[r][c]) {
        let run = 1;
        while (c + run < size && best[r][c + run]) run++;
        rects += `<rect x="${c + quiet}" y="${r + quiet}" width="${run}" height="1"/>`;
        c += run;
      } else c++;
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges">` +
    `<rect width="${dim}" height="${dim}" fill="#FFFFFF"/>` +
    `<g fill="#111827">${rects}</g></svg>`
  );
}

/* ── Boot ──────────────────────────────────────────────────── */
renderVehicle();
