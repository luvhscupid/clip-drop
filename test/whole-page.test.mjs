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
  const facts = ({ body, ...file }) => ({ ...file, capabilities: { canTrash: !file.byHand, canAddChildren: true } }); // byHand: it came into Drive another way, so the owner's token doesn't show it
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
    const foreign = (file) => Boolean(ask.headers.authorization && file?.byHand);
    if (foreign(world.files.get(id))) return json({}, 404);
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
        if (ask.socket.destroyed) return; // the page broke it off, and half a video is none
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
      return json({ files: [...world.files.values()].filter((file) => !file.trashed && !foreign(file) && (!name || file.name === name)).map(facts) });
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
      if (ask.headers["sec-fetch-mode"] === "navigate") answer.setHeader("content-disposition", "attachment"); // as Google does it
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
    answer.end(/\.(html|m?js)$/.test(name) ? String(body).replaceAll("\\\n", "").replaceAll("https://www.googleapis.com/", world.home) : body);
  });
  server.on("connection", (line) => line.setMaxListeners(0));
  server.maxRequestsPerSocket = 1; // on a connection it has used before, the browser itself would ask again
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.add(server);
  world.home = `http://localhost:${server.address().port}/`;
  const context = (world.context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "dark" }));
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
        await (window.makes ?? sleep(window.makesFor ?? 0));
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
  await sleep(500); // a sheet takes no tap in its first moment
  await page.click("#send");
  await page.waitForSelector("#start:enabled");
  assert.match(await page.textContent("#sheet"), /takes that one's place in the player/);
  await sleep(500);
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
    await sleep(500);
    await page.click("#send");
    await sleep(500);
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
  await soon(async () => assert.deepEqual(await seenOf(page, "#title", "#wave", "#now", "#tube"), [0.4, 0.7, 0.4, 1])); // with the lights down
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

// The middle of it, or a place beside it.
const spotOf = (page, name, dx = 0.5, dy = 0.5) => page.evaluate(([one, dx, dy]) => { const box = document.querySelector(one).getBoundingClientRect(); return [box.x + box.width * dx, box.y + box.height * dy]; }, [name, dx, dy]);
const labelOf = (page, name = "#play") => page.evaluate((one) => document.querySelector(one).ariaLabel, name);

test("a click beside everything sends the buttons away at once, and the next one brings them back", { skip }, async () => {
  const world = await make([posted("a", 0), said("a", 9), clip("b", 1)]);
  await world.context.route(/iframe_api/, (route) => route.fulfill({ contentType: "text/javascript", body: FRAMED }));
  const page = await world.visit("?v=a");
  await sleep(900);
  for (const [x, y] of [[40, 300], [1240, 500], [640, 30]]) {
    await page.mouse.move(x, y, { steps: 3 });
    await sleep(300);
    await page.mouse.click(x, y);
    assert.equal(await isIdle(page), true, `${x}, ${y}`);
    await page.mouse.move(x + 6, y + 5); // the hand that lets go
    await sleep(600);
    assert.equal(await isIdle(page), true);
    assert.deepEqual(await seenOf(page, "#back", "#play", "#gear"), [0, 0, 0]);
    await page.mouse.click(x + 6, y + 5);
    assert.equal(await isIdle(page), false);
  }
  // What can be pressed does what it did, and the buttons stay for it.
  await page.mouse.click(...(await spotOf(page, "#wave", 0.2)));
  assert.equal(await isIdle(page), false);
  await page.click("#gear");
  assert.equal(await isIdle(page), false);
  await page.mouse.click(40, 300); // puts the gear away, and that is all
  await sleep(500);
  assert.deepEqual([await isIdle(page), await page.evaluate(() => document.querySelector("#player").classList.contains("geared"))], [false, false]);
  await page.mouse.click(...(await spotOf(page, "#tube")));
  await sleep(100);
  assert.deepEqual([await page.evaluate(() => window.hits), await isIdle(page)], [1, false]); // YouTube's own, which stops the clip there
  await page.click("#play");
  await soon(async () => assert.equal(await labelOf(page), "Play"));
  await page.mouse.click(40, 300);
  assert.equal(await isIdle(page), false); // paused: there is nothing to watch
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("a clip from Drive still stops and plays when it's pressed, and a click beside it sends the buttons away", { skip }, async () => {
  const world = await make([clip("a", 0, { body: BIG, size: String(BIG.length), videoMediaMetadata: { durationMillis: "64000" } }), clip("b", 1)]);
  const page = await world.visit("?v=a");
  await sleep(900);
  await page.mouse.click(...(await spotOf(page, "#stage")));
  await soon(async () => assert.equal(await labelOf(page), "Play"));
  await page.mouse.click(...(await spotOf(page, "#stage")));
  await soon(async () => assert.equal(await labelOf(page), "Pause"));
  assert.equal(await isIdle(page), false);
  await sleep(300);
  await page.mouse.click(30, 300);
  assert.deepEqual([await isIdle(page), await labelOf(page)], [true, "Pause"]);
  await world.close();
});

test("an open beat: a click or a tap on its cover or beside everything sends its buttons away", { skip }, async () => {
  for (const touch of [false, true]) {
    const world = await make([...beat(0, ["x", wave(40)]), ...beat(1, ["y", wave(20)])]);
    const context = await browser.newContext(touch ? { viewport: { width: 390, height: 739 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
    await context.route(/^https:\/\//, (route) => route.abort());
    const page = await context.newPage();
    const press = (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await page.goto(`${world.home}?tunes`);
    await (touch ? page.tap(".tunerow .into") : page.click(".tunerow .into"));
    await page.waitForFunction(() => document.querySelector("#tplay").ariaLabel === "Pause");
    await sleep(900);
    for (const place of [await spotOf(page, "#sleeve"), [touch ? 195 : 640, (await spotOf(page, "#tback"))[1]]]) {
      await press(...place);
      await sleep(80);
      assert.equal(await isIdle(page, "#tune"), true, `${touch} ${place}`);
      await sleep(600);
      assert.deepEqual(await seenOf(page, "#tback", "#tplay", "#tsave"), [0, 0, 0]);
      await press(...place);
      await sleep(400);
      assert.equal(await isIdle(page, "#tune"), false);
    }
    await press(...(await spotOf(page, "#tplay")));
    await sleep(100);
    assert.deepEqual([await labelOf(page, "#tplay"), await isIdle(page, "#tune")], ["Play", false]);
    await context.close();
    await world.close();
  }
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
  await soon(async () => assert.deepEqual(await seenOf(page, ...stays), [1, 1, 0.5, 0.5, 0.5, 0.5])); // with the lights down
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

const GLOW = small("g", "a.glow.txt", `glow2 0.5 ${"z".repeat(45 * 4)}`); // a bright one
const DARK = { mimeType: "application/x-clip-drop-glow" };
// How bright the light in the clip's colours is, from 0 to 255: in a lower corner, and right over the picture.
const lightAt = (page) => page.evaluate(() => {
  const lit = document.querySelector(".lit");
  const [stage, all] = [document.querySelector("#stage"), lit.parentElement];
  const at = (x, y) => Math.max(...lit.getContext("2d").getImageData(Math.min(lit.width - 1, Math.floor(x * lit.width)), Math.min(lit.height - 1, Math.floor(y * lit.height)), 1, 1).data.slice(0, 3));
  return [at(0, 1), at(0.5, (stage.offsetTop - 1) / all.offsetHeight)];
});
const themeOf = (page) => page.evaluate(() => document.querySelector("meta[name=theme-color]").content);

test("the lights go down round a clip that plays, and one move brings them back at once", { skip }, async () => {
  const world = await make([posted("a", 0), said("a", 6), { ...GLOW, ...DARK }, clip("b", 1)]);
  const page = await world.visit("?v=a");
  await page.waitForSelector(".lit.on");
  await sleep(900);
  const theme = await themeOf(page);
  const before = await lightAt(page);
  assert.ok(before[0] > 25, `${before}`);
  await goesIdle(page);
  await soon(async () => assert.ok((await lightAt(page))[0] <= 8));
  assert.ok((await lightAt(page))[1] >= before[1] * 0.95, "the picture's own light stays");
  assert.equal(await themeOf(page), "#000");
  await page.waitForSelector("#said:not([hidden])");
  await soon(async () => assert.deepEqual(await seenOf(page, "#said"), [1]), 10); // what is said is not dimmed
  await page.mouse.move(300, 700, { steps: 3 });
  await page.mouse.move(310, 700, { steps: 3 });
  await sleep(700);
  assert.deepEqual(await seenOf(page, "#title", "#wave", "#now", "#play"), [1, 1, 1, 1]);
  assert.deepEqual([await lightAt(page), await themeOf(page)], [before, theme]);
  await goesIdle(page);
  await sleep(1000); // half way down
  await page.keyboard.press("k"); // pauses, and a page that is paused is bright
  await sleep(700);
  assert.deepEqual([await lightAt(page), await seenOf(page, "#title")], [before, [1]]);
  await sleep(3000);
  assert.deepEqual([await lightAt(page), await themeOf(page)], [before, theme]);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("a clip that is left with the lights down leaves none of it behind", { skip }, async () => {
  const world = await make([posted("a", 0), { ...GLOW, ...DARK }, clip("b", 1), ...beat(0, ["x", wave(20)])]);
  const page = await world.visit();
  const theme = await themeOf(page);
  await page.click('[data-id="a"]');
  await goesIdle(page);
  await sleep(2300);
  await page.goBack();
  await page.waitForFunction(() => document.querySelector("#player").hidden);
  assert.equal(await themeOf(page), theme);
  await page.click('[data-id="a"]');
  await page.waitForSelector(".lit.on");
  await sleep(300);
  assert.ok((await lightAt(page))[0] > 25);
  await world.close();
});

test("a clip whose colours aren't known goes dark as well, and so does a beat, around its cover", { skip }, async () => {
  const world = await make([clip("a", 0, { body: BIG, size: String(BIG.length), videoMediaMetadata: { durationMillis: "64000" } }), ...beat(0, ["x", wave(20)])]);
  const veil = (page, name) => page.evaluate((one) => Number(getComputedStyle(document.querySelector(`${one} .glows`), "::after").opacity), name);
  const page = await world.visit("?v=a");
  assert.equal(await veil(page, "#player"), 0);
  await goesIdle(page);
  await soon(async () => assert.equal(await veil(page, "#player"), 1));
  await page.mouse.move(300, 700, { steps: 3 });
  await page.mouse.move(310, 700, { steps: 3 });
  await soon(async () => assert.equal(await veil(page, "#player"), 0), 6);
  await page.goto(`${world.home}?tunes`);
  await page.waitForSelector(".tunerow .into");
  const theme = await themeOf(page);
  await page.click(".tunerow .into");
  await page.waitForFunction(() => document.querySelector("#tplay").ariaLabel === "Pause");
  assert.equal(await veil(page, "#tune"), 0);
  await goesIdle(page, "#tune");
  await soon(async () => assert.equal(await veil(page, "#tune"), 1));
  assert.deepEqual([await seenOf(page, "#art", "#meters"), await themeOf(page)], [[1, 1], "#000"]);
  await page.mouse.move(300, 300, { steps: 3 });
  await soon(async () => assert.equal(await veil(page, "#tune"), 0), 6);
  await goesIdle(page, "#tune");
  await page.goBack();
  await page.waitForFunction(() => document.querySelector("#tune").hidden);
  assert.equal(await themeOf(page), theme);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("in Chrome on an iPhone the page sinks to the gray of its bars, in a light theme to white with dark words, and in full screen to black", { skip }, async () => {
  const world = await make([posted("a", 0), { ...GLOW, ...DARK }, clip("b", 1), ...beat(0, ["x", wave(20)])]);
  const phone = await browser.newContext({ viewport: { width: 390, height: 672 }, colorScheme: "dark", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/158.0.7200.50 Mobile/15E148 Safari/604.1" });
  await phone.route(/^https:\/\//, (route) => (/iframe_api/.test(route.request().url()) ? route.fulfill({ contentType: "text/javascript", body: TUBE }) : route.abort()));
  const page = await phone.newPage();
  const look = (name) => page.evaluate((one) => {
    const [style, title, bar] = [one, `${one} h2`, `${one} .wave svg`].map((each) => getComputedStyle(document.querySelector(each)));
    return [style.backgroundColor, title.color, bar.fill, document.querySelector("meta[name=theme-color]").content];
  }, name);
  const GRAY = ["rgb(52, 55, 57)", "rgb(255, 255, 255)", "rgb(255, 255, 255)", "#343739"];
  const PAPER = ["rgb(255, 255, 255)", "rgb(29, 26, 23)", "rgb(29, 26, 23)", "#fff"];
  for (const [name, address, opens] of [["#player", "", '[data-id="a"]'], ["#tune", "?tunes", ".tunerow .into"]]) {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`${world.home}${address}`);
    await page.click(opens);
    await sleep(1500);
    const before = await look(name);
    await goesIdle(page, name);
    await soon(async () => assert.deepEqual(await look(name), GRAY, name));
    await page.emulateMedia({ colorScheme: "light" }); // the phone changes its theme while it plays
    await soon(async () => assert.deepEqual(await look(name), PAPER, name));
    if (name === "#player") await soon(async () => assert.ok((await lightAt(page))[0] >= 246));
    await page.mouse.move(300, 300, { steps: 3 });
    await page.mouse.move(310, 300, { steps: 3 });
    await sleep(700);
    assert.deepEqual(await look(name), before, `${name} comes back as it was`);
  }
  await page.goto(`${world.home}?v=a`);
  await page.waitForSelector(".lit.on");
  await page.evaluate(() => document.querySelector("#player").classList.add("full", "tubed"));
  await goesIdle(page);
  await sleep(2100);
  const [back, title, bar] = await look("#player");
  assert.deepEqual([back, title, bar], ["rgb(0, 0, 0)", "rgb(255, 255, 255)", "rgb(255, 255, 255)"]);
  assert.deepEqual(world.wrong, []);
  await phone.close();
  await world.close();
});

// What an iPhone's Safari paints its own bars in, by the rules in WebKit (LocalFrameView::fixedContainerEdges, Safari 26): it
// looks at what is fixed in the middle of an edge. Of something as large as the screen it takes the colour once and keeps it
// for as long as it is there. Of a strip along the edge it takes the colour anew each time that is painted.
const watchBars = (page) => page.evaluate(() => {
  const through = document.head.appendChild(document.createElement("style"));
  through.textContent = "*{pointer-events:auto!important}";
  window.bars = {};
  const like = (one, all) => (one < all * 0.9 ? "less" : one < all * 1.05 ? "same" : "more");
  const look = (edge, y) => {
    let colour;
    for (let el = document.elementFromPoint(innerWidth / 2, y); el; el = el.parentElement) {
      const [style, box] = [getComputedStyle(el), el.getBoundingClientRect()];
      const [wide, high] = [like(box.width, innerWidth - 8), like(box.height, innerHeight - 8)];
      if (box.height > 10 && wide !== "less" && style.backgroundColor !== "rgba(0, 0, 0, 0)") colour ??= style.backgroundColor;
      if (!["fixed", "sticky"].includes(style.position) || wide === "less" || high === "more") continue;
      if (high === "less" || !bars[edge]) bars[edge] = colour;
      return;
    }
    delete bars[edge];
  };
  (function again() {
    through.disabled = false;
    look("top", 4);
    look("low", innerHeight - 4);
    through.disabled = true;
    requestAnimationFrame(again);
  })();
});
test("a phone's own bars go dark with the page, and come back with it", { skip }, async () => {
  const world = await make([posted("a", 0), { ...GLOW, ...DARK }, clip("b", 1), ...beat(0, ["x", wave(20)])]);
  const page = await world.visit();
  const seen = () => page.evaluate(() => [bars.top, bars.low]);
  const groundOf = (name) => page.evaluate((one) => getComputedStyle(document.querySelector(one)).backgroundColor, name);
  for (const [name, tab, opens] of [["#player", "", '[data-id="a"]'], ["#tune", "?tunes", ".tunerow .into"]]) {
    if (tab) await page.goto(`${world.home}${tab}`);
    await page.waitForSelector(opens);
    await watchBars(page);
    await page.click(opens);
    await sleep(1500); // it has opened, and has its own colour
    const ground = await groundOf(name);
    assert.notEqual(ground, "rgb(0, 0, 0)");
    assert.deepEqual(await seen(), [ground, ground], name);
    const covered = await page.evaluate((one) => [4, innerHeight - 4].map((y) => document.elementFromPoint(innerWidth / 2, y).closest(".edge")), name);
    assert.deepEqual(covered, [null, null]); // a finger goes through what is there for the bars
    await goesIdle(page, name);
    await soon(async () => assert.deepEqual(await seen(), ["rgb(0, 0, 0)", "rgb(0, 0, 0)"], name));
    await page.mouse.move(300, 300, { steps: 3 });
    await page.mouse.move(310, 300, { steps: 3 });
    await sleep(900);
    assert.deepEqual(await seen(), [ground, ground], name);
  }
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("on a phone the light comes out of the black softly under the bar with the time, and nowhere else", { skip }, async () => {
  const world = await make([posted("a", 0), { ...GLOW, ...DARK }, clip("b", 1)]);
  const top = (page) => page.evaluate(() => { const { content, opacity } = getComputedStyle(document.querySelector("#player .glows"), "::before"); return content === "none" ? null : Number(opacity); });
  const context = await browser.newContext({ viewport: { width: 390, height: 739 }, hasTouch: true, isMobile: true });
  await context.route(/^https:\/\//, (route) => (/iframe_api/.test(route.request().url()) ? route.fulfill({ contentType: "text/javascript", body: FRAMED }) : route.abort()));
  const page = await context.newPage();
  await page.goto(`${world.home}?v=a`);
  assert.equal(await top(page), 0);
  await goesIdle(page);
  await soon(async () => assert.equal(await top(page), 1));
  await page.touchscreen.tap(200, 600);
  await soon(async () => assert.equal(await top(page), 0), 6);
  await context.close();
  const computer = await world.visit("?v=a");
  assert.equal(await top(computer), null);
  await world.close();
});

test("who wants less movement keeps the lights, and a clip from Drive in full screen its words", { skip }, async () => {
  const world = await make([clip("a", 0, { body: BIG, size: String(BIG.length), videoMediaMetadata: { durationMillis: "64000" } }), { ...GLOW, ...DARK }]);
  const page = await world.visit("?v=a");
  await page.click("#full");
  await page.waitForSelector("#player.full");
  await goesIdle(page);
  await sleep(2200);
  assert.deepEqual(await seenOf(page, "#wave", "#now", "#play"), [1, 1, 0]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${world.home}?v=a`);
  await page.waitForSelector(".lit.on");
  await sleep(500);
  const [before, theme] = [await lightAt(page), await themeOf(page)];
  await goesIdle(page);
  await sleep(2500);
  assert.deepEqual([await isIdle(page), await seenOf(page, "#title", "#wave", "#now", "#play"), await lightAt(page), await themeOf(page)], [true, [1, 1, 1, 0], before, theme]);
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

/* ---- Dec 31, 2026 ---- */
const film = (page) => page.evaluate(() => {
  const one = [...document.querySelectorAll("#player video")].find((some) => some.getAttribute("src"));
  return { plays: Boolean(one) && !one.paused, muted: one?.muted, loud: one?.volume, at: one?.currentTime };
});
const which = (page) => page.evaluate(() => new URL(location).searchParams.get("v"));

test("the wheel goes to the next clip also beside the picture of the first one that is opened", { skip }, async () => {
  const world = await make([clip("a", 0), clip("b", 1)]);
  const page = await world.visit();
  await page.click("[data-id=a]");
  await sleep(900); // the buttons have risen
  await page.hover("#title");
  await page.mouse.wheel(0, 120);
  await soon(async () => assert.equal(await which(page), "b"), 20);
  await world.close();
});

test("on an iPhone a press in YouTube's menu gets there, also when our buttons have gone meanwhile", { skip }, async () => {
  const world = await make([posted("a", 0)]);
  await world.context.addInitScript(() => {
    delete Element.prototype.requestFullscreen; // as there
    window.hits = 0;
    addEventListener("message", ({ data }) => data === "hit" && hits++);
  });
  await world.context.route(/iframe_api/, (route) => route.fulfill({ contentType: "text/javascript", body: TUBE.replace("Object.assign(this,", `spot.replaceWith(Object.assign(document.createElement("iframe"), { srcdoc: "<body style='height:100vh;margin:0' onclick='parent.postMessage(\\"hit\\", \\"*\\")'>" })); Object.assign(this,`) }));
  const page = await world.visit("?v=a");
  await sleep(500);
  const box = await page.locator("#stage").boundingBox();
  const press = async (hits) => {
    await page.mouse.down();
    await page.mouse.up();
    await soon(async () => assert.equal(await page.evaluate(() => hits), hits), 5);
  };
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await press(1);
  await goesIdle(page); // they go as ever
  await sleep(300);
  await press(2);
  assert.equal(await isIdle(page), true);
  await world.close();
});

test("where even a clip without sound may not begin by itself, Play starts it with sound", { skip }, async () => {
  const world = await make([clip("a")]);
  await world.context.addInitScript(() => { // Low Power Mode
    const play = HTMLMediaElement.prototype.play;
    window.refused = 0;
    let tap = -Infinity; // the robot's every question counts as one for the browser
    addEventListener("pointerup", () => (tap = performance.now()), true);
    HTMLMediaElement.prototype.play = function () {
      return performance.now() - tap < 1000 ? play.call(this) : (refused++, Promise.reject(new DOMException("no", "NotAllowedError")));
    };
  });
  const page = await world.visit("?v=a");
  await page.waitForFunction(() => refused === 2); // with sound and without
  assert.equal((await film(page)).plays, false);
  await page.click("#play");
  await soon(async () => assert.equal((await film(page)).plays, true));
  assert.equal((await film(page)).muted, false);
  await world.close();
});

test("Play beside the bar of a sound under Files can be pressed", { skip }, async () => {
  const sound = wave(20);
  const world = await make([{ id: "s", name: "loop.wav", mimeType: "audio/wav", createdTime: day(0), size: String(sound.length), body: sound }]);
  const page = await world.visit("?files");
  await page.click("[data-file=s]");
  await sleep(600);
  const centre = async (where) => {
    const box = await page.locator(where).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.click(...await centre("#listen"));
  await soon(async () => assert.ok(await page.evaluate(() => sounds.some((one) => !one.paused && one.currentTime > 0.2))), 20);
  await page.mouse.click(...await centre("#beat"));
  await soon(async () => assert.ok(await page.evaluate(() => sounds.some((one) => one.currentTime > 9))), 20);
  await world.close();
});

test("the keyboard goes on in the clip that was opened, and in the bar after a search", { skip }, async () => {
  const world = await make([clip("a", 0), clip("b", 1)]);
  const page = await world.visit();
  const focus = () => page.evaluate(() => [document.activeElement.id, getComputedStyle(document.activeElement).outlineStyle]);
  await page.focus("[data-id=a]");
  await page.keyboard.press("Enter");
  await soon(async () => assert.equal((await film(page)).plays, true));
  assert.deepEqual(await focus(), ["player", "none"]);
  await page.keyboard.press("Space");
  await soon(async () => assert.equal((await film(page)).plays, false));
  assert.equal(await which(page), "a", "it stops, and doesn't leave");
  await page.keyboard.press("Tab");
  assert.equal((await focus())[0], "back");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement.dataset.id === "a");
  await page.click("#search");
  await page.keyboard.press("Escape");
  assert.deepEqual(await focus(), ["dock", "none"]);
  await world.close();
});

test("the buttons for sound and subtitles keep one name, and say whether they are on", { skip }, async () => {
  const text = "WEBVTT\n\n00:00.000 --> 00:02.000\nhello\n";
  const world = await make([clip("a"), { id: "w", name: "a.subtitles.vtt", mimeType: "text/vtt", createdTime: day(0), size: String(text.length), description: text }]);
  const page = await world.visit("?v=a");
  const says = (id) => page.evaluate((one) => ["aria-label", "aria-pressed"].map((name) => document.getElementById(one).getAttribute(name)), id);
  await page.click("#gear");
  for (const [id, name] of [["mute", "Sound"], ["cc", "Subtitles"]]) {
    const [, was] = await says(id);
    assert.deepEqual(await says(id), [name, was]);
    await page.click(`#${id}`);
    await soon(async () => assert.deepEqual(await says(id), [name, was === "true" ? "false" : "true"]), 20);
  }
  await world.close();
});

test("a clip whose sound was pulled down to nothing comes back as loud as before", { skip }, async () => {
  const world = await make([clip("a")]);
  const page = await world.visit("?v=a");
  await sleep(500);
  await page.click("#loud");
  await sleep(300);
  const box = await page.locator("#level").boundingBox();
  const drag = async (from, to) => {
    const x = (part) => box.x + 8 + (box.width - 16) * part;
    await page.mouse.move(x(from), box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(x(to) - (to ? 0 : 20), box.y + box.height / 2, { steps: 50 });
    await page.mouse.up();
  };
  await drag(1, 0.5);
  const { loud } = await film(page);
  assert.ok(loud > 0.15 && loud < 0.35, `${loud}`);
  await drag(0.5, 0);
  assert.equal((await film(page)).muted, true);
  await page.keyboard.press("m");
  const now = await film(page);
  assert.deepEqual([now.muted, now.loud], [false, loud]);
  await page.keyboard.press("m");
  await page.reload();
  await page.waitForFunction(() => window.clipsReady);
  assert.equal(await page.evaluate(() => document.querySelector("#video").volume), loud);
  await world.close();
});

test("the address stays that of the clip on the screen when the way back is called off", { skip }, async () => {
  const world = await make([clip("a", 0), clip("b", 1)], { owner: true });
  const page = await world.visit();
  await page.click("[data-id=a]");
  await sleep(800);
  await page.keyboard.press("ArrowDown");
  await soon(async () => assert.equal(await which(page), "b"));
  await sleep(500);
  await page.click("#edit");
  await page.waitForSelector("#enter, #fresh");
  await sleep(500);
  if (await page.locator("#enter").count()) await page.click("#enter");
  await page.waitForSelector("#fresh");
  await page.click("#fresh");
  await page.keyboard.type("words");
  await page.goBack();
  await page.click("#sheet .sure .w");
  assert.deepEqual([await which(page), await page.inputValue("#fresh")], ["b", "words"]);
  await world.close();
});

test("a search shows what is there: not what was just deleted, and what has just come", { skip }, async () => {
  const pack = (id) => ({ id, name: `pack ${id}.zip`, mimeType: "application/zip", createdTime: day(0), size: "9", body: Buffer.alloc(9) });
  const world = await make([pack("one"), pack("two")], { owner: true });
  const page = await world.visit("?files");
  await page.click("#search");
  await page.keyboard.type("pack");
  const found = () => page.evaluate(() => [...document.querySelectorAll("#view [data-file]")].map((one) => one.dataset.file).sort());
  await soon(async () => assert.deepEqual(await found(), ["one", "two"]));
  world.files.set("three", pack("three"));
  await page.click("[data-file=one]");
  await sleep(500);
  await page.click("#drop");
  await page.waitForSelector("#enter, #gone");
  await sleep(500);
  if (await page.locator("#enter").count()) await page.click("#enter");
  await page.waitForSelector("#gone:enabled");
  await sleep(500);
  await page.click("#gone");
  await soon(async () => assert.deepEqual(await found(), ["three", "two"]), 30);
  assert.equal(await page.inputValue("#words"), "pack");
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("who comes back by a link sees the clip's new title, not the one from the last visit", { skip }, async () => {
  const world = await make([clip("a")]);
  await (await world.visit()).close();
  world.files.set("a", { ...world.files.get("a"), name: "Ace on the roof.mp4" });
  const page = await world.visit("?v=a");
  await soon(async () => assert.equal(await page.textContent("#title"), "Ace on the roof"), 20);
  assert.match(await page.title(), /^Ace on the roof/);
  await world.close();
});

test("a beat that was found on Clips keeps its colour when the new list comes, and the way back leads to the search", { skip }, async () => {
  const world = await make([clip("a", 0, { thumbnailLink: "https://lh3.googleusercontent.com/a=s220" }), ...beat(1, ["x", wave(20)])]);
  await (await world.visit()).close();
  world.files.set("b", clip("b", 5));
  world.hold = (ask, url) => (url.pathname === "/drive/v3/files" ? 3000 : 0); // it comes once the beat is open
  const page = await world.visit();
  const ground = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--ground"));
  const clips = await ground();
  await page.click("#search");
  await page.keyboard.type("beat");
  await page.click(".tunerow .into");
  await page.waitForFunction(() => document.querySelector("#tune")?.hidden === false);
  const beats = await ground();
  assert.notEqual(beats, clips);
  await soon(async () => assert.equal(await page.evaluate(() => JSON.parse(localStorage["clip-drop list"]).length), 4));
  await sleep(300);
  assert.equal(await ground(), beats);
  await page.click("#tback");
  assert.deepEqual([await page.inputValue("#words"), await page.locator(".tunerow").count()], ["beat", 1]);
  await soon(async () => assert.equal(await ground(), clips), 20);
  await world.close();
});

/* ---- the owner and the comments server ---- */
// The owner's PC with the sign-in server, which gives the note that the comments server wants. told: what that one heard from
// the owner. world.open: the places that are open there. world.deaf: it answers nothing useful, or with "never" nothing at all.
async function known(files, opened = []) {
  const world = await make(files, { comments: true, owner: true });
  Object.assign(world, { told: [], open: new Set(opened), deaf: false });
  const { context, home } = world;
  await context.addInitScript(() => {
    const base = indexedDB.open("clip-drop owner", 1);
    base.onupgradeneeded = () => base.result.createObjectStore("pc");
    base.onsuccess = async () => {
      const { privateKey: key } = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
      base.result.transaction("pc", "readwrite").objectStore("pc").put({ key, publicKey: "p", step: "" }, "key");
    };
  });
  await context.route(`${home}config.js`, (route) => route.fulfill({ contentType: "text/javascript", body: `export default { apiKey: "k", folderId: "folder", siteUrl: "${home}", clientId: "c", server: "${home}door", comments: "${home}comments" };` }));
  const google = { token: "good", expiresIn: 3500, youtube: true };
  const door = { "pc-challenge": { challenge: "x" }, "pc-sign-in": { session: "s", sessionFor: 3600, google, step: "1", device: "PC" }, token: { google }, "comments-note": { note: "note", goodFor: 600 } };
  await context.route(`${home}door`, (route) => route.fulfill({ json: door[route.request().postDataJSON().do] }));
  await context.route(/\/comments(\?|$)/, (route) => {
    if (world.deaf === "never") return;
    if (world.deaf) return route.fulfill({ status: 504, contentType: "text/plain", body: "FUNCTION_INVOCATION_TIMEOUT" });
    const asked = route.request();
    const item = new URL(asked.url()).searchParams.get("item");
    if (asked.method() === "GET") return route.fulfill({ json: { open: world.open.has(item), ticket: "t", comments: (world.open.has(item) && world.said[item]) || [] } });
    const say = JSON.parse(asked.postData());
    world.told.push([say.do, say.item, say.to, say.on && "on", say.gone && "gone"].filter(Boolean).join(" "));
    const moved = say.do === "move" && world.open.delete(say.item);
    if (moved) world.open.add(say.to);
    if (say.do === "open") world.open[say.on ? "add" : "delete"](say.item);
    return route.fulfill({ json: { moved } });
  });
  return world;
}
const closed = (page) => page.waitForFunction(() => !document.querySelector("#sheet").firstChild);
const pencil = async (page, button = "#tedit") => {
  await page.click(button);
  await page.waitForSelector("#public:enabled");
  await sleep(500); // a sheet takes no tap in its first moment
};
const swapped = async (page) => {
  await chosen(page, "#swap", "new take.wav", wave(9, 0.07));
  await page.waitForFunction(() => /takes the place/.test(document.querySelector("#swaps p").textContent));
};
const alive = (world, sign) => [...world.files.values()].filter(({ name, trashed }) => sign.test(name) && !trashed);

test("a deleted clip's comments are ended, also when it was closed before, and at the next visit when their server was down", { skip }, async () => {
  const world = await known([clip("a"), clip("b", 1), small("na", "a.notes.json", JSON.stringify({ note: "", comments: [] }))]);
  const page = await world.visit("?v=a");
  await pencil(page, "#edit");
  world.deaf = true;
  await page.click("#sheet #gone");
  await page.waitForSelector('#sheet h2:text("Delete")');
  await sleep(500);
  await page.click("#sheet #gone");
  await soon(() => assert.ok(world.files.get("a").trashed));
  await closed(page);
  await page.close();
  world.deaf = false;
  assert.deepEqual(world.told, []);
  await world.visit();
  await soon(() => assert.deepEqual(world.told, ["open a gone"]));
  await sleep(300);
  await world.visit();
  await sleep(500);
  assert.equal(world.told.length, 1, "once is enough");
  await world.close();
});

test("a beat's visitors' comments go to its new sound, hidden ones too, and at the next visit when their server was down", { skip }, async () => {
  const world = await known(beat(0, ["a", wave(9)]));
  const page = await world.visit("?tune=a");
  await pencil(page);
  await swapped(page);
  world.deaf = true;
  await page.click("#keeps");
  await closed(page);
  const [{ id }] = JSON.parse(world.files.get("ta").description).takes;
  assert.notEqual(id, "a");
  world.deaf = false;
  await page.close();
  await world.visit();
  await soon(() => assert.equal(world.told[0], `move a ${id}`));
  await world.close();
});

test("a new sound is saved although the comments server never answers", { skip }, async () => {
  const world = await known(beat(0, ["a", wave(9)]));
  const page = await world.visit("?tune=a");
  world.deaf = "never";
  await pencil(page);
  await swapped(page);
  await page.click("#keeps");
  await soon(() => assert.ok(world.files.get("a").trashed));
  await closed(page);
  await world.close();
});

test("a beat that Drive doesn't delete keeps its visitors' comments", { skip }, async () => {
  const world = await known([...beat(0, ["a", wave(9)]), open("a")], ["a"]);
  const page = await world.visit("?tune=a");
  await pencil(page);
  await page.click("#tgone");
  await page.waitForSelector("#tall");
  await sleep(500);
  const refuses = (route) => (route.request().method() === "PATCH" ? route.fulfill({ status: 500, json: {} }) : route.fallback());
  await world.context.route(/\/files\/a\?/, refuses);
  await page.click("#tall");
  await soon(async () => assert.match(await page.textContent("#sheet [role=alert]"), /answered 500/));
  assert.deepEqual(world.told, []);
  await world.context.unroute(/\/files\/a\?/, refuses);
  await page.click("#tall");
  await soon(() => assert.deepEqual(world.told, ["open a gone"]));
  await world.close();
});

test("after Save the pencil knows that a beat is open for visitors, and a comment that was taken out is off the bar", { skip }, async () => {
  const world = await known([...beat(0, ["a", wave(9)]), small("na", "a.notes.json", JSON.stringify({ note: "", comments: [{ at: 2, text: "one" }, { at: 6, text: "two" }] }))]);
  const page = await world.visit("?tune=a");
  await pencil(page);
  await page.click("label.switch");
  await page.click(".talks button");
  await page.click("#keeps");
  await closed(page);
  await soon(async () => assert.equal(await page.locator("#twave .marks i").count(), 1));
  await pencil(page);
  assert.ok(await page.isChecked("#public"));
  await page.click("label.switch");
  await page.click("#keeps");
  await soon(() => assert.deepEqual(world.told, ["open a on", "open a"]));
  await world.close();
});

test("a friend who comes back to a beat sees what was opened and written meanwhile", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(9)]), { comments: true });
  await (await world.visit("?tune=a")).close();
  world.files.set("na", open("a"));
  world.said.a = [{ id: "v1", item: "a", at: 3, text: "hello", made: 1 }];
  const page = await world.visit("?tune=a");
  await page.waitForSelector("#ttalk:not([hidden])", { timeout: 8000 });
  assert.equal(await page.locator("#twave .marks i").count(), 1);
  await world.close();
});

test("the switch for visitors' comments isn't lost without a question", { skip }, async () => {
  const world = await known([clip("a"), open("a")], ["a"]);
  const page = await world.visit("?v=a");
  await pencil(page, "#edit");
  await page.click("label.switch");
  await page.keyboard.press("Escape");
  await page.waitForSelector(".sure", { timeout: 8000 });
  assert.equal(await page.isChecked("#public"), false);
  await world.close();
});

test("one check without an answer doesn't take a friend's half comment away", { skip }, async () => {
  const world = await make([clip("a"), open("a")], { comments: true });
  await (await world.visit("?v=a")).close();
  world.hold = (ask, url) => (url.pathname === "/drive/v3/files" ? 2500 : 0); // last visit's list shows until then, and the new one has it look once more
  let asked = 0;
  await world.context.route(/\/comments\?/, (route) => (asked++ ? route.fulfill({ status: 504, body: "FUNCTION_INVOCATION_TIMEOUT" }) : route.fallback()));
  const page = await world.visit("?v=a");
  await page.waitForSelector("#talk:not([hidden])");
  await page.click("#talk");
  await page.fill("#saying", "half a sent");
  await soon(() => assert.ok(asked > 1));
  await sleep(300);
  assert.equal(await page.inputValue("#saying"), "half a sent");
  assert.ok(await page.isVisible("#saying"));
  await world.close();
});

/* ---- downloads ---- */
test("a download that can't come leaves the page as it is and says why, and one that can asks nothing", { skip }, async () => {
  const world = await make([clip("a"), open("a"), { id: "readme", name: "readme.txt", mimeType: "text/plain", size: "1", createdTime: day(1), body: Buffer.from("x") }], { comments: true });
  const page = await world.visit("?files");
  const press = () => page.click("a[aria-label^=Download]");
  const says = (what) => soon(async () => assert.match(await page.textContent("#toast", { timeout: 200 }), what), 20);
  world.answer = () => 403;
  await press();
  await says(/holding this file back/);
  world.answer = () => 416;
  await press();
  await says(/isn't in Drive yet/);
  const dead = (route) => route.abort("failed");
  await page.route(/alt=media/, dead); // Google's page for a whole network: no script may read it, but the file's facts still come
  await press();
  await says(/for your network/);
  await page.route(/readme\?/, dead);
  await press();
  await says(/No connection to Google Drive/);
  assert.match(page.url(), /\?files$/);
  // With half a comment, which would be asked about if the page went.
  await page.unrouteAll();
  world.answer = () => 0;
  let asks = 0;
  page.on("dialog", (one) => (asks++, one.dismiss()));
  await page.click("#dock [data-value=clips]");
  await page.click("[data-id=a]");
  await page.waitForSelector("#talk:not([hidden])");
  await page.click("#talk");
  await page.fill("#saying", "half a sent");
  world.files.get("a").mimeType = "application/octet-stream"; // which a browser saves, as it does what Drive sends
  const [file] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => document.querySelector("#save").click())]);
  assert.match(file.url(), /files\/a\?alt=media/);
  assert.equal(asks, 0);
  assert.equal(await page.inputValue("#saying"), "half a sent");
  await world.close();
});

/* ---- saving what somebody else changed meanwhile, or once more ---- */
test("a video that got to YouTube while the pencil was open stays the clip's", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world);
  const [{ id }] = inDrive(world, "alpha.mp4");
  await page.click("#sheet .x");
  await page.click(`[data-id="${id}"]`);
  await sleep(500);
  await page.click("#edit");
  await page.waitForSelector("#fresh:enabled");
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await soon(() => assert.ok(world.files.get(id).properties?.youtube));
  await sleep(500);
  await page.fill("#fresh", "what a shot");
  await page.click("#sheet #keep");
  await closed(page);
  assert.equal(world.files.get(id).properties.youtube, "video000001");
  await world.close();
});

test("Save once more after the comments server failed does the rest, and nothing twice", { skip }, async () => {
  const world = await known(beat(0, ["a", wave(9)]));
  const page = await world.visit("?tune=a");
  await pencil(page);
  await swapped(page);
  await chosen(page, "#flpadd", "lamp.flp", Buffer.from("project"));
  await page.click("label.switch");
  world.deaf = true;
  await page.click("#keeps");
  await soon(async () => assert.match(await page.textContent("#sheet [role=alert]"), /\w/));
  world.deaf = false;
  await page.click("#keeps");
  await closed(page);
  assert.equal(alive(world, /\.flp$/).length, 1);
  assert.equal(alive(world, /\.wav$/).length, 1);
  const { takes, flp } = JSON.parse(world.files.get("ta").description);
  assert.equal(flp, alive(world, /\.flp$/)[0].id);
  assert.ok(world.open.has(takes[0].id));
  await world.close();
});

test("subtitles that were written on another device stay when the machine is done listening", { skip }, async () => {
  const world = await make([clip("a")], { owner: true });
  await world.context.addInitScript(MAKER);
  const page = await world.visit("?v=a&owner");
  await enter(page);
  await page.evaluate(() => document.querySelector("#cc").click());
  await soon(async () => assert.ok(await page.evaluate(() => Boolean(window.hears))), 100);
  const words = "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nwritten by hand\n";
  world.files.set("subs", { ...small("subs", "a.subtitles.vtt", words), body: Buffer.from(words), createdTime: new Date().toISOString() });
  await page.evaluate(() => hears());
  await soon(async () => assert.match(await page.textContent("#toast"), /Subtitles added/));
  assert.deepEqual(alive(world, /subtitles/).map(({ id }) => id), ["subs"]);
  await world.close();
});

/* ---- who hears when an upload ends, and what is taken back stays taken back ---- */
const chipOf = (page) => page.evaluate(() => (document.querySelector("#chip").hidden ? "" : document.querySelector("#chip").textContent));
const settled = () => sleep(500); // a sheet takes no tap in its first moment
const shut = async (page) => {
  await page.click("#sheet .x");
  await page.waitForFunction(() => !document.querySelector("#sheet").firstChild);
};
const remove = async (page, id) => {
  if (!page.url().includes(`v=${id}`)) await page.click(`[data-id="${id}"]`);
  await sleep(500);
  await page.click("#edit");
  await settled();
  await page.click("#sheet #gone");
  await page.waitForSelector("#sheet button#keep[type=button]");
  await settled();
  await page.click("#sheet #gone");
};
const sendOld = async (page) => {
  if (!page.url().includes("v=old")) await page.click('[data-id="old"]');
  await sleep(500);
  await page.click("#edit");
  await settled();
  await page.click("#send");
  await page.waitForSelector("#start:enabled");
  await settled();
  await page.click("#start");
};
// The clip folder that Chrome remembers for My PC.
const pcFolder = (page, ...files) => page.evaluate(async (files) => {
  const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("obs", { create: true });
  for (const [name, text] of files) {
    const out = await (await folder.getFileHandle(name, { create: true })).createWritable();
    await out.write(text);
    await out.close();
  }
  await new Promise((resolve) => {
    const ask = indexedDB.open("clip-drop desk", 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore("kept");
    ask.onsuccess = () => (ask.result.transaction("kept", "readwrite").objectStore("kept").put(folder, "folder").onsuccess = resolve);
  });
}, files);
// YouTube's side of an upload stops here until this is called.
const holdTube = (world) => {
  let go;
  world.tubeWaits = new Promise((resolve) => (go = resolve));
  return go;
};
// Copies that are begun from now on wait until ready() is called, however slow the machine is. later(): those after them don't.
const holdCopy = async (page) => {
  await page.evaluate(() => void (window.makes = new Promise((resolve) => (window.isMade = resolve)))); // void, or this would wait for it too
  return { later: () => page.evaluate(() => (window.makes = undefined)), ready: () => page.evaluate(() => isMade()) };
};
const toldOf = ({ sent }) => sent.map(({ snippet, status }) => [snippet.title, status.privacyStatus]);

test("a clip that is deleted on its way to YouTube doesn't get there", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world);
  await shut(page);
  world.refuses = "";
  const go = holdTube(world);
  await nextDay(page);
  await wake(page);
  await soon(() => assert.equal(world.begun.length, 2));
  await remove(page, inDrive(world, "alpha.mp4")[0].id);
  await soon(() => assert.equal(inDrive(world, "alpha.mp4").length, 0));
  await sleep(300);
  go();
  await soon(async () => assert.deepEqual(await left(page), []));
  await sleep(500);
  assert.deepEqual([world.posted, await chipOf(page), world.wrong], [[], "", []]);
  await world.close();
});

test("nor when its copy was still being made, and the clip behind it goes on", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit("?owner");
  await enter(page);
  const copy = await holdCopy(page);
  await sendOld(page);
  await soon(async () => assert.match(await page.textContent("#sheet"), /Compressing/));
  await drop(page, ["beta.mp4", "bbbbbbbbbbbb"]);
  await press(page);
  await shut(page);
  await copy.later();
  await remove(page, "old");
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["beta"], []]));
  await copy.ready();
  await sleep(1000);
  assert.deepEqual([world.begun, world.wrong], [["beta"], []]);
  await world.close();
});

test("a clip that is deleted in the last moment of its upload takes no other one with it", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit("?owner");
  await enter(page);
  let look;
  await page.route(/files\/\w+\?fields=id&key=/, async (route) => {
    if (!world.posted.length || !(inDrive(world, "alpha.mp4")[0]?.size > 0)) return route.fallback();
    await new Promise((resolve) => (look = resolve)); // all of it is in Drive, and the page looks whether friends see it
    await route.fallback();
  });
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await soon(() => assert.ok(look));
  await shut(page);
  const copy = await holdCopy(page);
  await drop(page, ["beta.mp4", "bbbbbbbbbbbb"]);
  await page.waitForSelector("#start:enabled");
  await settled();
  await page.click("#others");
  await page.uncheck("#too");
  await page.click("#start"); // a copy for TikTok
  await shut(page);
  await remove(page, inDrive(world, "alpha.mp4")[0].id);
  await soon(() => assert.equal(inDrive(world, "alpha.mp4").length, 0));
  look();
  await sleep(500);
  await copy.ready();
  await soon(async () => assert.equal(await chipOf(page), "TikTok copy is ready"), 100);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("Skip YouTube holds for a clip whose copy is still being made", { skip }, async () => {
  const world = await uploads();
  world.refuses = FULL;
  world.hold = (ask, url) => (url.pathname.startsWith("/upload/youtube") ? 400 : 0);
  const page = await world.visit();
  await page.evaluate(() => {
    let count = 0;
    const held = new Promise((resolve) => (window.isMade = resolve));
    Object.defineProperty(window, "makes", { get: () => (count++ ? held : null) });
  });
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"]); // beta's copy has begun when alpha is refused
  await press(page);
  await page.locator("#sheet [data-up]").nth(1).locator("[data-skip]").click();
  await page.evaluate(() => isMade());
  await sleep(1000);
  assert.deepEqual(await left(page), ["alpha.mp4"]);
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  await wake(page);
  await sleep(800);
  assert.deepEqual([world.posted, inDrive(world, "beta.mp4").length], [["alpha"], 1]);
  await world.close();
});

test("skipped in another tab while this one sends it: it stays off YouTube", { skip }, async () => {
  const world = await uploads();
  const [one, two] = [await waits(world), await world.visit("?owner")];
  await enterOwner(two);
  await two.click("#add");
  world.refuses = "";
  const go = holdTube(world);
  await nextDay(one);
  await wake(one);
  await soon(() => assert.equal(world.begun.length, 2));
  await two.click("#sheet [data-skip]");
  await sleep(400);
  go();
  await sleep(1500);
  assert.deepEqual([world.posted, await left(one), await left(two), world.wrong], [[], [], [], []]);
  await world.close();
});

test("a cut off clip that is picked again goes up as the screen says now, and Go on as it was sent", { skip }, async () => {
  for (const again of [true, false]) {
    const world = await uploads();
    const first = await world.visit();
    await pcFolder(first, ["alpha.mp4", "aaaaaaaaaa"]);
    holdTube(world);
    await drop(first, ["alpha.mp4", "aaaaaaaaaa"]);
    await first.waitForSelector("#start:enabled");
    await settled();
    await first.click('[data-how="public"]');
    await press(first);
    await soon(async () => assert.ok(Object.values(await kept(first, "left"))[0]?.session));
    await first.evaluate(() => (localStorage["clip-drop fit how"] = JSON.stringify({ privacy: "unlisted", kids: false })));
    await first.close({ runBeforeUnload: false });
    world.tubeWaits = undefined;
    const page = await world.visit("?new&owner");
    await enterOwner(page);
    await page.waitForSelector("#goon");
    if (again) {
      await page.click('.desk [data-key^="alpha"] .watch');
      await page.fill("#pcname", "Ace on the roof");
      assert.match(await page.textContent("#pchow"), /On YouTube: unlisted/);
      await settled();
      await page.click("#pcup");
    } else await page.click("#goon");
    await soon(async () => assert.deepEqual(await left(page), []));
    assert.deepEqual(toldOf(world), [again ? ["Ace on the roof", "unlisted"] : ["alpha", "public"]]);
    assert.equal(inDrive(world, again ? "Ace on the roof.mp4" : "alpha.mp4").length, 1);
    await world.close();
  }
});

test("the same on the sheet, when it asks because the sign-in failed", { skip }, async () => {
  const world = await uploads();
  await world.context.route(/accounts\.google\.com/, (route) => route.fulfill({ contentType: "text/javascript", body: GSI.replace("setTimeout(", 'window.shut ? o.error_callback({ type: "popup_closed" }) : setTimeout(') }));
  const first = await world.visit();
  holdTube(world);
  await drop(first, ["alpha.mp4", "aaaaaaaaaa"]);
  await first.waitForSelector("#start:enabled");
  await settled();
  await first.click('[data-how="public"]');
  await press(first);
  await soon(async () => assert.ok(Object.values(await kept(first, "left"))[0]?.session));
  await first.close({ runBeforeUnload: false });
  world.tubeWaits = undefined;
  const page = await world.visit();
  await page.evaluate(() => (window.shut = true));
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await soon(async () => assert.match(await page.textContent("#sheet"), /window was closed/));
  await settled();
  await page.click('[data-how="unlisted"]');
  await page.fill("#posttitle", "Ace on the roof");
  await page.evaluate(() => (window.shut = false));
  await page.click("#start");
  await soon(async () => assert.deepEqual(await left(page), []));
  assert.deepEqual(toldOf(world), [["Ace on the roof", "unlisted"]]);
  assert.deepEqual(["Ace on the roof.mp4", "alpha.mp4"].map((name) => inDrive(world, name).length), [1, 0], "and that is its title on the page too");
  await world.close();
});

test("what fails behind a closed window is said until it was seen, and other clips can still be added", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit("?owner");
  await enter(page);
  await page.evaluate(() => (window.makesFor = 600));
  world.refuses = "backendError";
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await shut(page);
  await soon(async () => assert.match(await chipOf(page), /didn't/));
  await page.click("#chip");
  assert.match(await page.textContent("#sheet"), /YouTube did not start the upload/);
  world.refuses = "";
  await settled();
  await page.click("#sheet >> text=Try again");
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  await shut(page);
  assert.equal(await chipOf(page), "");
  await page.evaluate(() => (window.stuckFor = 9));
  await drop(page, ["beta.mp4", "bbbbbbbbbbbb"]);
  await page.waitForSelector("#start:enabled");
  await settled();
  await page.click("#others");
  await page.click("#start");
  await soon(async () => assert.match(await page.textContent("#sheet"), /kept getting stuck/)); // seen, so it isn't said again
  await shut(page);
  assert.equal(await chipOf(page), "");
  await page.click("#add");
  await page.waitForSelector("#choose", { timeout: 2000 });
  await world.close();
});

test("the small button opens a clip from an earlier visit that goes up now", { skip }, async () => {
  const world = await uploads();
  const first = await waits(world);
  await nextDay(first);
  await first.close({ runBeforeUnload: false });
  world.refuses = "";
  const go = holdTube(world);
  const page = await world.visit("?owner");
  await enterOwner(page);
  await soon(async () => assert.match(await chipOf(page), /Uploading/));
  await page.click("#chip");
  await soon(async () => assert.match(await page.textContent("#sheet"), /Your uploads.*To YouTube/s), 20);
  go();
  await soon(async () => assert.deepEqual([world.posted, await left(page)], [["alpha"], []]));
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("the page couldn't be told of a video: it hears at the next try or visit, and there is no second one", { skip }, async () => {
  for (let often of [1, Infinity]) {
    const world = await uploads();
    let lost = 0;
    await world.context.route(/files\/old\?fields=id$/, (route) => (/"youtube"/.test(route.request().postData()) && lost < often ? (lost++, route.abort()) : route.fallback()));
    const page = await world.visit("?owner");
    await enter(page);
    await sendOld(page);
    await soon(() => assert.ok(lost >= Math.min(often, 2)), 100);
    if (often > 1) {
      await soon(async () => assert.ok(Object.values((await kept(page, "left")) ?? {})[0]?.youtube));
      often = 0;
      await page.close({ runBeforeUnload: false });
      await world.context.route(/\/up\//, (route) => (/^bytes \*/.test(route.request().headers()["content-range"]) ? route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" } }) : route.fallback())); // YouTube knows that upload no more
      await enterOwner(await world.visit("?owner"));
    } else await soon(async () => assert.match(await page.textContent("#sheet"), /On your page and YouTube/));
    await soon(() => assert.equal(world.files.get("old").properties.youtube, "video000001"));
    await sleep(300);
    assert.deepEqual([world.posted, await left(world.context.pages()[0])], [["Clip old"], []]);
    assert.equal(await world.context.pages()[0].locator("#sheet .sending.bad").count(), 0);
    await world.close();
  }
});

test("a second tab doesn't call an upload cut off while the first one sends the original", { skip }, async () => {
  const world = await uploads();
  world.driveStops = true;
  const one = await world.visit();
  await drop(one, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(one);
  await soon(async () => assert.match(await one.textContent("#sheet"), /Original to Drive/));
  const locks = () => one.evaluate(async () => (await navigator.locks.query()).held.length);
  await soon(async () => assert.equal(await locks(), 1), 10);
  const two = await world.visit();
  await sleep(500);
  assert.equal(await two.textContent("#sheet"), "");
  await one.close({ runBeforeUnload: false });
  await soon(async () => assert.match(await (await world.visit()).textContent("#sheet"), /cut off/), 5); // and then it is
  await world.close();
});

test("behind a game only the copies that are there already go up, the others once the page is in front", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"]);
  await page.evaluate(() => (document.hasFocus = () => false)); // the game is on the other screen
  const made = () => page.evaluate(() => wanted.length);
  const all = await kept(page, "left");
  for (const one of Object.values(all)) if (one.name === "beta.mp4") delete one.copy;
  await page.evaluate((all) => (localStorage["clip-drop fit left"] = JSON.stringify(all)), all);
  await page.evaluate(() => dispatchEvent(new StorageEvent("storage", { key: "clip-drop fit left", newValue: localStorage["clip-drop fit left"] })));
  const before = await made();
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await soon(() => assert.deepEqual(world.posted, ["alpha"]));
  await sleep(1000);
  assert.deepEqual([world.posted, await made()], [["alpha"], before]);
  await page.evaluate(() => {
    document.hasFocus = () => true;
    dispatchEvent(new Event("focus"));
  });
  await soon(() => assert.deepEqual(world.posted, ["alpha", "beta"]));
  assert.equal(await made(), before + 1);
  await world.close();
});

test("the tab that sent it is closed, and the other one doesn't send it again", { skip }, async () => {
  for (const known of [false, true]) { // whether the first one still heard which video it is
    const world = await uploads();
    const [one, two] = [await waits(world), await world.visit("?owner")];
    await enterOwner(two);
    world.refuses = "";
    world.silent = !known;
    if (known) await one.route(/files\/up\d+\?fields=id$/, (route) => (/"youtube"/.test(route.request().postData()) ? route.abort() : route.fallback()));
    await nextDay(one);
    await wake(one);
    await soon(async () => assert.ok(world.posted.length && (!known || Object.values(await kept(one, "left"))[0].youtube)), 100);
    await one.close({ runBeforeUnload: false });
    if (known) await two.route(/\/up\//, (route) => (/^bytes \*/.test(route.request().headers()["content-range"]) ? route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" } }) : route.fallback()));
    world.silent = false;
    await soon(async () => {
      await wake(two); // the first one's lock can take a moment to go
      await sleep(200);
      assert.deepEqual(await left(two), []);
    });
    assert.deepEqual([world.posted, inDrive(world, "alpha.mp4")[0].properties.youtube], [["alpha"], "video000001"]);
    await world.close();
  }
});

test("a clip that YouTube refused isn't kept from another device", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit("?owner");
  await enter(page);
  world.refuses = "youtubeSignupRequired";
  await sendOld(page);
  await soon(async () => assert.match(await page.textContent("#sheet"), /no YouTube channel yet/), 100);
  await soon(() => assert.equal(world.files.get("old").properties.posting, undefined), 20);
  await world.close();
});

test("a clip that another tab is sending doesn't go up a second time from My PC", { skip }, async () => {
  const world = await uploads();
  const [one, two] = [await world.visit(), await world.visit()];
  await pcFolder(two, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"]);
  const copy = await holdCopy(one);
  await drop(one, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(one);
  await two.goto(`${world.home}?new&owner`); // as OBS opens it after the next game
  await enterOwner(two);
  for (const name of ["alpha", "beta"]) await two.click(`.desk [data-key^="${name}"] .tick`);
  await two.click("#upload-picked");
  await sleep(500);
  await copy.ready();
  await soon(async () => assert.match(await one.textContent("#sheet"), /alphaOn your page and YouTube/), 100);
  await soon(async () => assert.deepEqual(await left(two), []));
  assert.deepEqual(world.posted.toSorted(), ["alpha", "beta"]);
  assert.deepEqual(["alpha.mp4", "beta.mp4"].map((name) => inDrive(world, name).length), [1, 1]);
  await world.close();
});

const typedOnPhone = "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\ntyped on the iPhone\n";
const phoneWrites = (world, id) => world.files.set("w", { id: "w", name: `${id}.subtitles.vtt`, mimeType: "text/vtt", version: 1, createdTime: "2026-12-30T10:00:00Z", size: String(typedOnPhone.length), body: Buffer.from(typedOnPhone), description: typedOnPhone });
const subtitlesIn = (world) => [...world.files.values()].filter(({ name, trashed }) => /subtitles/.test(name) && !trashed).map(({ body }) => String(body));
test("subtitles made at one tap don't hide those that another device wrote meanwhile", { skip }, async () => {
  const world = await uploads();
  world.files.set("film", clip("film", 1, { body: FILM, size: String(FILM.length) }));
  const page = await world.visit("?v=film");
  await page.click("#gear");
  await page.click("#cc");
  await enter(page);
  await soon(async () => assert.ok(await page.evaluate(() => Boolean(window.hears))), 100);
  phoneWrites(world, "film");
  await page.evaluate(() => hears());
  await soon(async () => assert.equal(await page.getAttribute("#cc", "aria-busy"), "false"));
  assert.deepEqual(subtitlesIn(world), [typedOnPhone]);
  assert.equal(await page.getAttribute("#cc", "data-word"), "Subtitles on");
  await world.close();
});

test("nor do those that a new clip gets by itself", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit();
  await drop(page, ["alpha.mp4", [...FILM, 0, 0, 0, 8, ...Buffer.from("free")]]);
  await press(page);
  await soon(async () => assert.ok(await page.evaluate(() => Boolean(window.hears))), 100);
  phoneWrites(world, [...world.files.values()].find(({ name }) => name === "alpha.mp4").id);
  await page.evaluate(() => hears());
  await sleep(1000);
  assert.deepEqual(subtitlesIn(world), [typedOnPhone]);
  await world.close();
});

for (const way of ["the page goes on", "the page is closed"]) test(`a clip whose place on the page is made while the answer gets lost is there once, and ${way}`, { skip }, async () => {
  const world = await uploads();
  const page = await world.visit();
  let made = 0;
  world.hold = (ask, url) => {
    if (ask.method === "POST" && url.pathname === "/drive/v3/files" && !made++) ask.socket.destroy(); // Drive has read it, and does it
    return 0;
  };
  if (way !== "the page goes on") await page.evaluate(() => { // it never hears that the line broke
    const real = fetch;
    window.fetch = (...how) => real(...how).catch((error) => (how[1]?.method === "POST" ? new Promise(() => {}) : Promise.reject(error)));
  });
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(page);
  await soon(() => assert.equal(made, 1));
  let now = page;
  if (way !== "the page goes on") {
    await sleep(300);
    await page.close({ runBeforeUnload: false });
    now = await world.visit();
    await drop(now, ["alpha.mp4", "aaaaaaaaaa"]);
  }
  await soon(async () => assert.deepEqual(await left(now), []));
  assert.deepEqual([world.posted, inDrive(world, "alpha.mp4").map(({ size, properties }) => [size, properties.youtube])], [["alpha"], [["10", "video000001"]]]);
  await world.close();
});

test("a clip that was given a title while it waits has it on YouTube too", { skip }, async () => {
  const world = await uploads();
  const page = await waits(world, ["alpha.mp4", "aaaaaaaaaa"], ["Replay 2026-12-30 18-37-01.mp4", "bbbbbbbbbbbb"]);
  inDrive(world, "Replay 2026-12-30 18-37-01.mp4")[0].name = "Ace on the roof 2026-12-30 18-37-01.mp4"; // on the iPhone
  world.refuses = "";
  await nextDay(page);
  await wake(page);
  await soon(() => assert.deepEqual(world.posted, ["alpha", "Ace on the roof"]));
  await world.close();
});

test("on a phone the note at waiting clips promises only what happens", { skip }, async () => {
  const world = await uploads();
  const first = await waits(world);
  const note = (page) => page.textContent("#sheet .ups + .note");
  assert.match(await note(first), /go there by themselves while this page is open, and the next try is at .*press Try now when you open it again\.$/);
  await first.close({ runBeforeUnload: false });
  const page = await world.visit(); // nobody is signed in there, and nothing asks for Face ID by itself
  await page.click("#add");
  await soon(async () => assert.match(await note(page), /Press Try now after .* to send them\.$/));
  await nextDay(page);
  await wake(page);
  await sleep(300);
  assert.deepEqual(world.begun, ["alpha"]);
  await world.close();
});

test("a beat that is deleted while it plays leaves the lock screen too", { skip }, async () => {
  const world = await make([...beat(0, ["a", wave(20)]), ...beat(1, ["b", wave(20, 0.05)])], { owner: true });
  const page = await world.visit("?tunes&owner");
  await enter(page);
  await page.click(".tunerow .into");
  await sleep(600);
  const shown = () => page.evaluate(() => navigator.mediaSession.metadata?.title);
  assert.equal(await shown(), "Beat 0");
  await page.click("#tedit");
  await sleep(500);
  await page.click("#tgone");
  await sleep(500);
  await page.click("#tall");
  await page.waitForFunction(() => !document.querySelector("#sheet").firstChild);
  assert.equal(await shown(), undefined);
  await page.click(".tunerow .open"); // the next one is there as ever
  await soon(async () => assert.equal(await shown(), "Beat 1"));
  await world.close();
});

/* ---- the keyboard, and what a screen reader hears ---- */
const focus = (page) => page.evaluate(() => {
  const one = document.activeElement;
  return `${one.id || one.dataset.id || one.tagName}${getComputedStyle(one).outlineStyle === "none" ? "" : ", ring"}`;
});
test("the keyboard goes on in the clip that opens, back at its card, and at the tabs after a search", { skip }, async () => {
  const world = await make([clip("a", 0), clip("b", 1)]);
  const page = await world.visit();
  const plays = () => page.getAttribute("#play", "aria-label");
  await page.focus('[data-id="b"]');
  await page.keyboard.press("Enter");
  await soon(async () => assert.equal(await plays(), "Pause"));
  assert.equal(await focus(page), "player"); // and nothing shows
  await page.keyboard.press("Space");
  await soon(async () => assert.equal(await plays(), "Play")); // the space bar is still the player's
  await page.keyboard.press("Tab");
  assert.equal(await focus(page), "back, ring");
  await page.keyboard.press("Escape");
  await soon(async () => assert.equal(await focus(page), "b, ring"));
  await page.focus("#search");
  await page.keyboard.press("Enter");
  assert.match(await focus(page), /^words/);
  await page.keyboard.press("Escape");
  assert.equal(await focus(page), "dock");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.closest("#dock button")?.ariaPressed ?? document.activeElement.textContent), await page.evaluate(() => { const first = document.querySelector("#dock button"); return first.ariaPressed ?? first.textContent; }));
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("buttons that stay pressed keep their name, and a sound under Files says where it is", { skip }, async () => {
  const song = wave(20);
  const words = "WEBVTT\n\n00:00.000 --> 00:10.000\nHello\n";
  const world = await make([clip("a", 0), { ...small("sa", "a.subtitles.vtt", words), mimeType: "text/vtt" }, { id: "s", name: "loose.wav", mimeType: "audio/wav", size: String(song.length), createdTime: day(3), body: song }]);
  const page = await world.visit("?v=a");
  const says = (name) => page.evaluate((one) => [document.querySelector(one).ariaLabel, document.querySelector(one).ariaPressed], name);
  await page.click("#gear");
  await soon(async () => assert.deepEqual([await says("#mute"), await says("#cc")], [["Sound", "true"], ["Subtitles", "true"]]));
  await page.click("#mute");
  await page.click("#cc");
  await soon(async () => assert.deepEqual([await says("#mute"), await says("#cc")], [["Sound", "false"], ["Subtitles", "false"]]));
  await page.goto(`${world.home}?files`);
  await page.click('[data-file="s"]');
  await page.focus("#beat");
  await page.keyboard.press("ArrowRight");
  await soon(async () => assert.deepEqual(await page.evaluate(() => ["ariaValueNow", "ariaValueMax", "ariaValueText"].map((name) => document.querySelector("#beat")[name])), ["5", "20", "0:05 of 0:20"]));
  await world.close();
});

test("a copy that went wrong behind the closed sheet is said once, and after that + adds clips again", { skip }, async () => {
  const world = await uploads();
  await world.context.addInitScript(() => {
    window.stuckFor = 99;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (about) { setTimeout(() => post.call(this, about), about.look ? 0 : 400); };
  });
  const page = await world.visit();
  await drop(page, ["alpha.mp4", "aaaaaaaaaa"]);
  await page.click("#others");
  await page.click('[data-app="tiktok"]');
  await page.uncheck("#too");
  await press(page);
  await page.click("#sheet .x");
  await soon(async () => assert.equal(await page.textContent("#chip:not([hidden])", { timeout: 200 }), "TikTok copy didn't work"));
  await page.click("#chip");
  assert.match(await page.textContent("#sheet"), /kept getting stuck/);
  await sleep(500);
  await page.click("#sheet .x");
  assert.equal(await page.locator("#chip").isHidden(), true);
  await page.click("#add");
  await page.waitForSelector("#sheet [aria-label='Add clips or files']");
  await world.close();
});

test("a download that Drive refuses leaves the page as it is and says why, and one it allows comes", { skip }, async () => {
  const world = await make([clip("a", 0)]);
  const page = await world.visit("?v=a");
  await page.click("#gear");
  for (const [status, says] of [[403, /holding this file back/], [404, /can't find this file/], [416, /isn't in Drive yet/], [500, /didn't answer/]]) {
    world.answer = () => status;
    await page.evaluate(() => document.querySelector("#save").click());
    await soon(async () => assert.match(await page.textContent("#toast", { timeout: 500 }), says));
    assert.equal(page.url(), `${world.home}?v=a`);
  }
  world.answer = () => 0;
  await page.context().route(/alt=media/, async (route) => (route.request().isNavigationRequest() ? route.fulfill({ headers: { "content-disposition": "attachment; filename=a.mp4" }, body: "a clip" }) : route.fallback())); // as Google sends it
  const [file] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => document.querySelector("#save").click())]);
  assert.equal(file.suggestedFilename(), "a.mp4");
  await world.close();
});

/* ---- beats: after an update, after an error, and after a swap ---- */
test("a page that is older than the file with the beats gets the new page, but not while something goes up in it", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(5)]));
  const page = await world.visit();
  const old = () => page.evaluate(() => import(new URL("tunes.js", location.href)).then((file) => file.default({}, {})).then(() => "opened", () => "no"), null); // it hands over less than the file wants
  await page.evaluate(() => {
    window.mine = true;
    addEventListener("beforeunload", (window.wait = (event) => event.preventDefault()));
  });
  assert.equal(await old(), "no");
  await sleep(700);
  assert.equal(await page.evaluate(() => window.mine), true);
  await page.evaluate(() => (removeEventListener("beforeunload", wait), delete sessionStorage.oldTunes));
  await old().catch(() => {}); // the page can be gone before it answers
  await page.waitForFunction(() => window.clipsReady && !window.mine, null, { timeout: 5000 });
  await world.close();
});

test("a beat that Drive fails to give isn't a block: the next one plays", { skip }, async () => {
  const world = await make([...beat(0, ["a", wave(5)]), ...beat(1, ["z", wave(5)])]);
  world.answer = ({ id }) => (id === "a" ? 500 : 0);
  const page = await world.visit("?tunes");
  await page.click(".tunerow:has(strong:text-is('Beat 0')) .open");
  await soon(async () => assert.match(await page.textContent("#toast"), /Press play to try again|Try again later/));
  assert.doesNotMatch(await page.textContent("#toast"), /your network/);
  await page.click("#mnext");
  await soon(async () => assert.deepEqual(await heard(page), ["z"]));
  world.answer = () => 0;
  await page.click(".tunerow:has(strong:text-is('Beat 0')) .open"); // and it is asked for anew
  await soon(async () => assert.deepEqual(await heard(page), ["a"]));
  await world.close();
});

test("a beat's loudness that was pulled to nothing isn't there on another day", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(20)]));
  const page = await world.visit("?tune=a");
  const pull = async (part) => {
    if (await page.isHidden("#tslide")) await page.click("#tvol");
    await sleep(300);
    const box = await page.locator("#tloud").boundingBox();
    const [long, tall] = [Math.max(box.width, box.height), box.height > box.width];
    const place = (at) => (tall ? [box.x + box.width / 2, box.y + long * (1 - at)] : [box.x + long * at, box.y + box.height / 2]);
    await page.mouse.move(...place(0.95));
    await page.mouse.down();
    await page.mouse.move(...place(part), { steps: 30 });
    await page.mouse.up();
    return Number(await page.inputValue("#tloud"));
  };
  const half = await pull(0.5);
  assert.ok(half > 30 && half < 70, String(half));
  assert.equal(await pull(-0.1), 0);
  await page.goto(`${world.home}?tunes`);
  await page.waitForSelector(".tunerow");
  await page.click(".tunerow .open");
  await soon(async () => assert.ok(Math.abs((await page.evaluate(() => sounds.find((one) => !one.paused)?.volume)) - (half / 100) ** 2) < 0.01));
  await world.close();
});

// The iPhone gives a version another sound: it keeps its number.
const swappedBy = (world, id, body) => {
  const about = JSON.parse(world.files.get("ta").description);
  about.takes = about.takes.map((one) => (one.id === id ? { ...one, id: "new", wave: "z".repeat(110) } : one));
  world.files.set("new", { ...world.files.get(id), id: "new", name: "new.wav", size: String(body.length), body });
  world.files.get(id).trashed = true;
  world.files.set("ta", { ...world.files.get("ta"), description: JSON.stringify(about), version: 9 });
};
// Long, so that none has come to its end before a slow machine is done with it.
const VERSIONS = [["a", wave(40)], ["b", wave(40, 0.05)]];
for (const [many, link] of [["the only one", "?tune=a"], ["the first of two", "?tune=a&take=1"]]) test(`a friend who comes back hears the sound that is there now, when ${many} was swapped`, { skip }, async () => {
  const world = await make(beat(0, ...VERSIONS.slice(0, many === "the only one" ? 1 : 2)));
  const before = await world.visit(link);
  await before.close();
  swappedBy(world, "a", wave(40, 0.07));
  world.hold = (ask, url) => (url.pathname === "/drive/v3/files" ? 500 : 0); // the list from the last visit shows first
  const page = await world.visit(link);
  await sleep(800);
  assert.deepEqual(await heard(page), []); // nothing starts by itself
  await page.click("#tplay");
  await soon(async () => assert.deepEqual(await heard(page), ["new"]));
  await world.close();
});

const title = async (page, text) => {
  await page.click("#tedit");
  await page.waitForSelector("#keeps");
  await sleep(500);
  await page.fill("#tcalled", text);
  await page.click("#keeps");
  await page.waitForFunction(() => !document.querySelector("#sheet").firstChild, null, { timeout: 15000 });
};
const first = async (page) => { // the first version, at second 8
  await page.click(".tunerow .into");
  await sleep(500);
  await page.focus("#takes button[data-value=a]");
  await page.keyboard.press("Enter");
  await soon(async () => assert.deepEqual(await heard(page), ["a"]));
  await soon(() => page.evaluate(() => { const one = sounds.find((some) => !some.paused); if (!(one.duration > 10)) throw 0; one.currentTime = 8; }));
};
for (const pauses of [false, true]) test(`a version that another device gave a new sound goes on with that${pauses ? ", and stays paused if it was" : ""}`, { skip }, async () => {
  const world = await make(beat(0, ...VERSIONS), { owner: true });
  const page = await world.visit("?tunes&owner");
  await enter(page);
  await first(page);
  if (pauses) await page.click("#tplay");
  swappedBy(world, "a", wave(40, 0.07));
  await title(page, "Moth");
  await sleep(500);
  const now = await page.evaluate(() => sounds.filter((one) => one.dataset.take === "new").map((one) => [one.paused, one.currentTime >= 7.9 && one.currentTime < 40]));
  assert.deepEqual(now, [[pauses, true]]);
  assert.equal(await version(page), "Version 1");
  await world.close();
});

test("a swap that is in is called saved, and its version stays the one that plays, also when the list doesn't come", { skip, timeout: 60000 }, async () => {
  const world = await make(beat(0, ...VERSIONS), { owner: true });
  const page = await world.visit("?tunes&owner");
  await enter(page);
  await first(page);
  await page.click("#tedit");
  await page.waitForSelector("#swap");
  await chosen(page, "#swap", "new take.wav", wave(40, 0.07));
  await page.waitForFunction(() => /takes the place/.test(document.querySelector("#swaps p").textContent));
  world.hold = (ask, url) => (url.pathname === "/drive/v3/files" && !url.searchParams.get("q").includes("name=") && ask.socket.destroy(), 0);
  await page.click("#keeps");
  await soon(async () => assert.match(`${await page.textContent("#toast")} ${await page.locator("#sheet [role=alert]").allTextContents()}`, /Saved|work|deleted/), 200);
  assert.equal(await page.textContent("#toast"), "Saved");
  assert.deepEqual([await heard(page), await version(page)], [["a"], "Version 1"]);
  world.hold = () => 0;
  await title(page, "Moth");
  const { id } = JSON.parse(world.files.get("ta").description).takes[0];
  assert.notEqual(id, "a");
  await soon(async () => assert.deepEqual([await heard(page), await version(page)], [[id], "Version 1"]));
  await world.close();
});

test("what was typed for a new sound stays when it is a new beat after all, and doesn't rename the old one", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(5)]), { owner: true });
  const page = await world.visit("?tunes&owner");
  await enter(page);
  await page.click("#add");
  await page.waitForSelector("#tchoose");
  await chosen(page, "#tchoose", "Beat 0.wav", wave(5, 0.07));
  await page.waitForSelector("[data-to=new]");
  const says = () => page.evaluate(() => [document.querySelector("#tcalled").value, document.querySelector("#bpm").value]);
  await page.fill("#bpm", "142");
  await page.press("#bpm", "Tab");
  await page.click("[data-to=new]");
  assert.deepEqual(await says(), ["Beat 0", "142"]);
  await page.fill("#tcalled", "Moth lamp");
  await page.click("[data-to=old]");
  assert.deepEqual(await says(), ["Beat 0", "142"]);
  await page.click("[data-to=new]");
  assert.deepEqual(await says(), ["Moth lamp", "142"]);
  await world.close();
});

test("a beat that was found from the clips leads back to the search, and is as much at home as on its own tab", { skip }, async () => {
  const world = await make([clip("c"), ...beat(0, ["a", wave(20)])], { owner: true });
  const page = await world.visit("?owner");
  await enter(page);
  await page.keyboard.press("/");
  await page.fill("#words", "beat");
  await page.click(".tunerow .into");
  await soon(async () => assert.deepEqual(await heard(page), ["a"]));
  await sleep(500);
  const ground = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--ground"));
  assert.match(await ground(), /^rgb/); // from the beat's cover
  await title(page, "Beat x");
  await sleep(500);
  assert.match(await ground(), /^rgb/); // and not from the first clip
  await page.evaluate((bytes) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(bytes)], "other.wav", { type: "audio/wav" }));
    for (const type of ["dragenter", "dragover", "drop"]) document.body.dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }));
  }, [...wave(1)]);
  await page.waitForSelector("#puts"); // it is a beat, not a file
  await sleep(500);
  await page.click("#sheet .x");
  await page.click("#sheet .sure .pill:not(.w)", { timeout: 1000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector("#sheet").firstChild);
  await page.click("#tback");
  await soon(async () => assert.equal(await page.inputValue("#words", { timeout: 200 }), "beat"));
  await world.close();
});

