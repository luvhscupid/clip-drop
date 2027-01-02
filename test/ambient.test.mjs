import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { wallAt, wallCss, wallsOf } from "../docs/walls.mjs";
import { COLS, ROWS, darkAt, averageOf, coloursAt, GLOW_TYPE, glowName, glowUrl, isGlow, isOld, makeLight, momentsOf, paintLight, planLight, readGlow, writeGlow } from "../docs/ambient.mjs";
import { WORDS, isFile, listUrl } from "../docs/clips.mjs";

const SIZE = COLS * ROWS * 3;
const flat = (...moments) => ({ step: 0.5, count: moments.length, all: Uint8Array.from(moments.flatMap((rgb) => Array(COLS * ROWS).fill(rgb).flat())) });

import { filesOf, readColours, wholeOf } from "../docs/ambient.mjs"; // for long clips
test("a clip's colours come back out of their files, for any length of clip", () => {
  const all = Uint8Array.from({ length: SIZE * 3 }, (_, i) => (i * 7) % 256);
  const back = readGlow(writeGlow({ step: 0.5, all }));
  assert.equal(back.count, 3);
  assert.equal(back.step, 0.5);
  assert.ok(back.all.every((one, i) => Math.abs(one - all[i]) <= 3));
  for (const seconds of [0.2, 1, 29, 59.4, 60, 61, 600, 7200, 36000]) {
    const { step, count } = momentsOf(seconds);
    assert.ok(count >= 1 && (count - 1) * step <= seconds + 1e-9 && count * step >= seconds - 1e-9, `${seconds} s: ${count} of ${step}`);
    const text = writeGlow({ step, all: Uint8Array.from({ length: count * SIZE }, (_, i) => i % 251) });
    const files = filesOf(text);
    assert.ok(files.length <= 32 && files.every((one) => one.length <= Math.min(WORDS, 3406)), `${seconds} s: ${files.length} files`);
    assert.equal(wholeOf(files.map((one, i) => ({ id: i, text: one })).reverse()).text, text, `${seconds} s, in any order`);
    assert.equal(readGlow(text).count, count);
  }
  assert.deepEqual(filesOf(writeGlow({ step: 0.5, all })), [writeGlow({ step: 0.5, all })], "a short clip has the one file it always had");
  assert.deepEqual([30, 517, 1199, 3600].map((seconds) => momentsOf(seconds).step), [0.5, 0.5, 0.5, 1.51], "twice a second up to 20 minutes");
  for (const seconds of [0, NaN, Infinity, -1]) assert.equal(momentsOf(seconds).count, 0);
});

test("a glow file that is broken, too long or something else is no light", () => {
  const good = writeGlow({ step: 0.5, all: new Uint8Array(SIZE) });
  for (const bad of [undefined, null, 5, "", "glow1", "glow1 0.5 ", good.slice(0, -1), `${good}A`, good.replace("0.5", "0"), good.replace("0.5", "-1"), good.replace("0.5", "NaN"), good.replace("glow2", "glow3"), good.replace("A", "<"), good.replace("A", "é"), `glow1 0.5 ${"A".repeat(SIZE * 2700)}`, `glow3 0.5 1/2 ${"A".repeat(SIZE)}`]) assert.equal(readGlow(bad), null, String(bad).slice(0, 30));
  assert.ok(readGlow(`${good}\n`));
});

test("a long clip has no light until all its files are there, and the missing ones are known", () => {
  const text = writeGlow({ step: 0.5, all: Uint8Array.from({ length: SIZE * 200 }, (_, i) => i % 256) });
  const files = filesOf(text).map((one, i) => ({ id: `f${i}`, text: one }));
  assert.equal(files.length, 3);
  assert.deepEqual(wholeOf(files), { text, ids: ["f0", "f1", "f2"] });
  const some = wholeOf([files[2], files[0]]);
  assert.equal(some.text, null);
  assert.deepEqual([some.ids[0], some.ids[1], some.ids[2]], ["f0", undefined, "f2"]);
  assert.equal(wholeOf([files[0], { id: "f1", text: files[1].text.slice(0, -45) }, files[2]]).text, null, "one that was cut off");
  assert.equal(wholeOf([...files, { id: "twice", text: files[1].text }]).text, text, "two tabs wrote one");
  assert.equal(wholeOf([{ id: "x", text: "glow3 0.5 1/999 AAA" }, { id: "y", text: null }]).text, null);
  assert.deepEqual(wholeOf([]), { text: null, ids: [] });
  const one = writeGlow(flat([9, 90, 200]));
  const before = one.replace("glow2", "glow1");
  assert.deepEqual(wholeOf([{ id: "a", text: before }, { id: "b", text: one }]), { text: one, ids: ["b"] });
  assert.deepEqual(wholeOf([{ id: "a", text: before }]), { text: before, ids: ["a"] });
});

