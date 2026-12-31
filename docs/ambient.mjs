// The light around the picture, in the clip's own colours, in step with it.
// A page can't see into YouTube's player. So the owner's browser reads the colours from the clip itself once, and keeps them
// as a small text file beside it, like the subtitles. Whoever opens the clip gets that text, a few KB, and the page follows
// it by the player's clock. No clip is loaded for it, and a clip without such a file has its still, as before.
import { WORDS } from "./clips.mjs";

export const COLS = 5;
export const ROWS = 3;
const CELLS = COLS * ROWS;
const SIZE = CELLS * 3;
const MOST = 120; // moments in a file. It then stays under WORDS, the length that a file's description repeats
const STEP = 0.5; // seconds between them, more for a clip over a minute

/* ---- the file: "glow2", the seconds between two moments, and a letter for each red, green and blue of each cell ----
   In "glow1", from before, a cell at an edge was all of it, and not only what is right at the edge. It still works. */
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const FILE = /^[\w-]+\.glow\.txt$/;
export const glowName = (id) => `${id}.glow.txt`;
export const isOld = (text) => /^glow1 /.test(text ?? "");
export const isGlow = (file) => FILE.test(file.name);
// A type of its own keeps these files out of the list that everybody loads first: with many clips they are most of it.
export const GLOW_TYPE = "application/x-clip-drop-glow";
const query = (cfg, what, fields) => `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({ q: `'${cfg.folderId}' in parents and trashed=false and ${what}`, fields: `files(${fields})`, pageSize: "1000", key: cfg.apiKey })}`;
export const glowUrl = (cfg, id) => query(cfg, `name='${glowName(id)}'`, "id,name,size,description"); // one clip's, with what is in it
export const glowsUrl = (cfg) => query(cfg, `mimeType='${GLOW_TYPE}'`, "id,name,size,description"); // those there are. Only the owner's PC asks, now and then

export const momentsOf = (seconds) => {
  if (!(seconds > 0) || !Number.isFinite(seconds)) return { step: STEP, count: 0 };
  const step = Math.max(STEP, Math.ceil((seconds / (MOST - 1)) * 100) / 100);
  return { step, count: Math.min(MOST, Math.floor(seconds / step) + 1) };
};
// all: a number from 0 to 255 for each red, green and blue.
export const writeGlow = ({ step, all }) => `glow2 ${step} ${Array.from(all, (one) => ABC[Math.round((one / 255) * 63)]).join("")}`;
// null for anything that isn't exactly such a text: the still is there then.
export function readGlow(text) {
  if (typeof text !== "string" || text.length > WORDS) return null;
  const [, step, letters] = /^glow[12] (\d{1,4}(?:\.\d{1,2})?) ([\w-]+)$/.exec(text.trim()) ?? [];
  if (!(Number(step) >= 0.1) || letters.length % SIZE) return null;
  return { step: Number(step), count: letters.length / SIZE, all: Uint8Array.from(letters, (one) => Math.round((ABC.indexOf(one) / 63) * 255)) };
}

// The colours at a moment, between the two that were kept around it.
export function coloursAt({ all, step, count }, time, out = new Float32Array(SIZE)) {
  const at = Math.max(0, Math.min(count - 1, time / step || 0));
  const a = Math.floor(at);
  const b = Math.min(count - 1, a + 1);
  for (let i = 0; i < SIZE; i++) out[i] = all[a * SIZE + i] + (all[b * SIZE + i] - all[a * SIZE + i]) * (at - a);
  return out;
}
export function averageOf({ all, count }) {
  const out = new Float32Array(SIZE);
  for (let i = 0; i < all.length; i++) out[i % SIZE] += all[i] / count;
  return out;
}