// Whether closing the tab now would be asked about first.
const asks = (page) => page.evaluate(() => !dispatchEvent(new Event("beforeunload", { cancelable: true })));
test("a comment that isn't sent yet is asked about before the tab closes, and only then", { skip }, async () => {
  const world = await make([clip("a"), open("a"), ...beat(0, ["x", wave(9)]), open("x")], { comments: true });
  world.takes = 700;
  for (const [address, box, talk, unsaid] of [["?v=a", "#saying", "#talk", "#unsaid"], ["?tune=x", "#tsaying", "#ttalk", "#tunsaid"]]) {
    const page = await world.visit(address);
    assert.equal(await asks(page), false, address);
    await page.click(talk);
    assert.equal(await asks(page), false, "an empty box");
    await page.fill(box, "half a w");
    assert.equal(await asks(page), true, "typed");
    await page.click(unsaid);
    assert.equal(await asks(page), false, "crossed out");
    await page.click(talk);
    await page.fill(box, "wow");
    await page.press(box, "Enter");
    assert.equal(await asks(page), true, "on its way");
    await soon(async () => assert.equal(await asks(page), false, "sent"));
    await page.close();
  }
  assert.deepEqual([world.said.a.length, world.said.x.length], [1, 1]);
  await world.close();
});

test("a download with a half written comment just comes, and the words are still there and still asked about", { skip }, async () => {
  const world = await make([...beat(0, ["x", wave(9)]), open("x")], { comments: true });
  const page = await world.visit("?tune=x");
  const asked = [];
  page.on("dialog", (one) => (asked.push(one.type()), one.dismiss()));
  await page.click("#ttalk");
  await page.fill("#tsaying", "half a w");
  const comes = page.waitForEvent("download", { timeout: 9000 });
  await page.click("#tsave");
  await comes;
  assert.deepEqual([asked, await page.inputValue("#tsaying")], [[], "half a w"]);
  await sleep(1100);
  assert.equal(await asks(page), true);
  await world.close();
});

