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
    const groups = [".section-head", ".step", ".fcard", ".mock-figure", ".spoint", ".compare", ".faq-list details", ".cta-card"];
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
