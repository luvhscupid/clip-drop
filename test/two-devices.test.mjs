// The page in real browsers, two of them at once, over one pretend Google Drive. It needs Playwright and a Chromium,
// which this project doesn't bring along, so without them these tests are skipped:
//   PLAYWRIGHT=/path/to/node_modules/playwright CHROMIUM=/path/to/chromium node --test test/two-devices.test.mjs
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
const CONFIG = 'export default { apiKey: "k", folderId: "folder", siteUrl: "http://localhost", cards: "https://cards.example", clientId: "c" };';
const GSI = `window.google = { accounts: { oauth2: {
  initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: "good", expires_in: 3599 }), window.signInTakes ?? 50) }),
  hasGrantedAllScopes: () => true, revoke() {},
} } };`;
let browser;
let server;
let home;
before(async () => {
  if (skip) return;
  browser = await createRequire(import.meta.url)(PLAYWRIGHT).chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox", "--headless=shell", "--proxy-server=direct://"] });
  server = http.createServer((ask, answer) => {
    const name = new URL(ask.url, "http://x").pathname.replace(/\/$/, "/index.html");
    const file = path.join(DOCS, name);
    if (name === "/config.js") return answer.writeHead(200, { "content-type": "text/javascript" }).end(CONFIG);
    if (!fs.existsSync(file)) return answer.writeHead(404).end();
    answer.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(fs.readFileSync(file));
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  home = `http://localhost:${server.address().port}/`;
});
after(async () => {
  await browser?.close();
  server?.close();
});

const words = (notes) => ({ description: JSON.stringify(notes), size: String(Buffer.byteLength(JSON.stringify(notes))), text: JSON.stringify(notes) });
// One Drive for every device. behind: a list of files that the folder's listing still shows as they were.
function makeDrive(...files) {
  let count = 0;
  const drive = { files: new Map(), changes: [], sessions: new Map(), behind: null, slow: 0, dead: false, says: 0, refuse: () => false, reads: 0 };
  const put = (file) => drive.files.set(file.id, { createdTime: `2026-12-22T15:00:0${count++}Z`, version: "1", ...file });
  drive.put = put;
  drive.notes = () => [...drive.files.values()].filter((file) => file.name.endsWith(".notes.json") && !file.trashed).map((file) => JSON.parse(file.text));
  put({ id: "clipA", name: "Win 2026-12-22 22-18-47.mp4", mimeType: "video/mp4", size: "1000", videoMediaMetadata: { durationMillis: "16000" }, properties: { youtube: "abcdefghijk" } });
  files.forEach(put);
  const shape = ({ text, ...file }) => ({ ...file, capabilities: { canTrash: !file.byHand, canAddChildren: true } }); // byHand: it came into Drive another way, so the page can only read it
  const parts = (body) => body.split(/\r\n\r\n/).slice(1).map((one) => one.split("\r\n--")[0]);
  drive.answer = (ask) => {
    const url = new URL(ask.url());
    const method = ask.method();
    const id = url.pathname.split("/files/")[1]?.split("/")[0];
    if (method === "PUT") {
      const facts = drive.sessions.get(url.pathname);
      if (!facts) return { status: 404 };
      put({ id: `up${count}`, mimeType: "x", size: "9", ...facts });
      return { json: { id: `up${count - 1}` } };
    }
    if (method === "GET" && url.pathname.endsWith("/files")) {
      const name = /name='([^']+)'/.exec(url.searchParams.get("q"))?.[1];
      const list = drive.behind ?? [...drive.files.values()].filter((file) => !file.trashed);
      return { json: { files: list.filter((file) => !name || file.name === name).map(shape).reverse() } };
    }
    if (id === "folder") return { json: shape({}) };
    const file = drive.files.get(id);
    if (method === "GET" && url.searchParams.get("alt") === "media" && file?.text) drive.reads++;
    if (method === "GET") return !file ? { status: 404 } : url.searchParams.get("alt") === "media" ? { body: file.text ?? "" } : { json: shape(file) };
    if (url.pathname.endsWith("/permissions")) return { json: {} };
    drive.changes.push(`${method} ${file?.name ?? "new"}`);
    if (file?.byHand) return { status: 404 };
    if (drive.refuse(file, ask)) return { status: 500 };
    if (url.searchParams.get("uploadType") === "resumable") {
      const session = `/session${++count}`;
      drive.sessions.set(session, ask.postDataJSON());
      return { status: 200, headers: { location: `https://www.googleapis.com${session}` }, json: {} };
    }
    const [facts, text] = url.searchParams.get("uploadType") === "multipart" ? [JSON.parse(parts(ask.postData())[0]), parts(ask.postData())[1]] : [ask.postDataJSON()];
    const next = { ...file, ...facts, ...(text !== undefined && { text, size: String(Buffer.byteLength(text)) }), version: String(Number(file?.version ?? 0) + 1) };
    next.id ??= `made${++count}`;
    put(next);
    return { json: { id: next.id, version: next.version } };
  };
  return drive;
}
const FILM = fs.readFileSync(new URL("./clip.mp4", import.meta.url)); // 16 seconds
const film = { id: "film", name: "Film 2026-12-20 20-00-00.mp4", mimeType: "video/mp4", size: String(FILM.length), videoMediaMetadata: { durationMillis: "16000" } };
// YouTube's player, as far as the page uses it: it starts by itself, and says what it was opened with. seen: every one of them.
const TUBE = `window.seen = []; window.YT = { Player: class {
  constructor(spot, { playerVars, events }) {
    Object.assign(this, { vars: playerVars, events, state: -1, now: playerVars.start, quiet: Boolean(playerVars.mute), heard: false, gone: false, loud: 50 });
    seen.push(this);
    this.clock = setInterval(() => { if (this.state === 1) { this.now += 0.05; if (!this.quiet) this.heard = true; } }, 50);
    setTimeout(() => { if (this.gone) return; events.onReady({}); setTimeout(() => this.gone || this.playVideo(), 60); }, 60);
  }
  say(state) { this.state = state; setTimeout(() => this.gone || this.events.onStateChange({ data: state })); }
  playVideo() { this.say(1); } pauseVideo() { this.say(2); }
  seekTo(to) { this.now = to; } getCurrentTime() { return this.now; } getDuration() { return 16; }
  mute() { this.quiet = true; } unMute() { this.quiet = false; } isMuted() { return this.quiet; }
  setVolume(to) { this.loud = to; } getVolume() { return this.loud; } getVideoLoadedFraction() { return window.arrived ?? 0; }
  getPlayerState() { return this.state; } setPlaybackRate() {} getAvailableQualityLevels() { return ["hd2160"]; }
  destroy() { this.gone = true; clearInterval(this.clock); }
} }; setTimeout(() => onYouTubeIframeAPIReady());`;
async function device(drive, { owner = true, address = "", context, worker = false, tube = false } = {}) {
  const place = context ?? (await browser.newContext({ viewport: { width: 1000, height: 800 }, serviceWorkers: worker ? "allow" : "block" }));
  if (!context) {
    if (owner) await place.addInitScript(() => localStorage.setItem("clip-drop owner in", "1"));
    await place.route((url) => url.hostname !== "localhost", async (route) => {
      const { hostname, pathname } = new URL(route.request().url());
      if (hostname === "accounts.google.com") return route.fulfill({ contentType: "text/javascript", body: GSI });
      if (tube && pathname === "/iframe_api") return route.fulfill({ contentType: "text/javascript", body: TUBE });
      if (hostname !== "www.googleapis.com" || pathname.startsWith("/upload/youtube")) return route.abort();
      if (drive.dead && pathname.endsWith("/film")) return route.abort("connectionreset");
      if (drive.blocked && pathname.endsWith("/film")) { // Google blocks this network: the file's facts still come
        if (!/alt=media/.test(route.request().url())) return route.fulfill({ json: {}, headers: { "access-control-allow-origin": "*" } });
        await new Promise((resolve) => setTimeout(resolve, drive.blocked));
        return route.abort("failed").catch(() => {});
      }
      if (pathname.endsWith("/film") && /alt=media/.test(route.request().url())) {
        if (drive.says) return route.fulfill({ status: drive.says, json: { error: { errors: [{ reason: "downloadQuotaExceeded" }] } }, headers: { "access-control-allow-origin": "*" } });
        const body = drive.film ?? FILM;
        const [, from, to] = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? "bytes=0-");
        const end = Math.min(to ? Number(to) : body.length - 1, body.length - 1);
        return route.fulfill({ status: 206, body: body.subarray(Number(from), end + 1), headers: { "access-control-allow-origin": "*", "content-type": "video/mp4", "accept-ranges": "bytes", "content-range": `bytes ${from}-${end}/${body.length}` } });
      }
      const { headers, ...answer } = drive.answer(route.request());
      if (drive.slow && route.request().method() !== "GET") await new Promise((resolve) => setTimeout(resolve, drive.slow));
      return route.fulfill({ ...answer, headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "location", ...headers } });
    });
  }
  const page = await place.newPage();
  await page.goto(home + address);
  await page.waitForFunction(() => window.clipsReady);
  return page;
}
// A sheet takes no tap in its first moment: that one was meant for what was there before. A robot is quicker than that.
const moment = () => new Promise((resolve) => setTimeout(resolve, 500));
const enter = async (page) => {
  const button = page.locator("#sheet #enter");
  if (!(await button.waitFor({ timeout: 1500 }).then(() => true, () => false))) return;
  await moment();
  await button.click();
};
async function comment(page, text) {
  await page.click("#talk");
  await page.fill("#saying", text);
  await page.press("#saying", "Enter");
  await enter(page);
}
const soon = async (check) => {
  for (let i = 0; ; i++) {
    try {
      return await check();
    } catch (error) {
      if (i > 40) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
};
const said = (drive) => drive.notes().flatMap((one) => one.comments.map(({ text }) => text)).sort();
const OLD = { note: "old note", comments: [{ at: 1, text: "first" }, { at: 3, text: "second" }] };
const notes = (id, all) => ({ id, name: "clipA.notes.json", mimeType: "application/json", ...words(all) });

test("an edit on the PC keeps the comment that the iPhone wrote meanwhile", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD));
  const [pc, phone] = [await device(drive, { address: "?v=clipA" }), await device(drive, { address: "?v=clipA" })];
  await pc.click("#edit");
  await enter(pc);
  await pc.waitForSelector("#said-note:enabled");
  await comment(phone, "from the phone");
  await soon(() => assert.ok(said(drive).includes("from the phone")));
  await pc.fill("#said-note", "new note");
  await pc.locator(".talks button").first().click();
  await pc.click("#keep");
  await soon(() => assert.equal(drive.notes()[0].note, "new note"));
  assert.deepEqual(said(drive), ["from the phone", "second"]);
});

