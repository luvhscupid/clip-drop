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
  await pc.locator("#sheet [data-up] button:visible").click();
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

// A second of a tone.
function second() {
  const wav = Buffer.alloc(44 + 48000 * 2);
  wav.write("RIFF");
  wav.write("WAVEfmt ", 8);
  [[4, wav.length - 8, 4], [16, 16, 4], [20, 1, 2], [22, 1, 2], [24, 48000, 4], [28, 96000, 4], [32, 2, 2], [34, 16, 2], [40, wav.length - 44, 4]].forEach(([at, value, bytes]) => wav.writeUIntLE(value, at, bytes));
  wav.write("data", 36);
  for (let i = 0; i < 48000; i++) wav.writeInt16LE(Math.round(9000 * Math.sin(i * 0.03)), 44 + i * 2);
  return wav;
}
test("a beat that is added while one group is looked at goes there, and can go elsewhere", { skip }, async () => {
  const drive = makeDrive(...beat());
  const page = await device(drive, { address: "?tunes" });
  await page.click("#groups [data-value=snippet]");
  const wav = second();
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

/* ---- the owner's own order of the beats ---- */
const NAMES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"];
// Newest first: A, B, C and so on. The first two came into Drive another way, so the page can't change their files.
const some = (many = 5, groups = {}) => NAMES.slice(0, many).flatMap((name, i) => {
  const more = { createdTime: new Date(Date.UTC(2026, 11, 20 - i)).toISOString(), ...(i < 2 && { byHand: true }) };
  const id = `sound-${name}`.padEnd(33, "x"); // as long as Drive's own
  return [
    { id, name: `${name}.mp3`, mimeType: "audio/mpeg", size: "9", ...more },
    { id: `tune-${name}`, name: `${id}.tune.json`, mimeType: "application/json", ...words({ title: name, group: groups[name], takes: [{ id, v: 1, long: 60, wave: "a".repeat(110) }] }), ...more },
  ];
});
const shown = (page) => page.$$eval("#beats .tunerow strong", (all) => all.map((one) => one.textContent).join(""));
const orderFiles = (drive) => [...drive.files.values()].filter((file) => file.name === "order.tune.json" && !file.trashed);
const inDrive = (drive) => (orderFiles(drive)[0] ? JSON.parse(orderFiles(drive)[0].text).order.replace(/sound-(\w)xxx/g, "$1").replaceAll(" ", "") : "");
const sort = async (page) => {
  await page.waitForSelector("#beats .tunerow");
  await page.click("#sort");
  await enter(page);
  await page.waitForSelector(".grip");
};
const grip = (page, name) => page.locator(`.tunerow:has(strong:text-is("${name}")) .grip`);
const middle = async (one) => {
  const { x, y, width, height } = await one.boundingBox();
  return [x + width / 2, y + height / 2];
};
// Takes a beat by its grip and lets it go over another one. hand: a mouse, or a finger.
const mouse = (page) => ({ down: async (x, y) => (await page.mouse.move(x, y), await page.mouse.down()), move: (x, y) => page.mouse.move(x, y), up: () => page.mouse.up() });
const finger = async (page) => {
  const line = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => line.send("Input.dispatchTouchEvent", { type, touchPoints });
  return { down: (x, y) => send("touchStart", { x, y }), move: (x, y) => send("touchMove", { x, y }), up: () => send("touchEnd"), lose: () => send("touchCancel") };
};
async function hold(page, hand, name, onto, past = 6) {
  const [x, y] = await middle(grip(page, name));
  const [, to] = await middle(grip(page, onto));
  await hand.down(x, y);
  for (let i = 1; i <= 8; i++) await hand.move(x, y + ((to + Math.sign(to - y) * past - y) * i) / 8);
}
const drag = async (page, hand, ...where) => {
  await hold(page, hand, ...where);
  await hand.up();
};
const PHONE = { viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true };
// A context of its own: device() only knows how to make the computer's.
async function phoneOf(drive) {
  const make = browser.newContext;
  browser.newContext = (more) => make.call(browser, { ...more, ...PHONE });
  try {
    return await device(drive, { address: "?tunes" });
  } finally {
    browser.newContext = make;
  }
}

test("the owner drags beats into another order, and everybody sees it from then on", { skip }, async () => {
  const drive = makeDrive(...some());
  const before = JSON.stringify([...drive.files.values()]);
  const page = await device(drive, { address: "?tunes" });
  assert.equal(await shown(page), "ABCDE");
  assert.equal(await page.locator(".grip").count(), 0);
  await sort(page);
  await drag(page, mouse(page), "A", "C");
  assert.equal(await shown(page), "BCADE"); // at once, and in Drive a moment later
  await soon(() => assert.equal(inDrive(drive), "BCADE"));
  await drag(page, mouse(page), "E", "B");
  assert.equal(await shown(page), "EBCAD");
  await soon(() => assert.equal(inDrive(drive), "EBCAD"));
  assert.deepEqual(drive.changes, ["POST new", "PATCH order.tune.json"]); // one small file, and nothing else was touched
  assert.equal(JSON.stringify([...drive.files.values()].filter((file) => file.name !== "order.tune.json")), before);
  await page.reload();
  await page.waitForSelector(".tunerow");
  assert.equal(await shown(page), "EBCAD");
  const friend = await device(drive, { owner: false, address: "?tunes" });
  await friend.waitForSelector(".tunerow");
  assert.equal(await shown(friend), "EBCAD");
  assert.equal(await friend.locator("#sort, .grip").count(), 0);
  await friend.goto(`${home}?files`);
  await friend.waitForSelector(".notice");
  assert.doesNotMatch(await friend.innerText("#view"), /order/); // its file shows nowhere
});

test("with a finger too: the list still scrolls, a lost finger moves nothing, and at the edge the list rolls on", { skip }, async () => {
  const drive = makeDrive(...some(12));
  const page = await phoneOf(drive);
  await sort(page);
  const hand = await finger(page);
  await drag(page, hand, "B", "D");
  assert.equal(await shown(page), "ACDBEFGHIJKL");
  await hold(page, hand, "A", "C");
  await hand.lose();
  await page.waitForFunction(() => !document.querySelector(".lift"));
  assert.equal(await shown(page), "ACDBEFGHIJKL");
  // On the rest of a row a finger scrolls, as before.
  const [x, y] = await middle(page.locator(".tunerow strong").nth(4));
  await hand.down(x, y);
  for (let i = 1; i <= 8; i++) await hand.move(x, y - i * 20);
  await hand.up();
  await soon(async () => assert.ok(await page.evaluate(() => scrollY > 60)));
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(300);
  // Held near the lower end until the last one has come along.
  const [gx, gy] = await middle(grip(page, "A"));
  await hand.down(gx, gy);
  await hand.move(gx, gy + 40);
  await hand.move(gx, 590);
  await page.waitForFunction(() => scrollY + innerHeight > document.documentElement.scrollHeight - 2);
  await page.waitForTimeout(100);
  await hand.up();
  const now = await shown(page);
  assert.ok(now.indexOf("A") > 8, now);
  assert.equal(now.replace("A", ""), "CDBEFGHIJKL");
  await soon(() => assert.equal(inDrive(drive), now));
});

test("without dragging: arrow keys on the lines, or a press on them", { skip }, async () => {
  const drive = makeDrive(...some());
  const page = await device(drive, { address: "?tunes" });
  await sort(page);
  await grip(page, "C").focus();
  await page.keyboard.press("ArrowUp");
  assert.equal(await shown(page), "ACBDE");
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), "Move C"); // still on the same beat
  assert.equal(await page.textContent("#sorts"), "C, 2 of 5");
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowDown"); // there is nothing after the last one
  assert.equal(await shown(page), "ABDEC");
  await page.keyboard.press("Enter");
  assert.equal(await page.textContent("#sheet p"), "Number 5 of 5");
  await moment();
  await page.click("#ways button:text-is('To the top')");
  await page.click("#ways button:text-is('Down')");
  assert.equal(await page.textContent("#sheet p"), "Number 2 of 5");
  assert.equal(await shown(page), "ACBDE");
  await page.click("#sheet .x");
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), "Move C");
  await soon(() => assert.equal(inDrive(drive), "ACBDE"));
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".grip").count(), 0);
  assert.equal(await page.getAttribute("#sort", "aria-label"), "Change the order");
});

