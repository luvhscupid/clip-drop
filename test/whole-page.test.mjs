// The whole page in a real browser, over a pretend Google Drive that sends its files in pieces, as a line does, and writes down
// what it was asked for. It needs Playwright and a Chromium, which this project doesn't bring along, so without them these tests are skipped:
//   PLAYWRIGHT=/path/to/node_modules/playwright CHROMIUM=/path/to/chromium node --test test/whole-page.test.mjs
// DOCS picks another copy of docs/, to see that they fail on older code.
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
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const soon = async (check, tries = 60) => {
  for (let i = 0; ; i++) {
    try {
      return await check();
    } catch (error) {
      if (i > tries) throw error;
      await sleep(100);
    }
  }
};
let browser;
before(async () => skip || (browser = await createRequire(import.meta.url)(PLAYWRIGHT).chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox", "--headless=shell", "--proxy-server=direct://", "--autoplay-policy=no-user-gesture-required"] })));
const servers = new Set();
after(async () => {
  await browser?.close();
  for (const server of servers) server.closeAllConnections(), server.close(); // of tests that failed on the way
});

/* ---- what lies in Drive ---- */
const FILM = fs.readFileSync(new URL("./clip.mp4", import.meta.url));
// The same film as a long and heavy one without sound: every picture gets some KB more that say nothing (H.264 calls that filler data).
function heavier(film, more, slower) {
  const all = Buffer.from(film);
  const inside = (from, to) => {
    const found = [];
    for (let at = from; at < to; at += all.readUInt32BE(at)) found.push({ name: all.toString("latin1", at + 4, at + 8), at, end: at + all.readUInt32BE(at) });
    return found;
  };
  const within = (box, ...names) => names.reduce((one, name) => inside(one.at + 8, one.end).find((other) => other.name === name), box);
  const [mdat, moov] = ["mdat", "moov"].map((name) => inside(0, all.length).find((box) => box.name === name));
  const chunks = inside(moov.at + 8, moov.end).filter(({ name }) => name === "trak").flatMap((trak) => {
    const table = within(trak, "mdia", "minf", "stbl");
    const [sizes, runs, places] = ["stsz", "stsc", "stco"].map((name) => within(table, name).at);
    const film = Boolean(inside(table.at + 8, table.end).find(({ name }) => name === "stss"));
    if (film) for (const at of [within(moov, "mvhd").at, within(trak, "mdia", "mdhd").at]) all.writeUInt32BE(all.readUInt32BE(at + 20) / slower, at + 20); // fewer steps to a second
    else all.write("free", trak.at + 4);
    const run = (chunk) => Array.from({ length: all.readUInt32BE(runs + 12) }, (_, i) => runs + 16 + i * 12).filter((at) => all.readUInt32BE(at) <= chunk + 1).at(-1);
    let sample = 0;
    return Array.from({ length: all.readUInt32BE(places + 12) }, (_, i) => ({ film, place: places + 16 + i * 4, samples: Array.from({ length: all.readUInt32BE(run(i) + 4) }, () => sizes + 20 + sample++ * 4) }));
  });
  const filler = Buffer.alloc(more, 0xff);
  filler.writeUInt32BE(more - 4);
  filler[4] = 12;
  filler[more - 1] = 0x80;
  const parts = [];
  let to = mdat.at + 8;
  for (const { film, place, samples } of chunks.sort((a, b) => all.readUInt32BE(a.place) - all.readUInt32BE(b.place))) {
    let from = all.readUInt32BE(place);
    all.writeUInt32BE(to, place);
    for (const at of samples) {
      const size = all.readUInt32BE(at);
      parts.push(Buffer.from(all.subarray(from, from + size)), ...(film ? [filler] : []));
      from += size;
      to += size + (film ? more : 0);
      if (film) all.writeUInt32BE(size + more, at);
    }
  }
  const head = Buffer.from(all.subarray(0, mdat.at + 8));
  head.writeUInt32BE(to - mdat.at, mdat.at);
  return Buffer.concat([head, ...parts, all.subarray(mdat.end)]);
}
const BIG = heavier(FILM, 200000, 4); // 32 MB, a minute: more than a player takes in at once
function wave(seconds, pitch = 0.03) {
  const all = Buffer.alloc(44 + seconds * 192000);
  all.write("RIFF");
  all.writeUInt32LE(all.length - 8, 4);
  all.write("WAVEfmt ", 8);
  [[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, 48000, 4], [28, 192000, 4], [32, 4, 2], [34, 16, 2], [40, all.length - 44, 4]].forEach(([at, value, bytes]) => all.writeUIntLE(value, at, bytes));
  all.write("data", 36);
  for (let i = 0; i < seconds * 48000; i++) for (const side of [0, 2]) all.writeInt16LE(Math.round(9000 * Math.sin(i * pitch)), 44 + i * 4 + side);
  return all;
}
const day = (i) => new Date(Date.UTC(2026, 11, 28 - i, 10)).toISOString();
const clip = (id, i = 0, more = {}) => ({ id, name: `Clip ${id} 2026-12-${28 - i} 10-00-00.mp4`, mimeType: "video/mp4", createdTime: day(i), size: String(FILM.length), body: FILM, videoMediaMetadata: { durationMillis: "16000" }, ...more });
const posted = (id, i) => clip(id, i, { properties: { youtube: `abcdefghij${id}` } });
const small = (id, name, words) => ({ id, name, mimeType: "application/json", createdTime: day(0), size: String(words.length), description: words });
const open = (id) => small(`n${id}`, `${id}.notes.json`, JSON.stringify({ note: "", comments: [], open: true }));
// takes: [id, sound], one for each version.
const beat = (i, ...takes) => [
  ...takes.map(([id, body]) => ({ id, name: `${id}.wav`, mimeType: "audio/wav", size: String(body.length), createdTime: day(i), body })),
  small(`t${takes[0][0]}`, `${takes[0][0]}.tune.json`, JSON.stringify({ title: `Beat ${i}`, takes: takes.map(([id, body], v) => ({ id, v: v + 1, long: (body.length - 44) / 192000, wave: "a".repeat(110) })) })),
];

const TUBE = `window.tube = []; window.YT = { Player: class {
  constructor(spot, { videoId, events }) {
    Object.assign(this, { events, state: -1, was: 0, videoId });
    tube.push(["opens", videoId]);
    setTimeout(() => { if (this.gone) return; events.onReady({}); setTimeout(() => this.gone || this.begins(1), 40); }, window.tubeTakes ?? 60);
  }
  begins(state) { // it begins by itself, whatever was said before
    if (this.state === state) return;
    tube.push([state === 1 ? "plays" : "pauses", this.videoId]);
    if (this.state === 1) this.was = this.getCurrentTime();
    this.since = Date.now();
    this.state = state;
    this.events.onStateChange({ data: state });
  }
  playVideo() { this.begins(1); } pauseVideo() { this.state === 1 && this.begins(2); } seekTo(to) { this.was = to; this.since = Date.now(); }
  getCurrentTime() { return this.was + (this.state === 1 ? (Date.now() - this.since) / 1000 : 0); } getDuration() { return 16; } getPlayerState() { return this.state; }
  mute() {} unMute() {} isMuted() { return false; } setVolume(to) { this.loud = to; } getVolume() { return this.loud ?? 100; } getVideoLoadedFraction() { return 0.5; }
  setPlaybackRate() {} getAvailableQualityLevels() { return ["hd2160"]; } destroy() { this.gone = true; }
} }; onYouTubeIframeAPIReady();`;
const GSI = `window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: "good", expires_in: 3599 }), 20) }), hasGrantedAllScopes: () => true, revoke() {} } } };`;

// One Drive, one comments server and one YouTube for every page that is opened on it.
// asked: the requests for what is in a file: { id, range, sent }. world.answer can give another status for one, world.first what the browser runs first.
async function make(files, { comments = false, owner = false, rate = 0 } = {}) {
  const world = { files: new Map(files.map((file) => [file.id, file])), asked: [], did: [], posted: [], begun: [], sent: [], said: {}, takes: 0, rate, answer: () => 0, picture: () => "#c84", hold: () => 0, drops: { facts: 0, permissions: 0 } };
  let count = 0;
  const sessions = new Map();
  const lines = new Set(); // what is being sent
  const put = (file) => (world.files.set(file.id, { createdTime: new Date().toISOString(), version: 1, ...file }), file.id);
  const facts = ({ body, ...file }) => ({ ...file, capabilities: { canTrash: true, canAddChildren: true } });
  const all = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
  const server = http.createServer(async (ask, answer) => {
    const url = new URL(ask.url, "http://x");
    const json = (what, status = 200, more = {}) => answer.writeHead(status, { ...all, "content-type": "application/json", ...more }).end(JSON.stringify(what));
    if (ask.method === "OPTIONS") return answer.writeHead(204, all).end();
    const chunks = [];
    for await (const chunk of ask) chunks.push(chunk);
    const sent = Buffer.concat(chunks);
    const id = url.pathname.split("/files/")[1]?.split("/")[0];
    await sleep(world.hold(ask, url));
    if (url.pathname === "/comments") {
      const of = url.searchParams.get("item");
      if (ask.method === "GET") return json({ open: true, ticket: "t", comments: world.said[of] ?? [] });
      const { item, at, text } = JSON.parse(sent);
      await sleep(world.takes);
      if (world.shut) return json({ error: "slow_down" }, 429);
      const comment = { id: `c${++count}`, item, at, text, made: Date.now() };
      (world.said[item] ??= []).push(comment);
      return json({ comment });
    }
    if (url.pathname.startsWith("/upload/youtube")) {
      const facts = JSON.parse(sent);
      world.begun.push(facts.snippet.title);
      if (world.refuses) return json({ error: { errors: [{ reason: world.refuses }] } }, 400);
      const session = `/up/${++count}`;
      sessions.set(session, { title: facts.snippet.title, facts });
      return json({}, 200, { location: world.home + session.slice(1) });
    }
    if (ask.method === "PUT") {
      const one = sessions.get(url.pathname);
      const { title, into, file } = one;
      if (title) {
        if (/^bytes \*/.test(ask.headers["content-range"])) return one.made ? json(one.made) : answer.writeHead(308, all).end();
        await world.tubeWaits;
        if (world.refusesLate) return json({ error: { errors: [{ reason: world.refusesLate }] } }, 400);
        world.posted.push(title);
        world.sent.push({ ...one.facts, body: String(sent) });
        one.made = { id: `video${String(world.posted.length).padStart(6, "0")}`, snippet: {} };
        return world.silent ? undefined : json(one.made);
      }
      if (world.driveStops) return;
      return json({ id: put({ ...world.files.get(into), id: into ?? `up${++count}`, ...file, mimeType: ask.headers["content-type"] ?? "video/mp4", size: String(sent.length), body: sent }) });
    }
    if (ask.method === "POST" && url.pathname.endsWith("/permissions")) return world.drops.permissions-- > 0 ? ask.socket.destroy() : json({});
    if (url.searchParams.get("uploadType") === "resumable") {
      const session = `/up/${++count}`;
      sessions.set(session, { into: id, file: JSON.parse(sent) });
      return json({}, 200, { location: world.home + session.slice(1) });
    }
    if (ask.method !== "GET") {
      const [head, body] = url.searchParams.get("uploadType") === "multipart" ? String(sent).split(/\r\n\r\n/).slice(1).map((one) => one.split("\r\n--")[0]) : [String(sent)];
      const old = world.files.get(id);
      const news = JSON.parse(head);
      if (news.properties) news.properties = Object.fromEntries(Object.entries({ ...old?.properties, ...news.properties }).filter(([, value]) => value !== null)); // Drive keeps what isn't named
      const next = { id: id ?? `made${++count}`, size: "0", ...old, ...news, ...(body !== undefined && { size: String(body.length), body: Buffer.from(body) }), version: (old?.version ?? 0) + 1 };
      world.did.push(`${next.trashed ? "trash" : "write"} ${next.name}`);
      put(next);
      return json({ id: next.id, version: next.version });
    }
    if (url.pathname === "/drive/v3/files") {
      const name = /name='([^']+)'/.exec(url.searchParams.get("q"))?.[1];
      return json({ files: [...world.files.values()].filter((file) => !file.trashed && (!name || file.name === name)).map(facts) });
    }
    if (id === "folder") return json(facts({}));
    if (id && url.searchParams.get("alt") !== "media") return world.drops.facts > 0 && url.searchParams.get("fields") === "id" && world.drops.facts-- ? ask.socket.destroy() : world.files.has(id) ? json(facts(world.files.get(id))) : json({}, 404);
    if (id) {
      const one = { id, range: ask.headers.range, sent: 0 };
      world.asked.push(one);
      const no = world.answer(one);
      if (no) return json({ error: { errors: [{ reason: "downloadQuotaExceeded" }] } }, no);
      const file = world.files.get(id);
      const body = file.body ?? Buffer.from(file.description ?? "");
      const [, from = 0, to] = /bytes=(\d+)-(\d*)/.exec(one.range ?? "") ?? [];
      const last = to ? Math.min(Number(to), body.length - 1) : body.length - 1;
      answer.writeHead(one.range ? 206 : 200, { ...all, "content-type": file.mimeType, "content-length": last - from + 1, ...(one.range && { "content-range": `bytes ${from}-${last}/${body.length}` }) });
      answer.setMaxListeners(0);
      const began = Date.now();
      lines.add(ask.socket);
      answer.once("close", () => lines.delete(ask.socket));
      for (let at = Number(from); at <= last && !answer.destroyed; at += 65536) {
        const piece = body.subarray(at, Math.min(at + 65536, last + 1));
        if (!answer.write(piece)) await Promise.race([new Promise((resolve) => answer.once("drain", resolve)), new Promise((resolve) => answer.once("close", resolve))]);
        if (!answer.destroyed) one.sent += piece.length;
        if (world.rate) await sleep(Math.max(0, (one.sent / world.rate) * 1000 - (Date.now() - began)));
      }
      return answer.end();
    }
    const name = url.pathname.replace(/\/$/, "/index.html");
    if (name === "/config.js") return answer.writeHead(200, { "content-type": "text/javascript" }).end(`export default { apiKey: "k", folderId: "folder", siteUrl: "${world.home}"${owner ? ', clientId: "c"' : ""}${comments ? `, comments: "${world.home}comments"` : ""} };`);
    if (!fs.existsSync(path.join(DOCS, name))) return answer.writeHead(404).end();
    const body = fs.readFileSync(path.join(DOCS, name));
    answer.writeHead(200, { "content-type": TYPES[path.extname(name)] ?? "application/octet-stream" });
    answer.end(/\.(html|m?js)$/.test(name) ? String(body).replaceAll("https://www.googleapis.com/", world.home) : body);
  });
  server.on("connection", (line) => line.setMaxListeners(0));
  server.maxRequestsPerSocket = 1; // on a connection it has used before, the browser itself would ask again
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.add(server);
  world.home = `http://localhost:${server.address().port}/`;
  const context = (world.context = await browser.newContext({ viewport: { width: 1280, height: 900 } }));
  await context.addInitScript(() => {
    window.sounds = [];
    const Real = Audio;
    window.Audio = function (...how) {
      const one = new Real(...how);
      sounds.push(one);
      return one;
    };
  });
  if (owner) await context.addInitScript(() => localStorage.setItem("clip-drop owner in", "1"));
  world.pictures = [];
  await context.route(/^https:\/\//, (route) => {
    const address = route.request().url();
    if (/googleusercontent/.test(address)) {
      world.pictures.push(address);
      const colour = world.picture(address);
      return colour ? route.fulfill({ headers: { "access-control-allow-origin": "*", "cache-control": "max-age=86400" }, contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36"><rect width="64" height="36" fill="${colour}"/></svg>` }) : route.fulfill({ status: 403, body: "" });
    }
    if (/iframe_api/.test(address)) return route.fulfill({ contentType: "text/javascript", body: TUBE });
    if (/accounts\.google\.com/.test(address)) return route.fulfill({ contentType: "text/javascript", body: GSI });
    return route.abort();
  });
  world.wrong = [];
  world.visit = async (address = "") => {
    const page = await context.newPage();
    page.on("pageerror", (error) => world.wrong.push(error.message));
    await page.goto(world.home + address);
    await page.waitForFunction(() => window.clipsReady);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await sleep(300);
    return page;
  };
  world.cut = () => lines.forEach((line) => line.destroy());
  world.close = async () => {
    await context.close();
    server.closeAllConnections();
    server.close();
  };
  return world;
}

/* ---- Drive is asked for no more than is needed ---- */
test("a clip that Google holds back isn't asked for again and again", { skip }, async () => {
  const world = await make([clip("a", 0, { body: BIG, size: String(BIG.length), videoMediaMetadata: { durationMillis: "64000" } })], { rate: 12e6 });
  const page = await world.visit();
  await page.click("[data-id=a]");
  await page.waitForFunction(() => document.querySelector("#play").ariaLabel === "Pause");
  await sleep(1300); // it has enough for a while
  world.answer = () => 403;
  world.cut(); // the line breaks: whoever still needs the clip asks once more, and hears no
  const began = world.asked.length;
  await sleep(9000);
  assert.ok(world.asked.length - began <= 2, `${world.asked.length - began} more in 9 seconds`);
  await world.close();
});

test("a clip from Drive comes once, although the player and the filler both want it", { skip }, async () => {
  const world = await make([clip("a", 0, { body: BIG, size: String(BIG.length), videoMediaMetadata: { durationMillis: "64000" } })], { rate: 12e6 });
  const page = await world.visit();
  await page.click("[data-id=a]");
  await page.waitForFunction(() => document.querySelector("#play").ariaLabel === "Pause");
  const kept = () => page.evaluate(async () => (await (await caches.open((await caches.keys()).find((name) => name.startsWith("clip-drop media a")))).keys()).length);
  await soon(async () => assert.equal(await kept(), Math.ceil(BIG.length / 524288)), 200);
  const sent = world.asked.reduce((sum, one) => sum + one.sent, 0);
  assert.ok(sent < BIG.length * 1.1, `${(sent / 1e6).toFixed(1)} MB for a clip of ${(BIG.length / 1e6).toFixed(1)}`);
  await world.close();
});

test("a dark clip that Drive holds back isn't asked for at every visit", { skip }, async () => {
  const world = await make(["a", "b"].map((id, i) => ({ ...posted(id, i), thumbnailLink: `https://lh3.googleusercontent.com/${id}=s220` })));
  world.picture = () => "#000";
  world.answer = () => 403;
  await (await world.visit()).waitForTimeout(1500);
  const first = world.asked.length;
  assert.ok(first > 0 && first <= 2, `${first}, one for each clip`);
  await (await world.visit()).waitForTimeout(1500);
  assert.equal(world.asked.length, first);
  await world.close();
});

test("the clip that is ready stays the one that is called ready", { skip }, async () => {
  const world = await make(["a", "b"].map((id, i) => clip(id, i)));
  const page = await world.visit();
  const ready = () => page.evaluate(() => [document.querySelector("#spare").dataset.clip, /media\/(\w+)/.exec(document.querySelector("#spare").getAttribute("src"))?.[1]]);
  await soon(async () => assert.deepEqual(await ready(), ["a", "a"]));
  await page.hover("[data-id=b]");
  await sleep(400);
  assert.deepEqual(await ready(), ["a", "a"]);
  await world.close();
});

test("a drag along a beat that has only begun doesn't ask Drive at every step", { skip }, async () => {
  const sound = wave(120);
  const world = await make(beat(0, ["x", sound]), { rate: 2e6 });
  world.hold = (ask, url) => (/files\/x/.test(url.pathname) ? 250 : 0);
  const page = await world.visit("?tunes");
  await page.click(".tunerow .into");
  await page.waitForFunction(() => sounds.some((one) => one.currentTime > 0.2));
  const box = await page.locator("#twave").boundingBox();
  const began = world.asked.length;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 20, y);
  await page.mouse.down();
  for (let i = 0; i <= 50; i++) {
    await page.mouse.move(box.x + 20 + ((box.width - 60) * i) / 50, y);
    await sleep(25);
  }
  const at = await page.textContent("#tnow");
  await page.mouse.up();
  assert.ok(world.asked.length - began < 14, `${world.asked.length - began} requests`);
  assert.match(at, /^1:[45]/, "the time follows the finger");
  await soon(async () => assert.ok(await page.evaluate(() => sounds.some((one) => one.currentTime > 100 && !one.seeking)), "and it ends up there"));
  await world.close();
});

