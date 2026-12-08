import { gsap } from "gsap";

/**
 * App-wide motion in the style of the portfolio: GSAP, long expo.out eases,
 * staggered reveals, masked titles that rise into place, counters that count
 * up and a curtain on launch. It watches the DOM instead of living in every
 * screen: anything matching REVEAL fades up the first time it scrolls into
 * view, so new screens and lists animate without extra code.
 *
 * Level comes from Ajustes → Apariencia (`data-motion`: full | soft | off) and
 * the system's "reduce motion" setting always wins.
 */
export type MotionLevel = "full" | "soft" | "off";

export function motionLevel(): MotionLevel {
  const d = document.documentElement.dataset.motion;
  if (d === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches) return "off";
  return d === "soft" ? "soft" : "full";
}

const REVEAL = [
  ".card",
  ".seal",
  ".arow",
  ".kcell",
  ".game-card",
  ".quick-btn",
  ".story-sent",
  ".section-title",
  ".stat",
  ".empty",
  ".theme-opt",
].join(",");
/** Places where things change too fast for a reveal (study, games) or open in a sheet. */
const SKIP = ".study, .sheet, .rain, .pairs, .no-reveal";

let io: IntersectionObserver | null = null;
/** While the launch curtain is up, everything waits for it to lift. */
let holdUntil = 0;
export function holdMotion(ms: number) {
  holdUntil = performance.now() + ms;
}
const wait = () => Math.max(0, (holdUntil - performance.now()) / 1000);
let pending: Element[] = [];
let flushQueued = false;

function flush() {
  flushQueued = false;
  if (wait() > 0) {
    flushQueued = true;
    setTimeout(flush, wait() * 1000);
    return;
  }
  const batch = pending.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  pending = [];
  if (!batch.length) return;
  const soft = motionLevel() === "soft";
  gsap.to(batch, {
    opacity: 1,
    y: 0,
    scale: 1,
    duration: soft ? 0.45 : 0.9,
    ease: "expo.out",
    // Long lists (the kana table) still finish in well under a second.
    stagger: Math.min(soft ? 0.02 : 0.05, 0.6 / batch.length),
    // The CSS press transition is off meanwhile: it would smear every frame.
    clearProps: "opacity,transform,transition",
  });
}

function onIntersect(entries: IntersectionObserverEntry[]) {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    io?.unobserve(e.target);
    pending.push(e.target);
  }
  if (pending.length && !flushQueued) {
    flushQueued = true;
    requestAnimationFrame(flush);
  }
}

function prepare(el: HTMLElement) {
  if (el.dataset.rv || el.closest(SKIP)) return;
  el.dataset.rv = "1";
  const soft = motionLevel() === "soft";
  gsap.set(el, { transition: "none", opacity: 0, y: soft ? 8 : 26, scale: el.matches(".kcell, .seal, .quick-btn") && !soft ? 0.92 : 1 });
  io?.observe(el);
}

function countUp(el: HTMLElement) {
  if (el.dataset.counted) return;
  el.dataset.counted = "1";
  // Write the text node's value, never textContent: React keeps a reference to
  // that node and would stop updating the number if it were replaced.
  const node = el.firstChild;
  const end = Number(el.textContent);
  if (!node || node.nodeType !== Node.TEXT_NODE || el.childNodes.length !== 1 || !Number.isInteger(end) || end <= 0) return;
  const o = { v: 0 };
  gsap.to(o, {
    v: end,
    duration: motionLevel() === "soft" ? 0.6 : 1.4,
    ease: "power3.out",
    delay: wait(),
    onUpdate: () => {
      node.nodeValue = String(Math.round(o.v));
    },
  });
}

function title(el: HTMLElement) {
  if (el.dataset.rv) return;
  el.dataset.rv = "1";
  const soft = motionLevel() === "soft";
  gsap.from(el, { yPercent: soft ? 20 : 110, rotate: soft ? 0 : 3, opacity: 0, duration: soft ? 0.5 : 1.1, ease: "expo.out", delay: wait(), clearProps: "all" });
}

function splitChars(el: HTMLElement) {
  if (el.dataset.rv) return;
  el.dataset.rv = "1";
  const chars = el.querySelectorAll(".char");
  if (motionLevel() === "soft") gsap.from(chars, { opacity: 0, duration: 0.5, stagger: 0.02 });
  else gsap.from(chars, { yPercent: 120, rotate: 8, duration: 1.3, ease: "expo.out", stagger: 0.045, delay: 0.05 + wait() });
}

