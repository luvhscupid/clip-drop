// GSAP, ScrollTrigger and Lenis, set up once for the whole page and running on one clock.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";
import type { RefObject } from "react";

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);
export { gsap, SplitText, useGSAP };

// The timelines the 3D film follows, by name.
export const takes: Record<string, gsap.core.Timeline | undefined> = {};

const MOVING = "(prefers-reduced-motion: no-preference)";
let lenis: Lenis | null = null;
type Scene = { build: () => void; box: RefObject<HTMLElement | null>; ctx?: gsap.Context };
const scenes = new Set<Scene>();
const play = (scene: Scene) => { scene.ctx = gsap.context(scene.build, scene.box.current!); };
export const running = () => !!lenis;

// What a part of the page does while the show runs. When the show stops, everything goes back to how it was written.
export function useScene(box: RefObject<HTMLElement | null>, build: () => void) {
  useGSAP(() => {
    const scene: Scene = { build, box };
    scenes.add(scene);
    if (lenis) play(scene);
    return () => {
      scenes.delete(scene);
      scene.ctx?.revert();
    };
  });
}
const tick = (seconds: number) => lenis?.raf(seconds * 1000);

function set(on: boolean) {
  document.documentElement.classList.toggle("on", on);
  if (on && !lenis) {
    // Only the wheel is smoothed. A finger keeps the phone's own scrolling, which is better than anything written here.
    lenis = new Lenis({ autoRaf: false, lerp: 0.12 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    scenes.forEach(play);
  } else if (!on && lenis) {
    scenes.forEach(({ ctx }) => ctx?.revert());
    film?.stop();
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

// The 3D film is a second file, fetched once the page is there and quiet. #3d takes it on any machine, for looking at it by hand.
type FilmFile = typeof import("./film");
let film: ReturnType<FilmFile["start"]> | null = null;
export async function startFilm() {
  const force = location.hash === "#3d";
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (!running() || (connection?.saveData && !force)) return;
  // Asked before anything is fetched: a machine that would have to draw 3D without a graphics card gets the drawings.
  const probe = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !force });
  if (!probe) return;
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  const page = window as Window & { clipFilm?: FilmFile };
  const root = document.documentElement;
  try {
    await document.fonts.load('700 78px Archivo');
    if (!page.clipFilm) await new Promise((done, fail) => document.head.append(Object.assign(document.createElement("script"), { src: "film.js?/*film*/", onload: done, onerror: fail })));
    film = page.clipFilm!.start({ gsap, takes, force, onStop: () => root.classList.remove("film") });
    await film.prepared;
    root.classList.add("film");
  } catch (error) {
    console.info("clip-drop: drawings instead of 3D.", error);
    film?.stop(); // no 3D here: the drawings were there all along
  }
}

export function goTo(target: HTMLElement | number) {
  if (lenis) lenis.scrollTo(target, { duration: 1.1, lock: false });
  else if (typeof target === "number") scrollTo(0, target);
  else target.scrollIntoView();
}