test("the slider of a sound under Files says where it is", { skip }, async () => {
  const sound = wave(20);
  const world = await make([{ id: "loose", name: "loose.wav", mimeType: "audio/wav", size: String(sound.length), createdTime: day(0), body: sound }]);
  const page = await world.visit("?files");
  await page.click("[data-file=loose]");
  const at = () => page.evaluate(() => ["min", "max", "now", "text"].map((one) => document.querySelector("#beat").getAttribute(`aria-value${one}`)));
  await soon(async () => assert.deepEqual(await at(), ["0", "20", "0", "0:00 of 0:20"]));
  await page.focus("#beat");
  await page.keyboard.press("ArrowRight");
  await soon(async () => assert.deepEqual(await at(), ["0", "20", "5", "0:05 of 0:20"]));
  await world.close();
});

test("the brighter cover of a tall clip that starts dark isn't squashed", { skip }, async () => {
  const tall = Buffer.from(FILM);
  [0, 65536, 0, -65536, 0, 0, 72 * 65536, 0, 2 ** 30].forEach((one, i) => tall.writeInt32BE(one, tall.indexOf("tkhd") + 44 + i * 4)); // turned on its side, as phones do it
  const world = await make([clip("a", 0, { body: tall, thumbnailLink: "https://lh3.googleusercontent.com/a=s220" }), clip("b", 1, { thumbnailLink: "https://lh3.googleusercontent.com/b=s220" })]);
  world.picture = () => "#000";
  const page = await world.visit();
  const shape = (id) => page.evaluate(async (id) => {
    const one = Object.assign(new Image(), { src: localStorage[`clip-drop still ${id}`] });
    await one.decode();
    return [one.naturalWidth, one.naturalHeight];
  }, id);
  await soon(async () => assert.deepEqual([await shape("a"), await shape("b")], [[540, 960], [960, 540]]), 150);
  await world.close();
});

