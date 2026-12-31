// Copies in a real browser whose graphics card hands back old pictures, as it did on Dec 30, 2026: a copy went to YouTube in
// which ten pictures went round and round, with every picture counted and the length right. It needs Playwright and a
// Chromium, so without them these tests are skipped:
//   PLAYWRIGHT=/path/to/node_modules/playwright CHROMIUM=/path/to/chromium node --test test/stuck.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const { PLAYWRIGHT, CHROMIUM } = process.env;
const skip = !PLAYWRIGHT && "needs PLAYWRIGHT and CHROMIUM";
const DOCS = process.env.DOCS ?? fileURLToPath(new URL("../docs", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript" };

// In the copy maker, before anything else. Each fault starts at picture `from` and lasts for `long` pictures.
// painted: what the page draws reaches the encoder as one of ten old pictures. read: the clip's decoder gives ten old ones.
// quits: that decoder ends with an error instead. silent: it says nothing any more.
// Only what lives on the graphics card is hit, unless `all` is set.
const FAULT = (fault) => `{
  const { painted, read, quits, silent, from = 60, long = 1e9, all, wide } = ${JSON.stringify(fault)};
  const Real = VideoFrame;
  const ring = [];
  let n = 0;
  if (painted) globalThis.VideoFrame = class extends Real {
    static [Symbol.hasInstance](one) { return one instanceof Real; }
    constructor(what, how) {
      const card = what instanceof OffscreenCanvas;
      if ((!card && !all) || what instanceof Real) return new Real(what, how);
      const fresh = new Real(what, how);
      const at = n++;
      if (at < from) ring.push(fresh.clone()), ring.length > 10 && ring.shift().close();
      if (at < from || at >= from + long) return fresh;
      fresh.close();
      return new Real(ring[(at - from) % 10], { timestamp: how.timestamp, duration: how.duration });
    }
  };
  const Decoder = VideoDecoder;
  if (read) globalThis.VideoDecoder = class extends Decoder {
    constructor(how) {
      const mine = { bad: false, n: 0 };
      super({ ...how, output: (frame) => {
        const at = mine.n++;
        if (!mine.bad) return how.output(frame);
        if (silent && at >= from) return frame.close();
        if (quits && at === from) return frame.close(), this.close(), how.error(new DOMException("made up", "EncodingError"));
        if (at < from) ring.push(frame.clone()), ring.length > 10 && ring.shift().close();
        if (at < from || at >= from + long) return how.output(frame);
        const old = new Real(ring[(at - from) % 10], { timestamp: frame.timestamp, duration: frame.duration ?? undefined });
        frame.close();
        how.output(old);
      } });
      this.mine = mine;
    }
    configure(config) {
      this.mine.bad = config.codedWidth === wide && (all || config.hardwareAcceleration !== "prefer-software");
      super.configure(config);
    }
  };
}`;

// In the page. A made-up game: a picture that moves all the time, with its number written in black and white squares.
const LAB = async () => {
  const M = await import("/vendor/mediabunny-1.66.8.min.mjs");
  const [w, h] = [1280, 720];
  const BITS = 10;
  const draw = (pen, n, kind) => {
    const at = kind === "still" ? 0 : kind === "loop" ? n % 12 : n;
    pen.fillStyle = "#354";
    pen.fillRect(0, 0, w, h);
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 160; i++) {
      const [x, y, size, speed] = [next() * w, next() * h, 20 + next() * 120, 2 + next() * 6];
      pen.fillStyle = `hsl(${next() * 360} 50% ${20 + next() * 50}%)`;
      pen.fillRect(((x + at * speed) % (w + 200)) - 100, y, size, size * 0.6);
    }
    for (let bit = 0; bit < BITS; bit++) {
      pen.fillStyle = (at >> bit) & 1 ? "#fff" : "#000";
      pen.fillRect(bit * 64, 0, 64, 64);
    }
  };
  window.film = async (frames, kind) => {
    const pen = new OffscreenCanvas(w, h).getContext("2d", { alpha: false });
    const target = new M.BufferTarget();
    const output = new M.Output({ format: new M.Mp4OutputFormat(), target });
    const source = new M.CanvasSource(pen.canvas, { codec: "avc", bitrate: 12e6, keyFrameInterval: 1 });
    output.addVideoTrack(source, { frameRate: 60 });
    await output.start();
    for (let n = 0; n < frames; n++) {
      draw(pen, n, kind);
      await source.add(n / 60, 1 / 60);
    }
    await output.finalize();
    return new File([target.buffer], "made up.mp4", { type: "video/mp4" });
  };
  // The numbers that a film really shows, one after the other.
  window.numbers = async (file) => {
    const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
    const pen = new OffscreenCanvas(BITS * 8, 8).getContext("2d", { willReadFrequently: true });
    const list = [];
    for await (const sample of new M.VideoSampleSink(await input.getPrimaryVideoTrack()).samples()) {
      const k = sample.displayWidth / w;
      sample.draw(pen, 0, 0, BITS * 64 * k, 64 * k, 0, 0, BITS * 8, 8);
      sample.close();
      const { data } = pen.getImageData(0, 0, BITS * 8, 8);
      let n = 0;
      for (let bit = 0; bit < BITS; bit++) if (data[(4 * BITS * 8 + bit * 8 + 4) * 4] > 127) n |= 1 << bit;
      list.push(n);
    }
    return list;
  };
  // As fitter.mjs asks for it: another way in a worker of its own, for as long as the copy got stuck.
  window.ask = (about) => new Promise((resolve) => {
    const worker = new Worker("/fit-worker.js", { type: "module" });
    worker.onerror = (event) => resolve({ failed: event.message });
    worker.onmessage = ({ data }) => {
      if (data.part !== undefined) return;
      resolve(data);
      worker.terminate();
    };
    worker.postMessage(about);
  });
};

let browser;
let server;
const faults = { now: null };
before(async () => {
  if (skip) return;
  browser = await createRequire(import.meta.url)(PLAYWRIGHT).chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox", "--headless=shell", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  server = http.createServer((ask, answer) => {
    const { pathname } = new URL(ask.url, "http://x");
    if (pathname === "/") return answer.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>lab</title>");
    const file = path.join(DOCS, pathname);
    if (!fs.existsSync(file)) return answer.writeHead(404).end();
    answer.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    const text = fs.readFileSync(file);
    answer.end(pathname === "/fit-worker.js" && faults.now ? `${FAULT(faults.now)}\n${text}` : text);
  }).listen(0);
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Makes a copy for TikTok, one way after the other until one isn't stuck. Gives the tries, and the numbers the copy shows.
async function make({ fault = null, frames = 180, kind, app = "tiktok", ways = 3 } = {}) {
  faults.now = fault;
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.evaluate(LAB);
  const got = await page.evaluate(async ([frames, kind, app, ways]) => {
    const file = await film(frames, kind);
    const tries = [];
    for (let way = 0; way < ways; way++) {
      const { done, failed, stuck, detail } = await ask({ file, app, how: { look: "blur", way } });
      tries.push(done ? "ok" : stuck ? "stuck" : `${failed} ${detail}`);
      if (done) return { tries, frames: done.frames, clip: await numbers(file), copy: await numbers(done.copy) };
      if (!stuck) break;
    }
    return { tries };
  }, [frames, kind, app, ways]);
  await page.close();
  return got;
}
// The way of a phone: piece by piece, then put together.
async function pieces(fault) {
  faults.now = fault;
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.evaluate(LAB);
  const got = await page.evaluate(async () => {
    const file = await film(240);
    const { plan: work, failed } = await ask({ file, app: "tiktok", how: { look: "blur" }, plan: true });
    if (failed) return failed;
    const tries = [];
    for (let piece = 0; piece < work.cuts.length; piece++) {
      for (let way = 0; way < 2; way++) {
        const { made, stuck, detail } = await ask({ file, work, piece, way });
        tries.push(made ? "ok" : stuck ? "stuck" : detail);
        if (made) break;
      }
    }
    const { done, detail } = await ask({ file, work, join: true });
    return { tries, copy: done ? await numbers(done.copy) : detail };
  });
  await page.close();
  return got;
}
const upTo = (n) => Array.from({ length: n }, (_, i) => i);

test("a good copy shows every picture of the clip, on the first try", { skip }, async () => {
  const { tries, copy, clip } = await make();
  assert.deepEqual(clip, upTo(180));
  assert.deepEqual(tries, ["ok"]);
  assert.deepEqual(copy, upTo(180));
});

test("ten old pictures on their way to the encoder: noticed, and made again another way", { skip }, async () => {
  const { tries, copy } = await make({ fault: { painted: true } });
  assert.deepEqual(tries, ["stuck", "ok"]);
  assert.deepEqual(copy, upTo(180));
});

test("the same for a third of a second only", { skip }, async () => {
  const { tries, copy } = await make({ fault: { painted: true, from: 75, long: 20 } });
  assert.deepEqual(tries, ["stuck", "ok"]);
  assert.deepEqual(copy, upTo(180));
});

test("ten old pictures out of the clip's own decoder: noticed, and made again another way", { skip }, async () => {
  const { tries, copy } = await make({ fault: { read: true, wide: 1280 } });
  assert.deepEqual(tries, ["stuck", "ok"]);
  assert.deepEqual(copy, upTo(180));
});

test("the same between two pictures that stand on their own", { skip }, async () => {
  const { tries, copy } = await make({ fault: { read: true, wide: 1280, from: 65, long: 40 } });
  assert.deepEqual(tries, ["stuck", "ok"]);
  assert.deepEqual(copy, upTo(180));
});

test("a copy that is stuck every time is never handed over", { skip }, async () => {
  const { tries } = await make({ fault: { painted: true, all: true } });
  assert.deepEqual(tries, ["stuck", "stuck", "stuck"]);
});

test("a check that reads the copy wrong doesn't throw a good copy away", { skip }, async () => {
  const { tries, copy } = await make({ fault: { read: true, wide: 1920 } });
  assert.deepEqual(tries, ["ok"]);
  assert.deepEqual(copy, upTo(180));
});

test("a check that breaks down goes on another way", { skip }, async () => {
  const good = await make({ fault: { read: true, quits: true, wide: 1920 } });
  assert.deepEqual([good.tries, good.copy], [["ok"], upTo(180)]);
  const quiet = await make({ fault: { read: true, silent: true, wide: 1920 } });
  assert.deepEqual([quiet.tries, quiet.copy], [["ok"], upTo(180)]);
});

test("a clip that stands still, or really goes round, isn't stuck", { skip }, async () => {
  const still = await make({ kind: "still" });
  assert.deepEqual([still.tries, still.frames], [["ok"], 180]);
  const loop = await make({ kind: "loop" });
  assert.deepEqual(loop.tries, ["ok"]);
  assert.deepEqual(loop.copy, upTo(180).map((n) => n % 12));
});

test("a phone's piece that got stuck is made again, and the pieces still fit together", { skip }, async () => {
  const { tries, copy } = await pieces({ painted: true, from: 40, long: 60 });
  assert.deepEqual(tries, ["stuck", "ok", "stuck", "ok"]); // every piece has a worker of its own, so each is hit
  assert.deepEqual(copy, upTo(240));
});

// at: the second of every picture. sound: a film whose sound goes with them.
async function other(at, sound, work) {
  faults.now = null;
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.evaluate(LAB);
  const got = await page.evaluate(async ([at, sound, work]) => {
    const M = await import("/vendor/mediabunny-1.66.8.min.mjs");
    const pen = new OffscreenCanvas(320, 180).getContext("2d", { alpha: false });
    const output = new M.Output({ format: new M.Mp4OutputFormat(), target: new M.BufferTarget() });
    const source = new M.CanvasSource(pen.canvas, { codec: "avc", bitrate: 1e6, keyFrameInterval: 1 });
    output.addVideoTrack(source);
    const from = sound && await new M.Input({ source: new M.BlobSource(await (await fetch(`data:video/mp4;base64,${sound}`)).blob()), formats: M.ALL_FORMATS }).getPrimaryAudioTrack();
    const loud = from && new M.EncodedAudioPacketSource("aac");
    if (loud) output.addAudioTrack(loud);
    await output.start();
    if (loud) for await (const packet of new M.EncodedPacketSink(from).packets()) await loud.add(packet, { decoderConfig: await from.getDecoderConfig() });
    for (let n = 0; n < at.length; n++) {
      pen.fillStyle = `hsl(${n * 7} 60% 40%)`;
      pen.fillRect(0, 0, 320, 180);
      await source.add(at[n], (at[n + 1] ?? at[n] + 1 / 60) - at[n]);
    }
    await output.finalize();
    const { clip, done, failed, detail } = await ask({ file: new File([output.target.buffer], "made up.mp4", { type: "video/mp4" }), ...work });
    if (!done) return { clip, failed, detail };
    const copy = new M.Input({ source: new M.BlobSource(done.copy), formats: M.ALL_FORMATS });
    return { video: await (await copy.getPrimaryVideoTrack()).computeDuration(), audio: await (await copy.getPrimaryAudioTrack()).computeDuration() };
  }, [at, sound, work]);
  await page.close();
  return got;
}

test("a recording that only starts slowly is known by its fastest second", { skip }, async () => {
  const slow = Array.from({ length: 260 }, (_, i) => i / 20);
  const { clip } = await other([...slow, ...Array.from({ length: 120 }, (_, i) => 13 + i / 60)], null, { look: true });
  assert.equal(Math.round(clip.fps), 20);
  assert.equal(clip.top, 60);
  const steady = await other(slow, null, { look: true });
  assert.equal(steady.clip.top, 20);
});

test("sound that goes on long after the picture comes along whole", { skip }, async () => {
  const film = fs.readFileSync(new URL("./clip.mp4", import.meta.url)).toString("base64"); // 16 seconds of AAC
  const got = await other(Array.from({ length: 60 }, (_, i) => i / 60), film, { app: "tiktok", how: { look: "blur", way: 0 } });
  assert.equal(got.failed, undefined, got.detail);
  assert.ok(Math.abs(got.video - 1) < 0.1, String(got.video));
  assert.ok(got.audio > 15.5, String(got.audio));
});

test("on a phone too a recording that stands still at first is made in pieces", { skip }, async () => {
  const work = await phone([...Array.from({ length: 12 }, (_, i) => i), ...Array.from({ length: 180 }, (_, i) => 12 + i / 60)]);
  assert.deepEqual(work, []);
});
// Makes the first pieces of such a film. Gives what went wrong.
async function phone(at) {
  faults.now = null;
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.evaluate(LAB);
  const got = await page.evaluate(async (at) => {
    const M = await import("/vendor/mediabunny-1.66.8.min.mjs");
    const pen = new OffscreenCanvas(320, 180).getContext("2d", { alpha: false });
    const output = new M.Output({ format: new M.Mp4OutputFormat(), target: new M.BufferTarget() });
    const source = new M.CanvasSource(pen.canvas, { codec: "avc", bitrate: 1e6, keyFrameInterval: 1 });
    output.addVideoTrack(source);
    await output.start();
    for (let n = 0; n < at.length; n++) {
      pen.fillStyle = `hsl(${n * 7} 60% 40%)`;
      pen.fillRect(0, 0, 320, 180);
      await source.add(at[n], (at[n + 1] ?? at[n] + 1 / 60) - at[n]);
    }
    await output.finalize();
    const file = new File([output.target.buffer], "made up.mp4", { type: "video/mp4" });
    const { plan: work, failed } = await ask({ file, app: "tiktok", how: { look: "blur" }, plan: true });
    if (failed) return [failed];
    const wrong = [];
    for (const way of [0, 1]) { // as the page does it: on a slow machine the check can give up
      const { made, stuck, detail } = await ask({ file, work, piece: 0, way });
      if (made) return [];
      wrong.push(detail);
      if (!stuck) break;
    }
    return wrong;
  }, at);
  await page.close();
  return got;
}