test("a jump to a place that is there doesn't wait for one that isn't", { skip }, async () => {
  const world = await make(beat(0, ["x", wave(120)]), { rate: 2e6 });
  const page = await world.visit("?tunes");
  await page.click(".tunerow .into");
  await page.waitForFunction(() => sounds.some((one) => one.currentTime > 1));
  world.hold = (ask, url) => (/files\/x/.test(url.pathname) ? 6000 : 0);
  const box = await page.locator("#twave").boundingBox();
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  await sleep(500);
  await page.mouse.click(box.x + 3, box.y + box.height / 2);
  await soon(async () => assert.ok(await page.evaluate(() => sounds.some((one) => one.src && one.currentTime > 0.6 && one.currentTime < 5 && !one.seeking))), 20);
  await world.close();
});

test("the version that will play is the one that is fetched ahead", { skip }, async () => {
  const [a, b, c] = [wave(9), wave(12, 0.05), wave(12, 0.04)];
  const world = await make([...beat(0, ["a", a]), ...beat(1, ["b", b], ["c", c])]);
  const page = await world.visit("?tune=b&take=1");
  await page.click("#tplay");
  await page.waitForFunction(() => sounds.some((one) => one.currentTime > 0.2));
  await page.click("#tnext");
  await soon(async () => assert.ok(await page.evaluate(() => sounds.some((one) => one.dataset.take === "a" && one.currentTime > 7))), 150);
  assert.equal(world.asked.filter(({ id }) => id === "c").length, 0);
  await world.close();
});