// A reader that gives a picture when the test says so.
function readerIn(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const made = { ended: 0, kept: [] };
  const was = globalThis.Worker;
  globalThis.Worker = class {
    constructor() {
      made.worker = this;
    }
    postMessage(data) {
      made.got = data;
    }
    terminate() {
      made.ended++;
    }
  };
  t.after(() => (globalThis.Worker = was));
  made.say = (data) => made.worker.onmessage?.({ data });
  made.cells = (n) => made.say({ cells: new Uint8Array(SIZE).fill(n) });
  return made;
}

test("a long clip may take as long as it needs to be read, as long as pictures keep coming", async (t) => {
  const made = readerIn(t);
  const reading = readColours({}, 20000, undefined, "", (text) => made.kept.push(text));
  made.say({ step: 0.5, count: 130, from: 0 });
  for (let i = 0; i < 130; i++) {
    t.mock.timers.tick(15000); // half an hour in all
    made.cells(100);
  }
  made.say({ done: true });
  const text = await reading;
  assert.equal(readGlow(text).count, 130);
  assert.equal(made.ended, 1);
  assert.deepEqual(made.kept.map((one) => readGlow(one).count), [75], "what it has is kept on the way");
  t.mock.timers.tick(60000);
  assert.equal(made.ended, 1);
});

test("a reading that gets stuck or is stopped keeps what it has, and the next one goes on from there", async (t) => {
  const made = readerIn(t);
  const keep = (text) => made.kept.push(text);
  const first = readColours({}, 20000, undefined, "", keep);
  made.say({ step: 0.5, count: 4, from: 0 });
  made.cells(40);
  made.cells(80);
  t.mock.timers.tick(20001);
  await assert.rejects(first, (error) => error.late === true);
  assert.equal(readGlow(made.kept[0]).count, 2);

  const stop = new AbortController();
  const second = readColours({}, 20000, stop.signal, made.kept[0], keep);
  assert.deepEqual(made.got.before, { step: 0.5, count: 2 });
  made.say({ step: 0.5, count: 4, from: 2 });
  made.cells(120);
  stop.abort();
  await assert.rejects(second, (error) => !error.late);
  assert.equal(readGlow(made.kept[1]).count, 3);

  const last = new AbortController();
  const third = readColours({}, 20000, last.signal, made.kept[1], keep);
  made.say({ step: 0.5, count: 4, from: 3 });
  made.cells(200);
  made.say({ done: true });
  assert.deepEqual([0, 1, 2, 3].map((i) => Math.round(readGlow(writeGlow({ step: 0.5, all: [40, 80, 120, 200].slice(i, i + 1).concat(Array(SIZE - 1).fill(0)) })).all[0])), [...readGlow(await third).all].filter((_, i) => i % SIZE === 0));
  last.abort(); // the clip is opened after that
  assert.equal(made.kept.length, 2, "and nothing is left behind");

  const fourth = readColours({}, 20000, undefined, "", keep);
  made.say({ failed: "this browser can't read the clip" });
  await assert.rejects(fourth, (error) => !error.late);
  assert.equal(made.kept.length, 2);
});

test("its file belongs to one clip", () => {
  assert.ok(isGlow({ name: glowName("a_B-1") }));
  for (const name of ["x.txt", "a.glow.txt.exe", "my notes.glow.txt", "a.glow.json"]) assert.ok(!isGlow({ name }), name);
  const cfg = { folderId: "f", apiKey: "k" };
  assert.equal(new URL(glowUrl(cfg, "a_B-1")).searchParams.get("q"), "'f' in parents and trashed=false and name='a_B-1.glow.txt'");
  assert.ok(new URL(listUrl(cfg)).searchParams.get("q").includes(`mimeType!='${GLOW_TYPE}'`), "and the first list leaves it out");
  assert.ok(isFile({ mimeType: "text/plain" }), "so the page has to leave it out of Files by its name");
  assert.match(fs.readFileSync(new URL("../docs/app.mjs", import.meta.url), "utf8"), /!isGlow\(file\)/);
});

