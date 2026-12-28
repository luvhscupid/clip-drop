// From one beat to the next without a jump: colours, covers, words and waves fade into each other. Every fade goes on from
// what is on screen at that moment, so quick skips in a row don't flash. Only opacity and transform move, which a phone's
// graphics chip does by itself. With reduced motion, or out of sight, everything is just there.
import { still } from "./glass.mjs";

export const FADE = 650; // milliseconds. The same as --fade in tunes.css
const EASE = "cubic-bezier(.4,0,.2,1)";
const quiet = () => still.matches || document.hidden;
const fade = (one, frames, duration = FADE) => (quiet() ? undefined : one.animate(frames, { duration, easing: EASE }));
const seen = (one) => { const now = parseFloat(getComputedStyle(one).opacity); return Number.isNaN(now) ? 1 : now; };
// Out it goes, from how much of it shows now. Then it's removed.
function goes(one, from, duration = FADE) {
  const run = from > 0.01 && fade(one, [{ opacity: from }, { opacity: 0 }], duration);
  const gone = () => one.remove();
  if (run) run.finished.then(gone, gone);
  else gone();
}
// Takes something out of the way: it stays where it is on screen, for the eyes only.
function ghost(one) {
  one.classList.add("gone");
  one.setAttribute("aria-hidden", "true");
  for (const name of ["id", "role", "tabindex", "aria-label"]) one.removeAttribute(name);
  return one;
}

const parse = (colour) => (colour[0] === "#" ? colour.match(/\w\w/g).map((two) => parseInt(two, 16)) : colour.match(/[\d.]+/g).map(Number));
const mix = (from, to, part) => from.map((one, i) => one + (to[i] - one) * part);
// The page behind an open beat. There are two layers, and the upper one fades in over the lower one. When the next colour
// comes before that is done, the lower one first takes the colour the two make together, and nothing on screen changes.
export function makeWash(place) {
  place.innerHTML = "<i></i><i></i>";
  const [under, over] = place.children;
  const paint = (layer, colours) => ["--ground", "--ink"].forEach((name, i) => layer.style.setProperty(name, `rgb(${colours[i].map((one) => one.toFixed(1)).join(" ")})`));
  let [below, above, run] = [null, null, null];
  return function set(ground, ink, atOnce = false) {
    const next = [parse(ground), parse(ink)];
    if (above && !atOnce && String(next) === String(above)) return;
    if (!above || atOnce || quiet()) {
      run?.cancel();
      run = null;
      above = below = next;
      paint(under, next);
      return paint(over, next);
    }
    const part = seen(over);
    below = below.map((colour, i) => mix(colour, above[i], part));
    above = next;
    paint(under, below);
    paint(over, above);
    run?.cancel();
    run = fade(over, [{ opacity: 0 }, { opacity: 1 }]);
  };
}

// A picture that fades into the next one as soon as that is here. place holds one <img>.
export function makePicture(place) {
  let wanted = place.querySelector("img").getAttribute("src");
  return function show(src, atOnce = false) {
    if (src === wanted) return;
    const first = !wanted;
    wanted = src;
    const all = [...place.querySelectorAll("img")];
    if (first || atOnce || quiet()) {
      all.slice(0, -1).forEach((one) => one.remove());
      return void (all.at(-1).src = src);
    }
    const next = all.at(-1).cloneNode();
    next.src = src;
    const put = () => {
      if (wanted !== src) return;
      const old = [...place.querySelectorAll("img")];
      old.at(-1).after(next);
      const clear = () => old.forEach((one) => one.remove());
      const run = fade(next, [{ opacity: 0 }, { opacity: 1 }]);
      if (run) run.finished.then(clear, clear);
      else clear();
    };
    if (next.decode) next.decode().then(put, put);
    else put();
  };
}

// Other words in the same place.
export function showText(one, text, atOnce = false) {
  if (one.textContent === text) return;
  if (!atOnce && !quiet() && one.offsetWidth) {
    const old = ghost(one.cloneNode(true));
    Object.assign(old.style, { left: `${one.offsetLeft}px`, top: `${one.offsetTop}px`, width: `${one.offsetWidth + 1}px` });
    one.parentNode.append(old);
    goes(old, seen(one), 240);
    fade(one, [{ opacity: 0 }, { opacity: 0, offset: 0.12 }, { opacity: 1 }], 480);
  }
  one.textContent = text;
}

// The big bar gets another beat's wave. change: puts it there.
export function crossWave(bar, change) {
  if (!quiet()) for (const one of bar.querySelectorAll(":scope>:is(.dim,.done):not(.gone)")) {
    const old = ghost(one.cloneNode(true));
    const from = seen(one);
    one.before(old);
    goes(old, from);
  }
  change();
  for (const one of bar.querySelectorAll(":scope>:is(.dim,.done,.marks):not(.gone),.mag")) fade(one, [{ opacity: 0 }, {}]);
}

// Something else in a place of the same width. Gives the new element.
export function crossInside(place, html) {
  for (const one of quiet() ? [] : place.querySelectorAll(":scope>:not(.gone)")) {
    const from = seen(one);
    one.style.height = `${one.getBoundingClientRect().height}px`;
    goes(ghost(one), from, 320);
  }
  if (quiet()) place.innerHTML = "";
  place.insertAdjacentHTML("beforeend", html);
  fade(place.lastElementChild, [{ opacity: 0 }, {}], 420);
  return place.lastElementChild;
}

// What the canvas shows now fades out over what is drawn on it next.
export function crossPlate(plate) {
  if (quiet() || !plate.width || !plate.clientWidth) return;
  const old = ghost(document.createElement("canvas"));
  [old.width, old.height] = [plate.width, plate.height];
  old.getContext("2d").drawImage(plate, 0, 0);
  Object.assign(old.style, { left: `${plate.offsetLeft}px`, top: `${plate.offsetTop}px`, width: `${plate.clientWidth}px`, height: `${plate.clientHeight}px` });
  const from = seen(plate);
  plate.after(old);
  goes(old, from);
  fade(plate, [{ opacity: 0 }, { opacity: 1 }]);
}

// Rows that get another place because one of them grows: they glide there from where they are on screen.
const slides = new WeakMap();
export function slideRows(rows, change) {
  if (quiet()) return change();
  const top = (row) => row.getBoundingClientRect().top;
  const was = rows.map(top);
  change();
  for (const row of rows) slides.get(row)?.cancel();
  const now = rows.map(top);
  rows.forEach((row, i) => {
    const by = was[i] - now[i];
    if (Math.abs(by) < 0.5 || Math.min(was[i], now[i]) > innerHeight || Math.max(was[i], now[i]) < -200) return;
    slides.set(row, row.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" }));
  });
}
