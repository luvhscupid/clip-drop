// The strip of meters: a scrolling waveform, the spectrum, the stereo picture and the loudness, all read from the sound itself.
// The sound is studied once, in the browser. A drawing then only looks up the moment that plays, so the beat itself plays the
// plain way, outside any audio graph. rate has to be 48000: the loudness filters below are given for that rate.
export const RATE = 48000;
const TENTH = RATE / 10;
const PEAK = 480; // samples in a peak: 10 ms
const COL = 240; // samples in a column of the waveform: 5 ms

// left and right: Float32Array. rest(): lets the page breathe. What it gives holds the sound in half the room, as whole
// numbers that each count for unit: that is far finer than anything drawn here.
const PIECE = 24000; // samples between two looks at the clock
const WORK = 8; // milliseconds before the page gets its turn, or a phone drops pictures
export async function study(left, right, rest = async () => {}) {
  const long = left.length;
  let since = performance.now();
  const breathe = async () => {
    if (performance.now() - since < WORK) return;
    await rest();
    since = performance.now();
  };
  // Loudness as ITU-R BS.1770 has it: two filters (K-weighting), then the power of both sides together, a tenth of a second at a time.
  const tenths = new Float64Array(Math.floor(long / TENTH));
  const peaks = [left, right].map(() => new Float32Array(Math.ceil(long / PEAK)));
  for (const [side, sound] of [left, right].entries()) {
    let [x1, x2, y1, y2, z1, z2] = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < long; i++) {
      const x = sound[i];
      const y = 1.53512485958697 * x - 2.69169618940638 * x1 + 1.19839281085285 * x2 + 1.69065929318241 * y1 - 0.73248077421585 * y2;
      const z = y - 2 * y1 + y2 + 1.99004745483398 * z1 - 0.99007225036621 * z2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
      const t = (i / TENTH) | 0;
      if (t < tenths.length) tenths[t] += z * z;
      const p = (i / PEAK) | 0;
      const tall = x < 0 ? -x : x;
      if (tall > peaks[side][p]) peaks[side][p] = tall;
      if (i % PIECE === PIECE - 1) await breathe();
    }
  }
  for (let i = 0; i < tenths.length; i++) tenths[i] /= TENTH;
  // The waveform: how far each 5 ms reaches up and down, and how much of it is low, middle and high.
  const count = Math.ceil(long / COL);
  const wave = { up: new Float32Array(count), down: new Float32Array(count), low: new Float32Array(count), high: new Float32Array(count) };
  const a = 1 - Math.exp((-2 * Math.PI * 180) / RATE);
  const b = 1 - Math.exp((-2 * Math.PI * 3500) / RATE);
  let [l1, l2, h1] = [0, 0, 0];
  for (let c = 0; c < count; c++) {
    let [up, down, low, high, all] = [0, 0, 0, 0, 1e-9];
    for (let i = c * COL; i < Math.min(long, (c + 1) * COL); i++) {
      const x = (left[i] + right[i]) / 2;
      if (x > up) up = x;
      if (x < down) down = x;
      l1 += a * (x - l1); l2 += a * (l1 - l2); h1 += b * (x - h1);
      low += l2 * l2; high += (x - h1) * (x - h1); all += x * x;
    }
    wave.up[c] = up; wave.down[c] = down; wave.low[c] = Math.min(1, low / all); wave.high[c] = Math.min(1, high / all);
    if (c % 100 === 99) await breathe();
  }
  let top = 0;
  for (const side of peaks) for (const one of side) if (one > top) top = one;
  const unit = top / 32767 || 1;
  const times = 1 / unit;
  const kept = [];
  for (const sound of [left, right]) {
    const half = new Int16Array(long);
    for (let from = 0; from < long; from += PIECE) {
      for (let i = from, to = Math.min(long, from + PIECE); i < to; i++) half[i] = sound[i] * times;
      await breathe();
    }
    kept.push(half);
  }
  return { left: kept[0], right: kept[1], unit, long, tenths, peaks, wave, whole: wholeOf(tenths) };
}
const lufs = (power) => (power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity);
const between = (tenths, from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += tenths[i]; return sum / (to - from); };
// The whole beat ("integrated"): pieces of 0.4 s, without the silent ones and those far under the rest.
function wholeOf(tenths) {
  const pieces = [];
  for (let i = 0; i + 4 <= tenths.length; i++) pieces.push(between(tenths, i, i + 4));
  const mean = (list) => list.reduce((sum, one) => sum + one, 0) / (list.length || 1);
  const heard = pieces.filter((one) => lufs(one) > -70);
  const gate = lufs(mean(heard)) - 10;
  return lufs(mean(heard.filter((one) => lufs(one) > gate)));
}
// The last three seconds ("short-term"). null at the start, when there aren't three yet.
export function loudAt({ tenths }, time) {
  const to = Math.min(tenths.length, Math.floor(time * 10 + 1e-6));
  return to >= 30 ? lufs(between(tenths, to - 30, to)) : null;
}
const db = (tall) => 20 * Math.log10(Math.max(tall, 1e-6));
// Up at once, down 24 dB a second.
const FALL = 10 ** (-0.24 / 20); // in the 10 ms between two peaks
export function peakAt({ peaks }, side, time) {
  const now = Math.min(peaks[side].length - 1, Math.floor((time * RATE) / PEAK));
  let best = 0;
  let much = 1;
  for (let back = 0; back < 200 && now - back >= 0; back++, much *= FALL) if (peaks[side][now - back] * much > best) best = peaks[side][now - back] * much;
  return db(best);
}
// 1: both sides the same. 0: nothing to do with each other. Under 0: they cancel out on one speaker.
export function togetherAt({ left, right, long }, time, count = 4800) {
  const to = Math.min(long, Math.round(time * RATE));
  let [lr, ll, rr] = [0, 0, 0];
  for (let i = Math.max(0, to - count); i < to; i++) { lr += left[i] * right[i]; ll += left[i] * left[i]; rr += right[i] * right[i]; }
  return ll && rr ? lr / Math.sqrt(ll * rr) : 1;
}