test("the colours at any time, also before the start, after the end and at no time at all", () => {
  const track = flat([0, 0, 0], [100, 200, 50]);
  assert.deepEqual([...coloursAt(track, 0.25).slice(0, 3)], [50, 100, 25]);
  assert.equal(coloursAt(track, -5)[0], 0);
  assert.equal(coloursAt(track, 999)[0], 100);
  assert.equal(coloursAt(track, NaN)[0], 0);
  assert.equal(averageOf(track)[1], 100);
});

const lin = (one) => (one <= 10.3 ? one / 255 / 12.92 : ((one / 255 + 0.055) / 1.055) ** 2.4);
const lightness = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

test("white words stay readable over any clip, at any size", () => {
  const colours = [[255, 255, 255], [255, 255, 0], [0, 255, 0], [0, 255, 255], [255, 0, 0], [0, 0, 255], [255, 170, 190], [128, 128, 128], [0, 0, 0]];
  const mixed = flat(colours[0]);
  for (let i = 0; i < SIZE; i++) mixed.all[i] = colours[Math.floor(i / 3) % colours.length][i % 3];
  for (const [W, H, box] of [[320, 454, { x: 20, y: 58, w: 280, h: 157 }], [390, 739, { x: 0, y: 106, w: 390, h: 219 }], [1440, 813, { x: 359, y: 58, w: 722, h: 406 }], [3840, 2000, { x: 700, y: 58, w: 2440, h: 1372 }]]) {
    const wide = box.y - 58 >= 24 ? [{ x: 0, y: 0, w: W, h: 58 }] : [{ x: 14, y: 10, w: 48, h: 48 }, { x: W - 62, y: 10, w: 48, h: 48 }];
    const words = [...wide, { x: 0, y: box.y + box.h + 20, w: W, h: 9999 }];
    const plan = planLight(W, H, box, words);
    const within = (one, x, y) => Math.hypot(Math.max(one.x - x, 0, x - one.x - one.w), Math.max(one.y - y, 0, y - one.y - one.h)) <= Math.max(W / plan.w, H / plan.h); // and the points that the browser mixes in
    const rgba = new Uint8ClampedArray(plan.w * plan.h * 4);
    for (const track of [...colours.map((one) => flat(one)), mixed]) {
      paintLight(plan, coloursAt(track, 0), rgba);
      for (let p = 0; p < plan.w * plan.h; p++) {
        const y = ((Math.floor(p / plan.w) + 0.5) / plan.h) * H;
        const x = (((p % plan.w) + 0.5) / plan.w) * W;
        const c = [...rgba.slice(p * 4, p * 4 + 3)];
        assert.equal(rgba[p * 4 + 3], 255);
        if (within(words.at(-1), x, y)) {
          assert.ok(contrast(1.0, lightness(c)) >= 5.5, `white on ${c} at ${W}`);
          assert.ok(contrast(lightness(c.map((one) => one + (255 - one) * 0.85)), lightness(c)) >= 4.5, `the date on ${c} at ${W}`);
        } else if (y < box.y && words.slice(0, -1).some((one) => within(one, x, y))) assert.ok(contrast(1.0, lightness(c.map((one) => Math.min(255, one * 1.08) * 0.88 + 255 * 0.12))) >= 2.9, `a button on ${c} at ${W}`);
      }
    }
  }
});