/* ---- what a visitor sees ---- */
test("covers further down have their pictures on a later day too", { skip }, async () => {
  const some = (v) => Array.from({ length: 24 }, (_, i) => clip(`c${i}`, i % 27, { thumbnailLink: `https://lh3.googleusercontent.com/c${i}-v${v}=s220` }));
  const world = await make(some(1));
  const first = await world.visit();
  await sleep(500);
  const seen = new Set(world.pictures);
  await first.close();
  for (const file of some(2)) world.files.set(file.id, file);
  world.picture = (address) => !/-v1=/.test(address) || seen.has(address) ? "#c84" : ""; // the old links have run out
  world.hold = (ask, url) => (url.pathname === "/drive/v3/files" ? 400 : 0);
  const page = await world.visit();
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) {
      scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
  });
  await soon(async () => assert.equal(await page.evaluate(() => [...document.querySelectorAll("#view .still img")].filter((one) => one.complete && one.naturalWidth).length), 24));
  await world.close();
});

test("the page works where the browser lets it keep nothing", { skip }, async () => {
  const world = await make([clip("a")]);
  await world.context.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("no", "SecurityError"); } }));
  const page = await world.visit();
  assert.equal(await page.locator("[data-id=a]").count(), 1);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

const usable = (page) => page.evaluate(() => {
  const player = document.querySelector("#player");
  const parts = [".bar", ".foot"].map((one) => getComputedStyle(player.querySelector(one)).opacity);
  return { open: !player.hidden, seen: parts.join(), inert: document.querySelector("#home").inert, address: location.search };
});
test("leaving while the next clip slides in leaves", { skip }, async () => {
  const world = await make(["a", "b", "c"].map(posted));
  const page = await world.visit();
  await page.click("[data-id=a]");
  await sleep(900);
  await page.keyboard.press("ArrowDown");
  await sleep(100);
  await page.keyboard.press("Escape");
  await sleep(1200);
  const { open, inert, address } = await usable(page);
  assert.deepEqual([open, inert, address], [false, false, ""]);
  await page.click("[data-id=b]");
  await sleep(800);
  assert.equal((await usable(page)).seen, "1,1");
  await world.close();
});

test("back and forward at once shows the clip with its buttons", { skip }, async () => {
  const world = await make(["a", "b"].map(posted));
  const page = await world.visit();
  await page.click("[data-id=a]");
  await sleep(900);
  await page.evaluate(() => history.back());
  await sleep(100);
  await page.evaluate(() => history.forward());
  await sleep(1200);
  assert.deepEqual(await usable(page), { open: true, seen: "1,1", inert: true, address: "?v=a" });
  await world.close();
});

const words = (page, clip) => page.evaluate((clip) => [document.querySelector(clip ? "#talks" : "#ttalks").textContent, document.querySelector(clip ? "#talk" : "#ttalk").hidden], clip);
async function talked() {
  const world = await make([posted("a", 0), posted("b", 1), open("a"), open("b")], { comments: true });
  for (const id of "ab") world.said[id] = [1, 2].map((n) => ({ id: `${id}${n}`, item: id, at: n * 3, text: `hello ${n}`, made: 1 }));
  world.takes = 1200;
  const page = await world.visit();
  await page.click("[data-id=a]");
  await soon(async () => assert.deepEqual(await words(page, true), ["2 comments", false]));
  await page.click("#talk");
  await page.fill("#saying", "nice one");
  await page.press("#saying", "Enter");
  return { world, page };
}
test("visitors' comments are there at the next clip while one is on its way", { skip }, async () => {
  const { world, page } = await talked();
  await page.keyboard.press("ArrowDown");
  await soon(async () => assert.deepEqual(await words(page, true), ["2 comments", false]));
  assert.match(page.url(), /v=b/);
  assert.equal(world.said.a.length, 2, "the server hasn't taken it yet");
  await world.close();
});