test("in one group the others keep their places, and what plays next follows the order", { skip }, async () => {
  const drive = makeDrive(...some(6, { A: "finished", C: "finished", E: "finished" }));
  const page = await device(drive, { address: "?tunes" });
  await page.waitForSelector(".tunerow");
  await page.click("#groups [data-value=finished]");
  await sort(page);
  await drag(page, mouse(page), "E", "A");
  assert.equal(await shown(page), "EAC");
  await soon(() => assert.equal(inDrive(drive), "EABCDF"));
  await page.click(".tunerow:has(strong:text-is('E')) .open"); // a row can be heard while they are sorted
  for (const next of ["A", "C", "E"]) {
    await page.click("#mnext");
    await page.waitForFunction((next) => document.querySelector("#mini strong:not(.gone)").textContent === next, next);
  }
  await page.click("#groups [data-value='']");
  assert.equal(await shown(page), "EABCDF");
  assert.equal(await page.locator(".grip").count(), 6);
  // Two presses on the lines are for the lines. On a row they open the beat, as ever.
  await grip(page, "B").dblclick();
  assert.ok(await page.evaluate(() => document.querySelector("#tune").hidden));
  assert.equal(await page.getAttribute("#sheet [role=dialog]", "aria-label"), "Move B");
  await page.click("#sheet .x");
  await page.locator(".tunerow:has(strong:text-is('B')) strong").dblclick();
  await page.waitForFunction(() => document.querySelector("#ttitle").textContent === "B");
  await page.click("#tnext");
  await page.waitForFunction(() => document.querySelector("#ttitle").textContent === "C");
});