test("with the lights down it is light that comes out of the picture: as bright as its edge there, and less and less from there on", () => {
  assert.deepEqual([0, 0.4, 0.56, 0.72, 0.86, 1, 3].map((out) => Number(darkAt(out).toFixed(3))), [0, 0, 0.31, 0.62, 0.78, 0.94, 0.94]);
  const colours = [[255, 255, 255], [250, 180, 190], [255, 255, 0], [0, 255, 255], [20, 20, 60], [255, 30, 30], [0, 0, 0]];
  for (const [W, H, box, room = 20] of [[320, 568, { x: 0, y: 72, w: 320, h: 180 }], [390, 739, { x: 0, y: 106, w: 390, h: 219 }], [844, 520, { x: 262, y: 58, w: 320, h: 180 }], [1280, 800, { x: 301, y: 58, w: 678, h: 381 }], [1920, 1080, { x: 352, y: 58, w: 1216, h: 684 }], [2560, 1440, { x: 351, y: 58, w: 1858, h: 1045 }], [2560, 1440, { x: 690, y: 249, w: 1180, h: 664 }, 217]]) {
    const words = { x: 0, y: box.y + box.h + room, w: W, h: 9999 };
    const plan = planLight(W, H, box, [words]);
    const [bright, half, dim] = [0, 0.5, 1].map(() => new Uint8ClampedArray(plan.w * plan.h * 4));
    const at = (x, y) => (Math.min(plan.h - 1, Math.floor((y / H) * plan.h)) * plan.w + Math.min(plan.w - 1, Math.floor((x / W) * plan.w))) * 4;
    const dot = W / plan.w;
    for (const colour of colours) {
      [bright, half, dim].forEach((rgba, i) => paintLight(plan, coloursAt(flat(colour), 0), rgba, true, i / 2));
      for (let p = 0; p < dim.length; p++) assert.ok(half[p] >= Math.min(bright[p], dim[p]) - 1 && half[p] <= Math.max(bright[p], dim[p]) + 1, `half way is in between: ${bright[p]}, ${half[p]}, ${dim[p]} at ${p} of ${W}, ${colour}`);
      const light = (i) => [...dim.slice(i, i + 3)];
      const corners = [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]].filter(([x]) => x > 0 && x < W);
      for (const [x, y] of [[W / 2, box.y], [W / 2, box.y + box.h], ...corners]) light(at(x, y)).forEach((one, i) => assert.ok(Math.abs(one - colour[i]) <= (box.w > 1180 && y > box.y ? 68 : 46), `${light(at(x, y))} at the picture's edge ${x}, ${y} of ${W}, ${colour}`));
      // no step and no flat field on the way out, straight and across: never lighter further away, and dark where it ends
      const ways = [[W / 2, box.y + box.h, 0, 1], ...(box.x ? [[box.x + box.w, box.y + box.h / 2, 1, 0], [box.x + box.w, box.y + box.h, 0.7, 0.7]] : [])];
      for (const [x0, y0, dx, dy] of ways) {
        let before = Infinity;
        for (let far = dot; x0 + dx * far < W && y0 + dy * far < H; far += dot) {
          const now = Math.max(...light(at(x0 + dx * far, y0 + dy * far)));
          assert.ok(now <= before + 1, `lighter again after ${far} of ${W}, ${colour}`);
          assert.ok(before === Infinity || before - now <= 255 * 0.62, `a step after ${far} of ${W}, ${before} to ${now}, ${colour}`);
          before = now;
        }
        const close = (dy ? H - y0 : W - x0) < box.h * 0.4; // the page ends before the light does, round YouTube's picture on a large screen
        assert.ok(before <= (close ? 56 : 26), `${before} where it ends, ${W}, ${colour}`);
      }
      for (let y = words.y + dot; y < H; y += dot) for (let x = 4; x < W; x += W / 11) { // what is written there is dim too
        const on = light(at(x, y));
        assert.ok(contrast(lightness(on.map((one) => one + (255 - one) * 0.42)), lightness(on)) >= 2.4, `dim words on ${on} at ${x}, ${y} of ${W}, ${colour}`);
      }
    }
  }
});

// YouTube's picture is larger than one from Drive on a large screen, with the title right under it.
test("with the lights down a large picture's light goes on behind the words, without a line where they begin", () => {
  for (const [W, H, box] of [[2560, 1440, { x: 351, y: 58, w: 1858, h: 1045 }], [1920, 1080, { x: 351, y: 58, w: 1218, h: 685 }]]) {
    const plan = planLight(W, H, box, [{ x: 0, y: box.y + box.h + 27, w: W, h: 9999 }]);
    const rgba = new Uint8ClampedArray(plan.w * plan.h * 4);
    const at = (x, y) => Math.max(...rgba.slice((Math.floor((y / H) * plan.h) * plan.w + Math.floor((x / W) * plan.w)) * 4).slice(0, 3));
    for (const colour of [[150, 60, 35], [205, 165, 60], [255, 255, 255]]) {
      paintLight(plan, coloursAt(flat(colour), 0), rgba, true, 1);
      const [below, beside] = [at(W / 2, box.y + box.h + box.h * 0.08), at(box.x + box.w + box.h * 0.08, box.y + box.h / 2)];
      assert.ok(below >= Math.min(beside * 0.75, 70), `${below} under it, ${beside} beside it, ${W}, ${colour}`);
      const side = box.x - box.h * 0.1; // down beside the picture, past the height where the words begin
      for (let y = box.y + box.h * 0.6; y < H - 20; y += H / plan.h) {
        const step = at(side, y) - at(side, y + H / plan.h);
        assert.ok(step <= 20, `a step of ${step} at ${side}, ${y} of ${W}, ${colour}`);
      }
    }
  }
});