test("a clip that another tab is sending isn't called cut off, nor sent again, while this tab sends one too", { skip }, async () => {
  const world = await uploads();
  const [one, two] = [await world.visit(), await world.visit()];
  await pcFolder(two, ["alpha.mp4", "aaaaaaaaaa"], ["beta.mp4", "bbbbbbbbbbbb"]);
  await one.evaluate(() => (window.makesFor = 5000));
  await drop(one, ["alpha.mp4", "aaaaaaaaaa"]);
  await press(one);
  await two.goto(`${world.home}?new&owner`);
  await enterOwner(two);
  await two.evaluate(() => (window.makesFor = 5000));
  await two.click('.desk [data-key^="beta"] .tick');
  await two.click("#upload-picked");
  await soon(async () => assert.equal((await left(two)).length, 2));
  await two.evaluate(() => dispatchEvent(new Event("focus"))); // he was in the game, and comes back
  await sleep(700);
  assert.equal(await two.locator("#goon").count(), 0, "it isn't cut off");
  await two.click('.desk [data-key^="alpha"] .tick');
  await two.click("#upload-picked");
  await soon(async () => assert.match(await two.textContent("#toast"), /Another tab is sending that one/));
  await soon(async () => assert.deepEqual(await left(two), []), 150);
  assert.deepEqual(world.posted.toSorted(), ["alpha", "beta"]);
  await world.close();
});