const SIZE = 4096;
const HALF = SIZE / 2;
// Sound has no imaginary half, so two samples go in as one number, and the transform is half as long.
const [re, im] = [new Float32Array(HALF), new Float32Array(HALF)];
const BELL = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
const TURN = [Float64Array.from({ length: HALF }, (_, i) => Math.cos((-2 * Math.PI * i) / SIZE)), Float64Array.from({ length: HALF }, (_, i) => Math.sin((-2 * Math.PI * i) / SIZE))];
function fft() {
  for (let i = 1, j = 0; i < HALF; i++) {
    let bit = HALF >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const [x, y] = [re[i], im[i]]; re[i] = re[j]; im[i] = im[j]; re[j] = x; im[j] = y; }
  }
  for (let size = 2; size <= HALF; size <<= 1) {
    const jump = SIZE / size;
    for (let k = 0; k < size / 2; k++) {
      const c = TURN[0][k * jump];
      const s = TURN[1][k * jump];
      for (let i = k; i < HALF; i += size) {
        const j = i + size / 2;
        const x = re[j] * c - im[j] * s;
        const y = re[j] * s + im[j] * c;
        re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
      }
    }
  }
}
// How strong bin k is, squared: the two halves of the pair are taken apart again.
function powerOf(k) {
  const [a, b, c, d] = [re[k], im[k], re[(HALF - k) % HALF], im[(HALF - k) % HALF]];
  const [er, ei, or, oi] = [(a + c) / 2, (b - d) / 2, (b + d) / 2, (c - a) / 2];
  const x = er + or * TURN[0][k] - oi * TURN[1][k];
  const y = ei + or * TURN[1][k] + oi * TURN[0][k];
  return x * x + y * y;
}
export const FROM = 30; // Hz
export const TO = 18000;
export const POINTS = 120;
export const pitchOf = (i) => FROM * (TO / FROM) ** (i / (POINTS - 1));
const FULL = (4 / SIZE) ** 2;
const loud = (power) => 10 * Math.log10(Math.max(power * FULL, 1e-12));
// Which bins each point is made of: the two it lies between, and all that are nearer to it than to its neighbours.
const BINS = Array.from({ length: POINTS }, (_, i) => {
  const middle = (pitchOf(i) * SIZE) / RATE;
  const under = Math.floor(middle);
  const part = middle - under;
  return { under, soft: part * part * (3 - 2 * part), low: Math.ceil((pitchOf(i - 0.5) * SIZE) / RATE), high: Math.floor((pitchOf(i + 0.5) * SIZE) / RATE) };
});
// dB for each of the points, from low to high. A full-scale tone reads 0.
export function spectrumAt({ left, right, unit, long }, time, out = new Float32Array(POINTS)) {
  const from = Math.round(time * RATE) - SIZE;
  const at = (i) => { const k = from + i; return k >= 0 && k < long ? ((left[k] + right[k]) / 2) * unit * BELL[i] : 0; };
  for (let i = 0; i < HALF; i++) { re[i] = at(2 * i); im[i] = at(2 * i + 1); }
  fft();
  for (let i = 0; i < POINTS; i++) {
    const { under, soft, low, high } = BINS[i];
    let top = 0;
    for (let k = low; k <= high; k++) top = Math.max(top, powerOf(k));
    out[i] = Math.max(loud(powerOf(under)) * (1 - soft) + loud(powerOf(under + 1)) * soft, loud(top)); // the lows have several points between two of the bins
  }
  return out;
}