test("under a large picture the light falls evenly, and goes round its corners, with no line and no notch", () => {
  for (const [W, H, box] of [[2560, 1319, { x: 508, y: 58, w: 1543, h: 868 }], [2560, 1263, { x: 558, y: 58, w: 1444, h: 812 }], [2560, 1440, { x: 351, y: 58, w: 1858, h: 1045 }], [1920, 1080, { x: 351, y: 58, w: 1218, h: 685 }]]) {
    const plan = planLight(W, H, box, [{ x: 0, y: box.y + box.h + 27, w: W, h: 9999 }]);
    const rgba = new Uint8ClampedArray(plan.w * plan.h * 4);
    const dot = (i, j) => rgba[(Math.max(0, Math.min(plan.h - 1, j)) * plan.w + Math.max(0, Math.min(plan.w - 1, i))) * 4 + 1];
    const at = (x, y) => { // as the browser mixes them
      const [i, j] = [(x / W) * plan.w - 0.5, (y / H) * plan.h - 0.5];
      const [a, b, u, v] = [Math.floor(i), Math.floor(j), i % 1, j % 1];
      return (dot(a, b) * (1 - u) + dot(a + 1, b) * u) * (1 - v) + (dot(a, b + 1) * (1 - u) + dot(a + 1, b + 1) * u) * v;
    };
    const [end, side] = [box.y + box.h, box.x + box.w];
    for (const colour of [[255, 255, 255], [230, 218, 192], [205, 165, 60]]) {
      paintLight(plan, coloursAt(flat(colour), 0), rgba, true, 1);
      for (let d = 0; d < 60; d += 4) assert.ok(at(W / 2, end + d) - at(W / 2, end + d + 4) <= 30, `a step ${d} under it, ${W} by ${H}, ${colour}`);
      const [near, mid, far] = [0, 14, 28].map((d) => at(W / 2, end + d));
      assert.ok(near - mid <= (near - far) * 0.75 && near - mid >= (near - far) * 0.4, `evenly: ${near}, ${mid}, ${far}, ${W} by ${H}, ${colour}`);
      const round = [0, 30, 60, 90].map((turn) => at(side + 16 * Math.cos((turn * Math.PI) / 180), end + 16 * Math.sin((turn * Math.PI) / 180)));
      assert.ok(Math.max(...round) <= Math.min(...round) * 1.3, `round the corner: ${round.map(Math.round)}, ${W} by ${H}, ${colour}`);
    }
  }
});

const IPHONE = (more) => `Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${more} Mobile/15E148 Safari/604.1`;
const ANDROID = (more) => `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ${more} Mobile Safari/537.36`;
const CHROME = IPHONE("CriOS/158.0.7200.50");