test("a second comment right after the first keeps what came from the iPhone in between", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD));
  const [pc, phone] = [await device(drive, { address: "?v=clipA" }), await device(drive, { address: "?v=clipA" })];
  await comment(pc, "pc one");
  await soon(() => assert.ok(said(drive).includes("pc one")));
  await comment(phone, "from the phone");
  await soon(() => assert.ok(said(drive).includes("from the phone")));
  await comment(pc, "pc two");
  await soon(() => assert.ok(said(drive).includes("pc two")));
  assert.deepEqual(said(drive), ["first", "from the phone", "pc one", "pc two", "second"]);
  await soon(async () => assert.equal(await pc.locator("#wave .marks i").count(), 5));
});

test("the first comment from two devices makes one file, also when Drive's list is behind", { skip }, async () => {
  const drive = makeDrive();
  const [pc, phone] = [await device(drive, { address: "?v=clipA" }), await device(drive, { address: "?v=clipA" })];
  await comment(phone, "from the phone");
  await soon(() => assert.deepEqual(said(drive), ["from the phone"]));
  await comment(pc, "from the pc");
  await soon(() => assert.deepEqual(said(drive), ["from the pc", "from the phone"]));
  assert.equal(drive.notes().length, 1);
  drive.behind = [drive.files.get("clipA")]; // no notes file in it at all
  await comment(pc, "pc again");
  await soon(() => assert.ok(said(drive).includes("pc again")));
  assert.equal(drive.notes().length, 1);
});

test("two comment files from before show together, and become one at the next change", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD), notes("m", { note: "", comments: [{ at: 5, text: "lost one" }] }));
  const pc = await device(drive, { address: "?v=clipA" });
  await soon(async () => assert.equal(await pc.locator("#wave .marks i").count(), 3));
  await comment(pc, "new");
  await soon(() => assert.equal(drive.notes().length, 1));
  assert.deepEqual(said(drive), ["first", "lost one", "new", "second"]);
});

test("a friend who comes back sees the new comments without a reload", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD));
  const first = await device(drive, { owner: false, address: "?v=clipA" });
  await first.waitForSelector("#wave .marks i", { state: "attached" });
  drive.put(notes("n", { note: "new note", comments: [...OLD.comments, { at: 5, text: "new" }] }));
  const again = await device(drive, { address: "?v=clipA", context: first.context() });
  await soon(async () => assert.deepEqual([await again.locator("#note").textContent(), await again.locator("#wave .marks i").count()], ["new note", 3]));
});

test("the bar never loses a comment while the one before it is still being saved", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD));
  const pc = await device(drive, { address: "?v=clipA" });
  await comment(pc, "one");
  await soon(() => assert.ok(said(drive).includes("one")));
  drive.slow = 700;
  await comment(pc, "two");
  await pc.click("#talk");
  await pc.fill("#saying", "three");
  await pc.press("#saying", "Enter");
  let least = 9;
  for (let i = 0; i < 25; i++) {
    least = Math.min(least, await pc.locator("#wave .marks i").count());
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(least, 5);
  assert.deepEqual(said(drive), ["first", "one", "second", "three", "two"]);
});

