// Page orchestration: header state, hero story, section reveals, lazy 3D.
// three.js and the router model are only fetched on large screens, so phones
// on mobile data get the still render and nothing heavier.

const root = document.documentElement;
const track = document.getElementById("story-track");
const stage = document.getElementById("stage");
const loader = document.getElementById("stage-loader");
const header = document.getElementById("site-header");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const DESKTOP = "(min-width: 1024px)";

// Header: clear over the hero, solid once content passes underneath.
const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

gsap.registerPlugin(ScrollTrigger);
const mm = gsap.matchMedia();

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

// ---------- Hero story (large screens with 3D only) ----------
function buildStory() {
  mm.add(`${DESKTOP}`, () => {
    if (!root.classList.contains("js-3d")) return;
    const bars = [...document.querySelectorAll(".story-progress span")];
    const shift = reduced ? 0 : 24;
    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: track, start: "top top", end: "bottom bottom", scrub: 0.6,
        onUpdate: (self) => {
          const p = self.progress;
          const active = p < 0.15 ? -1 : p < 0.43 ? 0 : p < 0.71 ? 1 : 2;
          bars.forEach((bar, i) => bar.classList.toggle("on", i === active));
        },
      },
    });
    tl.to("[data-story='hero']", { autoAlpha: 0, y: -shift, duration: 0.1 }, 0.04);
    tl.to(".scroll-cue", { autoAlpha: 0, duration: 0.05 }, 0.02);
    tl.to(".story-progress", { autoAlpha: 1, duration: 0.05 }, 0.12);
    [0, 1, 2].forEach((i) => {
      const at = 0.15 + i * 0.28;
      tl.fromTo(`[data-story='${i}']`, { autoAlpha: 0, y: shift }, { autoAlpha: 1, y: 0, duration: 0.07 }, at);
      if (i < 2) tl.to(`[data-story='${i}']`, { autoAlpha: 0, y: -shift, duration: 0.06 }, at + 0.21);
    });
    tl.to({}, { duration: 0.03 }, 0.97); // hold the last slide before the page moves on
  });
}

// ---------- 3D scene ----------
let sceneStarted = false;
function fallBackToPoster() {
  root.classList.remove("js-3d");
  mm.revert();
  buildReveals();
  ScrollTrigger.refresh();
}
async function startScene() {
  if (sceneStarted) return;
  sceneStarted = true;
  try {
    const { initScene } = await import("./scene.js");
    initScene(document.getElementById("scene"), track, {
      reduced,
      onReady: () => { stage.classList.add("stage-ready"); loader.classList.add("done"); },
      onError: fallBackToPoster,
    });
  } catch {
    fallBackToPoster();
  }
}

const wants3D = () => window.matchMedia(DESKTOP).matches && !navigator.connection?.saveData && hasWebGL();
if (root.classList.contains("js-3d") && !hasWebGL()) root.classList.remove("js-3d");
if (root.classList.contains("js-3d")) startScene();
// Someone widening the window past the breakpoint later still gets the 3D hero.
window.matchMedia(DESKTOP).addEventListener("change", (e) => {
  if (e.matches && !sceneStarted && wants3D()) {
    root.classList.add("js-3d");
    mm.revert();
    buildStory();
    buildReveals();
    startScene();
  }
});

// ---------- Section reveals ----------
function buildReveals() {
  if (reduced) return;
  mm.add("all", () => {
    const groups = [".section-head", ".precision-cell", ".promo-tile", ".launch-step", ".mock-figure", ".pcard", ".faq-list details", ".closing-band .container"];
    groups.forEach((selector) => {
      const items = gsap.utils.toArray(selector);
      if (!items.length) return;
      gsap.set(items, { autoAlpha: 0, y: 24 });
      ScrollTrigger.batch(items, {
        start: "top 92%",
        once: true,
        onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.7, ease: "power2.out", stagger: 0.08, overwrite: true }),
      });
    });
  });
}

buildStory();
buildReveals();