test("the page sinks to the colour of the browser's own bars, and to white in a light theme", () => {
  const dark = (agent, alone) => Object.values(wallsOf(agent, false, alone));
  for (const agent of [IPHONE("Version/26.5"), IPHONE("FxiOS/162.0"), "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Safari/605.1.15", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36", ""]) assert.deepEqual(dark(agent), ["#000", "#000", false], agent);
  for (const agent of [CHROME, "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_13_5) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/158 Version/11.1.1 Safari/605.1.15"]) assert.deepEqual(dark(agent), ["#343739", "#191919", false], agent); // the second one asks for the desktop site
  assert.equal(dark(ANDROID("Chrome/158.0.0.0"))[0], "#131314");
  for (const agent of [IPHONE("EdgiOS/158.0 Version/26.0"), "Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram", ANDROID("SamsungBrowser/31.0 Chrome/150.0.0.0"), "Mozilla/5.0 (Android 16; Mobile; rv:162.0) Gecko/162.0 Firefox/162.0"]) assert.equal(dark(agent)[0], "#262628", agent);
  assert.equal(dark(CHROME, true)[0], "#000", "no bars when it was opened from the Home Screen");
  for (const agent of [CHROME, IPHONE("Version/26.5"), ANDROID("Chrome/158.0.0.0")]) assert.deepEqual(wallsOf(agent, true), { above: "#fff", below: "#fff", light: true });
  assert.equal(wallsOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/158.0.0.0", true).above, "#000", "a computer stays dark in every theme");
  const walls = wallsOf(CHROME, false);
  assert.deepEqual([wallAt(walls, 0), wallAt(walls, 1)], [[0x34, 0x37, 0x39], [0x19, 0x19, 0x19]]);
  assert.match(wallCss(walls), /^linear-gradient\(rgb\(52\.0 55\.0 57\.0\) 0%,.*rgb\(25\.0 25\.0 25\.0\) 100%\)$/);
});

test("with the lights down the light ends in the colour of those bars, and dim words can be read on it", () => {
  const [W, H, box] = [390, 672, { x: 0, y: 92, w: 390, h: 219 }];
  const words = [{ x: 0, y: 0, w: W, h: 58 }, { x: 0, y: box.y + box.h + 12, w: W, h: 9999 }];
  const plan = planLight(W, H, box, words);
  const paint = (colour, ...how) => {
    const rgba = new Uint8ClampedArray(plan.w * plan.h * 4);
    paintLight(plan, coloursAt(flat(colour), 0), rgba, true, ...how);
    return rgba;
  };
  const at = (rgba, x, y) => [...rgba.slice((Math.min(plan.h - 1, Math.floor((y / H) * plan.h)) * plan.w + Math.min(plan.w - 1, Math.floor((x / W) * plan.w))) * 4).slice(0, 3)];
  const [gray, white] = [wallsOf(CHROME, false), wallsOf(CHROME, true)];
  for (const colour of [[255, 255, 255], [250, 180, 190], [255, 255, 0], [0, 255, 255], [20, 20, 60], [255, 30, 30], [40, 40, 255], [0, 0, 0]]) {
    assert.deepEqual(paint(colour, 1, wallsOf("", false)), paint(colour, 1), "black is as it was");
    for (const walls of [gray, white]) assert.deepEqual(paint(colour, 0, walls), paint(colour, 0), "nothing of it shows before");
    const [black, on, pale] = [null, gray, white].map((walls) => paint(colour, 1, walls));
    for (const x of [1, W / 2, W - 1]) {
      assert.ok(at(on, x, H - 1).every((one) => Math.abs(one - 0x19) <= 9), `${at(on, x, H - 1)} at the bottom, ${colour}`);
      assert.ok(at(pale, x, H - 1).every((one) => one >= 246), `${at(pale, x, H - 1)} at the bottom, ${colour}`);
    }
    for (const rgba of [on, pale]) assert.ok(at(rgba, W / 2, box.y - 2).every((one, i) => Math.abs(one - colour[i]) <= 40), `no line where the picture ends, ${colour}`);
    for (let y = box.y + box.h + 24; y < H; y += 6) for (let x = 20; x < W; x += W / 9) {
      const [low, high] = [at(on, x, y), at(pale, x, y)];
      const read = (on) => contrast(lightness(on.map((one) => one + (255 - one) * 0.42)), lightness(on));
      assert.ok(read(low) >= Math.min(2.9, read(at(black, x, y)) * 0.84), `dim words ${read(low)} on ${low}, ${read(at(black, x, y))} on black, ${colour}`); // about as well as on black
      assert.ok(contrast(lightness(high.map((one, i) => one + ([29, 26, 23][i] - one) * 0.72)), lightness(high)) >= 4, `dark words on ${high}, ${colour}`);
    }
  }
});

test("the lights go down in about two seconds and are back in half a second, also half way", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const [was, now] = [globalThis.document, performance.now];
  let clock = 0;
  performance.now = () => clock;
  let drawn = 0;
  let last;
  const pen = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: ({ data }) => (drawn++, (last = data[0] + data[1] + data[2])) }; // the first point, in a corner
  globalThis.document = { hidden: false, createElement: () => ({ getContext: () => pen, classList: { toggle() {} } }) };
  const light = makeLight({ place: { appendChild: (one) => one, style: {} }, player: { clientWidth: 1280, clientHeight: 800, classList: { contains: () => false } }, stage: { offsetLeft: 301, offsetTop: 58, offsetWidth: 678, offsetHeight: 381 }, foot: { offsetTop: 460, offsetHeight: 300 }, time: () => 0, still: { matches: false } });
  const pass = (ms) => {
    for (let i = 0; i < ms; i += 10) clock += 10, t.mock.timers.tick(10);
  };
  try {
    light.show(writeGlow(flat([200, 120, 130])));
    pass(500);
    const lit = last;
    const before = drawn;
    pass(3000);
    assert.equal(drawn, before, "nothing is drawn while nothing changes");
    light.sink(true);
    pass(1000);
    const half = last;
    assert.ok(half < lit && half > 0);
    pass(1200);
    const down = last;
    assert.ok(down < lit * 0.35, `${down} of ${lit}`);
    const at = drawn;
    pass(3000);
    assert.equal(drawn, at, "nor while they are down");
    light.sink(false);
    pass(200);
    assert.ok(last > down);
    pass(350);
    assert.equal(last, lit);
    light.sink(true);
    pass(1000);
    light.sink(false);
    pass(400);
    assert.equal(last, lit);
    light.sink(true);
    pass(2500);
    light.stop();
    light.show(writeGlow(flat([200, 120, 130])));
    assert.equal(last, lit, "the next clip that is opened begins bright");
    light.stop();
  } finally {
    performance.now = now;
    globalThis.document = was;
  }
});

test("where the picture ends the light has its colours, as bright as they are, and further away it is held down", () => {
  const [W, H, box] = [1440, 860, { x: 290, y: 58, w: 860, h: 484 }];
  const plan = planLight(W, H, box, [{ x: 0, y: 570, w: W, h: 9999 }]);
  const rgba = new Uint8ClampedArray(plan.w * plan.h * 4);
  const at = (x, y) => [...rgba.slice((Math.floor((y / H) * plan.h) * plan.w + Math.floor((x / W) * plan.w)) * 4).slice(0, 3)];
  for (const colour of [[255, 255, 255], [250, 180, 190], [20, 20, 60], [120, 110, 90]]) {
    paintLight(plan, coloursAt(flat(colour), 0), rgba);
    for (const [x, y] of [[286, 300], [1154, 300], [720, 54], [286, 62]]) assert.ok(at(x, y).every((one, i) => Math.abs(one - colour[i]) <= 12), `${at(x, y)} beside ${colour}`);
    assert.ok(lightness(at(20, 300)) <= 0.31, "not a white page");
  }
});

test("while it plays only what the picture leaves free is painted, and it is the same as painting all of it", () => {
  const [W, H, box] = [1440, 860, { x: 190, y: 75, w: 1060, h: 596 }];
  const plan = planLight(W, H, box, [{ x: 0, y: 700, w: W, h: 9999 }]);
  assert.ok(plan.seen.length < plan.w * plan.h * 0.62 && plan.share.length < plan.w * plan.h * 6);
  const colours = coloursAt(flat([255, 30, 60]), 0).map((one, i) => (i < SIZE / 2 ? one : 200 - one / 2));
  const [part, whole] = [0, 0].map(() => new Uint8ClampedArray(plan.w * plan.h * 4));
  paintLight(plan, colours, part, false);
  paintLight(plan, colours, whole);
  for (let p = 0; p < plan.w * plan.h; p++) {
    const x = (((p % plan.w) + 0.5) / plan.w) * W;
    const y = ((Math.floor(p / plan.w) + 0.5) / plan.h) * H;
    const covered = x > box.x + 24 && x < box.x + box.w - 24 && y > box.y + 24 && y < box.y + box.h - 24;
    if (!covered) assert.deepEqual(part.slice(p * 4, p * 4 + 4), whole.slice(p * 4, p * 4 + 4), `${x}, ${y}`);
    assert.equal(whole[p * 4 + 3], 255); // the canvas says that nothing shows through it
  }
  const app = fs.readFileSync(new URL("../docs/app.mjs", import.meta.url), "utf8");
  assert.ok(app.indexOf("light.whole()") < app.indexOf("await fly(card, false, top)") && app.includes("light.whole()"), "all of it again before the picture leaves its place");
});

test("a cell at an edge is what is right at the edge", () => {
  const code = fs.readFileSync(new URL("../docs/glow-worker.js", import.meta.url), "utf8");
  const cells = new Function("COLS", "ROWS", "EACH", `${code.slice(code.indexOf("function cells("))}\nreturn cells;`)(COLS, ROWS, 8);
  const [w, h] = [COLS * 8, ROWS * 8];
  const points = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) points.set([0, w - 1].includes(p % w) || p < w || p >= w * (h - 1) ? [200, 100, 50, 255] : [0, 0, 250, 255], p * 4);
  const all = new Uint8Array(SIZE * 2);
  cells(points, w, all, SIZE);
  for (let c = 0; c < COLS * ROWS; c++) assert.deepEqual([...all.slice(SIZE + c * 3, SIZE + c * 3 + 3)], c > COLS && c < COLS * 2 - 1 ? [0, 0, 250] : [200, 100, 50], `cell ${c}`);
  assert.ok(all.slice(0, SIZE).every((one) => one === 0));
});