/* ---- drawing ---- */
const rgbOf = (hex) => hex.match(/\w\w/g).map((one) => parseInt(one, 16));
// The colour of the cover at full strength, and that much on the way to white.
const mix = (hex, much) => { const rgb = rgbOf(hex); const top = Math.max(...rgb, 1); return rgb.map((one) => Math.round((one / top) * 255 * (1 - much) + 255 * much)); };
const ink = (rgb, much = 1) => `rgba(${rgb.join(",")},${much})`;
export const coloursOf = (ground) => ({ low: mix(ground, 0.14), mid: mix(ground, 0.6), high: [255, 255, 255], hot: [255, 98, 66] });
const SECONDS = 3; // of the waveform
const now = new Float32Array(POINTS);
const LIFT = Array.from({ length: POINTS }, (_, i) => 4.5 * Math.log2(pitchOf(i) / 1000));

// Where each meter goes: in a row, or two by two when there is room. Loudness has its numbers in the page, right of its bars.
export function placesOf(wide, tall, gap) {
  if (tall > wide * 0.5) {
    const [w, h] = [(wide - gap) / 2, (tall - gap) / 2];
    return { wave: [0, 0, w, h], spectrum: [w + gap, 0, w, h], stereo: [0, h + gap, w, h], loud: [w + gap, h + gap, w, h] };
  }
  const square = Math.min(tall, wide * 0.22);
  const loud = Math.max(tall * 1.25, wide * 0.15);
  const rest = wide - square - loud - gap * 3;
  const first = rest * 0.55;
  return { wave: [0, 0, first, tall], spectrum: [first + gap, 0, rest - first, tall], stereo: [rest + gap * 2, 0, square, tall], loud: [wide - loud, 0, loud, tall] };
}
export const barsWide = (tall, dot) => Math.max(5 * dot, Math.min(11 * dot, tall * 0.07)) * 2 + 3 * dot;
const pill = (pen, x, y, w, h, r) => { pen.beginPath(); pen.roundRect(x, y, w, Math.max(h, 0.01), Math.min(r, w / 2, Math.max(h, 0) / 2)); pen.fill(); };
const hair = (pen, x, y, w, h) => { pen.fillStyle = "rgba(255,255,255,.09)"; pen.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
const word = (pen, text, x, y, dot, align = "left") => { pen.font = `600 ${9.5 * dot}px -apple-system, "Segoe UI", Roboto, sans-serif`; pen.textAlign = align; pen.textBaseline = "alphabetic"; pen.fillStyle = "rgba(255,255,255,.5)"; pen.fillText(text, x, y); };

// The waveform: now is at its right end. Three shapes lie in each other: all of it, what isn't low, and the highs.
// They only slide, so they are drawn once, some columns at a time, on a tape beside the page, one shape under the other. A
// drawing then copies the part that shows. That is a tenth of the work of drawing them anew 60 times a second.
const SHAPES = 3;
const CHUNK = 16; // columns. An even number, so that pieces meet on a whole pixel
function drawWave(pen, [x, y, w, h], wave, time, colours, memory, dot) {
  hair(pen, x, y + h / 2, w, dot / 2);
  const step = Math.round(3 * dot) / 2; // pixels a column
  const per = (SECONDS * RATE) / COL / (w / step);
  const end = (time * RATE) / COL / per - 1; // the column at the right edge
  const [left, wide, top, tall] = [Math.round(x), Math.round(w), Math.floor(y), Math.ceil(h) + 1];
  const name = [w, h, y - top, dot, colours.low, colours.mid].join();
  let tape = memory.tape;
  if (tape?.name !== name || tape.wave !== wave) {
    const [plate, sight] = [tape?.plate, tape?.sight].map((one) => one ?? document.createElement("canvas"));
    plate.width = wide * 3;
    sight.width = wide;
    plate.height = sight.height = tall * SHAPES;
    const show = sight.getContext("2d");
    const fade = show.createLinearGradient(0, 0, wide, 0);
    for (const [at, much] of [[0, 0], [0.22, 0.75], [1, 1]]) fade.addColorStop(at, `rgba(0,0,0,${much})`);
    tape = memory.tape = { name, wave, plate, sight, pen: plate.getContext("2d"), show, fade, from: 0, to: 0 };
  }
  const first = Math.floor((end - w / step) / CHUNK) * CHUNK - CHUNK;
  const last = Math.ceil(end) + 1;
  const room = Math.floor((wide * 3) / step);
  if (first < tape.from || first > tape.to || tape.to === tape.from) { // a jump: from the start
    tape.pen.clearRect(0, 0, tape.plate.width, tape.plate.height);
    tape.from = tape.to = first;
  } else if (last + CHUNK - tape.from > room) { // the end of the tape: what still shows goes to its start
    const gone = (first - tape.from) * step;
    tape.pen.globalCompositeOperation = "copy";
    tape.pen.drawImage(tape.plate, -gone, 0);
    tape.pen.globalCompositeOperation = "source-over";
    tape.from = first;
  }
  for (; tape.to < last; tape.to += CHUNK) paintTape(tape, wave, per, step, tall, y - top + h / 2, h / 2 - dot, colours, dot);
  // Its start fades out, where the past goes: each shape by itself, and then they are laid on each other.
  tape.show.globalCompositeOperation = "copy";
  tape.show.drawImage(tape.plate, wide - Math.round((end - tape.from) * step), 0);
  tape.show.globalCompositeOperation = "destination-in";
  tape.show.fillStyle = tape.fade;
  tape.show.fillRect(0, 0, wide, tall * SHAPES);
  for (let shape = 0; shape < SHAPES; shape++) {
    pen.globalAlpha = shape === 2 ? 0.95 : 1;
    pen.drawImage(tape.sight, 0, shape * tall, wide, tall, left, top, wide, tall);
  }
  pen.globalAlpha = 1;
}
function paintTape({ pen, from, to }, { up, down, low, high }, per, step, tall, middle, half, colours, dot) {
  const many = Math.max(1, Math.round(per));
  const some = [];
  for (let c = 0; c <= CHUNK; c++) {
    const start = Math.floor((to + c) * per);
    let [u, d, l, t] = [0, 0, 0, 0];
    for (let k = Math.max(0, start); k < Math.min(up.length, start + many); k++) { u = Math.max(u, up[k]); d = Math.min(d, down[k]); l += low[k]; t += high[k]; }
    some.push([(to + c - from) * step, u, d, Math.sqrt(Math.max(0, 1 - l / many)) * 0.86, Math.sqrt(Math.min(1, t / many)) * 0.8]);
  }
  for (const [shape, colour] of [colours.low, colours.mid, colours.high].entries()) {
    const much = (one) => (shape ? one[2 + shape] : 1);
    const line = shape * tall + middle;
    pen.fillStyle = ink(colour);
    pen.beginPath();
    pen.moveTo(some[0][0], line);
    for (const one of some) pen.lineTo(one[0], line - Math.max(dot * 0.4, one[1] * much(one) * half));
    pen.lineTo(some[CHUNK][0], line);
    for (let i = CHUNK; i >= 0; i--) pen.lineTo(some[i][0], line - Math.min(-dot * 0.4, some[i][2] * much(some[i]) * half));
    pen.closePath();
    pen.fill();
  }
}

// The spectrum: 4.5 dB an octave steeper than it is, as mixes are looked at, or the highs would lie on the floor.
// It rises fast and falls softly, and a thin line stays for a moment where it was highest.
function drawSpectrum(pen, [x, y, w, h], one, time, colours, memory, past, dot) {
  const large = h > 120 * dot;
  const floor = large ? h - 15 * dot : h;
  for (const [pitch, name] of [[100, "100"], [1000, "1k"], [10000, "10k"]]) {
    const at = x + (Math.log(pitch / FROM) / Math.log(TO / FROM)) * w;
    hair(pen, at, y, dot / 2, floor);
    if (large) word(pen, name, at, y + h - 2 * dot, dot, "center");
  }
  spectrumAt(one, time, now);
  const curve = (memory.spectrum ??= new Float32Array(POINTS).fill(-120));
  const most = (memory.most ??= new Float32Array(POINTS).fill(-120));
  const since = (memory.since ??= new Float32Array(POINTS));
  const heights = [];
  for (let i = 0; i < POINTS; i++) {
    const level = (now[Math.max(0, i - 1)] + now[i] * 2 + now[Math.min(POINTS - 1, i + 1)]) / 4;
    curve[i] = past === null ? level : level > curve[i] ? curve[i] + (level - curve[i]) * Math.min(1, past * 38) : Math.max(level, curve[i] - past * 46);
    if (past === null || curve[i] >= most[i]) { most[i] = curve[i]; since[i] = 0; } else if ((since[i] += past) > 0.7) most[i] = Math.max(curve[i], most[i] - past * 20);
    heights.push([curve[i] + LIFT[i], most[i] + LIFT[i]]);
  }
  const place = (level, i) => [x + (i / (POINTS - 1)) * w, y + floor - Math.max(0, Math.min(1, (level + 66) / 62)) * (floor - dot)];
  const trace = (which) => {
    const at = heights.map((pair, i) => place(pair[which], i));
    pen.beginPath();
    pen.moveTo(...at[0]);
    for (let i = 1; i < POINTS - 1; i++) pen.quadraticCurveTo(...at[i], (at[i][0] + at[i + 1][0]) / 2, (at[i][1] + at[i + 1][1]) / 2);
    pen.lineTo(...at[POINTS - 1]);
  };
  pen.lineJoin = pen.lineCap = "round";
  trace(1);
  pen.strokeStyle = "rgba(255,255,255,.34)";
  pen.lineWidth = dot;
  pen.stroke();
  trace(0);
  pen.strokeStyle = ink(mix3(colours.mid, 0.55));
  pen.lineWidth = 1.6 * dot;
  pen.stroke();
  pen.lineTo(x + w, y + floor);
  pen.lineTo(x, y + floor);
  pen.closePath();
  const deep = pen.createLinearGradient(0, y, 0, y + floor);
  deep.addColorStop(0, ink(colours.mid, 0.85));
  deep.addColorStop(0.45, ink(colours.low, 0.6));
  deep.addColorStop(1, ink(colours.low, 0.06));
  pen.fillStyle = deep;
  pen.fill();
}
const mix3 = (rgb, much) => rgb.map((one) => Math.round(one * (1 - much) + 255 * much));

// The stereo picture: straight up is the middle, leaning is one side, wide is wide. Older sound is darker.
function drawStereo(pen, [x, y, w, h], one, time, colours, memory, past, dot) {
  const large = h > 120 * dot;
  const side = Math.min(w, h - 11 * dot);
  const [cx, cy, reach] = [x + w / 2, y + side / 2, side / 2 - dot];
  pen.lineWidth = dot;
  pen.lineJoin = "round";
  pen.strokeStyle = "rgba(255,255,255,.2)";
  pen.fillStyle = "rgba(255,255,255,.035)";
  pen.beginPath();
  pen.moveTo(cx, cy - reach); pen.lineTo(cx + reach, cy); pen.lineTo(cx, cy + reach); pen.lineTo(cx - reach, cy); pen.closePath();
  pen.fill();
  pen.stroke();
  pen.strokeStyle = "rgba(255,255,255,.09)";
  pen.beginPath();
  pen.moveTo(cx - reach, cy); pen.lineTo(cx + reach, cy); pen.moveTo(cx, cy - reach); pen.lineTo(cx, cy + reach);
  pen.stroke();
  if (large) { word(pen, "L", cx - reach * 0.62, cy - reach * 0.56, dot, "center"); word(pen, "R", cx + reach * 0.62, cy - reach * 0.56, dot, "center"); }
  const to = Math.min(one.long, Math.round(time * RATE));
  pen.globalCompositeOperation = "lighter";
  pen.lineWidth = (large ? 1.1 : 0.8) * dot;
  pen.lineJoin = "bevel"; // at this width nobody sees a corner, and round ones take most of the time
  const half = (reach * one.unit) / 2;
  for (const [from, until, colour, much] of [[2880, 1920, colours.low, 0.2], [1920, 960, colours.low, 0.36], [960, 0, colours.mid, 0.5]]) {
    pen.strokeStyle = ink(colour, much);
    pen.beginPath();
    let [px, py] = [NaN, NaN];
    for (let i = Math.max(0, to - from); i < to - until; i += 2) {
      const x2 = cx + (one.right[i] - one.left[i]) * half;
      const y2 = cy - (one.left[i] + one.right[i]) * half;
      if (Math.abs(x2 - px) + Math.abs(y2 - py) < 0.5 * dot) continue; // too near to see
      if (px === px) pen.lineTo(x2, y2); else pen.moveTo(x2, y2);
      px = x2; py = y2;
    }
    pen.stroke();
  }
  pen.globalCompositeOperation = "source-over";
  // How much the sides have in common: right when they are the same, left when they cancel out.
  const line = y + h - 2.5 * dot;
  pen.fillStyle = "rgba(255,255,255,.16)";
  pill(pen, cx - reach, line - dot, reach * 2, 2 * dot, dot);
  const same = togetherAt(one, time);
  memory.same = past === null ? same : memory.same + (same - memory.same) * Math.min(1, past * 14);
  pen.fillStyle = ink(memory.same < 0 ? colours.hot : colours.high);
  pill(pen, cx + memory.same * (reach - 3.5 * dot) - 3.5 * dot, line - 2.5 * dot, 7 * dot, 5 * dot, 2.5 * dot);
}

// The peaks of left and right: from -48 to 0 dB, hot above -1. A thin line stays for a moment where each was highest.
function drawPeaks(pen, [x, y, , h], one, time, colours, memory, past, dot) {
  const bar = (barsWide(h, dot) - 3 * dot) / 2;
  const most = (memory.peaks ??= [-120, -120]);
  const since = (memory.held ??= [0, 0]);
  const share = (level) => Math.max(0, Math.min(1, (level + 48) / 48));
  for (const side of [0, 1]) {
    const level = peakAt(one, side, time);
    if (past === null || level >= most[side]) { most[side] = level; since[side] = 0; } else if ((since[side] += past) > 1) most[side] = Math.max(level, most[side] - past * 18);
    const left = x + side * (bar + 3 * dot);
    pen.fillStyle = "rgba(255,255,255,.1)";
    pill(pen, left, y, bar, h, 3 * dot);
    const full = pen.createLinearGradient(0, y + h, 0, y);
    full.addColorStop(0, ink(colours.low, 0.75));
    full.addColorStop(0.7, ink(colours.mid));
    full.addColorStop(47 / 48, ink(colours.high));
    full.addColorStop(47 / 48 + 0.001, ink(colours.hot));
    full.addColorStop(1, ink(colours.hot));
    pen.fillStyle = full;
    pill(pen, left, y + h * (1 - share(level)), bar, h * share(level), 3 * dot);
    pen.fillStyle = ink(most[side] > -1 ? colours.hot : colours.high, 0.9);
    pill(pen, left, Math.min(y + h - 2 * dot, y + h * (1 - share(most[side]))), bar, 1.6 * dot, dot);
  }
}

// memory: what falls softly, from one drawing to the next. fresh: a jump, so nothing falls.
export function drawMeters(pen, wide, tall, one, time, colours, memory, fresh = false, dot = 1) {
  pen.clearRect(0, 0, wide, tall);
  const gap = 14 * dot;
  const places = placesOf(wide, tall, gap);
  if (tall > wide * 0.5) { hair(pen, wide / 2, 0, dot / 2, tall); hair(pen, 0, tall / 2, wide, dot / 2); }
  else for (const name of ["spectrum", "stereo", "loud"]) hair(pen, places[name][0] - gap / 2, tall * 0.08, dot / 2, tall * 0.84);
  if (!one) return places;
  const past = fresh || memory.time === undefined || time < memory.time ? null : Math.min(0.1, time - memory.time); // seconds
  memory.time = time;
  drawWave(pen, places.wave, one.wave, time, colours, memory, dot);
  drawSpectrum(pen, places.spectrum, one, time, colours, memory, past, dot);
  drawStereo(pen, places.stereo, one, time, colours, memory, past, dot);
  drawPeaks(pen, places.loud, one, time, colours, memory, past, dot);
  return places;
}