test("a video that the page was told of is done, although the new list doesn't come", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit("?owner");
  await enter(page);
  let told = 0;
  let lists = 0;
  await world.context.route(/files\/old\?fields=id$/, (route) => (/"youtube"/.test(route.request().postData()) && told++, route.fallback()));
  await world.context.route(/drive\/v3\/files\?/, (route) => (told && lists++ < 6 ? route.abort() : route.fallback()));
  await sendOld(page);
  await soon(() => assert.ok(lists >= 3), 100);
  await sleep(1500);
  assert.equal(told, 1);
  assert.match(await page.textContent("#sheet"), /It's on YouTube.*Save the copy/s);
  await world.close();
});

test("from My PC a clip goes to YouTube under the title that is on the screen, also when it had to wait", { skip }, async () => {
  for (const typed of ["", "Ace, seen from below"]) {
    const world = await uploads();
    Object.assign(world.files.get("old"), { name: "Ace on the roof 2026-12-19 10-00-00.mp4", size: "9" });
    world.refuses = typed && "uploadLimitExceeded";
    const page = await world.visit();
    await pcFolder(page, ["Replay 2026-12-19 10-00-00.mp4", "123456789"]);
    await page.goto(`${world.home}?new&owner`);
    await enterOwner(page);
    await page.click(".desk .watch");
    await settled();
    assert.equal(await page.textContent("#sheet h2"), "Ace on the roof");
    if (typed) await page.fill("#pcname", typed);
    await page.click("#pcup");
    if (typed) {
      await soon(async () => assert.ok(Object.values((await kept(page, "left")) ?? {})[0]?.waits));
      world.refuses = "";
      await page.evaluate(() => { delete localStorage["clip-drop fit full"]; });
      await enterOwner(await world.visit("?owner"));
    }
    await soon(() => assert.deepEqual(world.posted, [typed || "Ace on the roof"]));
    assert.equal(world.files.get("old").name, "Ace on the roof 2026-12-19 10-00-00.mp4");
    await world.close();
  }
});