test("a file from before still gives a light, and is known to be one", () => {
  const text = writeGlow(flat([9, 90, 200]));
  const before = text.replace("glow2", "glow1");
  assert.deepEqual(readGlow(before), readGlow(text));
  assert.ok(isOld(before) && ![text, "", null, undefined, "glow12 "].some(isOld));
});

// Just enough of a page to run the light in: a clock that the test moves, and a canvas that counts.
function lightIn({ wide = 390, high = 739, quiet = false } = {}) {
  const classes = (...on) => {
    const set = new Set(on);
    return { contains: (one) => set.has(one), toggle: (one, yes) => (yes ? set.add(one) : set.delete(one)), add: (one) => set.add(one) };
  };
  const made = { draws: 0, data: null };
  const canvas = { classList: classes(), getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (image) => { made.draws++; made.data = [...image.data.slice(0, 3)]; } }) };
  let tick;
  let now = 0;
  const old = { document: globalThis.document, setInterval, clearInterval, performance: globalThis.performance };
  globalThis.document = { hidden: false, createElement: () => canvas };
  globalThis.setInterval = (act) => ((tick = act), 1);
  globalThis.clearInterval = () => (tick = undefined);
  globalThis.performance = { now: () => now };
  const page = { place: { style: {}, appendChild: (one) => one }, player: { clientWidth: wide, clientHeight: high, classList: classes() }, stage: { offsetLeft: 0, offsetTop: 106, offsetWidth: wide, offsetHeight: 219 }, foot: { offsetTop: 387, offsetHeight: 340 }, still: { matches: quiet }, time: () => made.at };
  made.at = 0;
  const run = (seconds, move = 0) => {
    for (let i = 0; i < seconds * 10 - 1e-9; i++) {
      now += 100;
      made.at += move * 0.1;
      tick?.();
    }
  };
  return { light: makeLight(page), made, page, canvas, run, on: () => Boolean(tick), hide: (yes) => (globalThis.document.hidden = yes), back: () => Object.assign(globalThis, old) };
}
const two = writeGlow(flat(...Array(10).fill([255, 0, 0]), ...Array(10).fill([0, 0, 255])));