test("a visitor who comes back to the clip meanwhile finds their comment", { skip }, async () => {
  const { world, page } = await talked();
  await page.keyboard.press("ArrowDown");
  await sleep(450);
  await page.keyboard.press("ArrowUp");
  await soon(async () => assert.deepEqual(await words(page, true), ["3 comments", false]));
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("and their words, when the server didn't take them", { skip }, async () => {
  const { world, page } = await talked();
  world.shut = true;
  await page.keyboard.press("ArrowDown");
  await sleep(450);
  await page.keyboard.press("ArrowUp");
  await sleep(1500);
  await page.click("#talk");
  assert.equal(await page.inputValue("#saying"), "nice one");
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("the same at a beat with two versions", { skip }, async () => {
  const world = await make([...beat(0, ["a", wave(8)], ["b", wave(8, 0.05)]), open("a"), open("b")], { comments: true });
  world.takes = 1200;
  const page = await world.visit("?tunes");
  await page.click(".tunerow .into");
  await page.waitForSelector("#ttalk:not([hidden])");
  await page.click("#ttalk");
  await page.fill("#tsaying", "nice one");
  await page.click("#tland");
  for (const id of ["a", "b"]) {
    await page.focus(`#takes button[data-value=${id}]`);
    await page.keyboard.press("Enter");
    await sleep(200);
  }
  await soon(async () => assert.deepEqual(await words(page, false), ["1 comment", false]));
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("a pause before YouTube has answered counts, and a finger on the bar isn't one", { skip }, async () => {
  const world = await make(["a", "b"].map(posted));
  await world.context.addInitScript(() => (window.tubeTakes = 900));
  const page = await world.visit();
  await page.click("[data-id=a]");
  await sleep(400);
  await page.click("#share");
  await sleep(1500);
  assert.equal(await page.evaluate(() => document.querySelector("#play").ariaLabel), "Play");
  assert.notEqual((await page.evaluate(() => tube)).at(-1)[0], "plays");
  await page.click("#sheet .x");
  await page.click("#play");
  await soon(async () => assert.equal((await page.evaluate(() => tube)).at(-1)[0], "plays"));
  await page.keyboard.press("ArrowDown");
  await sleep(700);
  const box = await page.locator("#wave").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await soon(async () => assert.deepEqual((await page.evaluate(() => tube)).at(-1), ["plays", "abcdefghijb"]));
  await sleep(300);
  assert.equal(await page.evaluate(() => document.querySelector("#play").ariaLabel), "Pause");
  await world.close();
});

test("a paused clip's bubble stays at its dot when the bar gets narrower", { skip }, async () => {
  const world = await make([clip("d"), small("nd", "d.notes.json", JSON.stringify({ note: "", comments: [{ at: 1, text: "look here" }] }))]);
  const page = await world.visit("?v=d");
  await page.waitForFunction(() => document.querySelector("#wave .marks").children.length);
  await page.evaluate(() => {
    const video = [...document.querySelectorAll("video")].find((one) => one.getAttribute("src"));
    video.pause();
    video.currentTime = 1.2;
  });
  await page.waitForFunction(() => !document.querySelector("#said").hidden);
  // From the tip of the bubble to the middle of its dot.
  const off = () => page.evaluate(() => {
    const said = document.querySelector("#said");
    const dot = document.querySelector("#wave .marks").firstElementChild.getBoundingClientRect();
    return Math.abs(said.getBoundingClientRect().left + parseFloat(said.style.getPropertyValue("--tip")) - dot.left - dot.width / 2);
  });
  await sleep(500);
  assert.ok((await off()) < 3);
  await page.setViewportSize({ width: 700, height: 900 });
  await sleep(500);
  assert.ok((await off()) < 3, `${await off()} beside it`);
  await world.close();
});

test("a YouTube link that was taken off isn't played on the next visit", { skip }, async () => {
  const world = await make([posted("a", 0)]);
  await (await world.visit()).close();
  world.files.set("a", clip("a"));
  world.hold = (ask, url) => (url.pathname === "/drive/v3/files" ? 300 : 0);
  const page = await world.visit();
  await sleep(500);
  await page.click("[data-id=a]");
  await sleep(500);
  assert.equal(await page.evaluate(() => document.querySelector("#player").classList.contains("tubed")), false);
  await world.close();
});

/* ---- a beat with versions ---- */
const heard = (page) => page.evaluate(() => sounds.filter((one) => one.src && !one.paused).map((one) => one.dataset.take));
const version = (page) => page.evaluate(() => document.querySelector("#takes [aria-pressed=true]")?.ariaLabel);
test("back on the version before, a beat goes on where it was", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(40)], ["b", wave(40, 0.05)]));
  world.hold = (ask, url) => (/files\/b/.test(url.pathname) && url.searchParams.get("alt") === "media" ? 5000 : 0);
  const page = await world.visit("?tune=a&take=1");
  await page.click("#tplay");
  await page.waitForFunction(() => sounds.some((one) => one.dataset.take === "a" && one.currentTime > 0.3));
  await page.evaluate(() => (sounds.find((one) => one.dataset.take === "a" && !one.paused).currentTime = 20));
  await sleep(300);
  for (const [id, wait] of [["b", 2000], ["a", 900]]) {
    await page.focus(`#takes button[data-value=${id}]`);
    await page.keyboard.press("Enter");
    await sleep(wait);
  }
  const at = await page.evaluate(() => sounds.find((one) => one.dataset.take === "a" && !one.paused)?.currentTime);
  assert.ok(at > 20 && at < 25, String(at));
  await world.close();
});

test("the browser's way back shows the version that plays", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(20)], ["b", wave(20, 0.05)]));
  const page = await world.visit("?tune=a&take=1");
  await page.click("#tplay");
  await sleep(400);
  await page.focus("#takes button[data-value=b]");
  await page.keyboard.press("Enter");
  await sleep(500);
  await page.click("#tback");
  await sleep(400);
  await page.goBack();
  await sleep(500);
  assert.deepEqual([await version(page), await heard(page)], ["Version 2", ["b"]]);
  await world.close();
});

const enter = async (page) => {
  if (!(await page.waitForSelector("#sheet #enter:not([disabled])", { timeout: 2500 }).catch(() => null))) return;
  await sleep(500);
  await page.click("#sheet #enter");
  await page.waitForFunction(() => !document.querySelector("#sheet #enter"));
};
const chosen = async (page, button, name, body) => {
  await sleep(500);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click(button)]);
  await chooser.setFiles({ name, mimeType: "audio/wav", buffer: body });
};
test("a new version that came while the beat was paused is what plays", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(20)]), { owner: true });
  const page = await world.visit("?tunes&owner");
  await enter(page);
  await page.click(".tunerow .open");
  await sleep(900);
  await page.click("#mplay");
  await page.click("#add");
  await page.waitForSelector("#tchoose");
  await chosen(page, "#tchoose", "Beat 0.wav", wave(12, 0.07));
  await page.click("#puts");
  await soon(async () => assert.match(await page.textContent("#toast"), /v2 of Beat 0/), 100);
  await page.click(".tunerow .into");
  await sleep(500);
  if (!(await heard(page)).length) await page.click("#tplay");
  await sleep(800);
  assert.equal(await version(page), "Version 2");
  assert.notDeepEqual(await heard(page), ["a"]);
  assert.equal((await heard(page)).length, 1);
  await world.close();
});

test("a sheet that is closed while the new sound is being saved throws no sound away", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(10)]), { owner: true });
  const page = await world.visit("?tunes&owner");
  await enter(page);
  await page.click(".tunerow .into");
  await sleep(700);
  world.hold = (ask, url) => (/notes\.json/.test(decodeURIComponent(url.search)) ? 700 : 0);
  await page.click("#tedit");
  await page.waitForSelector("#swap");
  await chosen(page, "#swap", "new take.wav", wave(10, 0.07));
  await page.waitForFunction(() => /takes the place/.test(document.querySelector("#swaps p").textContent));
  await page.click("#keeps");
  await page.waitForFunction(() => /Nearly there/.test(document.querySelector("#swaps p").textContent));
  await page.click("#sheet .x");
  await soon(() => assert.ok(world.did.includes("trash a.wav")), 80);
  const { takes } = JSON.parse(world.files.get("ta").description);
  assert.notEqual(takes[0].id, "a");
  assert.ok(!world.files.get(takes[0].id).trashed, "the beat's sound is there");
  await world.close();
});

test("the lock screen's next button doesn't throw typed words away", { skip }, async () => {
  const world = await make([...beat(0, ["a", wave(20)]), ...beat(1, ["b", wave(20, 0.05)])], { owner: true });
  await world.context.addInitScript(() => {
    window.keys = {};
    navigator.mediaSession.setActionHandler = (name, act) => (keys[name] = act);
  });
  const page = await world.visit("?tunes&owner");
  await enter(page);
  await page.click(".tunerow .into");
  await sleep(600);
  await page.click("#tedit");
  await sleep(500);
  await page.fill("#tcalled", "A long new title");
  await page.evaluate(() => keys.nexttrack());
  await sleep(300);
  assert.equal(await page.inputValue("#tcalled"), "A long new title");
  await page.click("#sheet .x");
  await page.evaluate(() => keys.nexttrack());
  await soon(async () => assert.equal(await page.textContent("#ttitle"), "Beat 1"));
  await world.close();
});

