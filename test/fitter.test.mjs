import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import test from "node:test";
import { APPS, PRINT, apart, asItIs, copyName, cutAt, echo, plan, strays, ticks } from "../docs/fitplan.mjs";

const clip = { w: 2560, h: 1440, fps: 60, seconds: 29, bytes: 474e6, hdr: false };

test("the page's one script can be read by a browser", () => {
  const page = fs.readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");
  const script = /<script type="module">([\s\S]*?)<\/script>/.exec(page)[1];
  const { stderr } = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: script, encoding: "utf8" });
  assert.equal(stderr, "");
});

test("a tall copy keeps the middle, or the part that was chosen, in whole pairs of pixels", () => {
  const middle = plan(clip, "tiktok");
  assert.deepEqual([middle.w, middle.h, middle.bitrate], [1080, 1920, 40e6]);
  assert.deepEqual(middle.part, [874 / 2560, 0, 810 / 2560, 1]);
  assert.deepEqual(plan(clip, "tiktok", { x: 0 }).part[0], 0);
  assert.equal(plan(clip, "tiktok", { x: 1 }).part[0], 1750 / 2560);
});

test("the whole picture sits in the middle of a tall one, over a blurred copy of itself", () => {
  const { part, place, blur } = plan(clip, "instagram", { look: "blur" });
  assert.deepEqual([part, place, blur], [[0, 0, 1, 1], [0, 656, 1080, 608], true]);
  const phone = plan({ ...clip, w: 1080, h: 1920 }, "tiktok");
  assert.deepEqual([phone.place, phone.blur], [[0, 0, 1080, 1920], false]);
});

test("TikTok gets the whole picture wide, 1080 high, and a clip that already is that goes over untouched", () => {
  const { w, h, part, place, blur, bitrate } = plan(clip, "tiktok", { look: "blur" });
  assert.deepEqual([w, h, part, place, blur, bitrate], [1920, 1080, [0, 0, 1, 1], [0, 0, 1920, 1080], false, 40e6]);
  const ultra = plan({ ...clip, w: 3440 }, "tiktok", { look: "blur" });
  assert.deepEqual([ultra.w, ultra.h], [2580, 1080]);
  const ready = { ...clip, w: 1920, h: 1080, full: "avc1.640033" };
  assert.deepEqual([asItIs(ready, "tiktok", { look: "blur" }), asItIs(ready, "tiktok"), asItIs(ready, "instagram", { look: "blur" }), asItIs({ ...clip, full: "avc1.640033" }, "tiktok", { look: "blur" })], [true, false, false, false]);
});

test("no encoder is asked for more than it can count", () => {
  for (const app of Object.keys(APPS)) assert.ok(plan(clip, app).bitrate < 65535e3, app);
});

test("YouTube gets 4K, and never more than an encoder takes", () => {
  assert.deepEqual([plan(clip, "youtube").w, plan(clip, "youtube").h], [3840, 2160]);
  const wide = plan({ ...clip, w: 5120, h: 1440 }, "youtube");
  assert.deepEqual([wide.w, wide.h], [3840, 1080]);
});

test("each app's limits hold", () => {
  assert.throws(() => plan({ ...clip, hdr: true }, "tiktok"), /HDR/);
  assert.throws(() => plan({ ...clip, seconds: 2 }, "instagram"), /at least 3 seconds/);
  assert.throws(() => plan({ ...clip, seconds: 601 }, "tiktok"), /at most 10 minutes/);
  const long = plan({ ...clip, seconds: 800, bytes: 12e9 }, "instagram");
  assert.ok(long.bytes < APPS.instagram.maxBytes);
  assert.equal(plan({ ...clip, fps: 120 }, "tiktok").fps, 60);
  assert.equal(plan({ ...clip, fps: 15 }, "instagram").fps, 30);
});

test("a steady frame rate drops or repeats frames without gaps", () => {
  const all = (fps, frames) => Array.from({ length: frames }, (_, i) => ticks(i / fps, (i + 1) / fps, 60)).flat().map((at) => Math.round(at * 60));
  const steady = (count) => Array.from({ length: count }, (_, i) => i);
  assert.deepEqual(all(120, 240), steady(120));
  assert.deepEqual(all(144, 288), steady(120));
  assert.deepEqual(all(15, 30), steady(120));
});

test("a copy's width can be halved twice, or it comes out squeezed", () => {
  for (const [w, h] of [[1206, 2622], [1170, 2532], [886, 1920], [2560, 1440], [1366, 768]]) for (const app of ["youtube", "tiktok", "instagram"]) for (const look of ["crop", "blur", "wide"]) {
    const goal = plan({ ...clip, w, h }, app, { look });
    assert.equal(goal.w % 4, 0, `${w} x ${h} for ${app}, ${look}: ${goal.w}`);
  }
  assert.deepEqual([plan({ ...clip, w: 2560, h: 1440 }, "youtube")].map(({ w, h }) => [w, h]), [[3840, 2160]]);
});

test("a clip that only starts slowly keeps 60 pictures a second", () => {
  assert.equal(plan({ ...clip, fps: 20, top: 60 }, "tiktok").fps, 60);
  assert.equal(plan({ ...clip, fps: 15, top: 15 }, "tiktok").fps, 30);
});

test("a copy is named after its clip and its app", () => {
  assert.equal(copyName("Replay 2026-12-23 20-53-10.mp4", "tiktok"), "Replay 2026-12-23 20-53-10 TikTok.mp4");
});

