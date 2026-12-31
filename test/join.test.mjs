// Several clips from My PC as one video. The tests in a browser need Playwright and a Chromium, see two-devices.test.mjs:
//   PLAYWRIGHT=/path/to/node_modules/playwright CHROMIUM=/path/to/chromium node --test test/join.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const { alike, isWhole, joinedName, mend, odd, parts, setsOf, sew, spread, step, withSets } = await import("../docs/joinplan.mjs");

/* ---- the plan, without a browser ---- */
const sound = (more = {}) => ({ codec: "aac", rate: 48000, channels: 2, ...more });
const clip = (more = {}) => ({ codec: "avc", w: 2560, h: 1440, fps: 60, hdr: false, colours: "709", turned: 0, shape: 1778, kind: "64", about: new Uint8Array([1]), whole: true, sounds: [sound()], ...more });

test("clips that go together, and why others don't", () => {
  assert.deepEqual(odd([clip(), clip({ about: new Uint8Array([2]) })]), ["", ""], "another quality is fine");
  assert.deepEqual(odd([clip(), clip({ fps: 59.94 })]), ["", ""], "a hair slower is fine");
  assert.deepEqual(odd([clip({ colours: "" }), clip()]), ["", ""], "colours that nobody wrote down are no reason");
  const why = (more) => odd([clip(), clip(), clip(more)]);
  for (const [more, says] of [
    [{ codec: "hevc" }, /H\.265, the others are H\.264/],
    [{ w: 1920, h: 1080 }, /1920 × 1080, the others are 2560 × 1440/],
    [{ fps: 30 }, /30 pictures a second, the others have 60/],
    [{ hdr: true }, /HDR/],
    [{ kind: "6e" }, /other settings/],
    [{ sounds: [] }, /no sound, the others have 1 sound track/],
    [{ sounds: [sound(), sound()] }, /2 sound tracks/],
    [{ sounds: [sound({ rate: 44100 })] }, /stored another way/],
    [{ sounds: [sound({ codec: "pcm-s16" })] }, /can't be joined/],
    [{ unread: true, sounds: [] }, /can't be read/],
    [{ early: true }, /only hid/],
    [{ whole: false }, /whole picture/],
  ]) {
    const all = why(more);
    assert.deepEqual(all.slice(0, 2), ["", ""]);
    assert.match(all[2], says);
  }
  assert.deepEqual(odd([clip({ fps: 30 }), clip(), clip()]).map(Boolean), [true, false, false], "most of them are right, not the first");
  assert.match(odd([clip(), clip({ fps: 30 })])[1], /the other one has 60/);
  assert.deepEqual(odd([clip({ codec: "av1" }), clip({ codec: "av1", about: new Uint8Array([2]) })]).map(Boolean), [false, true], "AV1 has no way to change its settings here");
  assert.deepEqual(odd([clip({ unread: true })]).map(Boolean), [true]);
});

test("only a clip that doesn't fit is compressed, and nobody loses pixels or pictures", () => {
  const old = clip({ codec: "hevc", kind: "1.6" });
  const plan = (...clips) => {
    const { want, clips: all } = mend(clips);
    return [want && [want.w, want.h, want.fps], ...all.map(({ no, change }) => (no ? `no: ${no}` : change ?? ""))];
  };
  assert.deepEqual(plan(clip(), clip()), [undefined, "", ""]);
  assert.deepEqual(plan(old, old), [undefined, "", ""], "all H.265 goes together as it is");
  assert.deepEqual(plan(old, clip()), [[2560, 1440, 60], "It's H.265, the video will be H.264.", ""]);
  assert.deepEqual(plan(old, clip(), old), [[2560, 1440, 60], "It's H.265, the video will be H.264.", "", "It's H.265, the video will be H.264."], "H.264 also when most of them aren't");
  const small = clip({ w: 1920, h: 1080 });
  assert.deepEqual(plan(small, small, clip()).slice(0, 2), [[2560, 1440, 60], "It's 1920 × 1080, the video will be 2560 × 1440."], "never made smaller, also when most of them are");
  const slow = clip({ fps: 30 });
  assert.deepEqual(plan(slow, clip({ fps: 59.99997 })), [[2560, 1440, 60], "It has 30 pictures a second, the video will have 60.", ""]);
  assert.deepEqual([spread(slow, { fps: 60 }), spread(clip({ fps: 59.94 }), { fps: 60 }), spread(old, { fps: 60 })], [60, 0, 0]);
  assert.equal(plan(old, clip({ fps: 59.94006 }))[0][2], 60000 / 1001, "as the one that stays");
  assert.deepEqual(plan(slow, small).map(Boolean), [true, true, true], "one has the size, the other one the speed: both are made anew");
  assert.deepEqual(plan(slow, small)[0], [2560, 1440, 60]);
  // What compressing can't mend stays out, and says so.
  for (const [more, says] of [
    [{ hdr: true }, /^no: It's HDR/],
    [{ w: 1440, h: 2560 }, /^no: Its picture has another shape, 1440 × 2560/],
    [{ sounds: [] }, /^no: It has no sound, the others have 1/],
    [{ sounds: [sound({ rate: 44100 })] }, /^no: Its sound/],
    [{ early: true }, /^no: Another program/],
    [{ unread: true, sounds: [] }, /^no: This file/],
  ]) {
    const [want, ...all] = plan(clip(), old, clip(), clip(more));
    assert.deepEqual([want, ...all.slice(0, 3)], [[2560, 1440, 60], "", "It's H.265, the video will be H.264.", ""]);
    assert.match(all[3], says);
    assert.deepEqual(plan(clip(), clip(), clip(more)).slice(0, 3), [undefined, "", ""], "nothing is compressed when leaving it out is enough");
  }
  assert.deepEqual(plan(clip({ hdr: true }), clip({ hdr: true, codec: "hevc" })).map((one) => /^no/.test(one)), [false, false, true], "HDR isn't compressed");
  assert.equal(mend([old, clip({ kind: "4d" })]).want.kind, "4d", "the copy is made like the ones that stay");
  assert.deepEqual(plan(clip({ kind: "4d" }), clip(), clip()).slice(1), ["It was recorded with other settings.", "", ""]);
  assert.deepEqual(plan(clip({ turned: 90 }), clip())[1], "Its picture is turned or stretched another way.");
});

test("the time from one picture to the next, also when some are missing or every time is rounded", () => {
  const times = (n, each) => Array.from({ length: n }, (_, i) => each(i));
  assert.ok(Math.abs(1 / step(times(100, (i) => i / 60).filter((_, i) => i % 9)) - 60) < 0.01);
  assert.ok(Math.abs(1 / step(times(600, (i) => Math.round((i * 1000) / 60) / 1000)) - 60) < 0.1);
  assert.equal(step([0]), 0);
});

test("a hundred clips: no gap in the picture or the sound, and the sound never more than half a packet off", () => {
  const long = 1024 / 48000;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clips = Array.from({ length: 100 }, () => {
    const first = random() * 0.02; // the picture begins a little after the sound
    const frames = 60 + Math.floor(random() * 1800);
    const from = -random() * long;
    return { first, end: first + frames / 60, sounds: [{ times: Array.from({ length: Math.ceil((first + frames / 60 - from) / long) }, (_, i) => from + i * long), long }] };
  });
  const placed = sew(clips);
  let at = 0;
  let end;
  clips.forEach((one, i) => {
    assert.ok(Math.abs(one.first + placed[i].add - at) < 1e-6, "the picture goes on at once");
    at += one.end - one.first;
    const { from, to, add, off } = placed[i].sounds[0];
    assert.ok(Math.abs(off) <= long / 2 + 1e-5, `${i}: ${off}`);
    assert.ok(Math.abs(add - placed[i].add - off) < 1e-9);
    if (end !== undefined) assert.ok(Math.abs(one.sounds[0].times[from] + add - end) < 1e-6, "the sound too");
    end = one.sounds[0].times[to - 1] + add + long;
    assert.ok(Math.abs(end - at) <= long * 1.01, "and it ends with the picture");
  });
  assert.equal(placed[0].sounds[0].off, 0);
});

test("sound that begins late in its clip stays late", () => {
  const long = 1024 / 48000;
  const all = (from, n) => ({ times: Array.from({ length: n }, (_, i) => from + i * long), long });
  const [, second] = sew([{ first: 0, end: 2, sounds: [all(0, 94)] }, { first: 0, end: 2, sounds: [all(0.5, 60)] }]);
  assert.deepEqual([second.sounds[0].from, second.sounds[0].off, second.sounds[0].add], [0, 0, 2]);
  assert.deepEqual(sew([{ first: 0, end: 1, sounds: [{ times: [], long: 0 }] }, { first: 0, end: 1, sounds: [{ times: [], long: 0 }] }]).map(({ sounds }) => sounds[0].to), [0, 0], "a track that is empty");
});

test("settings go in front of a whole picture, and nothing of the picture changes", () => {
  const [sps, pps] = [[0x67, 1, 2, 3], [0x68, 9]];
  const about = new Uint8Array([1, 0x64, 0, 0x33, 0xff, 0xe1, 0, 4, ...sps, 1, 0, 2, ...pps]);
  const sets = setsOf(about, "avc");
  assert.deepEqual([sets.size, sets.sets.map((one) => [...one])], [4, [sps, pps]]);
  const unit = (...bytes) => [0, 0, 0, bytes.length, ...bytes];
  const [mark, whole, rest] = [unit(9, 0x10), unit(0x65, 5, 5, 5), unit(0x41, 7)];
  const packet = new Uint8Array([...mark, ...whole]);
  assert.deepEqual([...withSets(packet, "avc", sets)], [...mark, ...unit(...sps), ...unit(...pps), ...whole], "after the mark for a new picture");
  assert.deepEqual([...withSets(new Uint8Array(whole), "avc", sets)], [...unit(...sps), ...unit(...pps), ...whole]);
  const has = new Uint8Array([...unit(...sps), ...unit(...pps), ...whole]);
  assert.equal(withSets(has, "avc", sets), has, "it has its own");
  assert.ok(isWhole(packet, "avc", 4) && !isWhole(new Uint8Array(rest), "avc", 4));
  assert.equal(parts(new Uint8Array([0, 0, 0, 99, 1]), "avc"), null);
  assert.ok(alike(sets, setsOf(about.slice(), "avc")));
  assert.ok(!alike(sets, setsOf(about.with(-1, 8), "avc")));

  const head = new Uint8Array(23);
  head[21] = 3;
  head[22] = 4;
  const kinds = [[32, [0x40, 1, 7]], [33, [0x42, 1, 8]], [34, [0x44, 1, 9]], [39, [0x4e, 1, 5, 5]]]; // the last one is only the encoder's name
  const hevc = setsOf(new Uint8Array([...head, ...kinds.flatMap(([kind, bytes]) => [kind, 0, 1, 0, bytes.length, ...bytes])]), "hevc");
  assert.deepEqual(hevc.sets.map((one) => [...one]), kinds.slice(0, 3).map(([, bytes]) => bytes));
  assert.ok(isWhole(new Uint8Array(unit(0x26, 1, 1)), "hevc", 4));
});

test("the new video's name: a title Windows takes, the date of the newest clip, and never one that is there", () => {
  const at = (text) => ({ at: Number(new Date(text)) });
  const clips = [at("2026-12-30T14:52:19"), at("2026-12-30T14:41:08")];
  assert.equal(joinedName("", clips), "2 clips in one 2026-12-30 14-52-19.mp4");
  assert.equal(joinedName(' Best: of "today"? ', clips), "Best of today 2026-12-30 14-52-19.mp4");
  assert.equal(joinedName("", clips, ["2 Clips in one 2026-12-30 14-52-19.mp4"]), "2 clips in one 2 2026-12-30 14-52-19.mp4");
});

/* ---- in a browser ---- */
const { PLAYWRIGHT, CHROMIUM } = process.env;
const skip = !PLAYWRIGHT && "needs PLAYWRIGHT and CHROMIUM";
const DOCS = process.env.DOCS ?? fileURLToPath(new URL("../docs", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".mp4": "video/mp4" };
const GSI = `window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: "good", expires_in: 3599 }), 20) }), hasGrantedAllScopes: () => true, revoke() {} } } };`;
const FILM = fs.readFileSync(new URL("./clip.mp4", import.meta.url));
let browser;
let server;
let home;
before(async () => {
  if (skip) return;
  browser = await createRequire(import.meta.url)(PLAYWRIGHT).chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox", "--headless=shell", "--proxy-server=direct://"] });
  server = http.createServer((ask, answer) => {
    const name = new URL(ask.url, "http://x").pathname.replace(/\/$/, "/index.html");
    if (name.startsWith("/drive/")) return answer.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(name.endsWith("/files") ? { files: [] } : { capabilities: { canAddChildren: true } }));
    if (name === "/config.js") return answer.writeHead(200, { "content-type": "text/javascript" }).end(`export default { apiKey: "k", folderId: "folder", siteUrl: "${home}", clientId: "c" };`);
    if (name === "/film.mp4") return answer.writeHead(200, { "content-type": "video/mp4" }).end(FILM);
    const file = path.join(DOCS, name);
    if (!fs.existsSync(file)) return answer.writeHead(404).end();
    const body = fs.readFileSync(file);
    answer.writeHead(200, { "content-type": TYPES[path.extname(name)] ?? "application/octet-stream" }).end(/\.(html|m?js)$/.test(name) ? String(body).replaceAll("\\\n", "").replaceAll("https://www.googleapis.com/", home) : body);
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  home = `http://localhost:${server.address().port}/`;
});
after(async () => {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
});
const names = ["Replay 2026-12-30 14-41-08.mp4", "Replay 2026-12-30 14-45-30.mp4", "Replay 2026-12-30 14-52-19.mp4"];
// My PC with a folder that holds the film under these names. saves: what Chrome's own window to save in answers.
// odd: clips with another picture but the film's sound, { name: { codec, fps } }.
async function pc({ files = names, broken = [], odd = {}, saves = "yes", worker } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route(/^https:\/\//, (route) => (/accounts\.google\.com/.test(route.request().url()) ? route.fulfill({ contentType: "text/javascript", body: GSI }) : route.abort()));
  if (worker) await context.route("**/fit-worker.js*", (route) => route.fulfill({ contentType: "text/javascript", body: worker(fs.readFileSync(path.join(DOCS, "fit-worker.js"), "utf8")) }));
  await context.addInitScript(({ saves }) => {
    localStorage.setItem("clip-drop owner in", "1");
    window.asked = [];
    if (saves === "none") return delete window.showSaveFilePicker;
    window.showSaveFilePicker = async (about) => {
      asked.push({ name: about.suggestedName, here: about.startIn?.name });
      if (saves === "no") throw new DOMException("no", "AbortError");
      const name = saves === "clip" ? "Replay 2026-12-30 14-45-30.mp4" : about.suggestedName;
      return (await (await navigator.storage.getDirectory()).getDirectoryHandle("obs")).getFileHandle(name, { create: true });
    };
  }, { saves });
  const page = await context.newPage();
  page.wrong = [];
  page.on("pageerror", (error) => page.wrong.push(error.message));
  await page.goto(home);
  await page.waitForFunction(() => window.clipsReady);
  await page.evaluate(async ({ files, broken, odd }) => {
    const film = await (await fetch("/film.mp4")).blob();
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("obs", { create: true });
    for (const name of [...files, ...broken]) {
      const out = await (await folder.getFileHandle(name, { create: true })).createWritable();
      await out.write(broken.includes(name) ? film.slice(0, 5000) : film);
      await out.close();
    }
    for (const [name, { codec, fps }] of Object.entries(odd)) {
      const { ALL_FORMATS, BlobSource, BufferTarget, CanvasSource, EncodedAudioPacketSource, EncodedPacketSink, Input, Mp4OutputFormat, Output } = await import("/vendor/mediabunny-1.66.8.min.mjs");
      const audio = await new Input({ source: new BlobSource(film), formats: ALL_FORMATS }).getPrimaryAudioTrack();
      const board = new OffscreenCanvas(128, 72);
      const pen = board.getContext("2d");
      const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
      const [picture, heard] = [new CanvasSource(board, { codec, bitrate: 2e6 }), new EncodedAudioPacketSource("aac")];
      output.addVideoTrack(picture);
      output.addAudioTrack(heard);
      await output.start();
      for (let i = 0; i < fps * 3; i++) {
        pen.fillStyle = `hsl(${i * 20} 60% 40%)`;
        pen.fillRect(0, 0, 128, 72);
        pen.fillStyle = "#fff";
        pen.fillRect(i * 4, 20, 16, 30);
        await picture.add(i / fps, 1 / fps);
      }
      for await (const packet of new EncodedPacketSink(audio).packets()) if (packet.timestamp < 3) await heard.add(packet, { decoderConfig: await audio.getDecoderConfig() });
      await output.finalize();
      const out = await (await folder.getFileHandle(name, { create: true })).createWritable();
      await out.write(output.target.buffer);
      await out.close();
    }
    await new Promise((resolve) => {
      const ask = indexedDB.open("clip-drop desk", 1);
      ask.onupgradeneeded = () => ask.result.createObjectStore("kept");
      ask.onsuccess = () => (ask.result.transaction("kept", "readwrite").objectStore("kept").put(folder, "folder").onsuccess = resolve);
    });
  }, { files, broken, odd });
  await page.goto(`${home}?new`);
  await page.waitForFunction(() => window.clipsReady);
  if (!(await page.locator(".desk .clip").count())) await page.locator("#enter").click({ timeout: 5000 }).catch(() => {});
  await page.locator(".desk .clip").nth(files.length + broken.length + Object.keys(odd).length - 1).waitFor();
  return page;
}
const pickAll = async (page) => {
  for (const tick of await page.locator(".desk .tick").all()) await tick.click();
};
const openSheet = async (page) => {
  await page.locator("#join").click();
  await new Promise((resolve) => setTimeout(resolve, 500)); // a sheet takes no press right after it opened
};
const titles = (page) => page.locator(".order strong").allTextContents();
const inFolder = (page) => page.evaluate(async () => {
  const all = {};
  for await (const [name, one] of await (await navigator.storage.getDirectory()).getDirectoryHandle("obs")) all[name] = (await one.getFile()).size;
  return all;
});
const ready = (page) => page.waitForFunction(() => !document.querySelector("#joinit")?.disabled);

test("pick, order, save: one video in the folder, the clips untouched, and it is listed like a clip", { skip }, async () => {
  const page = await pc();
  await page.locator(".desk .tick").first().click();
  assert.equal(await page.locator("#join").count(), 0, "nothing to join yet");
  await page.locator(".desk .tick").nth(1).click();
  await page.locator(".desk .tick").nth(2).click();
  await openSheet(page);
  await ready(page);
  const [a, b, c] = await titles(page);
  assert.match(a, /2:41/, "in the order they were made");
  assert.match(await page.locator("#joinsum").textContent(), /^0:48 long/);
  await page.locator(".order .later").first().click();
  assert.deepEqual(await titles(page), [b, a, c]);
  assert.ok(await page.evaluate(() => document.activeElement.matches(".later")), "the keyboard stays with the clip");
  await page.locator(".order li").nth(2).dragTo(page.locator(".order li").first(), { targetPosition: { x: 60, y: 6 } });
  assert.deepEqual(await titles(page), [c, b, a]);
  await page.locator("#jointitle").fill("Best of today");
  await page.locator("#joinit").click();
  await page.locator("#joinwatch").waitFor();
  const name = "Best of today 2026-12-30 14-52-19.mp4";
  assert.deepEqual(await page.evaluate(() => asked), [{ name, here: "obs" }]);
  const all = await inFolder(page);
  assert.deepEqual(names.map((one) => all[one]), names.map(() => FILM.length));
  assert.ok(all[name] > FILM.length * 2.8 && all[name] < FILM.length * 3 + 60000);
  await page.locator("#joinwatch").click();
  await page.waitForFunction(() => document.querySelector(".film")?.duration > 47);
  assert.match(await page.locator(".sheet h2").textContent(), /Best of today/);
  await page.locator(".sheet .x").click();
  assert.equal(await page.locator(".desk .clip").count(), 4);
  assert.equal(await page.locator(".desk .tick[aria-pressed=true]").count(), 0);
  assert.deepEqual(page.wrong, []);
  await page.context().close();
});

test("one that can't be read is named before anything is written, and leaving it out goes on", { skip }, async () => {
  const page = await pc({ files: names.slice(0, 2), broken: ["Replay 2026-12-30 14-59-00.mp4"] });
  await pickAll(page);
  await openSheet(page);
  await page.locator(".order .bad", { hasText: "can't be read" }).waitFor();
  assert.ok(await page.locator("#joinit").isDisabled());
  assert.match(await page.locator(".sheet [role=alert]").textContent(), /Leave it out/);
  await page.locator(".order .leave").nth(2).click();
  await ready(page);
  assert.equal(await page.locator(".sheet [role=alert]").textContent(), "");
  assert.deepEqual(await page.evaluate(() => asked), []);
  await page.context().close();
});

test("no in the window to save in changes nothing, and Stop leaves no file behind", { skip }, async () => {
  const no = await pc({ saves: "no" });
  await pickAll(no);
  await openSheet(no);
  await ready(no);
  await no.locator("#joinit").click();
  await no.waitForFunction(() => asked.length === 1);
  assert.ok(await no.locator("#joinit").isEnabled());
  assert.equal(Object.keys(await inFolder(no)).length, 3);
  await no.context().close();

  const page = await pc();
  await pickAll(page);
  await openSheet(page);
  await ready(page);
  await page.evaluate(() => { // a disk that takes its time
    const Real = Worker;
    window.Worker = function (...how) {
      const one = new Real(...how);
      const post = one.postMessage.bind(one);
      one.postMessage = (what) => (what.join ? setTimeout(post, 400, what) : post(what));
      return one;
    };
  });
  await page.locator("#joinit").click();
  await page.locator("#joinstop").click();
  await page.waitForFunction(() => !document.querySelector("#sheet").firstChild);
  await page.waitForFunction(async () => {
    let n = 0;
    for await (const _ of (await (await navigator.storage.getDirectory()).getDirectoryHandle("obs")).keys()) n++;
    return n === 3;
  }, undefined, { timeout: 8000 });
  assert.equal(await page.locator(".desk .tick[aria-pressed=true]").count(), 3, "they stay picked");
  await page.context().close();
});

test("the name of one of the clips isn't taken", { skip }, async () => {
  const page = await pc({ saves: "clip" });
  await pickAll(page);
  await openSheet(page);
  await ready(page);
  await page.locator("#joinit").click();
  await page.locator(".sheet [role=alert]", { hasText: "one of your clips" }).waitFor();
  assert.deepEqual(await inFolder(page), Object.fromEntries(names.map((name) => [name, FILM.length])));
  assert.ok(await page.locator("#joinit").isEnabled());
  await page.context().close();
});

test("a browser without that window gives it as a download", { skip }, async () => {
  const page = await pc({ saves: "none" });
  await pickAll(page);
  await openSheet(page);
  await ready(page);
  await page.locator("#joinit").click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("a.pill[download]").click()]);
  assert.equal(download.suggestedFilename(), "3 clips in one 2026-12-30 14-52-19.mp4");
  assert.ok(fs.statSync(await download.path()).size > FILM.length * 2.8);
  await page.context().close();
});

const other = { "Replay 2026-12-30 15-10-00.mp4": { codec: "vp9", fps: 10 }, "Replay 2026-12-30 15-20-00.mp4": { codec: "avc", fps: 5 } };
const shelf = (page) => page.evaluate(async () => {
  const all = [];
  const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("clip-drop-copies").catch(() => null);
  if (folder) for await (const name of folder.keys()) all.push(name);
  return all;
});

test("one that doesn't fit is compressed first and says so, the others go in as they are", { skip }, async () => {
  const page = await pc({ files: names.slice(0, 2), odd: other });
  await pickAll(page);
  await openSheet(page);
  await ready(page);
  const said = await page.locator(".order .fits").allTextContents();
  assert.deepEqual(said, ["", "", "Gets compressed to fit. It's VP9, the video will be H.264.", "Gets compressed to fit. It has 5 pictures a second, the video will have 10."]);
  assert.match(await page.locator("#joinsum").textContent(), /^0:38 long\. 2 clips are compressed to fit, the others go in as they are\. If one would look worse, nothing is saved\.$/);
  await page.locator("#jointitle").fill("Mixed");
  await page.locator("#joinit").click();
  await page.locator("#joinwatch").waitFor({ timeout: 60000 });
  const told = await page.locator(".sheet").textContent();
  assert.match(told, /3:10.*3:20.*were compressed\..*picture by picture.*Every other picture is exactly the one from your clips/);
  const name = "Mixed 2026-12-30 15-20-00.mp4";
  const about = await page.evaluate(async (name) => {
    const { ALL_FORMATS, BlobSource, EncodedPacketSink, Input, VideoSampleSink } = await import("/vendor/mediabunny-1.66.8.min.mjs");
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("obs");
    const open = async (one) => new Input({ source: new BlobSource(await (await folder.getFileHandle(one)).getFile()), formats: ALL_FORMATS });
    const track = await (await open(name)).getPrimaryVideoTrack();
    const times = [];
    for await (const { timestamp } of new EncodedPacketSink(track).packets()) times.push(timestamp);
    // The middle of the clip that was made anew, there and in the clip.
    const pixel = async (from, at) => {
      const sample = await new VideoSampleSink(await from.getPrimaryVideoTrack()).getSample(at);
      const pen = new OffscreenCanvas(128, 72).getContext("2d");
      sample.draw(pen, 0, 0, 128, 72);
      return [...pen.getImageData(100, 60, 1, 1).data];
    };
    const both = [];
    for (const [one, from, at] of [["Replay 2026-12-30 15-10-00.mp4", 32, 1.55], ["Replay 2026-12-30 15-20-00.mp4", 35, 2.1], ["Replay 2026-12-30 15-20-00.mp4", 35, 2.35]]) both.push([await pixel(await open(one), at), await pixel(await open(name), from + at)]);
    return { times, both, codec: await track.getCodec() };
  }, name);
  assert.equal(about.codec, "avc");
  assert.equal(about.times.length, 160 + 160 + 30 + 30);
  about.times.sort((a, b) => a - b);
  assert.ok(about.times.every((time, i) => Math.abs(time - i / 10) < 0.002), "ten a second from the first to the last");
  for (const [a, b] of about.both) assert.ok(a.every((n, i) => Math.abs(n - b[i]) < 8), `${a} became ${b}`);
  assert.deepEqual(await shelf(page), [], "nothing is left over");
  assert.deepEqual(page.wrong, []);
  await page.context().close();
});

test("a copy that would look worse is refused at its clip, and nothing is saved", { skip }, async () => {
  const page = await pc({ files: names.slice(0, 2), odd: { "Replay 2026-12-30 15-20-00.mp4": other["Replay 2026-12-30 15-20-00.mp4"] }, worker: (code) => code.replace(/const LIKE = \{ usual: [\d.]+/, "const LIKE = { usual: 99") });
  await pickAll(page);
  await openSheet(page);
  await ready(page);
  await page.locator("#joinit").click();
  await page.locator(".order .fits.bad", { hasText: "would look worse" }).waitFor({ timeout: 60000 });
  assert.ok(await page.locator("#joinit").isDisabled());
  assert.match(await page.locator(".sheet [role=alert]").textContent(), /Leave it out/);
  assert.equal(Object.keys(await inFolder(page)).length, 3);
  assert.deepEqual(await shelf(page), []);
  await page.locator(".order .leave").nth(2).click();
  await ready(page);
  assert.match(await page.locator("#joinsum").textContent(), /Nothing is compressed/);
  await page.context().close();
});

test("a copy that got stuck is made another way, and Stop while it's made leaves nothing behind", { skip }, async () => {
  const page = await pc({ files: names.slice(0, 1), odd: { "Replay 2026-12-30 15-20-00.mp4": other["Replay 2026-12-30 15-20-00.mp4"] }, worker: (code) => code.replace("    if (data.match) return", "    if (data.match && !data.way) return postMessage({ stuck: true, failed: 'stuck' });\n    if (data.match) return") });
  await pickAll(page);
  await openSheet(page);
  await ready(page);
  assert.match(await page.locator("#joinsum").textContent(), /the other one goes in as it is/);
  await page.locator("#joinit").click();
  await page.locator("#joinwatch").waitFor({ timeout: 60000 });
  await page.context().close();

  const slow = await pc({ files: names.slice(0, 1), odd: { "Replay 2026-12-30 15-20-00.mp4": other["Replay 2026-12-30 15-20-00.mp4"] }, worker: (code) => code.replace("  const add = async (image, time, duration, at) => {", "  const add = async (image, time, duration, at) => {\n    await new Promise((r) => setTimeout(r, 200));") });
  await pickAll(slow);
  await openSheet(slow);
  await ready(slow);
  await slow.locator("#joinit").click();
  await slow.locator(".sending [role=status]", { hasText: "Compressing" }).waitFor();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await slow.locator("#joinstop").click();
  await slow.waitForFunction(() => !document.querySelector("#sheet").firstChild);
  await new Promise((resolve) => setTimeout(resolve, 3500));
  assert.equal(Object.keys(await inFolder(slow)).length, 2);
  assert.deepEqual(await shelf(slow), []);
  assert.deepEqual(slow.wrong, []);
  await slow.context().close();
});