/* ---- the owner's uploads ---- */
// In place of the copy maker: every clip is 1440p, and its copy is there at once.
const MAKER = () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const Real = Worker;
  window.Worker = class {
    constructor(address, how) {
      if (/listen\.js/.test(address)) this.ear = true;
      else if (!/fit-worker/.test(address)) return new Real(address, how);
    }
    postMessage(about) {
      const say = (data, wait = 20) => setTimeout(() => this.gone || this.onmessage?.({ data }), wait);
      if (this.ear) return void (window.hears = () => say({ step: "done", words: [{ from: 1, to: 2, text: " a machine heard this" }] }));
      if (about.look) return say({ clip: { w: 2560, h: 1440, seconds: 10, fps: 60, bytes: about.file.size, full: "avc1.64", hdr: false } });
      if (about.stop) return say({ stopped: true });
      (window.wanted ??= []).push(about.how);
      if (about.how.way < (window.stuckFor ?? 0)) return say({ failed: "The copy kept getting stuck", plain: true, stuck: true });
      navigator.storage.getDirectory().then((root) => root.getDirectoryHandle("clip-drop-copies", { create: true })).then(async (folder) => {
        const handle = await folder.getFileHandle(`${crypto.randomUUID()}.mp4`, { create: true });
        const out = await handle.createWritable();
        await sleep(window.makesFor ?? 0);
        await out.write("a copy");
        await out.close();
        say({ done: { copy: await handle.getFile(), w: 3840, h: 2160, took: 1 } });
      });
    }
    terminate() { this.gone = true; }
  };
};
const drop = (page, ...files) => page.evaluate((files) => {
  const all = new DataTransfer();
  for (const [name, text] of files) all.items.add(new File([typeof text === "string" ? text : Uint8Array.from(text)], name, { type: "video/mp4", lastModified: 1760000000000 }));
  dispatchEvent(new DragEvent("drop", { dataTransfer: all, cancelable: true }));
}, files);
const press = async (page) => {
  await page.waitForSelector("#start:enabled");
  await sleep(500);
  await page.click("#start");
};
const left = (page) => page.evaluate(() => Object.values(JSON.parse(localStorage["clip-drop fit left"] ?? "{}")).map(({ name }) => name).sort());
async function uploads() {
  const world = await make([clip("old", 9)], { owner: true });
  await world.context.addInitScript(MAKER);
  return world;
}
test("two tabs keep one list of what isn't finished", { skip }, async () => {
  const world = await uploads();
  const [one, two] = [await world.visit(), await world.visit()];
  world.driveStops = true;
  await drop(one, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(one);
  await soon(() => assert.deepEqual(world.posted, ["alpha"]));
  await drop(two, ["beta.mp4", "bbbbbbbbbbbb"]);
  await press(two);
  await soon(() => assert.deepEqual(world.posted, ["alpha", "beta"]));
  await soon(async () => assert.deepEqual(await left(two), ["alpha.mp4", "beta.mp4"]));
  await one.close({ runBeforeUnload: false });
  await two.close({ runBeforeUnload: false });
  world.driveStops = false;
  const later = await world.visit();
  await soon(async () => assert.match(await later.textContent("#sheet"), /alpha.*beta/s));
  await world.close();
});

test("a clip that is dropped again while it goes up goes up once", { skip }, async () => {
  const world = await uploads();
  let go;
  world.tubeWaits = new Promise((resolve) => (go = resolve));
  const page = await world.visit();
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await sleep(500);
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await sleep(800);
  go();
  await soon(async () => assert.deepEqual(await left(page), []));
  await sleep(500);
  assert.deepEqual(world.posted, ["alpha"]);
  assert.equal([...world.files.values()].filter(({ name }) => name === "alpha.mp4").length, 1);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("a clip that got stuck goes up when it is dropped again", { skip }, async () => {
  const world = await uploads();
  world.refuses = "backendError";
  const page = await world.visit();
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await soon(async () => assert.match(await page.textContent("#sheet"), /Try again/));
  await page.click("#sheet .x");
  world.refuses = "";
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await sleep(700);
  if (await page.locator("#start:enabled").count()) await page.click("#start");
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  await world.close();
});

test("new clips that were chosen with a cut off one still get their question", { skip }, async () => {
  const world = await uploads();
  world.driveStops = true;
  const first = await world.visit();
  await drop(first, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(first);
  await soon(() => assert.equal(world.posted.length, 1));
  await sleep(300);
  await first.close({ runBeforeUnload: false });
  world.driveStops = false;
  const page = await world.visit();
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"], ["gamma.mp4", "ggg"]);
  await soon(async () => assert.deepEqual(await left(page), []));
  assert.deepEqual(world.posted, ["alpha"], "nothing goes up without a press");
  assert.equal(await page.inputValue("#posttitle"), "gamma");
  await press(page);
  await soon(() => assert.deepEqual(world.posted, ["alpha", "gamma"]));
  await world.close();
});

test("a line that breaks right after a clip got its place on the page doesn't make a second one", { skip }, async () => {
  const world = await uploads();
  world.drops = { facts: 1, permissions: 1 };
  const page = await world.visit();
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await soon(async () => assert.deepEqual([world.posted.length, await left(page)], [1, []]));
  assert.deepEqual([...world.files.values()].filter(({ name }) => name === "alpha.mp4").map(({ size }) => size), ["10"]);
  await world.close();
});

test("a copy that is on YouTube is neither measured for nobody nor kept", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit();
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await soon(() => assert.equal(world.posted.length, 1));
  assert.equal(await page.evaluate(() => wanted[0].compare), false);
  await soon(async () => assert.equal(await page.evaluate(async () => {
    let count = 0;
    for await (const _ of (await (await navigator.storage.getDirectory()).getDirectoryHandle("clip-drop-copies")).keys()) count++;
    return count;
  }), 0));
  await world.close();
});

test("a copy that got stuck is made again another way, and only a good one goes up", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit();
  await page.evaluate(() => (window.stuckFor = 2));
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  assert.deepEqual(await page.evaluate(() => wanted.map(({ way }) => way)), [0, 1, 2]);
  await page.evaluate(() => (window.stuckFor = 9));
  await drop(page, ["beta.mp4", "bbbbbbbbbbbb"]);
  await press(page);
  await soon(async () => assert.match(await page.textContent("#sheet"), /The copy kept getting stuck.*Try again/s));
  await sleep(500);
  assert.deepEqual(world.posted, ["alpha"]);
  assert.equal([...world.files.values()].filter(({ name }) => name === "beta.mp4").length, 0);
  await page.evaluate(() => (window.stuckFor = 0));
  await page.click("#sheet >> text=Try again");
  await soon(() => assert.deepEqual(world.posted, ["alpha", "beta"]));
  await world.close();
});

test("a clip that is on YouTube can go up once more, and the new video takes the old one's place", { skip }, async () => {
  const world = await make([clip("old", 9, { properties: { youtube: "oldvideo001" } })], { owner: true });
  await world.context.addInitScript(MAKER);
  const page = await world.visit("?owner");
  await enter(page);
  const tube = () => world.files.get("old").properties.youtube;
  assert.equal(tube(), "oldvideo001");
  await page.click('[data-id="old"]');
  await sleep(500);
  await page.click("#edit");
  await page.click("#send");
  await page.waitForSelector("#start:enabled");
  assert.match(await page.textContent("#sheet"), /takes that one's place in the player/);
  await page.click("#start");
  await soon(() => assert.equal(world.posted.length, 1), 100);
  await soon(() => assert.ok(tube() && tube() !== "oldvideo001"));
  assert.ok(!world.files.get("old").trashed);
  await world.close();
});

test("subtitles that the owner wrote stay when the machine is done listening", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit();
  await drop(page, ["alpha.mp4", [...FILM, 0, 0, 0, 8, ...Buffer.from("free")]]); // another size than the one that is there
  await press(page);
  await soon(async () => assert.ok(await page.evaluate(() => Boolean(window.hears))), 100);
  const { id } = [...world.files.values()].find(({ name }) => name === "alpha.mp4");
  await page.click("#sheet .x");
  await page.click(`[data-id="${id}"]`);
  await sleep(500);
  await page.click("#edit");
  await page.waitForSelector("#draft:not([disabled])", { state: "attached" });
  await page.evaluate(() => (document.querySelector("#words").open = true));
  await page.fill("#draft", "0:01.0 what I typed myself");
  await page.click("#keep");
  const subs = () => [...world.files.values()].filter(({ name, trashed }) => /subtitles/.test(name) && !trashed).map(({ body }) => String(body));
  await soon(() => assert.equal(subs().length, 1));
  await page.waitForFunction(() => !document.querySelector("#sheet").firstChild);
  await page.evaluate(() => hears());
  await sleep(1000);
  assert.equal(subs().length, 1);
  assert.match(subs()[0], /what I typed myself/);
  await world.close();
});

/* ---- YouTube is full for the day ---- */
const FULL = "uploadLimitExceeded";
const inDrive = (world, name) => [...world.files.values()].filter((file) => file.name === name && !file.trashed);
const kept = (page, name) => page.evaluate((name) => JSON.parse(localStorage[`clip-drop fit ${name}`] ?? "null"), name);
const shelf = (page) => page.evaluate(async () => {
  const names = [];
  for await (const name of (await (await navigator.storage.getDirectory()).getDirectoryHandle("clip-drop-copies", { create: true })).keys()) names.push(name);
  return names;
});
// Hours go by.
const nextDay = (page) => page.evaluate(() => (localStorage["clip-drop fit full"] = JSON.stringify({ ...JSON.parse(localStorage["clip-drop fit full"]), until: 1 })));
const wake = (page) => page.evaluate(() => dispatchEvent(new Event("online")));
const enterOwner = async (page) => {
  await enter(page);
  await sleep(300);
};
// alpha was refused, is in Drive, and waits. Gives the page it was dropped on.
async function waits(world, ...files) {
  world.refuses = FULL;
  const page = await world.visit();
  const all = files.length ? files : [["alpha.mp4", "aaaaaaaaaa"]];
  await drop(page, ...all);
  await press(page);
  await soon(async () => assert.equal(Object.values(await kept(page, "left")).filter((one) => one.waits && one.page).length, all.length));
  return page;
}

test("full: the clip itself is in Drive and on the page right away, and that isn't called an error", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world);
  const [file, ...more] = inDrive(world, "alpha.mp4");
  assert.deepEqual([String(file.body), more.length, file.properties], ["aaaaaaaaaa", 0, undefined]);
  assert.deepEqual([world.begun, world.posted], [["alpha"], []]);
  const row = page.locator("#sheet [data-up]");
  await soon(async () => assert.match(await row.textContent(), /On your page\. Goes to YouTube later.*Try now.*Skip YouTube/s));
  assert.equal(await page.locator("#sheet .bad").count(), 0);
  await page.click("#sheet .x");
  await page.waitForSelector(`[data-id="${file.id}"]`);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("full: the others that were dropped with it aren't tried one by one", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"], ["gamma.mp4", "ggg"]);
  assert.equal(world.begun.length, 1);
  assert.deepEqual(["alpha.mp4", "beta.mp4", "gamma.mp4"].map((name) => inDrive(world, name).length), [1, 1, 1]);
  await sleep(500);
  assert.equal(await page.locator("#sheet .sending.bad").count(), 0);
  // And what gets its press meanwhile goes the same way.
  await page.click("#sheet .x");
  await drop(page, ["delta.mp4", "dddd"]);
  await press(page);
  await soon(() => assert.equal(inDrive(world, "delta.mp4").length, 1));
  await sleep(300);
  assert.equal(world.begun.length, 1);
  await world.close();
});

test("full in the middle: what is on YouTube stays, the rest waits", { skip }, async () => {
  const world = await uploads();
  let go;
  world.tubeWaits = new Promise((resolve) => (go = resolve));
  const page = await world.visit();
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"], ["gamma.mp4", "ggg"]);
  await press(page);
  await soon(() => assert.ok(world.begun.length)); // alpha was taken, and from now on nothing is
  world.refuses = FULL;
  go();
  await soon(() => assert.deepEqual([...world.posted, ...["alpha.mp4", "beta.mp4", "gamma.mp4"].map((name) => inDrive(world, name)[0]?.size)].slice(-3), ["10", "12", "3"]));
  await soon(async () => assert.equal(Object.values(await kept(page, "left")).every((one) => one.waits && one.page), true));
  assert.ok(world.posted.includes("alpha"));
  assert.ok(inDrive(world, "alpha.mp4")[0].properties.youtube);
  assert.ok(world.begun.length <= world.posted.length + 2, "two at most were on their way when it closed");
  await world.close();
});

test("full while the one before is getting its place on the page: that one gets one place", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit();
  let asks = 0;
  world.hold = (ask, url) => {
    if (url.pathname === "/drive/v3/files" && ask.method === "POST") return 1500;
    if (!url.pathname.startsWith("/upload/youtube") || ask.method !== "POST" || !asks++) return 0;
    setTimeout(() => (world.refuses = FULL), 700);
    return 800; // by then alpha is on YouTube, and not in the list yet
  };
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"]);
  await press(page);
  await sleep(2500);
  await soon(async () => assert.deepEqual(await left(page), ["beta.mp4"]));
  await soon(() => assert.deepEqual(["alpha.mp4", "beta.mp4"].map((name) => inDrive(world, name).map(({ size }) => size)), [["10"], ["12"]]));
  assert.deepEqual(world.posted, ["alpha"]);
  await world.close();
});

