// The light on the page with the clips. Every clip throws its own colours on what is around it, as it does in the player, and
// the one that is pointed at, or on a phone the one in the middle, has the room to itself: the lights go down for the others.
// All of it is painted once into a few thousand points, which the browser makes large. Nothing is blurred by the browser, and
// nothing at all is worked on while nobody does anything.

/* ---- a clip's colours: five by three cells of its still, as text, kept on this device ---- */
export const COLS = 5;
export const ROWS = 3;
const BYTES = COLS * ROWS * 3;
export const cellsText = (bytes) => btoa(String.fromCharCode(...bytes));
// null for anything that isn't exactly that.
export function readCells(text) {
  try {
    const all = Uint8Array.from(atob(text), (one) => one.charCodeAt(0));
    return all.length === BYTES ? all : null;
  } catch {
    return null;
  }
}
// source: a picture or canvas this page may read.
export function cellsOf(source) {
  const each = 6; // points a side that a cell is the average of
  const canvas = Object.assign(document.createElement("canvas"), { width: COLS * each, height: ROWS * each });
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.imageSmoothingQuality = "high";
  pen.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
  const sums = new Float32Array(BYTES);
  for (let y = 0, i = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++, i += 4) {
    const cell = (Math.floor(y / each) * COLS + Math.floor(x / each)) * 3;
    for (let k = 0; k < 3; k++) sums[cell + k] += data[i + k];
  }
  return Uint8Array.from(sums, (sum) => Math.round(sum / each / each));
}

/* ---- sums ---- */
// Three times the average of the points within reach, across and down, is as good as a real blur. all: w by h points of
// red, green, blue and how much light there is, 0 to 1, by which the three are multiplied.
export function soften(all, w, h, reach) {
  let from = all;
  let to = new Float32Array(all.length);
  const wide = 2 * reach + 1;
  const pass = (long, lines, step, next) => {
    for (let line = 0; line < lines; line++) for (let k = 0; k < 4; k++) {
      const start = line * next + k;
      let sum = 0;
      for (let i = -reach; i < long; i++) {
        if (i + reach < long) sum += from[start + (i + reach) * step];
        if (i - reach - 1 >= 0) sum -= from[start + (i - reach - 1) * step];
        if (i >= 0) to[start + i * step] = sum / wide;
      }
    }
    [from, to] = [to, from];
  };
  for (let time = 0; time < 3; time++) {
    pass(w, h, 4, w * 4);
    pass(h, w, w * 4, 4);
  }
  return from; // six passes: the one it began in
}
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i < 11 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
export const lightOf = (r, g, b) => 0.2126 * LINEAR[r | 0] + 0.7152 * LINEAR[g | 0] + 0.0722 * LINEAR[b | 0];
// White and grey words stay readable on light that is no brighter than this, a relative luminance as contrast is reckoned with.
export const CALM = 0.1;
// From what soften gives to the points of a picture. rich: how far colours are drawn apart from grey. most: the brightest, by row.
export function toned(all, w, h, { rich, power, most }) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let p = 0, i = 0; p < w * h; p++, i += 4) {
    const much = all[i + 3];
    if (much < 0.004) continue;
    const grey = (all[i] + all[i + 1] + all[i + 2]) / 3 / much;
    const rgb = [0, 1, 2].map((k) => Math.max(0, Math.min(255, (grey + (all[i + k] / much - grey) * rich) * power)));
    const top = most(Math.floor(p / w));
    const light = lightOf(...rgb);
    const down = light > top ? (top / light) ** (1 / 2.2) : 1;
    for (let k = 0; k < 3; k++) out[i + k] = rgb[k] * down;
    out[i + 3] = Math.min(1, much) * 255;
  }
  return out;
}