/* ---- what the last look over the player found ---- */
// A press on Back with the mouse, and what comes after so many milliseconds, while the clip is still on its way out.
const backAnd = async (page, wait, then) => {
  const box = await page.locator("#back").boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.up();
  await sleep(wait);
  await then();
  await sleep(1300);
};
test("the wheel right after Back rolls no other clip in, unseen", { skip }, async () => {
  const world = await make([clip("a", 0), posted("b", 1), clip("c", 2)]);
  const page = await world.visit();
  await page.click("[data-id=b]");
  await sleep(1300);
  await backAnd(page, 90, () => page.mouse.wheel(0, 120));
  assert.deepEqual(await page.evaluate(() => [location.search, document.querySelector("#player").hidden, [...document.querySelectorAll("video")].every((one) => one.paused)]), ["", true, true]);
  await page.click("[data-id=c]");
  await soon(async () => assert.ok(await page.isVisible("#player"), "and the next clip opens"));
  assert.equal(await page.evaluate(() => document.querySelector("#player").inert), false);
  await world.close();
});

test("two presses on Back leave the clip, not the page", { skip }, async () => {
  const world = await make([clip("a", 0)]);
  const page = await world.context.newPage();
  await page.goto(`${world.home}config.js`); // where somebody was before
  await page.goto(world.home);
  await page.waitForFunction(() => window.clipsReady);
  await page.click("[data-id=a]");
  await sleep(900);
  await backAnd(page, 150, () => page.mouse.click(34, 34));
  assert.equal(page.url(), world.home);
  await world.close();
});

test("a clip that Share paused before YouTube answered stays quiet when its subtitles come", { skip }, async () => {
  const world = await make([posted("a", 0)]);
  await (await world.visit()).close();
  world.files.set("s", small("s", "a.subtitles.vtt", "WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nhello\n"));
  world.hold = (ask, url) => (url.pathname === "/drive/v3/files" ? 1500 : 0);
  await world.context.addInitScript(() => (window.tubeTakes = 2200));
  const page = await world.context.newPage();
  await page.goto(`${world.home}?v=a`);
  await page.waitForFunction(() => window.clipsReady);
  await page.click("#share");
  await soon(async () => assert.deepEqual(await page.evaluate(() => tube.filter(([what]) => what === "opens").length), 2)); // one without YouTube's own
  await sleep(3000);
  assert.equal(await page.evaluate(() => document.querySelector("#play").ariaLabel), "Play");
  await world.close();
});

