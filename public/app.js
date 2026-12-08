import { createGift } from "./gift3d.js";
import { STATES, disclosuresFor } from "./disclosures.js";

// ---- Campaign settings -----------------------------------------------------
const COUPON_CODE = "DEC50FBDM26";
const EXPIRES_AT = new Date(2026, 11, 31, 23, 59, 59); // 12/31/2026, end of day (local time)
const APPLY_URL = "https://app.lendnation.com/";
const UTM = { utm_source: "sms", utm_medium: "text", utm_campaign: "holiday-gift-2026" };

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (id) => document.getElementById(id);
const body = document.body;
const announce = (msg) => { $("live").textContent = msg; };

// ---- Headline: split letters for the staggered entrance -------------------
let letterIndex = 0;
document.querySelectorAll("[data-split]").forEach((el) => {
  const text = el.textContent.trim();
  el.textContent = "";
  el.setAttribute("aria-hidden", "true");
  for (const ch of text) {
    const s = document.createElement("span");
    s.className = "ch";
    s.textContent = ch;
    s.style.setProperty("--i", letterIndex++);
    el.appendChild(s);
  }
});

// ---- Coupon setup ------------------------------------------------------------
$("code").textContent = COUPON_CODE;
const applyUrl = new URL(APPLY_URL);
Object.entries(UTM).forEach(([k, v]) => applyUrl.searchParams.set(k, v));
$("apply").href = applyUrl.toString();
if (new Date() > EXPIRES_AT) {
  $("coupon-layer").classList.add("is-expired");
  $("expires").textContent = "This offer expired on 12/31/2026";
}

// ---- Offer terms: state-specific disclosures -----------------------------------
// Preselect with ?state=TX in the text-message link; otherwise generic terms show.
const termsSelect = $("terms-state");
STATES.forEach(([code, name]) => termsSelect.add(new Option(name, code)));
function renderTerms(code) {
  const termsBody = $("terms-body");
  termsBody.replaceChildren(...disclosuresFor(code).map(({ label, text }) => {
    const p = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = label + ": ";
    p.append(strong, text);
    return p;
  }));
}
const stateParam = (new URLSearchParams(location.search).get("state") || "").toUpperCase();
if (STATES.some(([code]) => code === stateParam)) termsSelect.value = stateParam;
renderTerms(termsSelect.value);
termsSelect.addEventListener("change", () => renderTerms(termsSelect.value));

// ---- 2D effects: snow + confetti/sparkles ------------------------------------
(function snow() {
  const c = $("snow");
  const ctx = c.getContext("2d");
  let w, h, dpr, flakes = [];
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = c.width = innerWidth * dpr;
    h = c.height = innerHeight * dpr;
    const count = Math.round(Math.min(140, (innerWidth * innerHeight) / 9000));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: (Math.random() * 2.2 + 0.6) * dpr, s: (Math.random() * 0.6 + 0.3) * dpr,
      d: Math.random() * Math.PI * 2, o: Math.random() * 0.5 + 0.3,
    }));
  };
  const tick = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#FFFFFF";
    for (const f of flakes) {
      f.y += f.s; f.d += 0.01; f.x += Math.sin(f.d) * 0.4 * dpr;
      if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
      ctx.globalAlpha = f.o;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }
    if (!reduceMotion) requestAnimationFrame(tick);
  };
  addEventListener("resize", resize);
  resize();
  tick();
})();

const fx = (() => {
  const c = $("fx");
  const ctx = c.getContext("2d");
  const COLORS = ["#A8DB31", "#28C8D2", "#FFFFFF", "#84BD00", "#D9E6EC"];
  let parts = [], dpr = 1, running = false;
  const resize = () => { dpr = Math.min(devicePixelRatio || 1, 2); c.width = innerWidth * dpr; c.height = innerHeight * dpr; };
  addEventListener("resize", resize);
  resize();
  const loop = () => {
    ctx.clearRect(0, 0, c.width, c.height);
    parts = parts.filter((p) => p.life > 0);
    for (const p of parts) {
      p.vy += p.g; p.vx *= p.drag; p.vy *= p.drag; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life / 30);
      ctx.translate(p.x * dpr, p.y * dpr);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      const s = p.size * dpr;
      if (p.kind === "star") {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) { ctx.lineTo(0, -s); ctx.rotate(Math.PI / 4); ctx.lineTo(0, -s * 0.35); ctx.rotate(Math.PI / 4); }
        ctx.closePath(); ctx.fill();
      } else {
        ctx.scale(1, Math.cos(p.rot * 1.7));
        ctx.fillRect(-s / 2, -s / 4, s, s / 2);
      }
      ctx.restore();
    }
    if (parts.length) requestAnimationFrame(loop);
    else { running = false; ctx.clearRect(0, 0, c.width, c.height); }
  };
  const kick = () => { if (!running) { running = true; requestAnimationFrame(loop); } };
  const pick = () => COLORS[(Math.random() * COLORS.length) | 0];
  return {
    confetti(x, y, n = 120) {
      if (reduceMotion) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = Math.random() * 11 + 4;
        parts.push({ kind: Math.random() < 0.25 ? "star" : "rect", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, g: 0.28, drag: 0.975,
          rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.4, size: Math.random() * 8 + 6, color: pick(), life: 90 + Math.random() * 60 });
      }
      kick();
    },
  };
})();

