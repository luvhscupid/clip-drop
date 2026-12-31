import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { COLS, ROWS, averageOf, coloursAt, GLOW_TYPE, glowName, glowUrl, isGlow, isOld, makeLight, momentsOf, paintLight, planLight, readGlow, writeGlow } from "../docs/ambient.mjs";
import { WORDS, isFile, listUrl } from "../docs/clips.mjs";

const SIZE = COLS * ROWS * 3;
const flat = (...moments) => ({ step: 0.5, count: moments.length, all: Uint8Array.from(moments.flatMap((rgb) => Array(COLS * ROWS).fill(rgb).flat())) });

test("a clip's colours come back out of their file, and any length of clip fits in one", () => {
  const all = Uint8Array.from({ length: SIZE * 3 }, (_, i) => (i * 7) % 256);
  const back = readGlow(writeGlow({ step: 0.5, all }));
  assert.equal(back.count, 3);
  assert.equal(back.step, 0.5);
  assert.ok(back.all.every((one, i) => Math.abs(one - all[i]) <= 3));
  for (const seconds of [0.2, 1, 29, 59.4, 60, 61, 600, 7200, 36000]) {
    const { step, count } = momentsOf(seconds);
    assert.ok(count >= 1 && (count - 1) * step <= seconds + 1e-9 && count * step >= seconds - 1e-9, `${seconds} s: ${count} of ${step}`);
    const text = writeGlow({ step, all: new Uint8Array(count * SIZE) });
    assert.ok(text.length <= WORDS && readGlow(text)?.count === count, `${seconds} s`);
  }
  for (const seconds of [0, NaN, Infinity, -1]) assert.equal(momentsOf(seconds).count, 0);
});

test("a glow file that is broken, too long or something else is no light", () => {
  const good = writeGlow({ step: 0.5, all: new Uint8Array(SIZE) });
  for (const bad of [undefined, null, 5, "", "glow1", "glow1 0.5 ", good.slice(0, -1), `${good}A`, good.replace("0.5", "0"), good.replace("0.5", "-1"), good.replace("0.5", "NaN"), good.replace("glow2", "glow3"), good.replace("A", "<"), good.replace("A", "é"), `glow1 0.5 ${"A".repeat(SIZE * 200)}`]) assert.equal(readGlow(bad), null, String(bad).slice(0, 30));
  assert.ok(readGlow(`${good}\n`));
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

test("with the lights down the edges are black, the picture's own light is no weaker, and dim words can be read", () => {
  const colours = [[255, 255, 255], [250, 180, 190], [255, 255, 0], [0, 255, 255], [20, 20, 60], [255, 30, 30], [0, 0, 0]];
  for (const [W, H, box, buttons] of [[320, 568, { x: 0, y: 72, w: 320, h: 180 }, 58], [390, 739, { x: 0, y: 106, w: 390, h: 219 }, 58], [844, 520, { x: 262, y: 58, w: 320, h: 180 }, 0], [1280, 800, { x: 301, y: 58, w: 678, h: 381 }, 0], [1920, 1080, { x: 370, y: 58, w: 1180, h: 664 }, 0]]) {
    const words = [...(buttons ? [{ x: 0, y: 0, w: W, h: buttons }] : [{ x: 14, y: 10, w: 48, h: 48 }, { x: W - 62, y: 10, w: 48, h: 48 }]), { x: 0, y: box.y + box.h + 20, w: W, h: 9999 }];
    const plan = planLight(W, H, box, words);
    const [bright, dim] = [0, 1].map(() => new Uint8ClampedArray(plan.w * plan.h * 4));
    const at = (rgba, x, y) => [...rgba.slice((Math.min(plan.h - 1, Math.floor((y / H) * plan.h)) * plan.w + Math.min(plan.w - 1, Math.floor((x / W) * plan.w))) * 4).slice(0, 3)];
    for (const colour of colours) {
      const here = `${colour} at ${W}`;
      paintLight(plan, coloursAt(flat(colour), 0), bright);
      paintLight(plan, coloursAt(flat(colour), 0), dim, true, 1);
      for (const [x, y] of [[1, H - 1], [W / 2, H - 1], [W - 1, H - 1]]) assert.ok(lightness(at(dim, x, y)) <= 0.012, `${at(dim, x, y)} at the bottom, ${here}`);
      if (box.x > 250) assert.ok(lightness(at(dim, 1, H / 2)) <= 0.03, `${at(dim, 1, H / 2)} at the side, ${here}`);
      if (lightness(colour) > 0.05) assert.ok(lightness(at(dim, W / 2, box.y / 2)) > lightness(at(bright, W / 2, box.y / 2)) * 0.99, `over the picture, ${here}`);
      assert.ok(at(dim, W / 2, box.y - 2).every((one, i) => Math.abs(one - colour[i]) <= 40), `no line where the picture ends: ${at(dim, W / 2, box.y - 2)}, ${here}`);
      for (let y = words.at(-1).y + H / plan.h; y < H; y += 6) for (let x = 20; x < W; x += W / 9) {
        const under = at(dim, x, y);
        assert.ok(contrast(lightness(under.map((one) => one + (255 - one) * 0.46)), lightness(under)) >= 3, `dim words on ${under}, ${here}`);
      }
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