test("the sheet shows what the iPhone changed right after a comment of the PC", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD));
  const pc = await device(drive, { address: "?v=clipA" });
  await comment(pc, "one");
  await soon(() => assert.ok(said(drive).includes("one")));
  drive.put({ ...drive.files.get("n"), version: "9", ...words({ ...drive.notes()[0], note: "from the phone" }) });
  await pc.click("#edit");
  await pc.waitForSelector("#said-note:enabled");
  assert.equal(await pc.inputValue("#said-note"), "from the phone");
});

test("a deleted comment that a second file still holds isn't called saved", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD), notes("m", { note: "", comments: [{ at: 5, text: "goes" }] }));
  const pc = await device(drive, { address: "?v=clipA" });
  drive.refuse = (file, ask) => file?.id === "m" && /trashed/.test(ask.postData());
  await pc.click("#edit");
  await enter(pc);
  await pc.waitForSelector("#said-note:enabled");
  await pc.locator(".talks button").nth(2).click();
  await pc.click("#keep");
  await soon(async () => assert.match(await pc.locator("#sheet [role=alert]").textContent(), /Try again/i));
  drive.refuse = () => false;
  await pc.click("#keep");
  await soon(() => assert.equal(drive.notes().length, 1));
  assert.deepEqual(said(drive), ["first", "second"]);
});

const throwAway = async (page) => {
  await page.keyboard.press("Escape");
  await page.click("#sheet .sure .pill:not(.w)");
};
test("words that didn't change aren't asked for again on a later visit", { skip }, async () => {
  const drive = makeDrive({ ...notes("n", OLD), description: undefined, md5Checksum: "same" });
  const first = await device(drive, { owner: false, address: "?v=clipA" });
  await first.waitForSelector("#wave .marks i", { state: "attached" });
  drive.reads = 0;
  const again = await device(drive, { address: "?v=clipA", context: first.context() });
  await again.waitForSelector("#wave .marks i", { state: "attached" });
  await quiet();
  assert.equal(drive.reads, 1);
});

const PDF = { name: "passport scan.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(500, 1) };
const CLIP = { name: "win.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(900, 1) };
const there = (drive, name) => [...drive.files.values()].some((file) => file.name === name);
const quiet = () => new Promise((resolve) => setTimeout(resolve, 1500));

test("a file goes on the page after the press, not before", { skip }, async () => {
  const drive = makeDrive();
  const pc = await device(drive);
  await pc.click("#add");
  await pc.setInputFiles("#pick", [PDF, { ...PDF, name: "other.txt", mimeType: "text/plain" }]);
  await enter(pc);
  await quiet();
  assert.deepEqual(drive.changes, []);
  await pc.click('[data-leave="1"]');
  await pc.click("#put");
  await enter(pc);
  await soon(() => assert.ok(there(drive, PDF.name)));
  await quiet();
  assert.ok(!there(drive, "other.txt"), "what was left out stays out");
});

test("a file that was picked with a video waits for the same press", { skip }, async () => {
  const drive = makeDrive();
  const pc = await device(drive);
  const pick = async () => {
    await pc.click("#add");
    await pc.setInputFiles("#pick", [PDF, CLIP]);
    await enter(pc);
    await quiet();
  };
  await pick();
  assert.deepEqual(drive.changes, []);
  assert.match(await pc.locator(".sheet").textContent(), /passport scan\.pdf/);
  await throwAway(pc);
  await quiet();
  assert.deepEqual(drive.changes, [], "closed is no");
  await pick();
  await pc.click("#start:enabled");
  await soon(() => assert.ok(there(drive, PDF.name)));
});

const names = (drive) => [...drive.files.values()].map((file) => file.name).filter((name) => /pdf|txt/.test(name)).sort();
const more = (page, name) => page.evaluate((name) => {
  const data = new DataTransfer();
  data.items.add(new File(["late"], name, { type: "text/plain" }));
  dispatchEvent(new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true }));
}, name);

test("a press covers the files that were there, however the sign-in goes", { skip }, async () => {
  const drive = makeDrive();
  const pc = await device(drive);
  await pc.evaluate(() => (window.signInTakes = 1500));
  await pc.click("#add");
  await pc.setInputFiles("#pick", [PDF, CLIP]);
  await pc.click("#start:enabled");
  await more(pc, "late.txt");
  await soon(() => assert.deepEqual(names(drive), [PDF.name]));
  await quiet();
  assert.deepEqual(names(drive), [PDF.name], "late.txt has no yes");
  assert.match(await pc.locator("#sheet").textContent(), /Not on your page yet.*late\.txt/);

  const other = makeDrive();
  const phone = await device(other);
  await phone.evaluate(() => (window.signInTakes = 1500));
  await phone.click("#add");
  await phone.setInputFiles("#pick", [PDF, CLIP]);
  await phone.click("#start:enabled");
  await phone.keyboard.press("Escape");
  await soon(() => assert.deepEqual(names(other), [PDF.name]));
});

test("files that wait stay when another one comes, on every sheet", { skip }, async () => {
  const drive = makeDrive();
  const pc = await device(drive);
  await pc.click("#add");
  await pc.setInputFiles("#pick", [PDF, CLIP]);
  await pc.click("#others");
  await more(pc, "late.txt");
  assert.match(await pc.locator("#sheet").textContent(), /passport scan\.pdf.*late\.txt/);
  await throwAway(pc);
  await pc.click("#add");
  await pc.setInputFiles("#pick", [PDF]);
  await pc.click("#put"); // asks for the sign-in
  await pc.waitForSelector("#sheet #enter");
  await more(pc, "late.txt");
  assert.match(await pc.locator("#sheet").textContent(), /passport scan\.pdf.*late\.txt/);
  assert.deepEqual(drive.changes, []);
  await pc.click("#put");
  await enter(pc);
  await soon(() => assert.deepEqual(names(drive), ["late.txt", PDF.name]));
});

test("files that wait stay when a clip that went on is stopped", { skip }, async () => {
  const drive = makeDrive();
  const pc = await device(drive);
  await pc.evaluate(() => {
    localStorage["clip-drop fit left"] = JSON.stringify({ "win.mp4|900": { name: "win.mp4", title: "win", privacy: "unlisted", kids: false } });
  });
  await pc.reload();
  await pc.waitForFunction(() => window.clipsReady);
  await pc.keyboard.press("Escape");
  await pc.click("#add");
  await pc.route("**/fit-worker.js*", () => {}); // never gets to it
  await pc.setInputFiles("#pick", [PDF, CLIP]);
  await pc.locator("#sheet [data-up] button").click();
  await soon(async () => assert.match(await pc.locator("#sheet").textContent(), /passport scan\.pdf/));
  assert.ok(await pc.locator("#put").isVisible());
  assert.deepEqual(names(drive), []);
});

test("deleting also takes the comments that another device made since", { skip }, async () => {
  const drive = makeDrive();
  const pc = await device(drive, { address: "?v=clipA" });
  await pc.click("#edit");
  await enter(pc);
  await pc.waitForSelector("#said-note:enabled");
  drive.put(notes("n", OLD));
  await pc.click("#sheet #gone");
  await pc.click("#sheet #gone.press:enabled:text-is('Delete')");
  await soon(() => assert.ok(drive.files.get("clipA").trashed && drive.files.get("n").trashed));
});

