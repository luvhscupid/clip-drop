// GSAP, ScrollTrigger and Lenis, set up once for the whole page and running on one clock.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);
export { gsap, ScrollTrigger, SplitText, useGSAP };

export const MOVING = "(prefers-reduced-motion: no-preference)";
let lenis: Lenis | null = null;
const tick = (seconds: number) => lenis?.raf(seconds * 1000);

function set(on: boolean) {
  document.documentElement.classList.toggle("on", on);
  if (on && !lenis) {
    // Only the wheel is smoothed. A finger keeps the phone's own scrolling, which is better than anything written here.
    lenis = new Lenis({ autoRaf: false, lerp: 0.12 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
  } else if (!on && lenis) {
    gsap.ticker.remove(tick);
    lenis.destroy();
    lenis = null;
  }
}
// Very large text doesn't fit on a floor that is as high as the screen. Then the page stays a page.
const fits = () => [...document.querySelectorAll<HTMLElement>(".floor > .cap")].every((cap) => cap.offsetHeight < innerHeight * 0.75);
export function startShow() {
  const wish = matchMedia(MOVING);
  const again = () => {
    set(wish.matches && fits());
    ScrollTrigger.refresh();
  };
  again();
  wish.addEventListener("change", again);
  let width = innerWidth;
  addEventListener("resize", () => {
    if (width !== innerWidth) again(); // a phone's address bar only changes the height
    width = innerWidth;
  });
  document.fonts?.ready.then(again);
}
export const stopShow = () => set(false);

export function goTo(target: HTMLElement | number) {
  if (lenis) lenis.scrollTo(target, { duration: 1.1, lock: false });
  else if (typeof target === "number") scrollTo(0, target);
  else target.scrollIntoView();
}
