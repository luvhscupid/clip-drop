// The light around the picture, in the clip's own colours, in step with it.
// A page can't see into YouTube's player. So the owner's browser reads the colours from the clip itself once, and keeps them
// as a small text file beside it, like the subtitles. Whoever opens the clip gets that text, a few KB, and the page follows
// it by the player's clock. No clip is loaded for it, and a clip without such a file has its still, as before.
import { wallAt } from "./walls.mjs";

export const COLS = 5;
export const ROWS = 3;
const CELLS = COLS * ROWS;
const SIZE = CELLS * 3;
const MOST = 75; // moments in a file. Its description repeats all of it, and Drive is known to take one of that length
const FILES = 32; // files for one clip at most, with 37 seconds in each
const STEP = 0.5; // seconds between them, more for a clip over 20 minutes. At 4 seconds the light is wrong a third of the time, in the owner's own clips

/* ---- the file: "glow2", the seconds between two moments, and a letter for each red, green and blue of each cell ----
   In "glow1", from before, a cell at an edge was all of it, and not only what is right at the edge. It still works.
   A clip longer than that has more than one file, all by the same name: "glow3", the seconds, which one of how many, its letters. */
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
  const most = MOST * FILES;
  const step = Math.max(STEP, Math.ceil((seconds / (most - 1)) * 100) / 100);
  return { step, count: Math.min(most, Math.floor(seconds / step) + 1) };
};
// all: a number from 0 to 255 for each red, green and blue.
export const writeGlow = ({ step, all }) => `glow2 ${step} ${Array.from(all, (one) => ABC[Math.round((one / 255) * 63)]).join("")}`;
// null for anything that isn't exactly such a text: the still is there then.
export function readGlow(text) {
  if (typeof text !== "string" || text.length > MOST * FILES * SIZE + 20) return null;
  const [, step, letters] = /^glow[12] (\d{1,4}(?:\.\d{1,2})?) ([\w-]+)$/.exec(text.trim()) ?? [];
  if (!(Number(step) >= 0.1) || letters.length % SIZE) return null;
  return { step: Number(step), count: letters.length / SIZE, all: Uint8Array.from(letters, (one) => Math.round((ABC.indexOf(one) / 63) * 255)) };
}
// What goes into the files of a clip, from such a text of any length.
export function filesOf(text) {
  const [, step, letters] = text.split(" ");
  const many = Math.ceil(letters.length / (MOST * SIZE));
  return many < 2 ? [text] : Array.from({ length: many }, (_, i) => `glow3 ${step} ${i + 1}/${many} ${letters.slice(i * MOST * SIZE, (i + 1) * MOST * SIZE)}`);
}
// And back. files: all those by the clip's name, [{ id, text }]. Gives { text, ids }: text is null while one of them is missing,
// and ids says which file holds which part.
export function wholeOf(files) {
  const ones = files.filter((file) => readGlow(file.text));
  const one = ones.find((file) => !isOld(file.text));
  if (one) return { text: one.text, ids: [one.id] };
  const ids = [];
  const parts = [];
  let first;
  for (const file of files) {
    const [, step, at, many, letters] = /^glow3 (\S+) (\d+)\/(\d+) ([\w-]+)$/.exec(file.text?.trim() ?? "") ?? [];
    if (!letters || `${step} ${many}` !== (first ??= `${step} ${many}`) || !(at >= 1 && at <= Number(many)) || Number(many) > FILES) continue;
    ids[at - 1] = file.id;
    parts[at - 1] = letters;
  }
  const [step, many] = first?.split(" ") ?? [];
  const text = many && parts.filter((part, i) => i === many - 1 || part.length === MOST * SIZE).length === Number(many) ? `glow2 ${step} ${parts.join("")}` : null;
  if (readGlow(text)) return { text, ids };
  return ones.length ? { text: ones[0].text, ids: [ones[0].id] } : { text: null, ids };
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
const DIM = 0.085; // and there when the words are dim themselves and the light goes on behind them
// With the lights down (see sink) the dark closes in: an oval round the picture, clear in
// the middle and nearly black where it ends. Each pair: how far out, and how dark it is there.
const OVAL = [[0.4, 0], [0.72, 0.62], [1, 0.94]];
export const ovalOf = ({ y, w, h }) => ({ rx: w * 0.6 + 220, ry: h * 1.2 + 90, cy: y + h / 2 }); // its middle is the middle of the page
export function darkAt(out) {
  const i = OVAL.findIndex(([far]) => out < far);
  if (i < 1) return OVAL.at(i)[1]; // within the first, or beyond the last
  const [[from, a], [to, b]] = [OVAL[i - 1], OVAL[i]];
  return a + ((b - a) * (out - from)) / (to - from);
}
// It is light that comes out of the picture then, and not a colour behind it: where it starts it is the picture's own edge, and from
// there on it gets less, all the way, like a lamp's. Two parts make it: GLARE, close to the picture, and BLOOM, what the whole of
// it throws into the room. Both are how far they get, in heights of the picture.
const GLARE = 0.2;
const BLOOM = 0.55;
const PART = 0.45; // BLOOM's part, right at the picture
const WIDE = 1180; // a picture from Drive is never wider (style.css)
const FALL = 1.6; // how the light falls under a wider one, down to the words: 1 is evenly, and more is faster at first
const TURN = 0.35; // and how far up beside it the light begins to turn in, in heights of the picture
const DAY = 0.62; // how strong the colours are on a white page
const EVEN = 0.5; // and how much each place there takes of the whole picture's colour, or it would be a rainbow
const PALE = 0.56; // and how light it stays at least, as a relative luminance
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
  const dark = new Float32Array(w * h);
  const beam = new Float32Array(w * h); // with the lights down: how much of the light gets there
  const held = new Float32Array(w * h); // and how light it may be there
  const near = Math.max(W / w, H / h); // the browser mixes a point with its neighbours
  const room = Math.min(...words.filter((one) => one.y > box.y).map((one) => one.y - box.y - box.h), box.h); // between the picture and the words under it
  // A large picture leaves hardly any room there. Then it doesn't end at the words: it goes on behind them, as far as beside the
  // picture, and only so light that they stay readable. Over the picture and beside it, it ends by the edge of the page.
  const tight = Math.max(0, Math.min(1, (0.75 - (room * 0.6) / (GLARE * box.h)) * 2));
  const over = Math.max(box.y * 0.9, near * 2);
  const aside = Math.max(Math.min(box.x, W - box.x - box.w) * 0.45, near * 2);
  // Only YouTube's picture gets wider than one from Drive, and wider than the words under it, which then don't reach to its corners.
  const large = box.w > WIDE && room < box.h * 0.1;
  // what the picture throws at a place, across and down: 1 in front of its middle
  const thrown = (at, from, long) => (Math.tanh((at - from) / (BLOOM * box.h)) - Math.tanh((at - from - long) / (BLOOM * box.h))) / 2;
  const line = (count, all, from, long, top) => Array.from({ length: count }, (_, i) => {
    const at = ((i + 0.5) / count) * all;
    return [thrown(at, from, long) / top, thrown(Math.max(from, Math.min(from + long, at)), from, long) / top];
  });
  const [toX, toY] = [line(w, W, box.x, box.w, thrown(box.x, box.x, box.w)), line(h, H, box.y, box.h, thrown(box.y + box.h / 2, box.y, box.h))];
  const { rx, ry, cy } = ovalOf(box);
  const clear = words.map((one) => ({ ...one, gap: Math.max(1, away(one, box) - near) }));
  const under = near * 2 + ROUND;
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
    dark[p] = darkAt(far((x - W / 2) / rx, (y - cy) / ry));
    // along an edge most of it comes out in the middle, and least at a corner, which has less of the picture beside it
    const mid = Math.min(1, toX[i][1] * toY[j][1]);
    const glare = GLARE * box.h * (0.1 + 0.9 * mid ** 1.5);
    const flank = Math.min(glare, aside);
    const low = y > ny ? Math.min(glare, room * 0.6) * (1 - tight) + glare * 0.6 * tight : Math.min(glare, over);
    const bloom = Math.min(1, toX[i][0] * toY[j][0]) * PART * (1 - dark[p]); // the dark closes in on it
    const gone = Math.max(0, 1 - (near * 0.5) / (far(x - nx, y - ny) || 1)); // the first point outside is still as bright as the edge
    beam[p] = bloom + (1 - bloom) * Math.exp(-gone * far((x - nx) / flank, (y - ny) / low));
    const soon = y > ny ? Math.min(1, (gone * (y - ny)) / Math.max(1, room - near)) : 0;
    held[p] = UNDER ** soon * (4 - 3 * soon);
    if (large) { // it falls at once, fast and then slower, and round a corner that goes over into what is beside the picture
      const off = far(x - nx, y - ny);
      const high = y > ny ? 0 : Math.min(1, (box.y + box.h - y) / (box.h * TURN));
      const part = (1 - high) ** 2; // how much of the way is as it is right under it: 1 there, and less and less up beside it
      const gets = part * (1 - Math.max(0, 1 - off / room) ** FALL);
      held[p] = (2 * 0.4 ** part) ** (1 - gets) * (DIM * Math.exp(-Math.max(0, off - room) / (box.h * 0.2))) ** gets;
    } else if (tight) { // sooner then, and beside the picture from higher up, or a line would show where the words begin
      const lift = Math.min(Math.abs(x - nx), box.h * 0.3);
      const late = Math.max(0, Math.min(1, (y - box.y - box.h + lift - near * 0.5) / Math.max(1, room - near + lift)));
      held[p] += (DIM ** late * (1 + (1 - late) ** 3) - held[p]) * tight;
    }
    // It goes from full at the picture to nothing at a word. Beside the picture it takes longer, so no box shows around the words.
    for (const one of clear) rim[p] *= Math.max(0, Math.min(1, (away(one, { x, y, w: 0, h: 0 }) - near) / (one.gap + 0.7 * Math.abs(x - nx)))) ** 1.4;
  }
  return { w, h, share: share.slice(0, from[w * h]), cell: cell.slice(0, from[w * h]), from, much, most, rim, dark, beam, held, all, seen: Uint32Array.from(seen) };
}