function ring(el: SVGCircleElement) {
  if (el.dataset.rv) return;
  el.dataset.rv = "1";
  const full = Number(el.getAttribute("stroke-dasharray"));
  if (!full) return;
  gsap.from(el, { attr: { "stroke-dashoffset": full }, duration: motionLevel() === "soft" ? 0.6 : 1.8, ease: "expo.out", delay: 0.15 + wait() });
}

function screen(el: HTMLElement) {
  const soft = motionLevel() === "soft";
  const dir = el.dataset.dir;
  gsap.from(el, {
    opacity: 0,
    x: soft ? 0 : dir === "push" ? 42 : dir === "pop" ? -30 : 0,
    y: soft || dir !== "tab" ? 0 : 12,
    duration: soft ? 0.3 : 0.6,
    ease: "expo.out",
    clearProps: "opacity,transform",
  });
}

function visit(node: Node) {
  if (!(node instanceof HTMLElement || node instanceof SVGElement)) return;
  const el = node as HTMLElement;
  const each = (sel: string, fn: (e: HTMLElement) => void) => {
    if (el.matches(sel)) fn(el);
    el.querySelectorAll<HTMLElement>(sel).forEach(fn);
  };
  each(".screen", screen);
  each(".topbar h1", title);
  each(".split", splitChars);
  each("[data-count]", countUp);
  each(".ring-svg .val", (e) => ring(e as unknown as SVGCircleElement));
  each(REVEAL, prepare);
}

/** Starts watching `root`. Returns a function that stops it. */
export function startMotion(root: HTMLElement): () => void {
  if (motionLevel() === "off") return () => {};
  io = new IntersectionObserver(onIntersect, { rootMargin: "0px 0px -6% 0px" });
  const mo = new MutationObserver((records) => {
    if (motionLevel() === "off") return;
    for (const r of records) r.addedNodes.forEach(visit);
  });
  mo.observe(root, { childList: true, subtree: true });
  visit(root);
  const magnets = magnetic(root);
  return () => {
    mo.disconnect();
    io?.disconnect();
    io = null;
    magnets();
    // Whatever was still waiting to appear shows up now (e.g. motion just turned off).
    root.querySelectorAll<HTMLElement>("[data-rv]").forEach((el) => {
      gsap.killTweensOf(el);
      gsap.set(el, { clearProps: "opacity,transform,transition" });
    });
  };
}

/** Desktop only: primary buttons lean towards the mouse, with an elastic snap back. */
function magnetic(root: HTMLElement): () => void {
  if (!matchMedia("(pointer: fine)").matches) return () => {};
  const move = (e: PointerEvent) => {
    const el = (e.target as Element).closest?.(".btn.primary") as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.transition = "none";
    gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.18, y: (e.clientY - r.top - r.height / 2) * 0.3, duration: 0.5, ease: "power3.out" });
  };
  const leave = (e: PointerEvent) => {
    const el = e.target as HTMLElement;
    if (el.matches?.(".btn.primary"))
      gsap.to(el, { x: 0, y: 0, duration: 0.8, ease: "elastic.out(1, 0.4)", onComplete: () => void (el.style.transition = "") });
  };
  root.addEventListener("pointermove", move);
  root.addEventListener("pointerout", leave);
  return () => {
    root.removeEventListener("pointermove", move);
    root.removeEventListener("pointerout", leave);
  };
}

/**
 * Launch curtain, like the portfolio's preloader: 言葉 rises letter by letter,
 * then the panel lifts. Once per app launch; a tap skips it.
 */
export function playIntro(el: HTMLElement, onDone: () => void): () => void {
  const tl = gsap.timeline({ defaults: { ease: "expo.out" }, onComplete: onDone });
  tl.from(el.querySelectorAll(".char"), { yPercent: 120, rotate: 8, duration: 1.1, stagger: 0.09 })
    .from(el.querySelector(".intro-sub"), { opacity: 0, y: 12, duration: 0.8 }, "-=0.7")
    .to(el.querySelector(".intro-inner"), { yPercent: -30, opacity: 0, duration: 0.7, ease: "power2.in" }, "+=0.15")
    .to(el, { yPercent: -100, duration: 0.9, ease: "expo.inOut" }, "-=0.45");
  const skip = () => tl.progress(1);
  el.addEventListener("pointerdown", skip);
  return () => {
    el.removeEventListener("pointerdown", skip);
    tl.kill();
  };
}