/* ---- the room ---- */
const SPARE = [96, 64]; // points of one clip's own light,
const INSIDE = [20, 14, 56, 36]; // and where the clip stands in it
// canvas: the light of all of them, behind the page. view: where the list is. head: what stands above it. cells(id) gives a
// clip's colours as soon as they are known, or null. still: whether less movement is wanted.
export function makeRoom({ canvas, view, head, cells, still }) {
  const MOUSE = matchMedia("(hover: hover) and (pointer: fine)");
  const wall = () => view.querySelector(":scope > .wall");
  const pen = canvas.getContext("2d");
  const small = Object.assign(document.createElement("canvas"), { width: COLS, height: ROWS }); // one clip's cells
  // A clip's cells on a canvas of points, over x, y, wide, high.
  function put(to, all, ...where) {
    const face = small.getContext("2d").createImageData(COLS, ROWS);
    for (let c = 0; c < COLS * ROWS; c++) face.data.set([all[c * 3], all[c * 3 + 1], all[c * 3 + 2], 255], c * 4);
    small.getContext("2d").putImageData(face, 0, 0);
    to.drawImage(small, ...where);
  }
  function finish(from, to, w, h, reach, how) {
    const { data } = from.getImageData(0, 0, w, h);
    const all = new Float32Array(data.length);
    for (let i = 0; i < data.length; i += 4) {
      const much = data[i + 3] / 255;
      for (let k = 0; k < 3; k++) all[i + k] = data[i + k] * much;
      all[i + 3] = much;
    }
    to.putImageData(new ImageData(toned(soften(all, w, h, reach), w, h, how), w, h), 0, 0);
  }

  let due = 0;
  let painted = ""; // what it was painted from: the same again is not painted again
  function paint() {
    due = 0;
    const list = wall();
    canvas.hidden = !list;
    if (!list) return void (painted = "");
    const room = canvas.parentElement.getBoundingClientRect();
    const dot = Math.max(room.width < 800 ? 14 : 22, room.height / 4000);
    const w = Math.max(8, Math.round(room.width / dot));
    const h = Math.max(8, Math.round(room.height / dot));
    const boxes = [...list.querySelectorAll("[data-id]")].flatMap((card) => {
      const all = cells(card.dataset.id);
      const box = all && card.querySelector(".still").getBoundingClientRect();
      return box ? [[all, (box.x - room.x - 30) / dot, (box.y - room.y - 24) / dot, (box.width + 60) / dot, (box.height + 48) / dot]] : [];
    });
    const now = [w, h, ...boxes.map(([all, ...at]) => `${all.join("")} ${at.map(Math.round)}`)].join();
    if (now === painted) return;
    painted = now;
    const board = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true });
    for (const [all, ...at] of boxes) put(board, all, ...at);
    canvas.width = w;
    canvas.height = h;
    finish(board, pen, w, h, dot < 20 ? 2 : 3, { rich: 2.1, power: 0.85, most: () => CALM });
    canvas.classList.add("on");
  }
  const soon = () => (due ||= setTimeout(paint, 60));
  new ResizeObserver(soon).observe(view); // another width, a longer title, the letters have come

  /* one clip has the room */
  let lit = []; // one card, or the two that lie side by side on a phone
  let beams = [];
  function beam(card, n) {
    const all = cells(card.dataset.id);
    const one = (beams[n] ??= Object.assign(document.createElement("canvas"), { className: "beam", width: SPARE[0], height: SPARE[1] }));
    one.setAttribute("aria-hidden", "true");
    if (one.parentElement !== wall()) wall().prepend(one);
    if (!all) return void one.classList.remove("on");
    const place = wall().getBoundingClientRect();
    const box = card.querySelector(".still").getBoundingClientRect();
    const [x, y, w, h] = INSIDE;
    const [wide, high] = [(box.width * SPARE[0]) / w, (box.height * SPARE[1]) / h];
    Object.assign(one.style, { left: `${box.x - place.x - (wide * x) / SPARE[0]}px`, top: `${box.y - place.y - (high * y) / SPARE[1]}px`, width: `${wide}px`, height: `${high}px` });
    const board = Object.assign(document.createElement("canvas"), { width: SPARE[0], height: SPARE[1] }).getContext("2d", { willReadFrequently: true });
    put(board, all, x, y, w, h);
    // less of it where the clip's own title is
    finish(board, one.getContext("2d"), ...SPARE, 5, { rich: 1.8, power: 1.1, most: (row) => (row < y + h ? 0.4 : Math.max(CALM, 0.4 - (row - y - h) * 0.15)) });
    one.classList.add("on");
  }
  function give(cards) {
    if (cards.length === lit.length && cards.every((one, n) => one === lit[n])) return;
    for (const one of lit) one.classList.remove("lit");
    lit = cards;
    for (const one of lit) one.classList.add("lit");
    const list = wall();
    list?.classList.toggle("down", lit.length > 0);
    canvas.classList.toggle("down", Boolean(list) && lit.length > 0);
    if (list) lit.forEach(beam);
    beams.slice(lit.length).forEach((one) => one.classList.remove("on"));
  }

  // With a mouse: the lights go down once it rests on a clip for a moment, not for each that the wheel carries past it. From
  // then on they follow it at once.
  let wait = 0;
  const cardAt = (target) => target.closest?.(".wall [data-id]");
  view.addEventListener("pointerover", (event) => {
    if (!MOUSE.matches || event.pointerType !== "mouse") return;
    const card = cardAt(event.target);
    clearTimeout(wait);
    if (card) wait = setTimeout(() => card.isConnected && give([card]), lit.length ? 0 : 140);
    else wait = setTimeout(() => give([]), 220); // the gap on the way to the next one is no reason
  });
  view.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(wait);
    give([]);
  });
  view.addEventListener("focusin", (event) => cardAt(event.target)?.matches(":focus-visible") && give([cardAt(event.target)]));
  view.addEventListener("focusout", (event) => lit.includes(cardAt(event.target)) && give([]));

  // Without one: the clip on a line a little above the middle of the screen. At the top of the page they are all on.
  let line;
  let top = true;
  const onLine = new Set();
  const choose = () => !MOUSE.matches && !still.matches && (top ? give([]) : onLine.size && give([...onLine].slice(0, 2)));
  const atTop = new IntersectionObserver(([one]) => ((top = one.isIntersecting), choose()));
  atTop.observe(head);
  function lay() {
    onLine.clear();
    line?.disconnect();
    clearTimeout(wait);
    lit = [];
    beams.forEach((one) => one.remove());
    beams = [];
    canvas.classList.remove("down");
    const list = wall();
    if (list && !MOUSE.matches) {
      line = new IntersectionObserver((seen) => {
        for (const { target, isIntersecting } of seen) onLine[isIntersecting ? "add" : "delete"](target);
        choose(); // between two of them nothing changes
      }, { rootMargin: "-42% 0px -57.9% 0px" });
      for (const card of list.querySelectorAll("[data-id]")) line.observe(card);
    }
    if (list) soon();
    else paint();
  }
  return { lay, soon };
}