test("deleting says that the video on YouTube stays, and only when there is one", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD), notes("m", OLD), { id: "clipB", name: "Plain 2026-12-21 20-00-00.mp4", mimeType: "video/mp4", size: "2000" });
  const ask = async (id) => {
    const pc = await device(drive, { address: `?v=${id}` });
    await pc.click("#edit");
    await enter(pc);
    await pc.click(".sheet #gone");
    return pc;
  };
  assert.doesNotMatch(await (await ask("clipB")).locator(".sheet").textContent(), /YouTube/);
  const pc = await ask("clipA");
  assert.match(await pc.locator(".sheet").textContent(), /YouTube stays up/);
  assert.equal(await pc.locator(".sheet a").getAttribute("href"), "https://studio.youtube.com/video/abcdefghijk/edit");
  await pc.click(".sheet #gone");
  await soon(() => assert.ok(["clipA", "n", "m"].every((id) => drive.files.get(id).trashed)));
});

/* ---- sharing ---- */
const now = (page) => page.evaluate(() => Math.max(...[...document.querySelectorAll("video")].map((one) => one.currentTime)));
const jump = async (page, to) => {
  await soon(async () => assert.ok((await now(page)) > 0));
  await page.evaluate((to) => ([...document.querySelectorAll("video")].find((one) => one.readyState).currentTime = to), to);
};

test("Share is one link to the whole clip on this page, and one button", { skip }, async () => {
  const drive = makeDrive({ ...film, properties: { youtube: "abcdefghijk" } });
  const page = await device(drive, { owner: false, address: "?v=film" });
  await page.click("#share");
  assert.equal(await page.locator("#sheet .url").textContent(), "https://cards.example/film");
  assert.equal(await page.locator("#sheet button").count(), 2, "the X and Copy link");
  await page.evaluate(() => (navigator.clipboard.writeText = async (text) => (window.copied = text)));
  await moment();
  await page.click("#copy");
  assert.equal(await page.evaluate(() => window.copied), "https://cards.example/film");
  await soon(async () => assert.equal(await page.locator("#sheet .sheet").count(), 0));
  const old = await device(drive, { address: "?v=film&t=7", context: page.context() });
  await soon(async () => assert.ok((await now(old)) >= 7));
  const end = await device(drive, { address: "?v=film&t=16", context: page.context() });
  await soon(async () => assert.ok((await now(end)) > 0.2));
  assert.ok((await now(end)) < 10, "a link to the end plays from the start");
});

test("Share on a beat is a link that has a card in chats, to the version that is open", { skip }, async () => {
  const take = (id, v) => ({ id, v, long: 60, wave: "a".repeat(110) });
  const drive = makeDrive(...beat(), { id: "s2", name: "Lamp v2.mp3", mimeType: "audio/mpeg", size: "9" });
  Object.assign(drive.files.get("t1"), words({ title: "Lamp", bpm: 142, key: 17, ink: -1, plain: false, takes: [take("s1", 1), take("s2", 2)] }));
  const shared = async (address) => {
    const page = await device(drive, { owner: false, address });
    await page.click("#tshare");
    await page.evaluate(() => (navigator.clipboard.writeText = async (text) => (window.copied = text)));
    await moment();
    await page.click("#tcopy");
    return page.evaluate(() => window.copied);
  };
  assert.equal(await shared("?tune=s1"), "https://cards.example/tune/s1");
  assert.equal(await shared("?tune=s1&take=1"), "https://cards.example/tune/s1?take=1");
});

/* ---- what was typed ---- */
const editing = async (page) => {
  await page.click("#edit");
  await enter(page);
  await page.waitForSelector("#said-note:enabled");
};
const ways = {
  "the page's own back button": (page) => page.click("#back"),
  Escape: (page) => page.keyboard.press("Escape"),
  "the Back button": (page) => page.evaluate(() => history.back()),
  "a pull": (page) => page.evaluate(() => {
    const top = document.querySelector("#sheet header");
    top.setPointerCapture = () => {};
    const send = (type, y) => top.dispatchEvent(new PointerEvent(type, { pointerId: 5, isPrimary: true, pointerType: "touch", clientX: 300, clientY: y, bubbles: true }));
    send("pointerdown", 100);
    send("pointermove", 500);
    send("pointerup", 500);
  }),
};
for (const [way, take] of Object.entries(ways)) {
  test(`what was typed survives ${way}`, { skip }, async () => {
    const page = await device(makeDrive(notes("n", OLD)));
    await page.click("[data-id=clipA]");
    await editing(page);
    await take(page);
    await soon(async () => assert.equal(await page.locator("#sheet .sheet").count(), 0, "nothing was changed, so it closes"));
    if (/back button/i.test(way)) await page.click("[data-id=clipA]");
    await editing(page);
    await page.fill("#called", "My title");
    await take(page);
    await page.waitForSelector("#sheet .sure");
    assert.equal(await page.inputValue("#called"), "My title");
    assert.match(page.url(), /v=clipA/);
    await page.click("#sheet .sure .w");
    assert.equal(await page.inputValue("#called"), "My title");
    await take(page);
    await page.click("#sheet .sure .pill:not(.w)");
    await soon(async () => assert.equal(await page.locator("#sheet .sheet").count(), 0));
    if (/back button/i.test(way)) await soon(async () => assert.doesNotMatch(page.url(), /v=/));
  });
}

test("the X closes, a save closes, and a removed comment counts as a change", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD));
  const page = await device(drive, { address: "?v=clipA" });
  await editing(page);
  await page.fill("#said-note", "typed");
  await page.click("#sheet .x");
  assert.equal(await page.locator("#sheet .sheet").count(), 0);
  await editing(page);
  await page.locator(".talks button").first().click();
  await page.keyboard.press("Escape");
  await page.click("#sheet .sure .w");
  await page.click("#keep");
  await soon(() => assert.deepEqual(said(drive), ["second"]));
  await soon(async () => assert.equal(await page.locator("#sheet .sheet").count(), 0));
});

test("picked clips and files aren't dropped by a stray tap, and an upload that goes on doesn't ask", { skip }, async () => {
  const drive = makeDrive();
  const page = await device(drive);
  for (const some of [[PDF], [CLIP], [PDF, CLIP]]) {
    await page.click("#add");
    await page.setInputFiles("#pick", some);
    await quiet();
    await page.mouse.click(5, 5);
    await page.click("#sheet .sure .w");
    assert.match(await page.locator("#sheet").textContent(), some[0] === PDF ? /passport/ : /win/);
    await page.keyboard.press("Escape");
    await page.click("#sheet .sure .pill:not(.w)");
  }
  await page.click("#add");
  await page.setInputFiles("#pick", [PDF]);
  await page.click("#put");
  await enter(page);
  await page.waitForSelector("#sheet .sending");
  await moment();
  await page.mouse.click(5, 5);
  await soon(async () => assert.equal(await page.locator("#sheet .sheet").count(), 0));
});