// Where the light ends: the dark colour that the page itself would take from these colours (see measure in app.mjs).
function groundOf(colours) {
  const mean = [0, 0, 0];
  for (let i = 0; i < SIZE; i++) mean[i % 3] += colours[i] / CELLS;
  const top = Math.max(1, ...mean);
  return mean.map((one) => Math.max(8, 44 * (one / top) ** 1.6) * Math.min(1, 0.35 + top / 60));
}

// Fills rgba, four numbers for each point. whole: also where the picture lies over it, about half of them.
// dusk: how far the lights are down, from 0 to 1. Then there is only the light that comes out of the picture, on black or on what
// walls says instead of it.
export function paintLight({ w, h, share, cell, from, much, most, rim, dark, beam, held, all, seen }, colours, rgba, whole = true, dusk = 0, walls = null) {
  const wall = walls && dusk ? Array.from({ length: h }, (_, j) => wallAt(walls, (j + 0.5) / h)) : null;
  const day = wall && walls.light;
  const mean = [0, 0, 0];
  if (day) for (let i = 0; i < SIZE; i++) mean[i % 3] += colours[i] / CELLS;
  const [R, G, B] = groundOf(colours);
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
    const near = much[p];
    const cap = most[p];
    const edge = rim[p];
    // A mix of colours is greyer than what it was mixed from, so it gets a little more colour.
    const grey = 0.3 * r + 0.59 * g + 0.11 * b;
    if (dusk < 1 || day) {
      const full = (one, ground) => ground + (Math.max(0, Math.min(255, grey + (one - grey) * 1.4)) - ground) * near;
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
      r += (r0 - r) * edge;
      g += (g0 - g) * edge;
      b += (b0 - b) * edge;
    }
    rgba[o + 3] = 255;
    if (day) {
      const on = wall[(p / w) | 0];
      pale(PAPER, r0, g0, b0, mean, 1 - dark[p] / OVAL.at(-1)[1], edge ** 3, on);
      rgba[o] = r + (PAPER[0] - r) * dusk;
      rgba[o + 1] = g + (PAPER[1] - g) * dusk;
      rgba[o + 2] = b + (PAPER[2] - b) * dusk;
      continue;
    }
    if (dusk) {
      const on = wall ? wall[(p / w) | 0] : NIGHT;
      let left = beam[p];
      const on0 = 1 - left;
      left *= (1 + (lightOf(r0 * left + on[0] * on0, g0 * left + on[1] * on0, b0 * left + on[2] * on0) / held[p]) ** 2) ** (-1 / 4.4); // not lighter than the words allow
      const rich = 1 + 0.5 * (1 - left);
      r += (on[0] + (rise(grey + (r0 - grey) * rich) - on[0]) * left - r) * dusk;
      g += (on[1] + (rise(grey + (g0 - grey) * rich) - on[1]) * left - g) * dusk;
      b += (on[2] + (rise(grey + (b0 - grey) * rich) - on[2]) * left - b) * dusk;
    }
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
  }
}
const NIGHT = [0, 0, 0];
const rise = (one) => (one < 0 ? 0 : one > 255 ? 255 : one);
const PAPER = new Float32Array(3);
// On a white page the light takes away the other colours, and dark words stay readable. near: how much of it gets there.
function pale(out, r0, g0, b0, mean, near, edge, wall) {
  const r = r0 + (mean[0] - r0) * EVEN;
  const g = g0 + (mean[1] - g0) * EVEN;
  const b = b0 + (mean[2] - b0) * EVEN;
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  out[0] = Math.max(0, Math.min(255, grey + (r - grey) * 1.25));
  out[1] = Math.max(0, Math.min(255, grey + (g - grey) * 1.25));
  out[2] = Math.max(0, Math.min(255, grey + (b - grey) * 1.25));
  const top = Math.max(out[0], out[1], out[2], 1);
  const much = near * DAY * Math.min(1, top / 90);
  for (let i = 0; i < 3; i++) out[i] = wall[i] * (1 - much * (1 - out[i] / top));
  const light = lightOf(out[0], out[1], out[2]);
  const more = light < PALE ? (PALE ** 0.45 - light ** 0.45) / (1 - light ** 0.45) : 0; // as much more white as the words need
  for (let i = 0; i < 3; i++) out[i] += (wall[i] - out[i]) * more;
  out[0] += (r0 - out[0]) * edge;
  out[1] += (g0 - out[1]) * edge;
  out[2] += (b0 - out[2]) * edge;
}