test("two devices that sort at the same time don't undo each other", { skip }, async () => {
  const drive = makeDrive(...some());
  const [pc, phone] = [await device(drive, { address: "?tunes" }), await phoneOf(drive)];
  for (const page of [pc, phone]) await sort(page);
  await drag(phone, await finger(phone), "E", "A");
  await soon(() => assert.equal(inDrive(drive), "EABCD"));
  assert.equal(await shown(pc), "ABCDE"); // it doesn't know yet
  await drag(pc, mouse(pc), "B", "D");
  await soon(() => assert.equal(inDrive(drive), "EACDB"));
  await soon(async () => assert.equal(await shown(pc), "EACDB")); // and now it does
  assert.equal(orderFiles(drive).length, 1);
});

test("two first orders at once become one file", { skip }, async () => {
  const drive = makeDrive(...some(), { id: "o1", name: "order.tune.json", mimeType: "application/json", ...words({ order: "sound-Bxxx sound-Axxx" }), createdTime: "2026-12-25T10:00:00Z" }, { id: "o2", name: "order.tune.json", mimeType: "application/json", ...words({ order: "sound-Dxxx sound-Exxx sound-Bxxx sound-Axxx sound-Cxxx" }), createdTime: "2026-12-25T10:00:01Z" });
  const page = await device(drive, { address: "?tunes" });
  await sort(page);
  assert.equal(await shown(page), "DEBAC");
  await drag(page, mouse(page), "D", "E");
  await soon(() => assert.deepEqual([orderFiles(drive).length, inDrive(drive)], [1, "EDBAC"]));
});

test("a new beat comes first, a deleted one leaves no hole, and back from the trash it has its place", { skip }, async () => {
  const drive = makeDrive(...some());
  const page = await device(drive, { address: "?tunes" });
  await sort(page);
  await drag(page, mouse(page), "A", "D");
  await soon(() => assert.equal(inDrive(drive), "BCDAE"));
  const fresh = some(6).slice(-2).map((file) => ({ ...file, createdTime: "2026-12-29T10:00:00Z" })); // F
  fresh.forEach(drive.put);
  const gone = [...drive.files.values()].filter((file) => /^(sound-C|tune-C)/.test(file.id));
  for (const file of gone) file.trashed = true;
  await page.reload();
  await soon(async () => assert.equal(await shown(page), "FBDAE"));
  await sort(page);
  await drag(page, mouse(page), "F", "B");
  await soon(() => assert.equal(inDrive(drive), "BFCDAE"));
  for (const file of gone) file.trashed = false;
  await page.reload();
  await soon(async () => assert.equal(await shown(page), "BFCDAE"));
});