test("a comment that wasn't sent is there the next time, until it is crossed out", { skip }, async () => {
  const page = await device(makeDrive(), { address: "?v=clipA" });
  await page.click("#talk");
  await page.fill("#saying", "half a thought");
  await page.press("#saying", "Escape");
  await page.click("#talk");
  assert.equal(await page.inputValue("#saying"), "half a thought");
  await page.click("#unsaid");
  await page.click("#talk");
  assert.equal(await page.inputValue("#saying"), "");
});

test("a clip that was thrown away beside an upload isn't asked about again", { skip }, async () => {
  const page = await device(makeDrive());
  await page.route("**/fit-worker.js*", () => {});
  await page.click("#add");
  await page.setInputFiles("#pick", [CLIP]);
  await page.click("#start:enabled");
  await page.waitForSelector("#sheet [data-up]");
  await page.keyboard.press("Escape");
  await page.click("#add");
  await moment();
  await page.click("#more");
  await page.setInputFiles("#pick", [{ ...CLIP, name: "second.mp4", buffer: Buffer.alloc(800, 2) }]);
  await page.waitForSelector("#start");
  await throwAway(page);
  await page.click("#add");
  await page.keyboard.press("Escape");
  await soon(async () => assert.equal(await page.locator("#sheet .sheet").count(), 0));
});

test("asked twice, the focus stays, and Delete asks before typed words go", { skip }, async () => {
  const page = await device(makeDrive(notes("n", OLD)), { address: "?v=clipA" });
  await editing(page);
  await page.fill("#called", "My title");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.click("#sheet .sure .w");
  assert.ok(await page.evaluate(() => document.querySelector("#sheet").contains(document.activeElement)));
  await page.click("#sheet #gone");
  await page.click("#sheet .sure .w");
  assert.equal(await page.inputValue("#called"), "My title");
  await page.click("#sheet #gone");
  await page.click("#sheet .sure .pill:not(.w)");
  assert.match(await page.locator("#sheet").textContent(), /YouTube stays up/);
});

test("a comment that Drive didn't take is there when the clip is opened again", { skip }, async () => {
  const drive = makeDrive(film);
  const page = await device(drive, { address: "?v=clipA" });
  drive.refuse = () => true;
  drive.slow = 700;
  await comment(page, "not lost");
  await page.click("#back");
  await quiet();
  await page.click("[data-id=clipA]");
  await page.click("#talk");
  assert.equal(await page.inputValue("#saying"), "not lost");
});