/* ---- the light ---- */
// White words stay readable over it, so it is held down: least beside the picture, more above it, where two buttons are, and
// most under it, where the words are. These are relative luminances, the measure that contrast is reckoned with.
const BESIDE = 0.3;
const ABOVE = 0.19;
const UNDER = 0.115;
// The same with the lights down (see sink): there are no buttons then, and the words are dimmer, so what is under them is darker.
// wide: how far it reaches before the black, in heights of the picture, and less where the page is over sooner.
const LOW = { beside: 0.34, above: 0.34, under: 0.045, wide: 0.48, more: 0.35 };
const LIGHT = Float32Array.from({ length: 256 }, (_, i) => (i < 11 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const lightOf = (r, g, b) => 0.2126 * LIGHT[Math.min(255, Math.max(0, r)) | 0] + 0.7152 * LIGHT[Math.min(255, Math.max(0, g)) | 0] + 0.0722 * LIGHT[Math.min(255, Math.max(0, b)) | 0];
const ease = (part) => {
  const x = Math.max(0, Math.min(1, part));
  return x * x * (3 - 2 * x);
};

// Right at the picture the light is the picture's own edge, as bright as it is, so there is no line where one ends and the other
// starts. That is behind the player and around it, never over it: YouTube's rules. It is over within RIM of the picture's
// height, and gone where words and buttons are.
const RIM = 0.2;

// The pixels between two places.
const away = (a, b) => far(Math.max(a.x - b.x - b.w, 0, b.x - a.x - a.w), Math.max(a.y - b.y - b.h, 0, b.y - a.y - a.h));
const far = (x, y) => Math.sqrt(x * x + y * y); // Math.hypot is many times slower
const FAINT = 0.001; // a cell's share of a point that nobody can see: it is left out
const ROUND = 24; // how much the corners of the picture are cut off at most

// How much every point of a small canvas takes from every cell. Worked out once for a size, so an update is only sums.
// box: where the picture is, { x, y, w, h }, on a page of W by H. words: the same for what has to stay readable.
export function planLight(W, H, box, words = [], dot = 8) {
  const w = Math.max(8, Math.min(200, Math.round(W / dot)));
  const h = Math.max(8, Math.min(200, Math.round(H / dot)));
  const share = new Float32Array(w * h * CELLS); // one after the other, and only those that count
  const cell = new Uint8Array(w * h * CELLS); // which cell each of them is, times three
  const from = new Uint32Array(w * h + 1); // where a point's own begin
  const all = new Uint32Array(w * h).map((_, p) => p);
  const seen = []; // the points that the picture doesn't cover
  const much = new Float32Array(w * h);
  const most = new Float32Array(w * h);
  const rim = new Float32Array(w * h);
  const low = { much: new Float32Array(w * h), most: new Float32Array(w * h), rim: new Float32Array(w * h) };
  const near = Math.max(W / w, H / h); // the browser mixes a point with its neighbours
  const clear = words.map((one) => ({ ...one, gap: Math.max(1, away(one, box) - near), stays: one.y > box.y + box.h / 2 })); // the buttons don't stay
  const under = near * 2 + ROUND;
  const [aside, below] = [box.x, H - box.y - box.h].map((room) => Math.max(box.h / 2, Math.min(box.h, room * 1.2)));
  const mix = new Float32Array(CELLS);
  const across = new Float32Array(COLS);
  for (let j = 0, p = 0, s = 0; j < h; j++) for (let i = 0; i < w; i++, p++) {
    const x = ((i + 0.5) / w) * W;
    const y = ((j + 0.5) / h) * H;
    const nx = Math.max(box.x, Math.min(box.x + box.w, x)); // the closest place on the picture
    const ny = Math.max(box.y, Math.min(box.y + box.h, y));
    if (x < box.x + under || x > box.x + box.w - under || y < box.y + under || y > box.y + box.h - under) seen.push(p);
    const out = far(x - nx, y - ny) / box.h;
    const reach = (0.07 + 0.12 * out) * box.w; // colours mix more, further away
    const wide = 1 / (2 * reach * reach);
    for (let c = 0; c < COLS; c++) across[c] = Math.exp(-((box.x + ((c + 0.5) / COLS) * box.w - nx) ** 2) * wide);
    let sum = 0;
    for (let row = 0, c = 0; row < ROWS; row++) {
      const down = Math.exp(-((box.y + ((row + 0.5) / ROWS) * box.h - ny) ** 2) * wide);
      for (let col = 0; col < COLS; col++, c++) sum += mix[c] = down * across[col] + 1e-9;
    }
    let left = 0;
    from[p] = s;
    for (let c = 0; c < CELLS; c++) if (mix[c] > sum * FAINT) {
      left += share[s] = mix[c];
      cell[s++] = c * 3;
    }
    for (let i = from[p]; i < s; i++) share[i] /= left;
    from[p + 1] = s;
    much[p] = Math.exp(-((out / 0.62) ** 1.7));
    const [down, up] = [ease((y - box.y - box.h * 0.55) / (box.h * 0.4)), ease((box.y + box.h * 0.5 - y) / (box.h * 0.5))];
    most[p] = BESIDE + (UNDER - BESIDE) * down + (ABOVE - BESIDE) * up;
    rim[p] = Math.exp(-((out / RIM) ** 1.2));
    low.rim[p] = rim[p];
    low.much[p] = Math.exp(-((far((x - nx) / aside, (y - ny) / (y > ny ? below : box.h * 1.35)) / LOW.wide) ** 1.7));
    low.most[p] = LOW.beside + (LOW.under - LOW.beside) * ease((y - box.y - box.h * 0.2) / (box.h * 0.8)) + (LOW.above - LOW.beside) * up;
    // It goes from full at the picture to nothing at a word. Beside the picture it takes longer, so no box shows around the words.
    for (const one of clear) {
      const part = Math.max(0, Math.min(1, (away(one, { x, y, w: 0, h: 0 }) - near) / (one.gap + 0.7 * Math.abs(x - nx)))) ** 1.4;
      rim[p] *= part;
      if (one.stays) low.rim[p] *= part;
    }
  }
  return { w, h, share: share.slice(0, from[w * h]), cell: cell.slice(0, from[w * h]), from, much, most, rim, low, all, seen: Uint32Array.from(seen) };
}

// Where the light ends: the dark colour that the page itself would take from these colours (see measure in app.mjs).
function groundOf(colours) {
  const mean = [0, 0, 0];
  for (let i = 0; i < SIZE; i++) mean[i % 3] += colours[i] / CELLS;
  const top = Math.max(1, ...mean);
  return mean.map((one) => Math.max(8, 44 * (one / top) ** 1.6) * Math.min(1, 0.35 + top / 60));
}

// Fills rgba, four numbers for each point. whole: also where the picture lies over it, about half of them.
// dusk: how far the lights are down, from 0 to 1. Then the page around goes to black, and the light at the picture is stronger.
export function paintLight({ share, cell, from, much, most, rim, low, all, seen }, colours, rgba, whole = true, dusk = 0) {
  const [R, G, B] = groundOf(colours).map((one) => one * (1 - dusk));
  const rich = 1.4 + 0.3 * dusk;
  const more = 1 + LOW.more * dusk;
  const points = whole ? all : seen;
  for (let n = 0; n < points.length; n++) {
    const p = points[n];
    const o = p * 4;
    let r = 0, g = 0, b = 0;
    for (let s = from[p]; s < from[p + 1]; s++) {
      const c = cell[s];
      const part = share[s];
      r += part * colours[c];
      g += part * colours[c + 1];
      b += part * colours[c + 2];
    }
    const [r0, g0, b0] = [r, g, b];
    const near = much[p] + (low.much[p] - much[p]) * dusk;
    const cap = most[p] + (low.most[p] - most[p]) * dusk;
    const edge = rim[p] + (low.rim[p] - rim[p]) * dusk;
    // A mix of colours is greyer than what it was mixed from, so it gets a little more colour.
    const grey = 0.3 * r + 0.59 * g + 0.11 * b;
    const full = (one, ground) => ground + (Math.max(0, Math.min(255, (grey + (one - grey) * rich) * more)) - ground) * near;
    r = full(r, R);
    g = full(g, G);
    b = full(b, B);
    // Too light for white words: darker, softly, and with some of the colour back that pale colours lose by it.
    const light = lightOf(r, g, b);
    const half = cap / 2;
    if (light > half) {
      const over = light / half - 1;
      const dim = ((half * (1 + over / (1 + over))) / light) ** (1 / 2.3);
      const back = 1 + 0.9 * (1 - dim);
      const mid = (0.3 * r + 0.59 * g + 0.11 * b) * dim;
      r = mid + (r * dim - mid) * back;
      g = mid + (g * dim - mid) * back;
      b = mid + (b * dim - mid) * back;
      const excess = lightOf(r, g, b) / cap; // the purest colours came back too far
      if (excess > 1) {
        const less = excess ** (-1 / 2.1);
        r *= less;
        g *= less;
        b *= less;
      }
    }
    rgba[o] = r + (r0 - r) * edge;
    rgba[o + 1] = g + (g0 - g) * edge;
    rgba[o + 2] = b + (b0 - b) * edge;
    rgba[o + 3] = 255;
  }
}

/* ---- on the page ---- */
const DOWN = 2; // seconds until the lights are down
const UP = 0.45; // and until they are back. The words take as long (style.css)
// place: what holds the light, behind the player. time(): the second that the player is at. still: the wish for less movement.
// words(): the places on the player of what has to stay readable.
export function makeLight({ place, player, stage, foot, time, still, words = () => [] }) {
  const canvas = place.appendChild(document.createElement("canvas"));
  canvas.className = "lit";
  const pen = canvas.getContext("2d", { alpha: false }); // nothing shows through it, so what is under it needn't be drawn
  let track = null;
  let now = null; // the colours on the page. They come a little after the clip's, so a cut or a flash is a swell
  let goal;
  let plan;
  let image;
  let size = "";
  let clock;
  let last = 0;
  let sinks = false; // the lights go down, or are down
  let low = 0; // how far they are, from 0 to 1

  const pace = (ms) => {
    clearInterval(clock);
    clock = setInterval(follow, ms);
  };
  const put = (whole = true) => {
    if (!plan || !now) return;
    paintLight(plan, now, image.data, whole, ease(low));
    pen.putImageData(image, 0, 0);
  };
  // Gives whether it drew. The picture's place, without the moves that are on it: it may be on its way from the list, or under a finger.
  function fit() {
    if (!track || player.classList.contains("full")) {
      size = "";
      return void (place.style.height = "");
    }
    const H = Math.max(player.clientHeight, foot.offsetTop + foot.offsetHeight + (parseFloat(globalThis.getComputedStyle?.(player).paddingBottom) || 0)); // a page that scrolls is longer than the screen
    const box = { x: stage.offsetLeft, y: stage.offsetTop, w: stage.offsetWidth, h: stage.offsetHeight };
    const clear = words();
    const next = [player.clientWidth, H, ...[box, ...clear].flatMap(Object.values)].join();
    if (next === size || !box.h || !player.clientWidth) return;
    size = next;
    place.style.height = `${H}px`;
    plan = planLight(player.clientWidth, H, box, clear);
    canvas.width = plan.w;
    canvas.height = plan.h;
    image = pen.createImageData(plan.w, plan.h);
    put();
    return true;
  }
  // Ten times a second is plenty for something this soft. Nothing is drawn while the colours stay the same.
  // While the lights go down or come back it is more often, so that they glide.
  function follow() {
    const at = performance.now();
    const passed = Math.min(1, (at - last) / 1000);
    last = at;
    const moves = low !== Number(sinks);
    if (moves) {
      low = sinks ? Math.min(1, low + passed / DOWN) : Math.max(0, low - passed / UP);
      if (low === Number(sinks)) pace(100);
    }
    if (document.hidden || player.classList.contains("full")) return;
    goal = still.matches ? averageOf(track) : coloursAt(track, time(), goal);
    const part = still.matches ? 1 : 1 - Math.exp(-passed / 0.3);
    let most = 0;
    for (let i = 0; i < SIZE; i++) {
      const step = (goal[i] - now[i]) * part;
      now[i] += step;
      most = Math.max(most, Math.abs(step));
    }
    if (moves || most > 0.15) put(false);
  }
  return {
    fit,
    // text: what the clip's glow file says, or nothing.
    show(text) {
      track = readGlow(text);
      canvas.classList.toggle("on", Boolean(track));
      clearInterval(clock);
      if (!track) return fit();
      now ??= still.matches ? averageOf(track) : coloursAt(track, time());
      last = performance.now();
      if (!fit()) put();
      pace(low === Number(sinks) ? 100 : 50);
    },
    // The lights go down, or come back.
    sink(on) {
      sinks = on;
      if (track) pace(on ? 50 : 33);
    },
    // The picture is about to leave its place, so what it covered has to be right too.
    whole: () => put(),
    // The player closes.
    stop() {
      clearInterval(clock);
      now = track = null;
      sinks = false;
      low = 0;
    },
  };
}

/* ---- the owner's part: a clip's colours, from its file on this device ---- */
// Gives the text for its glow file. It gets a worker of its own, which ends after it, so nothing of the clip stays in memory.
export function readColours(file, wait, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./glow-worker.js?2", import.meta.url), { type: "module" });
    const late = setTimeout(() => done(reject, new Error("reading the colours took too long")), wait);
    const done = (act, what) => {
      clearTimeout(late);
      worker.terminate();
      act(what);
    };
    signal?.addEventListener("abort", () => done(reject, new Error("stopped")), { once: true });
    worker.onerror = () => done(reject, new Error("the colour reader did not start"));
    worker.onmessage = ({ data }) => (data.all ? done(resolve, writeGlow(data)) : done(reject, new Error(data.failed)));
    worker.postMessage({ file });
  });
}