test("full only once all of it was sent: the same", { skip }, async () => {
  const world = await uploads();
  world.refusesLate = FULL;
  const page = await world.visit();
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await soon(() => assert.equal(inDrive(world, "alpha.mp4").length, 1));
  await soon(async () => assert.match(await page.textContent("#sheet"), /Goes to YouTube later/));
  await world.close();
});

test("closed and opened the next day, it goes up by itself with its title and its choices, and once", { skip }, async () => {
  const world = await uploads();
  world.refuses = FULL;
  const first = await world.visit();
  await drop(first, ["alpha.mp4", "aaaaaaaaaa"]);
  await first.waitForSelector("#start:enabled");
  await sleep(500);
  await first.fill("#posttitle", "My best one");
  await first.click('[data-how="public"]');
  await first.check("#howkids");
  await first.click("#start");
  await soon(async () => assert.ok(Object.values(await kept(first, "left"))[0]?.page));
  const [{ id }] = inDrive(world, "My best one.mp4");
  await first.click("#sheet .x");
  await nextDay(first);
  await first.close({ runBeforeUnload: false });
  world.refuses = "";
  const page = await world.visit("?owner");
  await sleep(700);
  assert.deepEqual(world.posted, [], "nothing goes before the owner is in");
  const looked = world.asked.filter((one) => one.id === id).length; // the player gets the newest clip ready, as ever
  await enterOwner(page);
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["My best one"], []]));
  assert.deepEqual([world.sent[0].status.privacyStatus, world.sent[0].status.selfDeclaredMadeForKids, world.sent[0].body], ["public", true, "a copy"]);
  assert.equal(await page.evaluate(() => window.wanted), undefined, "the copy from yesterday was used");
  assert.deepEqual(await shelf(page), []);
  assert.equal(world.asked.filter((one) => one.id === id).length, looked, "nothing came from Drive");
  assert.equal(inDrive(world, "My best one.mp4").length, 1);
  assert.equal(world.files.get(id).properties.youtube, "video000001");
  assert.equal(String(world.files.get(id).body), "aaaaaaaaaa");
  assert.equal(await kept(page, "full"), null);
  await wake(page);
  await sleep(500);
  assert.equal(world.posted.length, 1);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("a page that stays open sends them on its own, one after the other", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"]);
  await wake(page);
  await sleep(400);
  assert.equal(world.begun.length, 1, "not before the time has come");
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha", "beta"], []]));
  await soon(async () => assert.match(await page.textContent("#sheet"), /On your page and YouTube.*On your page and YouTube/s));
  await world.close();
});

test("still full the next day: one try, and the wait goes on", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"]);
  await nextDay(page);
  await wake(page);
  await soon(() => assert.equal(world.begun.length, 2));
  await soon(async () => assert.ok((await kept(page, "full")).until > Date.now() + 3600e3));
  await wake(page);
  await sleep(500);
  assert.deepEqual([world.begun.length, world.posted], [2, []]);
  assert.deepEqual(await left(page), ["alpha.mp4", "beta.mp4"]);
  assert.equal(await page.locator("#sheet .sending.bad").count(), 0);
  assert.equal((await shelf(page)).length >= 1, true);
  assert.equal(inDrive(world, "alpha.mp4")[0].properties?.posting, undefined, "and no other device is kept from it");
  await world.close();
});

test("two tabs send it once", { skip }, async () => {
  const world = await uploads();
  const one = await waits(world);
  const two = await world.visit("?owner");
  await enterOwner(two);
  world.refuses = "";
  let go;
  world.tubeWaits = new Promise((resolve) => (go = resolve));
  await nextDay(one);
  await Promise.all([wake(one), wake(two)]);
  await soon(() => assert.equal(world.begun.length, 2)); // yesterday's and this one
  await wake(two);
  await sleep(2500);
  go();
  await soon(async () => assert.deepEqual([world.posted, await left(one), await left(two)], [["alpha"], [], []]));
  await Promise.all([wake(one), wake(two)]);
  await sleep(500);
  assert.equal(world.begun.length, 2);
  await world.close();
});