test("the light follows the clock through play, pause, seek and speed, and rests when nothing changes", () => {
  const { light, made, canvas, run, on, hide, back, page } = lightIn();
  try {
    light.show(two);
    assert.ok(canvas.classList.contains("on") && made.data[0] > 60 && made.data[2] < 40, `${made.data}`);
    run(2);
    assert.equal(made.draws, 1, "paused on one colour: no more drawing");
    made.at = 8; // a seek
    run(0.1);
    assert.ok(made.data[0] > made.data[2], "it swells over, it doesn't flash");
    run(3);
    assert.ok(made.data[2] > 60 && made.data[0] < 40, `${made.data}`);
    const drawn = made.draws;
    run(5);
    assert.ok(made.draws <= drawn + 1, "at rest again");
    made.at = 3;
    run(3);
    run(4, 2); // twice the speed: over the change at 5 s
    assert.ok(made.data[2] > made.data[0]);
    hide(true);
    made.at = 0;
    const hidden = made.draws;
    run(2);
    assert.equal(made.draws, hidden, "a tab nobody sees draws nothing");
    hide(false);
    page.player.classList.add("full");
    run(1);
    assert.equal(made.draws, hidden, "nor does full screen");
    light.fit();
    assert.equal(page.place.style.height, "");
    page.player.classList.toggle("full", false);
    light.fit();
    run(3);
    assert.ok(made.data[0] > made.data[2]);
    light.stop();
    assert.ok(!on());
  } finally {
    back();
  }
});

test("a clip without colours, and the next one with them", () => {
  const { light, made, canvas, run, on, back, page } = lightIn();
  try {
    for (const text of [undefined, null, "glow1 0.5 AAA", "<b>"]) {
      light.show(text);
      assert.ok(!canvas.classList.contains("on") && !on() && !made.draws && !page.place.style.height);
    }
    light.show(two);
    light.stop();
    made.at = 9;
    const before = made.draws;
    light.show(two); // the player opens again at the same size, with other colours
    assert.equal(made.draws, before + 1);
    assert.ok(made.data[2] > made.data[0], "at once in its own colours, not in those from before");
    page.player.clientHeight = 300;
    light.fit();
    assert.equal(page.place.style.height, "727px", "as long as what is on it, not as it was");
    light.show(null);
    assert.equal(page.place.style.height, "", "or an empty page would scroll");
    run(1);
  } finally {
    back();
  }
});

test("who wants less movement gets the clip's colours, and none of the changes", () => {
  const { light, made, run, back } = lightIn({ quiet: true });
  try {
    light.show(two);
    const [first, draws] = [String(made.data), made.draws];
    run(9, 1);
    made.at = 0;
    run(2);
    assert.equal(String(made.data), first);
    assert.equal(made.draws, draws);
  } finally {
    back();
  }
});