test("a clip is cut into pieces where it can be read from, and no picture is left out", () => {
  const film = (seconds, every) => Array.from({ length: seconds * 60 }, (_, i) => ({ at: i / 60, key: i % every === 0 }));
  assert.deepEqual(cutAt(film(7, 120), 2), [0, 2, 4, 6]);
  assert.deepEqual(cutAt(film(6.5, 120), 2), [0, 2, 4]); // no crumbs
  assert.deepEqual(cutAt(film(10, 600), 2), [0, 2, 4, 6, 8]); // one picture to read from in all of it
  assert.deepEqual(cutAt(film(1, 60), 2), [0]);
  assert.deepEqual(cutAt([], 2), []);
});

test("a clip that already is what the app wants goes over as it is", () => {
  const tall = { ...clip, w: 1080, h: 1920, bytes: 60e6, full: "avc1.640033", turned: false, early: false };
  for (const app of ["tiktok", "instagram"]) assert.equal(asItIs(tall, app), true, app);
  assert.equal(asItIs({ ...tall, full: "hvc1.1.6.L153.B0" }, "tiktok"), true);
  assert.equal(asItIs({ ...tall, bytes: 120e6 }, "instagram"), false, "over Instagram's 25 Mbps");
  for (const wrong of [{ hdr: true }, { turned: true }, { early: true }, { fps: 120 }, { fps: 15 }, { w: 720, h: 1280 }, { w: 2560, h: 1440 }, { full: "avc1.f40033" }, { full: "av01.0.09M.08" }]) assert.equal(asItIs({ ...tall, ...wrong }, "tiktok"), false, JSON.stringify(wrong));
  assert.equal(asItIs({ ...tall, w: 2160, h: 3840 }, "instagram"), false, "wider than Instagram takes");
  // YouTube shows a smaller clip better once it is made 4K, so only 4K goes over untouched.
  assert.equal(asItIs({ ...clip, full: "hvc1.1.6.L153.B0" }, "youtube"), false);
  assert.equal(asItIs({ ...clip, w: 3840, h: 2160, full: "hvc1.1.6.L153.B0" }, "youtube"), true);
});

// A made-up picture that moves with n, as a print. noise: what an encoder does to it.
const print = (n, noise = 0) => Float32Array.from({ length: PRINT.w * PRINT.h }, (_, i) => 120 + 60 * Math.sin((i % PRINT.w) / 5 + n / 8) + 30 * Math.cos(i / 90 - n / 5) + noise * Math.sin(i * 7.7 + n * 3.1));
const film = (from, to, shows = (n) => n, noise = 0.4) => Array.from({ length: to - from }, (_, i) => ({ time: (from + i) / 60, print: print(shows(from + i), noise) }));

test("a copy that follows its clip is told from one that goes round", () => {
  const want = film(60, 120, undefined, 0);
  const around = film(0, 120, undefined, 0);
  assert.equal(strays(film(60, 120), want, around), false);
  assert.equal(strays(film(60, 120, (n) => 50 + (n % 10)), want, around), true); // ten old pictures
  assert.equal(strays(film(60, 120, (n) => (n > 80 && n < 91 ? 80 : n)), want, around), true); // it stands still for a moment
  assert.equal(strays(film(60, 100), want, around), true); // pictures are missing
  assert.equal(strays(film(60, 120, () => 7), film(60, 120, () => 7, 0), film(0, 120, () => 7, 0)), false); // the clip stands still itself
  assert.equal(strays([], []), false);
});

test("a quiet scene in which one small thing goes round is told on the first try, and a fade is no fault", () => {
  const thing = (n) => print(0).map((light, i) => (i === 500 + (n % 60) ? light + 60 : light));
  const run = (from, to, shows = (n) => n) => Array.from({ length: to - from }, (_, i) => ({ time: (from + i) / 60, print: thing(shows(from + i)) }));
  const want = run(60, 120);
  assert.equal(strays(run(60, 120), want, run(0, 120), true), false);
  assert.equal(strays(run(60, 120, (n) => 50 + (n % 10)), want, run(0, 120), true), true);
  const fade = (from, to, by = 1) => Array.from({ length: to - from }, (_, i) => ({ time: (from + i) / 60, print: print(0).map((light) => light * (1 - (from + i) / 200) * by) }));
  assert.equal(strays(fade(60, 120, 1.03), fade(60, 120), fade(0, 120), true), false); // the copy reads a little brighter
});

test("a picture that is a little brighter as a whole, or has more contrast, is the same picture", () => {
  const one = print(3);
  assert.ok(apart(one, one.map((light) => light * 1.1 + 6)) < 0.01);
  assert.ok(apart(one, print(11)) > 5);
  assert.ok(apart(one.map(() => 5), one.map(() => 200)) < 0.01);
});

test("pictures that come back are noticed, once in every stretch", () => {
  const heard = (shows) => {
    const back = echo();
    return Array.from({ length: 200 }, (_, n) => back(print(shows(n)))).filter(Boolean).length;
  };
  assert.equal(heard((n) => n), 0);
  assert.equal(heard((n) => Math.floor(n / 2)), 0); // a game at 30 in a clip at 60
  assert.equal(heard((n) => (n < 50 ? n : 40 + (n % 10))), 1);
  assert.equal(heard((n) => (n < 50 || n > 90 ? n : 50)), 1);
});