test("an order that Drive didn't take goes back, and says so", { skip }, async () => {
  const drive = makeDrive(...some());
  const page = await device(drive, { address: "?tunes" });
  await sort(page);
  await drag(page, mouse(page), "A", "B");
  await soon(() => assert.equal(inDrive(drive), "BACDE"));
  drive.refuse = () => true;
  await drag(page, mouse(page), "E", "B");
  assert.equal(await shown(page), "EBACD");
  await soon(async () => assert.match(await page.textContent("#toast"), /The new order wasn't saved/));
  assert.equal(await shown(page), "BACDE");
  drive.refuse = () => false;
  await moment(); // the rows are still on their way back
  await drag(page, mouse(page), "E", "B");
  await soon(() => assert.equal(inDrive(drive), "EBACD"));
});

test("several moves in a row all count, also when Drive is slow and its list behind", { skip }, async () => {
  const drive = makeDrive(...some());
  drive.slow = 700;
  const page = await device(drive, { address: "?tunes" });
  await sort(page);
  drive.behind = [...drive.files.values()]; // from here on it doesn't tell what is new
  await grip(page, "E").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowUp"), await page.waitForTimeout(120);
  await grip(page, "A").focus();
  await page.keyboard.press("End");
  assert.equal(await shown(page), "EBCDA");
  await soon(() => assert.equal(inDrive(drive), "EBCDA"));
  assert.equal(orderFiles(drive).length, 1);
  assert.ok(drive.changes.length <= 3, String(drive.changes)); // not one request for every press
});

test("a beat that goes up while others are moved comes first, and the moves count", { skip }, async () => {
  const drive = makeDrive(...some());
  const page = await device(drive, { address: "?tunes" });
  await sort(page);
  await page.click("#add");
  await page.waitForSelector("#tchoose");
  await moment();
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), page.click("#tchoose")]);
  await picker.setFiles({ name: "New.wav", mimeType: "audio/wav", buffer: second() });
  await page.waitForSelector("#puts");
  drive.slow = 500; // so the list comes anew while a move is still on its way
  await page.click("#puts");
  await soon(() => assert.ok([...drive.files.values()].some((file) => file.text?.includes('"title":"New"'))));
  await grip(page, "D").focus();
  await page.keyboard.press("Home");
  await soon(async () => assert.match(await shown(page), /New/));
  await soon(() => assert.match(inDrive(drive), /DABCE$/));
  await page.waitForTimeout(600);
  const now = await shown(page);
  assert.ok(["NewDABCE", "DNewABCE"].includes(now), now); // to the top: before or after the new one was there
  await page.reload();
  await page.waitForSelector(".tunerow");
  assert.equal(await shown(page), now);
});

test("Escape puts the beat back that is held, and the row that plays goes on in its new place", { skip }, async () => {
  const drive = makeDrive(...some());
  const page = await device(drive, { address: "?tunes" });
  await sort(page);
  await hold(page, mouse(page), "A", "D");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.waitForTimeout(100);
  assert.equal(await shown(page), "ABCDE");
  assert.equal(await page.locator(".grip").count(), 5); // the sorting itself goes on
  assert.equal(await page.locator("#sheet").innerHTML(), "");
  await page.click(".tunerow:has(strong:text-is('B')) .open");
  const row = await page.waitForSelector(".tunerow.on .wave");
  await drag(page, mouse(page), "B", "E");
  assert.equal(await shown(page), "ACDEB");
  assert.ok(await row.evaluate((one) => one.isConnected && one.closest(".tunerow").classList.contains("on")));
  assert.deepEqual(drive.changes.filter((one) => /tune-/.test(one)), []);
});

test("the button to sort is there only where there is something to sort", { skip }, async () => {
  const page = await device(makeDrive(...some(3, { A: "finished" })), { address: "?tunes" });
  await page.waitForSelector(".tunerow");
  assert.ok(await page.isVisible("#sort"));
  await page.click("#groups [data-value=finished]");
  assert.ok(!(await page.isVisible("#sort")));
  await page.click("#groups [data-value=snippet]");
  assert.ok(!(await page.isVisible("#sort")));
  await page.click("#groups [data-value='']");
  await sort(page);
  await page.click("#dock [data-value=files]");
  await page.waitForFunction(() => !document.querySelector("#beats"));
  assert.equal(await page.locator("#sort").count(), 0);
  await page.click("#dock [data-value=tunes]");
  await page.waitForSelector(".tunerow");
  assert.equal(await page.locator(".grip").count(), 0); // back again, it's the list as ever
});