test("the copy is gone: it is made again, from the clip folder first", { skip }, async () => {
  const world = await uploads();
  const first = await waits(world);
  const [{ id }] = inDrive(world, "alpha.mp4");
  await first.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry("clip-drop-copies", { recursive: true });
    const folder = await root.getDirectoryHandle("obs", { create: true });
    const out = await (await folder.getFileHandle("alpha.mp4", { create: true })).createWritable();
    await out.write("aaaaaaaaaa");
    await out.close();
    await new Promise((resolve) => {
      const ask = indexedDB.open("clip-drop desk", 1);
      ask.onupgradeneeded = () => ask.result.createObjectStore("kept");
      ask.onsuccess = () => (ask.result.transaction("kept", "readwrite").objectStore("kept").put(folder, "folder").onsuccess = resolve);
    });
  });
  await nextDay(first);
  await first.close({ runBeforeUnload: false });
  world.refuses = "";
  const page = await world.visit("?owner");
  await sleep(700);
  const looked = world.asked.filter((one) => one.id === id).length;
  await enterOwner(page);
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  assert.equal(await page.evaluate(() => wanted.length), 1);
  assert.equal(world.asked.filter((one) => one.id === id).length, looked, "nothing came from Drive");
  await world.close();
});

test("no copy and no folder: from Drive, once", { skip }, async () => {
  const world = await uploads();
  const first = await waits(world);
  const [{ id }] = inDrive(world, "alpha.mp4");
  await first.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry("clip-drop-copies", { recursive: true }));
  await nextDay(first);
  await first.close({ runBeforeUnload: false });
  world.refuses = "";
  const page = await world.visit("?owner");
  await enterOwner(page);
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  assert.ok(world.asked.filter((one) => one.id === id).length <= 2);
  assert.equal(world.files.get(id).properties.youtube, "video000001");
  await world.close();
});

test("on a phone nothing comes from Drive by itself, only after a tap", { skip }, async () => {
  const world = await uploads();
  const first = await waits(world);
  const [{ id }] = inDrive(world, "alpha.mp4");
  await first.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry("clip-drop-copies", { recursive: true }));
  await nextDay(first);
  await first.close({ runBeforeUnload: false });
  world.refuses = "";
  await world.context.addInitScript(() => {
    const real = matchMedia;
    window.matchMedia = (query) => (query === "(pointer: coarse)" ? { matches: true, addEventListener() {} } : real(query));
  });
  const page = await world.visit("?owner");
  await sleep(700);
  const looked = world.asked.filter((one) => one.id === id).length;
  await enterOwner(page);
  await sleep(1500);
  assert.deepEqual([world.posted, world.asked.filter((one) => one.id === id).length], [[], looked]);
  await page.click("#add");
  await sleep(500);
  await page.click("#sheet [data-up] button >> text=Try now");
  await soon(() => assert.deepEqual(world.posted, ["alpha"]), 100);
  await world.close();
});

test("closed before YouTube's answer came: the video is found, not sent again", { skip }, async () => {
  const world = await uploads();
  const first = await waits(world);
  world.refuses = "";
  world.silent = true;
  await nextDay(first);
  await wake(first);
  await soon(() => assert.equal(world.posted.length, 1));
  await first.close({ runBeforeUnload: false });
  const page = await world.visit("?owner");
  await enterOwner(page);
  await soon(async () => assert.deepEqual(await left(page), []));
  assert.equal(world.posted.length, 1);
  assert.equal(inDrive(world, "alpha.mp4")[0].properties.youtube, "video000001");
  await world.close();
});

test("the same without the copy", { skip }, async () => {
  const world = await uploads();
  const first = await waits(world);
  world.refuses = "";
  world.silent = true;
  await nextDay(first);
  await wake(first);
  await soon(() => assert.equal(world.posted.length, 1));
  await first.close({ runBeforeUnload: false });
  const other = await world.visit();
  await other.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry("clip-drop-copies", { recursive: true }));
  await other.close({ runBeforeUnload: false });
  const page = await world.visit("?owner");
  await enterOwner(page);
  await soon(async () => assert.deepEqual(await left(page), []));
  assert.deepEqual([world.posted.length, world.begun.length], [1, 2]);
  await world.close();
});

test("half a video from a copy that is gone isn't filled up with another copy", { skip }, async () => {
  const world = await uploads();
  const first = await waits(world);
  world.refuses = "";
  let go;
  world.tubeWaits = new Promise((resolve) => (go = resolve)); // its bytes never all arrive
  await nextDay(first);
  await wake(first);
  await soon(async () => assert.ok(Object.values(await kept(first, "left"))[0].session));
  const old = Object.values(await kept(first, "left"))[0].session;
  await first.close({ runBeforeUnload: false });
  const other = await world.visit();
  await other.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry("clip-drop-copies", { recursive: true }));
  world.refuses = FULL;
  await other.click("#add"); // Google's window comes with a press
  await sleep(500);
  await other.click("#sheet [data-up] button >> text=Try now");
  await soon(async () => assert.ok((await kept(other, "full"))?.until > Date.now()), 100);
  const now = Object.values(await kept(other, "left"))[0];
  assert.ok(now.copy && now.session !== old, "the new copy has nothing to do with the old upload");
  go();
  await world.close();
});

test("another device got it there first, or is at it", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"]);
  inDrive(world, "alpha.mp4")[0].properties = { youtube: "fromphone01" };
  inDrive(world, "beta.mp4")[0].properties = { posting: `phone ${Date.now()}` };
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await soon(async () => assert.deepEqual(await left(page), ["beta.mp4"]));
  await sleep(2500);
  assert.deepEqual([world.posted, inDrive(world, "alpha.mp4")[0].properties.youtube], [[], "fromphone01"]);
  assert.equal(await page.locator("#sheet .sending.bad").count(), 0);
  await world.close();
});

test("Skip YouTube ends the wait and leaves the clip where it is", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world);
  await page.click("#sheet [data-skip]");
  await soon(async () => assert.deepEqual([await left(page), await shelf(page)], [[], []]));
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await sleep(500);
  assert.deepEqual([world.posted, inDrive(world, "alpha.mp4").length, inDrive(world, "alpha.mp4")[0].properties], [[], 1, undefined]);
  await world.close();
});

test("Try now asks YouTube at once, whatever the clock says", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world);
  await page.click("#sheet [data-up] button >> text=Try now");
  await soon(() => assert.equal(world.begun.length, 2));
  await soon(async () => assert.match(await page.textContent("#sheet"), /Goes to YouTube later/));
  world.refuses = "";
  await page.click("#sheet [data-up] button >> text=Try now");
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  await world.close();
});

test("Stop on one that is being made again puts it back in line, and Try now works after it", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world);
  await page.evaluate(async () => {
    window.makesFor = 3000;
    await (await navigator.storage.getDirectory()).removeEntry("clip-drop-copies", { recursive: true });
  });
  world.refuses = "";
  const press = (word) => page.click(`#sheet [data-up] button >> text=${word}`);
  await press("Try now");
  await soon(async () => assert.match(await page.textContent("#sheet"), /Compressing/));
  await press("Stop");
  await soon(async () => assert.match(await page.textContent("#sheet"), /Goes to YouTube later/));
  await wake(page);
  await sleep(500);
  assert.deepEqual([world.posted, await left(page)], [[], ["alpha.mp4"]]);
  await sleep(3000); // Drive's part of it is long done, and the copy that was stopped as well
  assert.ok(await page.evaluate(() => dispatchEvent(new Event("beforeunload", { cancelable: true }))), "the page can be closed without a question");
  await page.evaluate(() => (window.makesFor = 0));
  await press("Try now");
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  await world.close();
});

test("a clip that was deleted meanwhile doesn't go up", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world);
  inDrive(world, "alpha.mp4")[0].trashed = true; // by another device
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await soon(async () => assert.deepEqual(await left(page), []));
  assert.equal(world.begun.length, 1);
  await world.close();
});

test("clips that are on the page without YouTube are left alone", { skip }, async () => {
  const world = await uploads(); // "old" is one of them
  const page = await world.visit("?owner");
  await enterOwner(page);
  await wake(page);
  await sleep(800);
  assert.deepEqual([world.begun, await kept(page, "left")], [[], null]);
  await world.close();
});