// ---------- Interactive tabs (Solutions by Venue & Product Preview) ----------
function wireTablist(tabSelector, panelSelector) {
  const tabs = [...document.querySelectorAll(tabSelector)];
  const panels = [...document.querySelectorAll(panelSelector)];
  if (!tabs.length) return;
  const activate = (tab) => {
    const targetId = tab.getAttribute("aria-controls");
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
    panels.forEach((p) => { p.hidden = p.id !== targetId; });
  };
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => activate(tab));
    tab.addEventListener("keydown", (e) => {
      const i = tabs.indexOf(tab);
      if (e.key === "ArrowRight") { const next = tabs[(i + 1) % tabs.length]; next.focus(); activate(next); }
      if (e.key === "ArrowLeft") { const prev = tabs[(i - 1 + tabs.length) % tabs.length]; prev.focus(); activate(prev); }
    });
  });
}
wireTablist(".venue-tab", ".venue-panel");
wireTablist(".preview-tab", ".preview-pane");

// ---------- Interactive Guest Phone Portal & Global Currency Sync ----------
const phonePlans = [...document.querySelectorAll("[data-phone-plan]")];
const phoneCta = document.getElementById("phone-cta");
let selectedPhoneTier = "medium";

const refreshPhoneCta = () => {
  if (!phoneCta) return;
  const activeBtn = phonePlans.find((b) => b.getAttribute("data-phone-plan") === selectedPhoneTier);
  const priceLabel = activeBtn?.querySelector("[data-sample-tier]")?.textContent?.trim() || "$2.50";
  phoneCta.textContent = `Pay ${priceLabel} & Connect`;
};

phonePlans.forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedPhoneTier = btn.getAttribute("data-phone-plan") || "medium";
    phonePlans.forEach((b) => {
      const on = b === btn;
      b.classList.toggle("is-selected", on);
      b.setAttribute("aria-pressed", String(on));
    });
    refreshPhoneCta();
  });
});

// ---------- Live Revenue Estimator (Multi-Country / Currency) ----------
const countrySelect = document.getElementById("calc-country");
const usersInput = document.getElementById("calc-users");
const priceInput = document.getElementById("calc-price");
if (usersInput && priceInput && countrySelect) {
  const CURRENCIES = {
    USD: { prefix: "$", decimals: 2, min: 0.5, max: 10, step: 0.5, def: 2, tiers: { small: 1, medium: 2.5, large: 9 }, bal: 4820 },
    GBP: { prefix: "£", decimals: 2, min: 0.5, max: 8, step: 0.5, def: 2, tiers: { small: 1, medium: 2, large: 7.5 }, bal: 3940 },
    EUR: { prefix: "€", decimals: 2, min: 0.5, max: 10, step: 0.5, def: 2, tiers: { small: 1, medium: 2.5, large: 8.5 }, bal: 4410 },
    CAD: { prefix: "CA$", decimals: 2, min: 0.5, max: 12, step: 0.5, def: 2.5, tiers: { small: 1.5, medium: 3, large: 11 }, bal: 6250 },
    AUD: { prefix: "A$", decimals: 2, min: 0.5, max: 12, step: 0.5, def: 3, tiers: { small: 1.5, medium: 3.5, large: 12 }, bal: 6890 },
    UGX: { prefix: "UGX ", decimals: 0, min: 500, max: 20000, step: 500, def: 1500, tiers: { small: 500, medium: 1000, large: 5000 }, bal: 4850000 },
    KES: { prefix: "KES ", decimals: 0, min: 20, max: 1000, step: 20, def: 100, tiers: { small: 30, medium: 80, large: 350 }, bal: 185000 },
    TZS: { prefix: "TZS ", decimals: 0, min: 500, max: 15000, step: 500, def: 1500, tiers: { small: 500, medium: 1500, large: 6000 }, bal: 3900000 },
    RWF: { prefix: "RWF ", decimals: 0, min: 200, max: 8000, step: 200, def: 500, tiers: { small: 300, medium: 600, large: 2500 }, bal: 1950000 },
    NGN: { prefix: "₦", decimals: 0, min: 200, max: 10000, step: 200, def: 1000, tiers: { small: 300, medium: 1000, large: 4000 }, bal: 2450000 },
    ZAR: { prefix: "R", decimals: 0, min: 5, max: 150, step: 5, def: 25, tiers: { small: 10, medium: 25, large: 95 }, bal: 42500 },
    GHS: { prefix: "₵", decimals: 0, min: 2, max: 100, step: 2, def: 15, tiers: { small: 5, medium: 15, large: 60 }, bal: 28400 },
    INR: { prefix: "₹", decimals: 0, min: 10, max: 500, step: 10, def: 50, tiers: { small: 20, medium: 50, large: 200 }, bal: 164000 },
    AED: { prefix: "AED ", decimals: 0, min: 2, max: 40, step: 2, def: 10, tiers: { small: 5, medium: 10, large: 35 }, bal: 17600 },
  };
  const usersOut = document.getElementById("calc-users-out");
  const priceOut = document.getElementById("calc-price-out");
  const priceScale = document.getElementById("calc-price-scale");
  const monthlyOut = document.getElementById("calc-monthly");
  const annualOut = document.getElementById("calc-annual");
  const sessionsOut = document.getElementById("calc-sessions");

  const fmtUnit = (n, cfg) => cfg.prefix + (cfg.decimals ? n.toFixed(cfg.decimals) : Math.round(n).toLocaleString("en-US"));
  const fmtTotal = (n, cfg) => cfg.prefix + Math.round(n).toLocaleString("en-US");

  const syncCurrency = () => {
    const cfg = CURRENCIES[countrySelect.value] || CURRENCIES.USD;
    priceInput.min = String(cfg.min);
    priceInput.max = String(cfg.max);
    priceInput.step = String(cfg.step);
    priceInput.value = String(cfg.def);
    if (priceScale) {
      const q1 = cfg.min + (cfg.max - cfg.min) * 0.25;
      const q2 = cfg.min + (cfg.max - cfg.min) * 0.5;
      priceScale.innerHTML = [cfg.min, q1, q2, cfg.max].map((v) => `<span>${fmtUnit(v, cfg)}</span>`).join("");
    }
    document.querySelectorAll("[data-sample-tier]").forEach((el) => {
      const tier = el.getAttribute("data-sample-tier");
      if (tier && cfg.tiers[tier] != null) el.textContent = fmtUnit(cfg.tiers[tier], cfg);
    });
    document.querySelectorAll("[data-sample-balance]").forEach((el) => {
      el.textContent = cfg.decimals ? `${cfg.prefix}${cfg.bal.toLocaleString("en-US")}.00` : fmtTotal(cfg.bal, cfg);
    });
    refreshPhoneCta();
    updateCalc();
  };

  const updateCalc = () => {
    const cfg = CURRENCIES[countrySelect.value] || CURRENCIES.USD;
    const users = Number(usersInput.value);
    const price = Number(priceInput.value);
    const monthly = users * price * 30;
    usersOut.textContent = `${users.toLocaleString("en-US")} users / day`;
    priceOut.textContent = fmtUnit(price, cfg);
    monthlyOut.textContent = fmtTotal(monthly, cfg);
    annualOut.textContent = fmtTotal(monthly * 12, cfg);
    sessionsOut.textContent = (users * 30).toLocaleString("en-US");
  };

  countrySelect.addEventListener("change", syncCurrency);
  usersInput.addEventListener("input", updateCalc);
  priceInput.addEventListener("input", updateCalc);
  syncCurrency();
}