/* ---- Dec 31, 2026 ---- */
const onBoth = { ...film, properties: { youtube: "abcdefghijk" } };
const fails = (page) => page.evaluate(() => seen.at(-1).events.onError({ data: 5 }));
const fromDrive = (page) => page.evaluate(() => {
  const one = [...document.querySelectorAll("#player video")].find((some) => some.getAttribute("src"));
  return one ? (one.paused ? "waits" : "plays") : "nothing";
});
test("when YouTube falls away Drive plays on only what was playing", { skip }, async () => {
  const drive = makeDrive(onBoth);
  const begin = async () => {
    const page = await device(drive, { address: "?v=film", tube: true });
    await soon(async () => assert.equal((await tubes(page)).at(-1)?.state, 1));
    return page;
  };
  const [shares, watches, writes] = [await begin(), await begin(), await begin()];
  await shares.click("#share");
  await fails(shares);
  await soon(async () => assert.equal(await fromDrive(shares), "waits"));
  await quiet();
  assert.equal(await fromDrive(shares), "waits");
  await moment();
  await shares.click("#sheet .x");
  await shares.click("#play");
  await soon(async () => assert.equal(await fromDrive(shares), "plays"));

  await watches.click("#play");
  await watches.waitForSelector("#play[aria-label=Play]");
  await watches.click("#play");
  await watches.waitForSelector("#play[aria-label=Pause]");
  await fails(watches);
  await soon(async () => assert.equal(await fromDrive(watches), "plays"));

  // Its first subtitles are typed while it is paused, which takes a new player.
  await editing(writes);
  await writes.click("#words summary");
  if (await writes.locator("#play[aria-label=Pause]").count()) await writes.click("#play");
  await writes.waitForSelector("#play[aria-label=Play]");
  await writes.fill("#draft", "0:00.0 mine");
  await soon(async () => assert.equal((await tubes(writes)).length, 2));
  await fails(writes);
  await quiet();
  assert.equal(await fromDrive(writes), "waits");
});

test("turning an iPhone while typing beside a clip keeps the keyboard", { skip }, async () => {
  const page = await device(makeDrive(), { address: "?v=clipA", tube: true });
  await page.evaluate(() => delete Element.prototype.requestFullscreen); // as there
  await page.setViewportSize({ width: 390, height: 664 });
  await editing(page);
  await page.click("#fresh");
  await page.keyboard.type("Hel");
  await page.setViewportSize({ width: 664, height: 390 });
  await page.waitForTimeout(300);
  await page.keyboard.type("lo");
  assert.equal(await page.inputValue("#fresh"), "Hello");
});

test("on a small phone the subtitles are typed above the keyboard, and the picture keeps its size", { skip }, async () => {
  const page = await device(makeDrive(film, worded), { address: "?v=film" });
  await page.setViewportSize({ width: 375, height: 553 });
  await page.evaluate(() => {
    const seen = Object.assign(new EventTarget(), { scale: 1, height: 553, offsetTop: 0 });
    Object.defineProperty(window, "visualViewport", { get: () => seen });
  });
  await editing(page);
  await page.click("#words summary");
  await page.waitForTimeout(300);
  await page.focus("#draft");
  const left = async (height) => {
    await page.evaluate((to) => {
      window.visualViewport.height = to;
      dispatchEvent(new Event("resize"));
    }, height);
    await page.waitForTimeout(400);
    const [{ picture, panel }, field] = [await boxes(page), await page.locator("#draft").boundingBox()];
    assert.ok(panel.bottom <= height + 1 && field.y >= picture.bottom && field.y + field.height <= height && picture.height >= 200, JSON.stringify([height, picture, panel, field]));
    return picture.top;
  };
  assert.equal(await left(328), 0);
  await left(217);
});