test("the original didn't get to Drive before the page was closed: the next visit asks for it", { skip }, async () => {
  const world = await uploads();
  world.refuses = FULL;
  world.driveStops = true;
  const first = await world.visit();
  await drop(first, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(first);
  await soon(async () => assert.ok(Object.values(await kept(first, "left"))[0]?.waits));
  await first.close({ runBeforeUnload: false });
  world.driveStops = false;
  const page = await world.visit();
  await soon(async () => assert.match(await page.textContent("#sheet"), /alpha isn't on your page yet/));
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await soon(() => assert.equal(inDrive(world, "alpha.mp4").length, 1));
  assert.equal(world.begun.length, 1);
  await world.close();
});

test("a clip on the page that is sent from there waits too, and a new video still takes the old one's place", { skip }, async () => {
  const world = await make([clip("old", 9, { properties: { youtube: "oldvideo001" } })], { owner: true });
  await world.context.addInitScript(MAKER);
  world.refuses = FULL;
  const page = await world.visit("?owner");
  await enter(page);
  const send = async () => {
    if (!/v=old/.test(page.url())) await page.click('[data-id="old"]');
    await sleep(500);
    await page.click("#edit");
    await page.click("#send");
  };
  await send();
  await page.click("#start:enabled");
  await soon(async () => assert.match(await page.textContent("#sheet"), /Goes to YouTube later/), 100);
  await page.click("#sheet .x");
  await send(); // pressed again: it shows the one that waits
  await soon(async () => assert.match(await page.textContent("#sheet"), /Goes to YouTube later/));
  assert.equal(world.begun.length, 1);
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await soon(() => assert.equal(world.files.get("old").properties.youtube, "video000001"), 100);
  assert.deepEqual([world.posted.length, await left(page)], [1, []]);
  assert.equal([...world.files.values()].filter(({ name, trashed }) => /\.mp4$/.test(name) && !trashed).length, 1);
  await world.close();
});

/* ---- the buttons go while something plays and nobody does anything (calm.mjs) ---- */
// YouTube's stand-in with a real frame, which keeps the mouse and the finger to itself as YouTube's does. frame.hits: presses that reached it.
const FRAMED = TUBE.replace("Object.assign(this, { events,", 'const frame = document.createElement("iframe"); spot.replaceWith(frame); frame.srcdoc = "<body style=height:100vh;margin:0 onclick=parent.hits=(parent.hits||0)+1>"; Object.assign(this, { events,');
const seenOf = (page, ...names) => page.evaluate((all) => all.map((name) => {
  let seen = 1;
  for (let one = document.querySelector(name); one; one = one.parentElement) seen *= getComputedStyle(one).opacity;
  return Math.round(seen * 10) / 10;
}), names);
const placesOf = (page, ...names) => page.evaluate((all) => all.map((name) => {
  const { x, y, width, height } = document.querySelector(name).getBoundingClientRect();
  return [x, y, width, height].map(Math.round).join();
}), names);
const goesIdle = (page, name = "#player") => page.waitForSelector(`${name}.idle`, { timeout: 6000 });
const isIdle = (page, name = "#player") => page.evaluate((one) => document.querySelector(one).classList.contains("idle"), name);
const said = (id, at) => ({ ...open(id), description: JSON.stringify({ note: "", comments: [{ at, text: "right here" }] }) });

test("on a computer a clip on YouTube is left alone, and a mouse in its picture brings the buttons back", { skip }, async () => {
  const world = await make([posted("a", 0), said("a", 3.2), clip("b", 1)]);
  await world.context.route(/iframe_api/, (route) => route.fulfill({ contentType: "text/javascript", body: FRAMED }));
  const page = await world.visit("?v=a");
  await page.mouse.move(640, 250, { steps: 3 });
  const all = ["#stage", "#tube", "#wave", "#play"];
  await sleep(900); // it has opened
  const before = await placesOf(page, ...all);
  await goesIdle(page);
  await sleep(700);
  assert.deepEqual(await seenOf(page, "#back", "#share", "#play", "#gear", ".since", "#length"), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(await seenOf(page, "#title", "#wave", "#now", "#tube"), [1, 1, 1, 1]);
  assert.deepEqual(await placesOf(page, ...all), before);
  await page.waitForSelector("#said:not([hidden])"); // a comment comes up at its moment all the same
  await soon(async () => assert.deepEqual(await seenOf(page, "#said"), [1]), 10);
  assert.equal(await isIdle(page), true);
  await page.mouse.move(660, 260, { steps: 3 });
  assert.equal(await isIdle(page), false);
  await page.mouse.click(660, 260);
  await sleep(100);
  assert.equal(await page.evaluate(() => window.hits), 1); // and the press after it is YouTube's
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("on a phone the first touch only brings the buttons back, over YouTube's picture too", { skip }, async () => {
  const world = await make([posted("a", 0), clip("b", 1)]);
  const context = await browser.newContext({ viewport: { width: 390, height: 739 }, hasTouch: true, isMobile: true });
  await context.route(/^https:\/\//, (route) => (/iframe_api/.test(route.request().url()) ? route.fulfill({ contentType: "text/javascript", body: FRAMED }) : route.abort()));
  const page = await context.newPage();
  await page.goto(`${world.home}?v=a`);
  await page.waitForFunction(() => document.querySelector("#play").ariaLabel === "Pause");
  const label = () => page.evaluate(() => document.querySelector("#play").ariaLabel);
  const [x, y] = await page.evaluate(() => { const box = document.querySelector("#tube").getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; });
  await goesIdle(page);
  await page.touchscreen.tap(x, y);
  await sleep(400);
  assert.deepEqual([await isIdle(page), await page.evaluate(() => window.hits ?? 0), await label()], [false, 0, "Pause"]);
  await page.touchscreen.tap(x, y);
  await sleep(100);
  assert.equal(await page.evaluate(() => window.hits), 1);
  await goesIdle(page);
  const pause = await page.evaluate(() => { const box = document.querySelector("#play").getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; });
  await page.touchscreen.tap(...pause);
  await sleep(400);
  assert.deepEqual([await isIdle(page), await label()], [false, "Pause"]);
  await page.touchscreen.tap(...pause);
  await sleep(100);
  assert.equal(await label(), "Play");
  await context.close();
  await world.close();
});

test("the gear, the volume and a sheet keep the buttons, a pause does, and closing leaves nothing behind", { skip }, async () => {
  const world = await make([clip("a", 0, { body: BIG, size: String(BIG.length), videoMediaMetadata: { durationMillis: "64000" } }), clip("b", 1)]);
  const page = await world.visit("?v=a");
  await goesIdle(page);
  await page.mouse.move(300, 300, { steps: 3 });
  for (const button of ["#gear", "#loud"]) {
    await page.click(button);
    await sleep(3000);
    assert.equal(await isIdle(page), false, button);
    await page.mouse.click(640, 30); // beside it, which puts it away
    await sleep(400);
  }
  await page.click("#play");
  await sleep(3000);
  assert.equal(await isIdle(page), false, "paused");
  await page.click("#play");
  await goesIdle(page);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("#player").hidden);
  assert.equal(await isIdle(page), false);
  await world.close();
});

test("an open beat keeps its cover, meters, title, time and wave, also when the next one begins", { skip }, async () => {
  const world = await make([...beat(0, ["x", wave(7)]), ...beat(1, ["y", wave(20)])]);
  const page = await world.visit("?tunes");
  await page.click(".tunerow .into");
  await page.waitForFunction(() => document.querySelector("#tplay").ariaLabel === "Pause");
  await sleep(700); // it has opened
  const stays = ["#art", "#meters", "#ttitle", "#tfacts", ".clock", "#twave"];
  const before = await placesOf(page, ...stays);
  await goesIdle(page, "#tune");
  await sleep(700);
  assert.deepEqual(await seenOf(page, ...stays), stays.map(() => 1));
  assert.deepEqual(await seenOf(page, "#tback", "#tshare", "#tprev", "#tplay", "#tnext", "#tloop", "#tsave"), [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(await placesOf(page, ...stays), before);
  const title = await page.textContent("#ttitle");
  await page.evaluate(() => { // whether they show for a moment in between
    window.shows = 0;
    new MutationObserver(() => document.querySelector("#tune").classList.contains("idle") || shows++).observe(document.querySelector("#tune"), { attributes: true });
  });
  await page.waitForFunction((was) => document.querySelector("#ttitle").textContent !== was, title, { timeout: 12000 });
  await sleep(500);
  assert.deepEqual([await isIdle(page, "#tune"), await page.evaluate(() => shows)], [true, 0]);
  await page.mouse.move(300, 300, { steps: 3 });
  assert.equal(await isIdle(page, "#tune"), false);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("the buttons beside play go to the next and the previous clip, and a clip that is on its way begins again first", { skip }, async () => {
  const world = await make([clip("a", 0), clip("b", 1), clip("c", 2)]);
  const page = await world.visit("?v=a");
  const at = () => page.evaluate(() => [new URL(location).searchParams.get("v"), document.querySelector("#player video:not(#spare)").currentTime < 2]);
  const press = async (button) => {
    await page.mouse.move(300 + Math.random() * 9, 300);
    await page.click(button);
    await sleep(900);
  };
  await sleep(500);
  await press("#next");
  assert.deepEqual(await at(), ["b", true]);
  await press("#prev");
  assert.deepEqual(await at(), ["a", true]);
  await page.waitForFunction(() => document.querySelector("#video").currentTime > 3.1 || document.querySelector("#spare").currentTime > 3.1, null, { timeout: 9000 });
  await press("#prev");
  assert.deepEqual(await at(), ["a", true]);
  await press("#prev");
  assert.deepEqual(await at(), ["c", true]); // the list goes round
  assert.deepEqual(world.wrong, []);
  await world.close();
});