// ---- 3D gift -------------------------------------------------------------------
const unwrapBtn = $("unwrap");
const hint = $("tap-hint");
hint.addEventListener("click", unwrap); // the pill under the gift opens it too
let landed = false;
let opened = false;

function onLanded() {
  landed = true;
  unwrapBtn.disabled = false;
  hint.classList.add("is-visible");
  announce("Your gift has arrived. Tap the gift to unwrap it.");
}

function onOpened() {
  body.classList.add("is-revealed");
  $("coupon-layer").setAttribute("aria-hidden", "false");
  announce("You unwrapped up to $50 off the interest, fee or finance charge on one loan payment. Your coupon code is " + COUPON_CODE.split("").join(" ") + ".");
  setTimeout(() => $("copy").focus({ preventScroll: true }), 800);
}

let gift = null;
try {
  gift = createGift($("gl"), { reduceMotion, onLanded, onOpened });
  if (new URLSearchParams(location.search).has("debug")) window.__gift = gift;
} catch (err) {
  console.warn("WebGL unavailable, using fallback.", err);
  body.classList.add("no-webgl");
}

function unwrap() {
  if (!landed || opened) return;
  opened = true;
  body.classList.add("is-opening");
  try { navigator.vibrate && navigator.vibrate([25, 40, 25]); } catch {}
  if (gift) gift.open();
  else onOpened();
}
unwrapBtn.addEventListener("click", unwrap);

// "That was fun: Open again" — hide the coupon and let the present wrap itself again
$("replay").addEventListener("click", () => {
  landed = false;
  opened = false;
  unwrapBtn.disabled = true;
  hint.classList.remove("is-visible");
  body.classList.remove("is-revealed", "is-opening");
  $("coupon-layer").setAttribute("aria-hidden", "true");
  announce("Wrapping your gift again.");
  setTimeout(() => (gift ? gift.replay() : onLanded()), 450); // after the coupon fades out
  setTimeout(() => unwrapBtn.focus({ preventScroll: true }), 3200);
});

// hover affordance on desktop
unwrapBtn.addEventListener("pointermove", (e) => {
  if (gift && e.pointerType === "mouse") gift.setHover(gift.hitTest(e.clientX, e.clientY));
});
unwrapBtn.addEventListener("pointerleave", () => gift && gift.setHover(false));

// ---- Intro choreography ------------------------------------------------------
// Hold the loader until fonts are in and the 3D scene is warmed up (capped so a
// slow phone never waits forever), then let the page settle for a couple of frames.
const timeout = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => Promise.race([new Promise((r) => requestAnimationFrame(() => r())), timeout(120)]);
const minLoaderTime = timeout(600); // avoids a jarring flash on fast connections
Promise.all([
  Promise.race([document.fonts.ready, timeout(2500)]),
  Promise.race([gift ? gift.warmup() : Promise.resolve(), timeout(5000)]),
  minLoaderTime,
])
  .catch(() => {})
  .then(nextFrame)
  .then(nextFrame)
  .then(() => {
    body.classList.add("is-loaded"); // loader fades out (.45s)
    return timeout(reduceMotion ? 0 : 380);
  })
  .then(() => {
    body.classList.remove("is-loading");
    body.classList.add("is-ready");
    announce("Happy Holidays from LendNation.");
    // the present wraps itself while the headline builds in
    setTimeout(() => (gift ? gift.reveal() : onLanded()), reduceMotion ? 200 : 350);
  });

// ---- Copy coupon ---------------------------------------------------------------
const copyBtn = $("copy");
const copyLabel = copyBtn.querySelector(".btn-label");
let copyTimer;
copyBtn.addEventListener("click", async () => {
  let ok = false;
  try {
    await navigator.clipboard.writeText(COUPON_CODE);
    ok = true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = COUPON_CODE;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
  }
  copyLabel.textContent = ok ? "Copied!" : "Press and hold the code to copy";
  copyBtn.classList.toggle("is-copied", ok);
  announce(ok ? "Coupon code copied." : "Couldn't copy automatically. Press and hold the code to copy it.");
  if (ok) { const r = copyBtn.getBoundingClientRect(); fx.confetti(r.left + r.width / 2, r.top, 40); }
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { copyLabel.textContent = "Copy coupon"; copyBtn.classList.remove("is-copied"); }, 2400);
});