/* ---- a clip's subtitles from two devices, and from one that saves again and again ---- */
const FROM_SPEECH = "WEBVTT\n\n00:00:01.240 --> 00:00:02.870\nbehind you &amp; me\n\n00:00:59.960 --> 00:01:01.020\nGot him\n";
const vtt = (text) => ({ id: "w", name: "clipA.subtitles.vtt", mimeType: "text/vtt", description: text, size: String(Buffer.byteLength(text)), text });
const subs = (drive) => [...drive.files.values()].filter(({ name, trashed }) => name.endsWith(".vtt") && !trashed).map(({ text }) => text);
async function writes(page, text, more = async () => {}) {
  await page.click("#edit");
  await enter(page);
  await page.waitForSelector("#draft:enabled", { state: "attached" });
  await page.evaluate(() => (document.querySelector("#words").open = true));
  const was = await page.inputValue("#draft");
  if (text !== undefined) await page.fill("#draft", text);
  await more();
  await page.click("#keep");
  // Longer than the seven seconds after which the page asks Drive for its list once more.
  await page.waitForFunction(() => !document.querySelector("#sheet .sheet") || document.querySelector("#sheet .bad[role=alert]").textContent, null, { timeout: 15000 });
  return was;
}

test("subtitles that the iPhone corrected meanwhile aren't written over, and the new title is safe all the same", { skip }, async () => {
  const drive = makeDrive(vtt(FROM_SPEECH));
  const [pc, phone] = [await device(drive, { address: "?v=clipA" }), await device(drive, { address: "?v=clipA" })];
  await writes(phone, "0:01.2 behind you both\n1:00.0 Got him\n1:04.0 from the phone");
  await writes(pc, "0:01.2 behind you, me\n1:00.0 Got him", () => pc.fill("#called", "Ace"));
  assert.match(await pc.textContent("#sheet [role=alert]"), /changed on another device/);
  assert.match(subs(drive).join(), /from the phone/);
  assert.equal(drive.files.get("clipA").name, "Ace 2026-12-22 22-18-47.mp4");
  assert.match(await pc.inputValue("#draft"), /behind you, me/); // still there to be copied
  await pc.click("#sheet .x"); // the X only closes
  assert.match(await writes(pc, "0:01.2 all of it"), /from the phone/);
  assert.deepEqual([subs(drive).length, /all of it/.test(subs(drive))], [1, true]);
});

test("one device can change subtitles again and again, whoever wrote the file and however far behind Drive's list is", { skip }, async () => {
  const drive = makeDrive(vtt("WEBVTT\r\n\r\n1\r\n00:01,240 --> 00:02,870 line:90%\r\n<i>behind</i> you\r\n\r\n00:00:59.960 --> 00:01:01.0204\r\nGot him\r\n"));
  const page = await device(drive, { address: "?v=clipA" });
  drive.behind = structuredClone([...drive.files.values()]);
  const good = async (text, was) => {
    assert.equal(await writes(page, text), was);
    assert.equal(await page.locator("#sheet .sheet").count(), 0, await page.textContent("#sheet"));
  };
  await good("0:01.2 behind me\n1:00.0 Got him", "0:01.2 behind you\n1:00.0 Got him");
  await good("0:01.2 behind me now", "0:01.2 behind me\n1:00.0 Got him");
  await good("", "0:01.2 behind me now");
  assert.deepEqual(subs(drive), []);
  await good("0:03.0 new ones", "");
  await good("0:03.0 newer ones", "0:03.0 new ones");
  assert.equal(subs(drive).length, 1);
  assert.match(subs(drive)[0], /newer ones/);
});

test("a new title leaves subtitles from speech as they are", { skip }, async () => {
  const drive = makeDrive(vtt(FROM_SPEECH));
  const page = await device(drive, { address: "?v=clipA" });
  await writes(page, undefined, () => page.fill("#called", "Ace"));
  assert.deepEqual([drive.files.get("clipA").name, subs(drive), drive.changes], ["Ace 2026-12-22 22-18-47.mp4", [FROM_SPEECH], ["PATCH Win 2026-12-22 22-18-47.mp4"]]);
});

test("the sheet to delete a file promises nothing that the page can't do", { skip }, async () => {
  const sound = { name: "left.mp3", mimeType: "audio/mpeg", size: "2000000" };
  for (const byHand of [true, false]) {
    const drive = makeDrive({ ...sound, id: "leftover", byHand });
    const page = await device(drive, { address: "?files" });
    await page.click("[data-file=leftover]");
    await page.click("#drop");
    await enter(page);
    await page.waitForSelector("#sheet #gone");
    const text = await page.innerText("#sheet");
    assert.deepEqual([/leaves your page now/.test(text), /can't change it/.test(text), await page.isEnabled("#gone")], [!byHand, byHand, !byHand]);
  }
});