test("a sound under Files that is closed before it came says nothing more", { skip }, async () => {
  const sound = wave(20);
  const world = await make([{ id: "loose", name: "loose.wav", mimeType: "audio/wav", size: String(sound.length), createdTime: day(0), body: sound }]);
  const page = await world.visit("?files");
  world.hold = (ask, url) => (/files\/loose/.test(url.pathname) ? 900 : 0);
  await page.click("[data-file=loose]");
  await sleep(500);
  await page.click(".sheet .x");
  await sleep(1400);
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("two comments that Drive didn't take are both off the bar", { skip }, async () => {
  const world = await make([clip("a", 0)], { owner: true });
  const page = await world.visit("?v=a");
  const say = async (words) => {
    await page.keyboard.press("c");
    await page.fill("#saying", words);
    await page.press("#saying", "Enter");
  };
  await say("one");
  await sleep(500);
  await page.click("#enter");
  const marks = () => page.locator("#wave .marks i").count();
  await soon(async () => assert.equal(await marks(), 1));
  await sleep(700);
  await page.route(/\/files/, async (route) => (await sleep(1200), route.abort()));
  for (const words of ["two", "three"]) {
    await page.keyboard.press("ArrowRight");
    await sleep(200);
    await say(words);
  }
  assert.equal(await marks(), 3);
  await soon(async () => assert.equal(await page.inputValue("#saying"), "three two"), 80);
  assert.equal(await marks(), 1);
  await world.close();
});

test("Share and the pencil, pressed while the next clip slides in, are for the clip that is there", { skip }, async () => {
  const world = await make(["a", "b", "c"].map((id, i) => clip(id, i)), { owner: true });
  const page = await world.visit("?v=a");
  await sleep(600);
  for (const [button, says] of [["#share", () => page.textContent("#sheet .url")], ["#edit", () => page.inputValue("#called")]]) {
    if (button === "#edit") {
      await page.click(button);
      await sleep(500);
      await page.click("#enter");
      await page.waitForSelector("#called");
      await page.click("#sheet .x");
      await sleep(500);
    }
    const box = await page.locator(button).boundingBox();
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.keyboard.press("ArrowDown");
    await sleep(100);
    await page.mouse.down();
    await page.mouse.up();
    await sleep(900);
    assert.match(await says(), /v=a$|^Clip a$/);
    assert.deepEqual(await page.evaluate(() => [location.search, document.querySelector("#title").textContent]), ["?v=a", "Clip a"]);
    await page.click("#sheet .x");
    await sleep(300);
  }
  await page.keyboard.press("ArrowDown");
  await soon(async () => assert.equal(await page.textContent("#title"), "Clip b"));
  await world.close();
});

/* ---- a new sound for a beat, when the line breaks at the worst moment ---- */
// The beat's own file is written with the new sound in it, but the answer never comes.
const unheard = async (world) => {
  let once = true;
  await world.context.route(/\/upload\/drive\/v3\/files/, async (route) => {
    const asked = route.request();
    if (!once || !/tune\.json|"takes"/.test(asked.postData() ?? "")) return route.fallback();
    once = false;
    await route.fetch();
    return route.abort("connectionreset");
  });
};
for (const [whose, more] of [["the page's own", {}], ["the Drive connector's", { byHand: true }]]) for (const again of [true, false]) test(`${whose} beat keeps its new sound when only the answer was lost, ${again ? "and Save is pressed again" : "and the sheet is closed then"}`, { skip }, async () => {
  const world = await make(beat(0, ["a", wave(9)]).map((file) => ({ ...file, ...more })), { owner: true });
  const page = await world.visit("?tune=a&owner");
  await enter(page);
  await page.click("#tedit");
  await page.waitForSelector("#swap");
  await swapped(page);
  await unheard(world);
  await page.click("#keeps");
  await soon(async () => assert.match(await page.textContent("#sheet [role=alert]"), /didn't work/));
  if (again) {
    await page.click("#keeps");
    await soon(async () => assert.ok(!(await page.$("#sheet *")), await page.textContent("#sheet [role=alert]").catch(() => "")));
  } else {
    await page.click("#sheet .x");
    await sleep(6500);
  }
  const [{ id, trashed }] = [...world.files.values()].filter(({ name }) => name === "new take.wav");
  assert.ok(!trashed, "the new sound is there");
  await soon(async () => assert.match(await page.getAttribute("#tsave", "href"), new RegExp(id))); // and the page knows it
  const friend = await world.visit("?tunes");
  assert.equal(await friend.locator(".tunerow").count(), 1);
  await world.close();
});

test("a new sound that didn't get into the beat goes again when the sheet is closed", { skip }, async () => {
  const world = await make(beat(0, ["a", wave(9)]), { owner: true });
  const page = await world.visit("?tune=a&owner");
  await enter(page);
  await page.click("#tedit");
  await page.waitForSelector("#swap");
  await swapped(page);
  await world.context.route(/\/upload\/drive\/v3\/files\/ta\?/, (route) => route.fulfill({ status: 500, json: {} }));
  await page.click("#keeps");
  await soon(async () => assert.match(await page.textContent("#sheet [role=alert]"), /answered 500/));
  await page.click("#sheet .x");
  await soon(() => assert.equal(alive(world, /new take/).length, 0), 90);
  assert.ok(!world.files.get("a").trashed);
  await world.close();
});

test("a beat that is saved in part shows that part once the sheet is closed", { skip }, async () => {
  const world = await known(beat(0, ["a", wave(9)]));
  const page = await world.visit("?tune=a");
  await pencil(page);
  await swapped(page);
  await page.fill("#tcalled", "Moth");
  await page.click("#sheet .switch");
  world.deaf = true;
  await page.click("#keeps");
  await soon(async () => assert.match(await page.textContent("#sheet [role=alert]"), /didn't go through/));
  await page.click("#sheet .x");
  await soon(async () => assert.equal(await page.textContent("#ttitle"), "Moth"), 20);
  const [{ id }] = alive(world, /new take/);
  assert.match(await page.getAttribute("#tsave", "href"), new RegExp(id));
  await world.close();
});

test("the next beat shows its comments while one for the beat before is still on its way", { skip }, async () => {
  const world = await make([...beat(0, ["a", wave(20)]), ...beat(1, ["b", wave(20, 0.05)]), small("nb", "b.notes.json", JSON.stringify({ note: "", comments: [{ at: 2, text: "one" }, { at: 5, text: "two" }] }))], { owner: true });
  const page = await world.visit("?tune=a&owner");
  await enter(page);
  await page.click("#tplay");
  world.hold = (ask) => (ask.method === "POST" ? 800 : 0);
  await page.click("#ttalk");
  await page.fill("#tsaying", "hello");
  await page.press("#tsaying", "Enter");
  await page.click("#tnext");
  await soon(async () => assert.deepEqual([await page.textContent("#ttitle"), await page.locator("#twave .marks i").count()], ["Beat 1", 2]), 20);
  await page.click("#tprev");
  await soon(async () => assert.deepEqual([await page.textContent("#ttitle"), await page.locator("#twave .marks i").count()], ["Beat 0", 1]), 30);
  await world.close();
});

test("a deleted beat's visitors' comments end with its sound, and stay while the beat stays", { skip }, async () => {
  const [sound, words] = beat(1, ["b", wave(9)]);
  const world = await known([...beat(0, ["a", wave(9)]), open("a"), { ...sound, byHand: true }, { ...words, byHand: true }], ["a", "b"]);
  const refuses = (route) => (/^(PATCH|POST)$/.test(route.request().method()) ? route.fulfill({ status: 500, json: {} }) : route.fallback());
  const gone = async (id, address) => {
    const page = await world.visit(`?tune=${id}`);
    await pencil(page);
    await page.click("#tgone");
    await page.waitForSelector("#tall");
    await sleep(500);
    await world.context.route(address, refuses);
    await page.click("#tall");
    return page;
  };
  let page = await gone("a", /\/files\/na\?/); // its sound is in the trash, and then something goes wrong
  await soon(() => assert.deepEqual(world.told, ["open a gone"]));
  await page.close();
  page = await gone("b", /\/upload\/drive\/v3\/files\?/); // Drive's own: it can only leave the beat, and that isn't written
  await soon(async () => assert.match(await page.textContent("#sheet [role=alert]"), /answered 500/));
  assert.equal(world.told.length, 1);
  await world.context.unroute(/\/upload\/drive\/v3\/files\?/, refuses);
  await page.click("#tall");
  await soon(() => assert.deepEqual(world.told, ["open a gone", "open b gone"]));
  await world.close();
});

test("what the owner types goes over what the machine wrote for that clip while the pencil was open", { skip }, async () => {
  const world = await uploads();
  const page = await world.visit();
  await drop(page, ["alpha.mp4", [...FILM, 0, 0, 0, 8, ...Buffer.from("free")]]);
  await press(page);
  await soon(async () => assert.ok(await page.evaluate(() => Boolean(window.hears))), 100);
  await shut(page);
  await page.click(`[data-id="${inDrive(world, "alpha.mp4")[0].id}"]`);
  await sleep(500);
  await page.click("#edit");
  await page.waitForSelector("#draft:enabled", { state: "attached" });
  await page.click("#words summary");
  await page.fill("#draft", "0:01.0 by the owner");
  await page.evaluate(() => hears());
  await soon(() => assert.match(String(subtitlesIn(world)), /a machine heard this/));
  await page.click("#sheet #keep");
  await soon(() => assert.match(String(subtitlesIn(world)), /by the owner/));
  await closed(page);
  assert.equal(subtitlesIn(world).length, 1);
  await world.close();
});

test("subtitles that are in Drive aren't called lost when only the list doesn't come", { skip }, async () => {
  const world = await uploads();
  world.files.set("film", clip("film", 1, { body: FILM, size: String(FILM.length) }));
  const page = await world.visit("?v=film");
  await page.evaluate(() => document.querySelector("#cc").click());
  await enter(page);
  await soon(async () => assert.ok(await page.evaluate(() => Boolean(window.hears))), 100);
  world.hold = (ask, url) => (url.pathname === "/drive/v3/files" && !url.searchParams.get("q").includes("name=") && ask.socket.destroy(), 0);
  await page.evaluate(() => hears());
  await soon(async () => assert.match(await page.textContent("#toast"), /Subtitles added|could be made/), 200);
  assert.equal(await page.textContent("#toast"), "Subtitles added");
  assert.equal(subtitlesIn(world).length, 1);
  assert.equal(await page.getAttribute("#cc", "data-word"), "Subtitles on");
  await world.close();
});

test("the PC's code still works on the iPhone when the sign-in server's first answer got lost", { skip }, async () => {
  const world = await make([]);
  const asked = [];
  const phone = await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1", serviceWorkers: "block" });
  await phone.route(/^https:\/\//, (route) => {
    if (route.request().method() !== "POST") return route.abort();
    const { do: what } = route.request().postDataJSON();
    asked.push(what);
    if (asked.length === 1) return route.abort();
    return route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: what === "status" ? { ready: true, setUp: false } : { options: {} } });
  });
  const page = await phone.newPage();
  await page.goto(`${world.home}keys/#pair=a.b`);
  await page.click("button:text-is('Try again')");
  await page.waitForSelector("button:text-is('Create the passkey')", { timeout: 5000 });
  assert.deepEqual(asked, ["enrol-options", "enrol-options"]);
  await phone.close();
  await world.close();
});

for (const [whose, more, wait] of [["the page's own", {}, 6500], ["the Drive connector's", { byHand: true }, 500]]) test(`${whose} beat that is deleted after a swap whose answer got lost is gone, with its new sound`, { skip }, async () => {
  const world = await make([...beat(0, ["a", wave(9)]).map((file) => ({ ...file, ...more })), ...beat(1, ["b", wave(9)])], { owner: true });
  const page = await world.visit("?tune=a&owner");
  await enter(page);
  await page.click("#tedit");
  await page.waitForSelector("#swap");
  await swapped(page);
  await unheard(world);
  await page.click("#keeps");
  await soon(async () => assert.match(await page.textContent("#sheet [role=alert]"), /didn't work/));
  await page.click("#tgone");
  await page.click("#sheet .sure .act button:last-child"); // Throw it away
  await page.waitForSelector("#tall");
  await sleep(wait);
  await page.click("#tall");
  await soon(async () => assert.match(await page.textContent("#toast"), /out of Tunes|Moved to your Drive trash/), 120);
  await soon(() => assert.equal(alive(world, /new take/).length, 0));
  const friend = await world.visit("?tunes");
  assert.equal(await friend.locator(".tunerow").count(), 1);
  await world.close();
});

/* ---- the wall of clips and its light ---- */
const named = (id, i, name) => clip(id, i, { name: `${name || "Replay"} 2026-12-${28 - Math.floor(i / 6)} ${20 - (i % 6)}-00-00.mp4`, thumbnailLink: `https://lh3.googleusercontent.com/${id}=s220` });
const evening = () => ["newest", "one", "two", "", "three", "four", "", "five", "", "", "six", "", "a name that is so long that it needs more than one line under its clip", "seven", ""].map((name, i) => named(`w${i}`, i, name));

test("the clips go from wall to wall, and end together at every width", { skip }, async () => {
  const world = await make(evening());
  const page = await world.visit("");
  await page.waitForSelector(".wall .still img.seen");
  for (const width of [2560, 3440, 1920, 1440, 1200, 1100, 820, 700, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await sleep(120);
    const seen = await page.evaluate(() => {
      const box = (one) => { const { left, right, top, bottom } = one.getBoundingClientRect(); return { left, right, top, bottom }; };
      const flank = document.querySelector(".wall-flank");
      const cards = [...document.querySelectorAll(".wall .clip")];
      return { wall: box(document.querySelector(".wall")), hero: box(document.querySelector(".hero")), flank: getComputedStyle(flank).display === "contents" ? null : box(flank), cards: cards.map((one) => box(one.querySelector(".still"))), sideways: document.documentElement.scrollWidth - innerWidth, wide: document.body.clientWidth };
    });
    assert.ok(seen.sideways <= 0, `${width}: nothing sticks out`);
    assert.ok(seen.wall.right - seen.wall.left > seen.wide * 0.89, `${width}: the whole width`);
    assert.equal(Boolean(seen.flank), width >= 1180, `${width}: two rows beside the large one where there is room`);
    if (seen.flank) assert.ok(Math.abs(seen.flank.bottom - seen.hero.bottom) < 24 && Math.abs(seen.flank.right - seen.wall.right) < 1, `${width}: ${JSON.stringify(seen)}`);
    for (const one of seen.cards) {
      assert.ok(Math.abs((one.right - one.left) / (one.bottom - one.top) - 16 / 9) < 0.02, `${width}: every clip in its shape`);
      assert.ok(one.left >= seen.wall.left - 1 && one.right <= seen.wall.right + 1);
    }
    for (const a of seen.cards) for (const b of seen.cards) if (a !== b) assert.ok(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, `${width}: none lies over another`);
  }
  assert.deepEqual(world.wrong, []);
  await world.close();
});

// What is on the wall, as it is seen. Nothing of it may change because a mouse or the scrolling passes: he didn't like a light that did.
const looks = (page) => page.evaluate(() => [...document.querySelectorAll("#room, .wall, .wall [data-id], .wall .still")].map((one) => [one.className, one.getAttribute("style"), ...["opacity", "filter", "boxShadow"].map((name) => getComputedStyle(one)[name])].join(" ")).concat(document.querySelectorAll("#home canvas").length).join("\n"));
const LIT = "every clip at its full brightness";
const full = (page) => page.evaluate(() => [...document.querySelectorAll(".wall [data-id]")].every((one) => getComputedStyle(one).opacity === "1"));

test("the clips keep their light whatever the mouse does, and their colours are only asked for once", { skip }, async () => {
  const world = await make(evening());
  const page = await world.visit("");
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.waitForSelector("#room.shines");
  await sleep(700); // it comes slowly
  const before = await looks(page);
  assert.ok(await full(page), LIT);
  for (const id of ["w1", "w2", "w4"]) {
    await page.locator(`[data-id=${id}] .still`).hover();
    await sleep(600);
    assert.equal(await looks(page), before, id);
  }
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await sleep(300);
  assert.ok(await full(page), LIT);
  await page.mouse.move(2, 2);
  // and there is light: the canvas isn't empty, and nowhere too bright for the words on it
  const bright = () => page.evaluate(() => { const room = document.querySelector("#room"); const { data } = room.getContext("2d").getImageData(0, 0, room.width, room.height); let most = 0; for (let i = 0; i < data.length; i += 4) most = Math.max(most, (data[i] + data[i + 1] + data[i + 2]) / 3); return most; });
  const most = await bright();
  assert.ok(most > 30 && most < 130, String(most));
  // the other tabs have none of it
  await page.click('#dock button[data-value="files"]');
  await soon(async () => assert.deepEqual(await page.evaluate(() => [document.querySelector("#room").hidden, document.querySelector("#home").classList.contains("walled")]), [true, false]));
  await page.click('#dock button[data-value="clips"]');
  await page.waitForSelector("#room.shines:not([hidden])");
  assert.deepEqual(world.wrong, []);
  let small = 0;
  page.on("request", (one) => /=s32$/.test(one.url()) && small++);
  await page.reload();
  await page.waitForSelector("#room.shines");
  assert.equal(small, 0, "known from the last visit");
  await world.close();
});

test("on a phone the page is no wider than the screen, and the clips keep their light, wherever it is scrolled to", { skip }, async () => {
  const world = await make(evening());
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
  const picture = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36"><rect width="64" height="36" fill="#c84"/></svg>';
  await context.route(/^https:\/\//, (route) => (/googleusercontent/.test(route.request().url()) ? route.fulfill({ headers: { "access-control-allow-origin": "*" }, contentType: "image/svg+xml", body: picture }) : route.abort()));
  const page = await context.newPage();
  await page.goto(world.home);
  await page.waitForSelector("#room.shines");
  await sleep(300);
  // With anything past its edge a phone lays the page out wider and shrinks it: that shows in all three.
  const wide = () => page.evaluate(() => [innerWidth, document.documentElement.scrollWidth, Math.round(visualViewport.width * visualViewport.scale)].join());
  assert.equal(await wide(), "393,393,393");
  const ids = await page.evaluate(() => [...document.querySelectorAll(".wall [data-id]")].map((one) => one.dataset.id));
  await sleep(500);
  const before = await looks(page);
  for (const id of ids.slice(1)) {
    await page.evaluate((id) => { const box = document.querySelector(`[data-id=${id}] .still`).getBoundingClientRect(); scrollBy(0, box.top + box.height / 2 - innerHeight * 0.42); }, id);
    await sleep(150);
    assert.equal(await looks(page), before, id);
    assert.equal(await wide(), "393,393,393", id);
  }
  assert.ok(await full(page), LIT);
  for (const tab of ["?tunes", "?files"]) {
    await page.goto(world.home + tab);
    await sleep(300);
    assert.equal(await wide(), "393,393,393", tab);
  }
  await context.close();
  await world.close();
});

// The one that was lit once had a class whose name the player used for something else, and no finger or mouse could reach it.
test("every clip opens, with a finger and with a mouse", { skip }, async () => {
  const world = await make(evening());
  const picture = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36"><rect width="64" height="36" fill="#c84"/></svg>';
  for (const phone of [true, false]) {
    const context = await browser.newContext(phone ? { viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
    await context.route(/^https:\/\//, (route) => (/googleusercontent/.test(route.request().url()) ? route.fulfill({ headers: { "access-control-allow-origin": "*" }, contentType: "image/svg+xml", body: picture }) : route.abort()));
    const page = await context.newPage();
    await page.goto(world.home);
    await page.waitForSelector("#room.shines");
    await sleep(300);
    const two = await page.evaluate(() => [...document.querySelector(".wall .wall-pair").querySelectorAll("[data-id]")].map((one) => one.dataset.id));
    for (const id of ["w0", "w4", ...two]) {
      const at = await page.evaluate((id) => {
        const still = document.querySelector(`[data-id=${id}] .still`);
        still.scrollIntoView({ block: "center" });
        const box = still.getBoundingClientRect();
        const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
        return { x, y, hit: document.elementFromPoint(x, y)?.closest("[data-id]")?.dataset.id };
      }, id);
      assert.equal(at.hit, id, `${phone}`);
      if (!phone) await page.mouse.move(at.x, at.y);
      await sleep(500); // whatever a mouse that rests there does
      await (phone ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y));
      await soon(async () => assert.equal(new URL(page.url()).searchParams.get("v"), id));
      await page.waitForSelector("#player:not([hidden])");
      await page.goBack();
      await page.waitForSelector("#player", { state: "hidden" });
    }
    await context.close();
  }
  assert.deepEqual(world.wrong, []);
  await world.close();
});

test("after a skip the new title can be read from the first moment, also on a phone that stands still then", { skip }, async () => {
  const world = await make(evening());
  const page = await world.visit("?v=w4");
  await page.waitForSelector("#player:not([hidden])");
  await sleep(700);
  await page.evaluate(() => { // it stands still at the first picture of the title's move
    const { animate } = Element.prototype;
    Element.prototype.animate = function (...all) {
      const one = animate.apply(this, all);
      if (this.id === "info") one.pause();
      return one;
    };
  });
  const was = await page.textContent("#title");
  await page.click("#next");
  await soon(async () => assert.notEqual(await page.textContent("#title"), was));
  await soon(async () => assert.ok(await page.evaluate(() => document.querySelector("#info").getAnimations().length)));
  const seen = await page.evaluate(() => Number(getComputedStyle(document.querySelector("#info")).opacity));
  assert.ok(seen >= 0.5, `${seen}`);
  await world.close();
});

/* ---- an iPhone that is turned sideways ---- */
// Safari's bars are taken off its height, and the notch is there as long as the page reaches under it. turn(true): sideways.
async function iphone(world, address, { notch = 47, size = [390, 844], bars = 110, can = false } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] - 130 }, screen: { width: size[0], height: size[1] }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  await context.route(/^https:\/\//, (route) => (/iframe_api/.test(route.request().url()) ? route.fulfill({ contentType: "text/javascript", body: FRAMED }) : route.abort()));
  if (!can) await context.addInitScript(() => delete Element.prototype.requestFullscreen);
  await context.addInitScript(() => localStorage.setItem("clip-drop swipes", "1")); // it has read what a swipe does
  const page = await context.newPage();
  page.on("pageerror", (error) => world.wrong.push(error.message));
  const line = await context.newCDPSession(page);
  const turn = async (side) => {
    const lay = (wide) => line.send("Emulation.setDeviceMetricsOverride", { width: side ? wide : size[0], height: side ? size[0] - bars : size[1] - 130, screenWidth: size[0], screenHeight: size[1], deviceScaleFactor: 2, mobile: true });
    const inset = side && (await covers(page)) ? notch : 0;
    await line.send("Emulation.setSafeAreaInsetsOverride", { insets: { left: inset, right: inset, bottom: inset ? 21 : 0 } });
    await lay(size[1]);
    await sleep(60);
    if (!side || (await covers(page))) return;
    await line.send("Emulation.setSafeAreaInsetsOverride", { insets: { left: 0, right: 0, bottom: 0 } });
    await lay(size[1] - 2 * notch); // what Safari does with a page that keeps clear of the notch
    await sleep(60);
  };
  await page.goto(world.home + address);
  await page.waitForFunction(() => document.querySelector("#play").ariaLabel === "Pause");
  return { page, turn, close: () => context.close() };
}
const covers = (page) => page.evaluate(() => /viewport-fit=cover/.test(document.querySelector("meta[name=viewport]").content));
const boxOf = (page, name) => page.evaluate((one) => {
  const { left, top, right, bottom, width, height } = document.querySelector(one).getBoundingClientRect();
  return { left, top, right, bottom, width, height, middle: (left + right) / 2 };
}, name);
// As large as the room is: at rest that ends at the line to go home with, or that would lie on YouTube's subtitles.
const fills = (box, wide, high) => {
  assert.ok(Math.abs(box.height - high) < 1 && Math.abs(box.width - (high * 16) / 9) < 1, `${box.width} x ${box.height} in ${wide} x ${high}`);
  assert.ok(Math.abs(box.middle - wide / 2) < 1, `its middle is at ${box.middle} of ${wide}`);
};

for (const [where, file, picture] of [["YouTube", posted, "#tube"], ["Drive", clip, "#reel"]]) {
  test(`an iPhone turned sideways shows a clip from ${where} as large as Safari's bars allow, with nothing to press`, { skip }, async () => {
    const world = await make([file("a", 0, where === "Drive" && {}), said("a", 4), clip("b", 1)]);
    const { page, turn, close } = await iphone(world, "?v=a");
    await sleep(900);
    const upright = await placesOf(page, "#stage", "#wave", "#play", "#title");
    await turn(true);
    assert.equal(await covers(page), false); // or Safari draws the video in YouTube's frame too far to the right
    assert.equal(await isIdle(page), true);
    await sleep(500);
    fills(await boxOf(page, picture), 750, 280 - 14.7);
    assert.deepEqual(await seenOf(page, "#play", "#gear", "#wave", "#now"), [0, 0, 0, 0]);
    assert.ok(await page.evaluate(() => [...document.querySelectorAll(".pane")].every((one) => getComputedStyle(one).visibility === "hidden"))); // no strip of the next clip under it
    // A comment comes up at its moment all the same, beside the picture.
    await page.waitForSelector("#said:not([hidden])");
    await sleep(500);
    const [comment, clear] = [await boxOf(page, "#said"), await boxOf(page, picture)];
    assert.ok(comment.width > 40 && comment.left >= clear.right && comment.right <= 750, JSON.stringify(comment));
    assert.deepEqual(await seenOf(page, "#said"), [1]);
    // A touch on the picture brings the row back, and the picture makes place for it.
    await page.touchscreen.tap(375, 120);
    await sleep(600);
    assert.equal(await isIdle(page), false);
    const [small, row] = [await boxOf(page, picture), await boxOf(page, ".foot")];
    fills(small, 750, 280 - row.height);
    assert.ok(small.bottom <= row.top + 1 && Math.abs(row.bottom - 280) < 1 && row.height < 80, JSON.stringify([small, row]));
    assert.deepEqual(await seenOf(page, "#play", "#gear", "#wave"), [1, 1, 1]);
    for (const button of ["#prev", "#play", "#next", "#gear"]) assert.ok((await boxOf(page, button)).bottom <= 280 - 21, `${button} is clear of the line to go home with`);
    await goesIdle(page);
    await sleep(600);
    fills(await boxOf(page, picture), 750, 280 - 14.7);
    // And upright it is as it was.
    await turn(false);
    await sleep(600);
    assert.equal(await covers(page), true);
    assert.deepEqual(await placesOf(page, "#stage", "#wave", "#play", "#title"), upright);
    assert.deepEqual(await seenOf(page, "#play", "#wave"), [1, 1]);
    assert.deepEqual(world.wrong, []);
    await close();
    await world.close();
  });
}

test("on an iPhone one tap sends the buttons away, beside the picture and in it, upright and sideways", { skip }, async () => {
  const world = await make([posted("a", 0), clip("b", 1)]);
  const { page, turn, close } = await iphone(world, "?v=a");
  await sleep(900);
  const hits = () => page.evaluate(() => window.hits ?? 0);
  const [, bar] = await spotOf(page, "#back");
  for (const [x, y] of [[195, bar], await spotOf(page, "#stage", 0.5, -0.1)]) {
    await page.touchscreen.tap(x, y);
    await sleep(80);
    assert.deepEqual([await isIdle(page), await labelOf(page)], [true, "Pause"], `${x}, ${y}`);
    await sleep(500);
    assert.deepEqual(await seenOf(page, "#back", "#play", "#gear"), [0, 0, 0]);
    await page.touchscreen.tap(x, y);
    await sleep(400);
    assert.equal(await isIdle(page), false);
  }
  // In the picture the tap is YouTube's, and its own buttons come. Ours go.
  const middle = await spotOf(page, "#tube");
  await page.touchscreen.tap(...middle);
  await sleep(80);
  assert.deepEqual([await hits(), await isIdle(page)], [1, true]);
  await page.touchscreen.tap(...middle);
  await sleep(80);
  assert.equal(await hits(), 2); // and YouTube's can be pressed
  await page.touchscreen.tap(195, bar); // beside it ours come back, always
  await sleep(400);
  assert.equal(await isIdle(page), false);
  // Gone by a tap beside it: one in the picture brings them back, and the next sends them away.
  await page.touchscreen.tap(195, bar);
  await sleep(400);
  await page.touchscreen.tap(...middle);
  await sleep(400);
  assert.deepEqual([await hits(), await isIdle(page)], [2, false]);
  await page.touchscreen.tap(...middle);
  await sleep(80);
  assert.deepEqual([await hits(), await isIdle(page)], [3, true]);
  // Sideways the black at both sides of the picture.
  await turn(true);
  await sleep(600);
  for (const x of [30, 720]) {
    await page.touchscreen.tap(x, 90);
    await sleep(600);
    assert.equal(await isIdle(page), false);
    await page.touchscreen.tap(x, 90);
    await sleep(600);
    assert.deepEqual([await isIdle(page), await labelOf(page)], [true, "Pause"]);
    fills(await boxOf(page, "#tube"), 750, 280 - 14.7);
  }
  assert.deepEqual(world.wrong, []);
  await close();
  await world.close();
});

test("sideways a paused clip keeps its row, the next clip stays large, and closing it gives the page its edges back", { skip }, async () => {
  const world = await make([posted("a", 0), clip("b", 1), posted("c", 2)]);
  const other = await iphone(world, "?v=a");
  await other.page.click("#play");
  await other.turn(true);
  await sleep(300);
  assert.deepEqual([await isIdle(other.page), await seenOf(other.page, "#play", "#wave")], [false, [1, 1]]);
  await sleep(3000);
  assert.equal(await isIdle(other.page), false);
  await other.page.click("#play");
  await goesIdle(other.page);
  for (const [id, picture] of [["b", "#reel"], ["c", "#tube"]]) {
    await other.page.touchscreen.tap(375, 120);
    await sleep(500);
    await other.page.click("#next");
    await soon(async () => assert.equal(await which(other.page), id));
    await goesIdle(other.page);
    await sleep(600);
    fills(await boxOf(other.page, picture), 750, 280 - 14.7);
    assert.equal(await covers(other.page), false);
  }
  await other.page.evaluate(() => { // the browser's own way back: the row has none
    history.pushState(null, "", "./");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await other.page.waitForFunction(() => document.querySelector("#player").hidden);
  assert.deepEqual([await covers(other.page), await other.page.evaluate(() => /full|turned|idle/.test(document.querySelector("#player").className))], [true, false]);
  assert.deepEqual(world.wrong, []);
  await other.close();
  await world.close();
});

test("sideways the picture keeps clear of the row also while the gear is open, with subtitles and on a small iPhone", { skip }, async () => {
  const world = await make([posted("a", 0), { ...small("v", "a.subtitles.vtt", "WEBVTT\n\n00:00:00.000 --> 00:00:16.000\nbehind you\n"), mimeType: "text/vtt" }, clip("b", 1)]);
  const { page, turn, close } = await iphone(world, "?v=a", { notch: 0, size: [375, 667], bars: 100 });
  await turn(true);
  await sleep(500);
  const wide = await page.evaluate(() => innerWidth);
  const middle = async () => assert.ok(Math.abs((await boxOf(page, "#tube")).middle - wide / 2) < 1);
  await middle();
  await page.touchscreen.tap(wide / 2, 100);
  await sleep(500);
  await page.click("#gear");
  await sleep(500);
  const gears = await boxOf(page, "#gears");
  assert.ok((await boxOf(page, "#tube")).bottom <= gears.top + 1 && gears.bottom <= 275, JSON.stringify(gears));
  await middle();
  if (await page.evaluate(() => document.querySelector("#cc").getAttribute("aria-pressed") !== "true")) await page.click("#cc");
  await page.click("#gear");
  await goesIdle(page);
  await sleep(600);
  const [words, picture] = [await boxOf(page, "#lines"), await boxOf(page, "#tube")];
  assert.ok(words.height > 20 && picture.bottom <= words.top + 1 && words.bottom <= 275, JSON.stringify([words, picture]));
  assert.ok(picture.height > 200);
  assert.deepEqual(world.wrong, []);
  await close();
  await world.close();
});

test("a phone that gives a page its whole screen isn't touched when it is turned", { skip }, async () => {
  const world = await make([posted("a", 0), clip("b", 1)]);
  const { page, turn, close } = await iphone(world, "?v=a", { can: true });
  await turn(true);
  await sleep(300);
  assert.deepEqual([await covers(page), await page.evaluate(() => document.querySelector("#player").classList.contains("full"))], [true, false]);
  await close();
  await world.close();
});