/* ---- on the page ---- */
const DOWN = 1.8; // seconds until the lights are down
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
  let walls = null; // what the page sinks to (walls.mjs)

  const pace = (ms) => {
    clearInterval(clock);
    clock = setInterval(follow, ms);
  };
  const put = (whole = true) => {
    if (!plan || !now) return;
    paintLight(plan, now, image.data, whole, ease(low), walls);
    pen.putImageData(image, 0, 0);
  };
  // Gives whether it drew. The picture's place, without the moves that are on it: it may be on its way from the list, or under a finger.
  function fit() {
    const { rx, ry, cy } = ovalOf({ y: stage.offsetTop, w: stage.offsetWidth, h: stage.offsetHeight });
    place.style.setProperty?.("--oval", `${rx}px ${ry}px at 50% ${cy}px`); // for a clip without such colours (style.css)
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
    // The lights go down, or come back. to: what the page sinks to, black without it.
    sink(on, to = walls) {
      sinks = on;
      if (to !== walls) {
        walls = to;
        if (low) put();
      }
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
// Gives the text for its glow files. It gets a worker of its own, which ends after it, so nothing of the clip stays in memory.
// wait: how long the next picture may take. All of them take as long as they need: a long clip has many, and the PC can be busy.
// left: what an earlier try got as far as. keep(text) is told that, now and then and when this one ends too soon.
export function readColours(file, wait, signal, left = "", keep = () => {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./glow-worker.js?3", import.meta.url), { type: "module" });
    const before = readGlow(left);
    let step;
    let all;
    let at = 0;
    let late;
    const soFar = () => at && keep(writeGlow({ step, all: all.subarray(0, at * SIZE) }));
    const done = (act, what) => {
      clearTimeout(late);
      worker.onmessage = worker.onerror = null;
      at = 0; // it can still be told to stop, with nothing left to keep
      worker.terminate();
      act(what);
    };
    const stop = (why, more) => {
      soFar();
      done(reject, Object.assign(new Error(why), more));
    };
    const patient = () => {
      clearTimeout(late);
      late = setTimeout(() => stop("reading the colours took too long", { late: true }), wait);
    };
    signal?.addEventListener("abort", () => stop("stopped"), { once: true });
    worker.onerror = () => done(reject, new Error("the colour reader did not start"));
    worker.onmessage = ({ data }) => {
      if (data.failed) return done(reject, new Error(data.failed));
      if (data.done) return done(resolve, writeGlow({ step, all }));
      patient();
      if (data.cells) {
        all.set(data.cells, at++ * SIZE);
        if (at % MOST === 0) soFar();
        return;
      }
      step = data.step;
      all = new Uint8Array(data.count * SIZE);
      at = data.from;
      if (at) all.set(before.all.subarray(0, at * SIZE));
    };
    patient();
    worker.postMessage({ file, before: before && { step: before.step, count: before.count } });
  });
}