// ---------- Mobile Navigation Drawer ----------
const menuToggle = document.getElementById("menu-toggle");
const mobileNav = document.getElementById("mobile-nav");
if (menuToggle && mobileNav) {
  mobileNav.hidden = false;
  const closeMenu = () => {
    mobileNav.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
  };
  menuToggle.addEventListener("click", () => {
    const open = !mobileNav.classList.contains("is-open");
    mobileNav.classList.toggle("is-open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
  });
  mobileNav.querySelectorAll("a, button").forEach((el) => el.addEventListener("click", closeMenu));
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && mobileNav.classList.contains("is-open")) closeMenu(); });
}

// ---------- Request a Demo Native Dialog ----------
const demoDialog = document.getElementById("demo-dialog");
const demoForm = document.getElementById("demo-form");
if (demoDialog && demoForm) {
  document.querySelectorAll("[data-open-demo]").forEach((btn) => {
    btn.addEventListener("click", () => demoDialog.showModal());
  });
  const closeDemo = () => demoDialog.close();
  document.getElementById("demo-close")?.addEventListener("click", closeDemo);
  document.getElementById("demo-cancel")?.addEventListener("click", closeDemo);
  demoDialog.addEventListener("click", (e) => {
    if (e.target === demoDialog) closeDemo();
  });
  demoForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = (document.getElementById("demo-name")?.value || "").trim();
    const venue = document.getElementById("demo-venue")?.value || "Commercial Hotspot";
    const sites = document.getElementById("demo-sites")?.value || "1 site";
    const text = `Hi AirPairy team, I'm ${name}. I'd like a live demo for ${venue} (${sites}).`;
    window.open(`https://wa.me/15755157230?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    closeDemo();
  });
}