/* ---- why a clip doesn't play ---- */
const why = (page) => page.locator("#over .heavy").textContent({ timeout: 25000 });
for (const worker of [false, true]) {
  test(`a lost connection is called that, and Try again goes on from there${worker ? ", with the page's worker" : ""}`, { skip }, async () => {
    const drive = makeDrive(film);
    drive.dead = true;
    const page = await device(drive, { owner: false, worker });
    await page.click("[data-id=film]");
    assert.match(await why(page), /didn't get here/);
    drive.dead = false;
    await page.click("#over [data-again]");
    await jump(page, 9);
    await soon(async () => assert.ok((await now(page)) > 9));
    if (worker) return; // it has the rest of such a small clip by now
    drive.dead = true;
    await page.evaluate(async () => {
      const film = [...document.querySelectorAll("video")].find((one) => one.readyState);
      film.pause();
      film.currentTime = 12;
      await new Promise((resolve) => film.addEventListener("seeking", resolve, { once: true }));
      film.src = film.src.replace(/#.*|$/, `${film.src.includes("?") ? "&" : "?"}broken`); // as when the bytes run out
    });
    assert.match(await why(page), /goes on from 0:12/);
    drive.dead = false;
    await page.click("#over [data-again]");
    await soon(async () => assert.ok((await now(page)) >= 12));
  });
}

test("a block by Google isn't called a lost connection", { skip }, async () => {
  const drive = makeDrive(film);
  drive.blocked = 5500;
  const page = await device(drive, { address: "?v=film", worker: true });
  await page.waitForSelector("#over [role=alert]", { timeout: 60000 });
  assert.match(await page.innerText("#over"), /holding this clip back[^]*This browser doesn't get it right now/);
});

test("a clip that can't be played, and one that Google holds back, are still called that", { skip }, async () => {
  const drive = makeDrive(film);
  drive.film = Buffer.alloc(FILM.length, 7);
  assert.match(await why(await device(drive, { owner: false, address: "?v=film" })), /can't play this clip/);
  drive.says = 403;
  assert.match(await why(await device(drive, { owner: false, address: "?v=film" })), /Google Drive is holding this clip back/);
});

/* ---- the edit panel beside the clip ---- */
const LINES = "WEBVTT\n\n00:00:00.500 --> 00:00:06.000\nsaved words\n\n00:00:07.000 --> 00:00:09.000\nlater words\n";
const worded = { id: "w", name: "film.subtitles.vtt", mimeType: "text/vtt", text: LINES, size: String(LINES.length) };
const at = (page) => page.evaluate(() => document.querySelector("#video").currentTime || document.querySelector("#spare").currentTime);
const plays = async (page) => {
  const was = await at(page);
  await soon(async () => assert.ok((await at(page)) > was + 0.2, "it plays"));
};
const boxes = (page) => page.evaluate(() => Object.fromEntries(Object.entries({ picture: "#stage", play: "#play", bar: "#wave", panel: ".sheet.beside [role=dialog]" }).map(([name, where]) => [name, document.querySelector(where).getBoundingClientRect().toJSON()])));
const apart = (a, b) => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;

test("the clip plays, stops and jumps beside the edit panel, and shows the subtitles as they are typed", { skip }, async () => {
  const drive = makeDrive(film, worded);
  const page = await device(drive, { address: "?v=film" });
  await page.setViewportSize({ width: 1280, height: 720 });
  await soon(async () => assert.ok((await at(page)) > 0));
  await editing(page);
  const { panel, ...rest } = await boxes(page);
  for (const [name, box] of Object.entries(rest)) assert.ok(apart(panel, box), `the panel is clear of the ${name}`);
  await page.keyboard.press("k"); // stops, or starts what the sign-in stopped
  await page.keyboard.press("k");
  if (await page.locator("#play[aria-label=Play]").count()) await page.click("#play");
  await plays(page);
  await page.keyboard.press("Space");
  assert.equal(await page.locator("#sheet .beside").count(), 1, "the space bar plays and stops, it doesn't close");
  await soon(async () => assert.equal(await page.getAttribute("#play", "aria-label"), "Play"));
  const bar = await page.locator("#wave").boundingBox();
  await page.mouse.click(bar.x + bar.width * 0.2, bar.y + 30);
  await soon(async () => assert.ok(Math.abs((await at(page)) - 3.2) < 0.4));
  await soon(async () => assert.match(await page.textContent("#spot"), /^0:03/));
  await soon(async () => assert.equal(await page.textContent("#lines"), "saved words"));
  await page.click("#words summary");
  await page.fill("#draft", "0:03.0 my words\n0:07.0 later words");
  await soon(async () => assert.equal(await page.textContent("#lines"), "my words"));
  await page.focus("#draft");
  await page.keyboard.type(" k"); // a letter here, not a button of the player
  assert.equal(await page.getAttribute("#play", "aria-label"), "Play");
  await page.fill("#draft", "0:03.0 my words\n0:07.0 later words");
  const bare = await page.locator("#stage").boundingBox();
  await page.mouse.click(bare.x + bare.width / 2, bare.y - 20); // beside everything: no way out
  assert.equal(await page.locator("#sheet .sure").count(), 0);
  assert.equal(await page.locator("#sheet .beside").count(), 1);
  assert.match(drive.files.get("w").text, /saved words/, "nothing is written before Save");
  await page.click("#keep");
  await soon(async () => assert.equal(await page.locator("#sheet .sheet").count(), 0));
  assert.match(drive.files.get("w").text, /my words/);
  await soon(async () => assert.equal(await page.textContent("#lines"), "my words"));
  assert.equal(await page.locator("#player.beside, #player.lean").count(), 0);
});

test("thrown away subtitles don't stay under the clip", { skip }, async () => {
  const page = await device(makeDrive(film, worded), { address: "?v=film" });
  await soon(async () => assert.ok((await at(page)) > 0.6));
  await editing(page);
  if (await page.locator("#play[aria-label=Pause]").count()) await page.click("#play");
  await page.click("#words summary");
  await page.fill("#draft", "0:00.0 not these");
  await soon(async () => assert.equal(await page.textContent("#lines"), "not these"));
  await page.click("#sheet .x");
  await soon(async () => assert.equal(await page.textContent("#lines"), "saved words"));
});

test("a comment in the panel goes where the clip is when its first letter is typed", { skip }, async () => {
  const drive = makeDrive(film);
  const page = await device(drive, { address: "?v=film" });
  await soon(async () => assert.ok((await at(page)) > 0));
  await editing(page);
  const go = async (part) => {
    const bar = await page.locator("#wave").boundingBox();
    await page.mouse.click(bar.x + bar.width * part, bar.y + 30);
  };
  if (await page.locator("#play[aria-label=Pause]").count()) await page.click("#play");
  await go(0.5);
  await soon(async () => assert.equal(await page.textContent("#when-fresh"), "0:08"));
  await page.fill("#fresh", "here");
  await go(0.2);
  await soon(async () => assert.match(await page.textContent("#spot"), /^0:03/));
  assert.equal(await page.textContent("#when-fresh"), "0:08");
  await page.click("#keep");
  await soon(() => assert.equal(Math.round(drive.notes()[0].comments[0].at), 8));
});

test("on a phone the panel is below the clip, and both stay in sight over the keyboard", { skip }, async () => {
  const page = await device(makeDrive(film, worded), { address: "?v=film" });
  await page.setViewportSize({ width: 390, height: 664 });
  await page.evaluate(() => {
    const seen = Object.assign(new EventTarget(), { scale: 1, height: 664, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { get: () => seen });
  });
  await editing(page);
  const check = async (top, bottom) => {
    const { picture, play, bar, panel } = await boxes(page);
    for (const box of [picture, play, bar]) assert.ok(box.top >= top && box.bottom <= panel.top + 1 && box.height > 40, JSON.stringify([box, panel]));
    assert.ok(picture.height >= 200 && panel.bottom <= bottom + 1 && panel.height >= 100, JSON.stringify([picture, panel]));
  };
  await page.waitForTimeout(700);
  await check(0, 664);
  await page.click("#words summary");
  await page.waitForTimeout(300); // the panel scrolls to them, before any keyboard can be there
  await page.focus("#draft");
  // The page listens to the real one, so a resize tells it to look again. A keyboard: 400 px are left, 150 further down.
  await page.evaluate(() => {
    Object.assign(window.visualViewport, { height: 400, offsetTop: 150 });
    dispatchEvent(new Event("resize"));
  });
  await page.waitForTimeout(400);
  await check(150, 550);
  const field = await page.locator("#draft").boundingBox();
  assert.ok(field.y >= 150 && field.y + field.height <= 550, JSON.stringify(field));
  await page.setViewportSize({ width: 1280, height: 720 });
});

/* ---- one kind of subtitles at a time ---- */
const clipWords = { ...worded, name: "clipA.subtitles.vtt" };
const tubes = (page) => page.evaluate(() => seen.map(({ vars, now, state, heard, gone }) => ({ theirs: vars.cc_load_policy === 1, now, state, heard, gone })));
const onTube = async (drive) => {
  const page = await device(drive, { address: "?v=clipA", tube: true });
  await soon(async () => assert.equal((await tubes(page)).at(-1)?.state, 1));
  return page;
};

test("YouTube's subtitles are asked for only when the clip has none of its own", { skip }, async () => {
  const [bare, own] = [await onTube(makeDrive()), await onTube(makeDrive(clipWords))];
  assert.deepEqual((await tubes(bare)).map((one) => one.theirs), [true]);
  assert.deepEqual((await tubes(own)).map((one) => one.theirs), [false]);
  await bare.waitForTimeout(500);
  assert.equal((await tubes(bare)).length, 1, "nothing changed, so it is left alone");
});

test("on a computer a clip has its own loudness, on YouTube too, and the page remembers it", { skip }, async () => {
  const page = await onTube(makeDrive());
  const now = () => page.evaluate(() => [seen.at(-1).loud, seen.at(-1).quiet]);
  await soon(async () => assert.deepEqual(await now(), [100, false]));
  await page.click("#loud");
  assert.equal(await page.evaluate(() => document.activeElement.id), "level");
  await page.fill("#level", "50");
  assert.deepEqual(await now(), [25, false], "half to the ear is a quarter of the number");
  const place = page.url();
  for (const key of ["ArrowRight", "ArrowUp"]) await page.keyboard.press(key);
  assert.equal(await page.inputValue("#level"), "52");
  assert.equal(page.url(), place, "no other clip");
  await page.fill("#level", "0");
  assert.equal((await now())[1], true);
  assert.equal(await page.getAttribute("#loud", "aria-label"), "Turn sound on");
  await page.keyboard.press("m");
  assert.deepEqual([await now(), await page.inputValue("#level")], [[28, false], "52"], "as loud as before");
  await page.waitForTimeout(1300);
  assert.equal(await page.inputValue("#level"), "52", "it stays");
  await page.evaluate(() => seen.at(-1).setVolume(81));
  await soon(async () => assert.equal(await page.inputValue("#level"), "90", "changed with YouTube's own buttons"));
  await page.keyboard.press("Escape");
  assert.deepEqual(await page.evaluate(() => [document.activeElement.id, document.getElementById("slide").hidden, document.getElementById("player").hidden]), ["loud", true, false]);
  await page.reload();
  await soon(async () => assert.equal((await now())[0], 28));
  assert.equal(await page.evaluate(() => document.getElementById("video").volume.toFixed(2)), "0.27", "and from Drive");
});

test("the slider never lies over YouTube's picture", { skip }, async () => {
  const page = await onTube(makeDrive());
  const apart = async (what) => {
    await page.click("#loud");
    await page.waitForTimeout(400);
    const [slide, tube] = await page.evaluate(() => ["slide", "tube"].map((id) => document.getElementById(id).getBoundingClientRect().toJSON()));
    assert.ok(slide.width > 100 && slide.left >= 0, what);
    assert.ok(slide.top >= tube.bottom || slide.left >= tube.right, `${what}: ${slide.top} is below ${tube.bottom}`);
    await page.click("#loud");
  };
  for (const [width, height] of [[1000, 800], [1440, 860], [1280, 560], [820, 500]]) {
    await page.setViewportSize({ width, height });
    await apart(`${width} x ${height}`);
  }
  await page.keyboard.press("f");
  await page.waitForSelector("#player.full");
  await apart("full screen");
});

test("a phone keeps its own loudness: no slider, and YouTube's isn't touched", { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const drive = makeDrive();
  await context.route((url) => url.hostname !== "localhost", (route) => (/iframe_api/.test(route.request().url()) ? route.fulfill({ contentType: "text/javascript", body: TUBE }) : /googleapis/.test(route.request().url()) ? route.fulfill({ ...drive.answer(route.request()), headers: { "access-control-allow-origin": "*" } }) : route.abort()));
  const page = await device(drive, { address: "?v=clipA", context });
  await soon(async () => assert.equal((await tubes(page)).at(-1)?.state, 1));
  assert.equal(await page.evaluate(() => seen.at(-1).loud), 50);
  assert.equal(await page.isVisible("#loud"), false);
  await page.keyboard.press("m");
  await page.click("#loud"); // the way back to the sound
  assert.deepEqual(await page.evaluate(() => [seen.at(-1).quiet, document.getElementById("slide").hidden]), [false, true]);
});

test("the bar shows how far a clip has loaded, from YouTube and from Drive", { skip }, async () => {
  const page = await onTube(makeDrive());
  const got = () => page.evaluate(() => document.getElementById("wave").classList.contains("gets") && parseFloat(document.getElementById("wave").style.getPropertyValue("--got")));
  assert.equal(await got(), false, "it doesn't say yet");
  await page.evaluate(() => (window.arrived = 0.5));
  await soon(async () => assert.equal(await got(), 50));
  const faint = await page.evaluate(() => [...document.querySelectorAll("#wave *")].filter((one) => getComputedStyle(one).maskImage !== "none").map((one) => one.getBoundingClientRect().height > 20));
  assert.deepEqual(faint, [true], "the bars themselves: a mask on a box without height hides them all");
  await page.evaluate(() => (window.arrived = 1));
  await soon(async () => assert.equal(await got(), false));
  const film1 = await device(makeDrive(film), { address: "?v=film" });
  await film1.evaluate(() => Object.defineProperty(document.getElementById("video"), "buffered", { value: { length: 2, start: (i) => [0, 12][i], end: (i) => [8, 14][i] } }));
  await soon(async () => assert.ok(Math.abs((await film1.evaluate(() => parseFloat(document.getElementById("wave").style.getPropertyValue("--got")))) - 50) < 2, "the piece after a gap doesn't count"));
});

test("the first words typed take YouTube's subtitles away, and a paused clip stays where it is, without a sound", { skip }, async () => {
  const drive = makeDrive();
  const page = await onTube(drive);
  await editing(page);
  await page.click("#words summary");
  await soon(async () => assert.ok((await tubes(page))[0].now > 1.2));
  await page.waitForSelector("#play[aria-label=Pause]"); // it went on after the sign-in
  await page.click("#play");
  await page.waitForSelector("#play[aria-label=Play]"); // the page has heard of it: a robot types quicker than YouTube tells
  const [{ now }] = await tubes(page);
  await page.fill("#draft", "0:00.0 mine and long enough to stay up for a while");
  await soon(async () => assert.equal((await tubes(page))[1]?.state, 2));
  await page.waitForTimeout(400);
  let all = await tubes(page);
  assert.equal(all.length, 2);
  assert.deepEqual([all[0].gone, all[1].theirs, all[1].heard], [true, false, false]);
  assert.ok(Math.abs(all[1].now - now) < 0.1, `${all[1].now} is where it was, ${now}`);
  assert.equal(await page.getAttribute("#play", "aria-label"), "Play");
  assert.match(await page.textContent("#lines"), /mine/);
  await page.fill("#draft", "");
  await page.fill("#draft", "0:00.0 mine again");
  assert.equal((await tubes(page)).length, 2, "typing on leaves the player alone");
  await page.click("#keep");
  await soon(async () => assert.equal(await page.locator("#sheet .sheet").count(), 0));
  await page.click("#play");
  await soon(async () => assert.ok((await tubes(page))[1].heard, "and it plays with sound"));
  assert.equal((await tubes(page)).length, 2);
});

test("words that are thrown away give YouTube's subtitles back, and a playing clip plays on", { skip }, async () => {
  const page = await onTube(makeDrive());
  await editing(page);
  if (await page.locator("#play[aria-label=Play]").count()) await page.click("#play");
  await page.click("#words summary");
  await page.fill("#draft", "0:00.0 not these");
  await soon(async () => assert.deepEqual((await tubes(page)).map((one) => [one.theirs, one.state]).at(-1), [false, 1]));
  await page.click("#sheet .x");
  await soon(async () => assert.deepEqual((await tubes(page)).map((one) => [one.theirs, one.state]).at(-1), [true, 1]));
});

test("subtitles that the page only hears of after the clip was opened replace YouTube's", { skip }, async () => {
  const drive = makeDrive();
  const first = await onTube(drive);
  drive.put(clipWords);
  const page = await device(drive, { address: "?v=clipA", context: first.context() }); // begins with the list of the last visit
  await soon(async () => assert.deepEqual((await tubes(page)).map((one) => [one.theirs, one.state, one.gone]).at(-1), [false, 1, false]));
});

test("?owner shows no button until the sign-in worked, and signing out takes them away again", { skip }, async () => {
  const drive = makeDrive(notes("n", OLD), { id: "beat", name: "beat.wav", mimeType: "audio/wav", size: "9" });
  const page = await device(drive, { owner: false, address: "?owner" });
  await page.waitForSelector(".sheet #enter:not([disabled])");
  const own = () => page.evaluate(() => ["add", "edit", "talk"].filter((id) => document.getElementById(id) && !document.getElementById(id).hidden));
  assert.deepEqual(await own(), []);
  await page.evaluate(() => (window.google.accounts.oauth2.initTokenClient = (o) => ({ requestAccessToken: () => o.error_callback({ type: "popup_closed" }) })));
  await quiet();
  await page.click("#enter");
  await soon(async () => assert.match(await page.locator(".sheet .bad").innerText(), /closed before you signed in/));
  assert.deepEqual([await own(), await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("clip-drop owner")))], [[], []]);
  // Everybody reads the comments, on the bar and as text, and C does nothing for them.
  await page.goto(`${home}?v=clipA`);
  await page.waitForSelector("#wave .marks i", { state: "attached" });
  await page.keyboard.press("c");
  assert.deepEqual([await own(), await page.locator("#write").isVisible(), await page.locator("#wave .marks i").count()], [[], false, OLD.comments.length]);
  // A browser with the old mark, from opening ?owner alone, loses it.
  await page.evaluate(() => Object.assign(localStorage, { "clip-drop owner": "1", "clip-drop owner was here": "1" }));
  await page.goto(`${home}?owner`);
  await page.waitForSelector(".sheet #enter:not([disabled])");
  assert.deepEqual(await own(), []);
  await quiet();
  await page.click("#enter");
  await soon(async () => assert.deepEqual(await own(), ["add", "edit", "talk"]));
  await page.goto(`${home}?files`); // another visit: they are still there
  await page.waitForSelector("#add");
  await page.goto(`${home}?owner`);
  await page.waitForSelector(".sheet #enter:not([disabled])");
  await quiet();
  await page.click("#enter");
  await soon(async () => assert.equal(await page.locator(".sheet").count(), 0));
  await page.click("#add");
  await quiet();
  await page.click("#out");
  await soon(async () => assert.deepEqual(await own(), []));
  assert.ok(!page.url().includes("owner")); // or a PC would be in again after a reload
  await page.goto(`${home}?v=clipA`);
  await page.waitForSelector("#wave .marks i", { state: "attached" });
  assert.deepEqual(await own(), []);
});

/* ---- the group of a beat ---- */
const about = (drive) => [...drive.files.values()].filter((file) => file.name === "s1.tune.json" && !file.trashed).map((file) => JSON.parse(file.description));
const beat = (more = {}) => [
  { id: "s1", name: "Lamp.mp3", mimeType: "audio/mpeg", size: "9", ...more },
  { id: "t1", name: "s1.tune.json", mimeType: "application/json", ...words({ title: "Lamp", bpm: 142, key: 17, ink: -1, plain: false, takes: [{ id: "s1", v: 1, long: 60, wave: "a".repeat(110) }] }), ...more },
];
const edit = async (page) => {
  await page.click("#tedit");
  await enter(page);
  await page.waitForSelector("#keeps");
  await moment();
};
const keep = async (page) => {
  await page.click("#keeps");
  await page.waitForFunction(() => !document.querySelector("#sheet").firstChild);
};
for (const [who, more] of [["", {}], [", also of one that came into Drive another way", { byHand: true }]]) test(`the owner puts a beat into a group and takes it out again${who}`, { skip }, async () => {
  const drive = makeDrive(...beat(more));
  const page = await device(drive, { address: "?tunes" });
  await page.waitForSelector(".tunerow");
  assert.equal(await page.locator("#groups button").count(), 5);
  await page.click("#groups [data-value=snippet]");
  assert.match(await page.textContent("#beats"), /Nothing in Snippet yet/);
  await page.click("#groups [data-value='']");
  await page.click(".tunerow .into");
  await edit(page);
  assert.equal(await page.locator("[data-group][aria-pressed=true]").count(), 0); // nobody guessed one
  await page.click("[data-group=finished]");
  await page.click("[data-group=snippet]");
  await keep(page);
  assert.equal(about(drive).at(-1).group, "snippet");
  assert.deepEqual([about(drive).at(-1).title, about(drive).at(-1).bpm, about(drive).at(-1).takes[0].id], ["Lamp", 142, "s1"]);
  assert.equal(about(drive).length, more.byHand ? 2 : 1);
  await soon(async () => assert.match(await page.textContent("#tfacts"), /Snippet, 142 BPM, F minor/));
  await page.click("#tback");
  assert.deepEqual(await page.locator(".tunerow .under span").allTextContents(), ["Snippet", "142 BPM, F minor"]);
  await page.click("#groups [data-value=snippet]");
  assert.equal(await page.locator(".tunerow").count(), 1);
  // Somebody else sees it on their next visit.
  const friend = await device(drive, { owner: false, address: "?tunes" });
  await friend.waitForSelector(".tunerow");
  assert.deepEqual(await friend.locator(".tunerow .under span").allTextContents(), ["Snippet", "142 BPM, F minor"]);
  assert.equal(await friend.locator("#groups").count(), 0); // one beat, one list
  // Pressed again it has none, into the same file.
  await page.click(".tunerow .into");
  await edit(page);
  await page.click("[data-group=snippet]");
  await keep(page);
  assert.ok(!("group" in about(drive).at(-1)));
  assert.equal(about(drive).length, more.byHand ? 2 : 1);
});

test("a title from the PC keeps the group that the iPhone chose meanwhile", { skip }, async () => {
  const drive = makeDrive(...beat());
  const [pc, phone] = [await device(drive, { address: "?tune=s1" }), await device(drive, { address: "?tune=s1" })];
  for (const page of [pc, phone]) await edit(page);
  await phone.click("[data-group=scrapped]");
  await keep(phone);
  await pc.fill("#tcalled", "Moth lamp");
  await keep(pc);
  assert.deepEqual(about(drive).map(({ title, group }) => [title, group]), [["Moth lamp", "scrapped"]]);
});

test("a chosen group isn't lost by a tap beside the sheet", { skip }, async () => {
  const page = await device(makeDrive(...beat()), { address: "?tune=s1" });
  await edit(page);
  await page.click("[data-group=incomplete]");
  await page.mouse.click(8, 8);
  await page.waitForSelector(".sure");
  assert.equal(await page.getAttribute("[data-group=incomplete]", "aria-pressed"), "true");
});

test("a beat that is added while one group is looked at goes there, and can go elsewhere", { skip }, async () => {
  const drive = makeDrive(...beat());
  const page = await device(drive, { address: "?tunes" });
  await page.click("#groups [data-value=snippet]");
  // A second of a tone.
  const wav = Buffer.alloc(44 + 48000 * 2);
  wav.write("RIFF");
  wav.write("WAVEfmt ", 8);
  [[4, wav.length - 8, 4], [16, 16, 4], [20, 1, 2], [22, 1, 2], [24, 48000, 4], [28, 96000, 4], [32, 2, 2], [34, 16, 2], [40, wav.length - 44, 4]].forEach(([at, value, bytes]) => wav.writeUIntLE(value, at, bytes));
  wav.write("data", 36);
  for (let i = 0; i < 48000; i++) wav.writeInt16LE(Math.round(9000 * Math.sin(i * 0.03)), 44 + i * 2);
  for (const [name, group] of [["Night bus", "snippet"], ["Low tide", "finished"]]) {
    await page.click("#add");
    await enter(page);
    await page.waitForSelector("#tchoose");
    await moment();
    const [picker] = await Promise.all([page.waitForEvent("filechooser"), page.click("#tchoose")]);
    await picker.setFiles({ name: `${name}.wav`, mimeType: "audio/wav", buffer: wav });
    await page.waitForSelector("#puts");
    assert.equal(await page.getAttribute("[data-group=snippet]", "aria-pressed"), "true"); // the one that was looked at
    if (group !== "snippet") await page.click(`[data-group=${group}]`);
    await page.click("#puts");
    await soon(() => assert.ok([...drive.files.values()].some((file) => file.name.endsWith(".tune.json") && file.description.includes(`"title":"${name}"`) && JSON.parse(file.description).group === group)));
  }
  await soon(async () => assert.match(await page.textContent("#toast"), /under Finished/));
  assert.deepEqual(await page.locator(".tunerow strong").allTextContents(), ["Night bus"]);
});
