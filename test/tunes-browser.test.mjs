// The Tunes tab in a real browser, over a pretend Drive that counts what it sends. It needs Playwright and a Chromium, which this
// project doesn't bring along, so without them these tests are skipped:
//   PLAYWRIGHT=/path/to/node_modules/playwright CHROMIUM=/path/to/chromium node --test test/tunes-browser.test.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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
// 40 seconds of a tone, as a WAV: 48,000 a second, two sides, 16 bits.
const LONG = 40;
const tone = Buffer.alloc(44 + LONG * 48000 * 4);
tone.write("RIFF");
tone.writeUInt32LE(tone.length - 8, 4);
tone.write("WAVEfmt ", 8);
[[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, 48000, 4], [28, 192000, 4], [32, 4, 2], [34, 16, 2], [40, tone.length - 44, 4]].forEach(([at, value, bytes]) => tone.writeUIntLE(value, at, bytes));
tone.write("data", 36);
for (let i = 0; i < LONG * 48000; i++) for (const side of [0, 2]) tone.writeInt16LE(Math.round(9000 * Math.sin(i * 0.03)), 44 + i * 4 + side);

let browser;
before(async () => skip || (browser = await createRequire(import.meta.url)(PLAYWRIGHT).chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox", "--headless=shell", "--autoplay-policy=no-user-gesture-required"] })));
after(() => browser?.close());

// beats: how many, or the group of each.
// more.sound: { body, type, ext } in place of the WAV. more.before: runs in the page first.
async function open(beats, address = "?tunes", { sound = {}, before: first, ...more } = {}) {
  const { body: wav = tone, type = "audio/wav", ext = "wav", long = LONG } = sound;
  const drive = { sent: 0, asked: 0, silent: 0, blocked: false }; // silent: how many requests for a sound get no answer
  const made = "2026-12-28T10:00:00Z";
  const groups = Array.isArray(beats) ? beats : Array(beats).fill();
  const files = groups.map((group, i) => [
    { id: `s${i}`, name: `beat ${i}.${ext}`, mimeType: type, size: String(wav.length), createdTime: made },
    { id: `t${i}`, name: `s${i}.tune.json`, mimeType: "application/json", size: "1", createdTime: made, description: JSON.stringify({ title: `Beat ${i}`, group, takes: [{ id: `s${i}`, v: 1, long, wave: "a".repeat(110) }] }) },
  ]).flat();
  const server = http.createServer(async (ask, answer) => {
    const { pathname } = new URL(ask.url, "http://x");
    if (pathname === "/drive/v3/files") return answer.end(JSON.stringify({ files }));
    if (ask.url.includes("fields=id&")) return answer.end("{}");
    if (pathname.startsWith("/drive/")) {
      drive.asked++;
      if (drive.blocked) return setTimeout(() => ask.socket.destroy(), 5500); // as Google does it: no answer, and an error after a while
      if (drive.silent-- > 0) return;
      const [, from, to] = /bytes=(\d+)-(\d*)/.exec(ask.headers.range ?? "") ?? [];
      const last = to ? Number(to) : wav.length - 1;
      answer.writeHead(from ? 206 : 200, { "content-type": type, "content-length": last - (from ?? 0) + 1, ...(from && { "content-range": `bytes ${from}-${last}/${wav.length}` }) });
      for (let at = Number(from ?? 0); at <= last && !answer.destroyed; at += 65536) {
        const piece = wav.subarray(at, Math.min(at + 65536, last + 1));
        drive.sent += piece.length;
        answer.write(piece);
        await new Promise((resolve) => setTimeout(resolve, 8));
      }
      return answer.end();
    }
    const name = pathname.replace(/\/$/, "/index.html");
    if (name === "/config.js") return answer.writeHead(200, { "content-type": "text/javascript" }).end('export default { apiKey: "k", folderId: "folder", siteUrl: "http://localhost" };');
    if (!fs.existsSync(path.join(DOCS, name))) return answer.writeHead(404).end();
    const body = fs.readFileSync(path.join(DOCS, name));
    answer.writeHead(200, { "content-type": TYPES[path.extname(name)] ?? "application/octet-stream" });
    answer.end(/\.(html|m?js)$/.test(name) ? String(body).replaceAll("\\\n", "").replaceAll("https://www.googleapis.com", `http://localhost:${server.address().port}`) : body);
  });
  server.maxRequestsPerSocket = 1; // on a connection it has used before, the browser itself would ask again
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 }, ...more });
  if (first) await context.addInitScript(first);
  const page = await context.newPage();
  await page.goto(`http://localhost:${server.address().port}/${address}`);
  await page.waitForSelector(".tunerow");
  return { page, drive, close: async () => {
    await context.close();
    server.closeAllConnections();
    server.close();
  } };
}

test("an opened beat plays, shows its meters, and comes from Drive once", { skip }, async () => {
  const { page, drive, close } = await open(1);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.waitForTimeout(300);
  await page.click(".tunerow .into");
  await page.waitForFunction(() => /\d/.test(document.querySelector("#meters small").textContent));
  await page.waitForFunction(() => document.querySelector("#tnow").textContent !== "0:00");
  await page.waitForTimeout(300);
  assert.equal(drive.sent, tone.length);
  await close();
});

test("while the next beat's sound is read, its meters keep their place and the cover its size", { skip }, async () => {
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const { page, close } = await open(2, "?tunes", phone);
  await page.click(".tunerow .into");
  await page.waitForFunction(() => /\d/.test(document.querySelector("#meters small").textContent));
  const seen = await page.evaluate(async () => {
    const [strip, art, offer] = ["#meters", "#art", "#meters .offer"].map((one) => document.querySelector(one));
    const all = [];
    document.querySelector("[aria-label=\"Next beat\"]").click();
    for (let until = performance.now() + 2500; performance.now() < until; await new Promise(requestAnimationFrame)) all.push([strip.offsetHeight, art.offsetWidth, offer.hidden ? "" : offer.textContent].join());
    return [...new Set(all)];
  });
  await close();
  assert.equal(new Set(seen.map((one) => one.split(",").slice(0, 2).join())).size, 1, seen.join(" | "));
  assert.ok(seen.some((one) => one.endsWith(",Reading the sound")), seen.join(" | "));
  assert.ok(!seen[0].startsWith("0,"));
});

test("a long list gets all its covers", { skip }, async () => {
  const { page, close } = await open(60);
  await page.waitForFunction(() => !document.querySelector(".tunerow img:not([src])"));
  assert.equal(new Set(await page.$$eval(".tunerow img", (all) => all.map((one) => one.src))).size, 60, "each with its own title on it");
  await close();
});

test("a closed beat lets go of its meters, and an open one that is looked at again has them back", { skip }, async () => {
  const { page, close } = await open(1);
  await page.clock.install();
  await page.click(".tunerow .into");
  const whole = () => page.textContent("#meters small");
  for (let i = 0; i < 100 && !/\d/.test(await whole()); i++) await page.clock.runFor(100), await page.waitForTimeout(50);
  assert.match(await whole(), /\d/);
  const hide = (on) => page.evaluate((on) => (Object.defineProperty(document, "hidden", { get: () => on, configurable: true }), document.dispatchEvent(new Event("visibilitychange"))), on);
  await hide(true);
  await page.clock.runFor(25000);
  await page.evaluate(() => dispatchEvent(new Event("resize")));
  assert.doesNotMatch(await whole(), /\d/);
  await hide(false);
  for (let i = 0; i < 100 && !/\d/.test(await whole()); i++) await page.clock.runFor(100), await page.waitForTimeout(50);
  assert.match(await whole(), /\d/);
  await close();
});

const titles = (page) => page.$$eval(".tunerow strong", (all) => all.map((one) => one.textContent));
const goesOn = (page) => page.textContent("#mini strong:not(.gone)");
test("a visitor looks at one group, and what was started there stays in it", { skip }, async () => {
  const { page, close } = await open(["finished", "snippet", undefined, "finished"]);
  assert.deepEqual(await page.$$eval("#groups button", (all) => all.map((one) => one.ariaLabel)), ["All, 4 beats", "Finished, 2 beats", "Snippet, 1 beat"]);
  assert.match(await page.textContent(".tunerow:has(strong:text-is('Beat 1')) .under"), /^Snippet$/);
  await page.click("#groups [data-value=finished]");
  assert.deepEqual((await titles(page)).sort(), ["Beat 0", "Beat 3"]);
  assert.deepEqual(await page.$$eval(".tunerow .under", (all) => all.map((one) => one.textContent)), ["", ""]);
  const [one, two] = await titles(page);
  await page.click(".tunerow .open");
  for (const next of [two, one]) {
    await page.click("#mnext");
    await page.waitForFunction((next) => document.querySelector("#mini strong:not(.gone)").textContent === next, next);
  }
  await page.click("#groups [data-value=snippet]"); // looking elsewhere changes nothing about what plays
  assert.deepEqual(await titles(page), ["Beat 1"]);
  await page.click("#mnext");
  await page.waitForFunction((next) => document.querySelector("#mini strong:not(.gone)").textContent === next, two);
  await page.click(".tunerow .into"); // from this list there is only this one
  await page.waitForFunction(() => document.querySelector("#ttitle").textContent === "Beat 1");
  await starts(page);
  await page.click("#tnext");
  await page.waitForTimeout(400);
  assert.equal(await page.textContent("#ttitle"), "Beat 1");
  await page.click("#tback");
  assert.deepEqual(await titles(page), ["Beat 1"]); // back in the same group
  await page.click("#groups [data-value='']");
  await page.click(`.tunerow:has(strong:text-is('${one}')) .open`);
  const every = await titles(page);
  await page.click("#mnext");
  await page.waitForFunction((next) => document.querySelector("#mini strong:not(.gone)").textContent === next, every[(every.indexOf(one) + 1) % 4]);
  await close();
});

test("without groups a visitor sees the list as it was", { skip }, async () => {
  const { page, close } = await open(3);
  assert.equal(await page.locator("#groups").count(), 0);
  assert.equal((await titles(page)).length, 3);
  await close();
});

for (const [who, more, press] of [
  ["a double click", {}, (page, x, y) => page.mouse.dblclick(x, y, { delay: 30 })],
  ["two quick taps", { viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true }, async (page, x, y) => (await page.touchscreen.tap(x, y), await page.waitForTimeout(150), await page.touchscreen.tap(x, y))],
]) test(`${who} on a row open its beat, and the sound goes on`, { skip }, async () => {
  const { page, close } = await open(3, "?tunes", more);
  await page.evaluate(() => {
    window.told = [];
    for (const type of ["pause", "seeking", "loadstart"]) document.addEventListener(type, ({ target }) => target.currentTime > 0.05 && told.push(type), true);
    window.Audio.prototype.play = new Proxy(HTMLMediaElement.prototype.play, { apply: (play, sound, more) => (window.sound = sound, Reflect.apply(play, sound, more)) });
  });
  const open2 = async (row, part) => {
    const box = await page.locator(".tunerow .rowwave").nth(row).boundingBox();
    const title = await page.locator(".tunerow strong").nth(row).textContent();
    await press(page, box.x + box.width * part, box.y + box.height / 2); // on the wave, which comes alive with the first press
    await page.waitForFunction((title) => !document.querySelector("#tune").hidden && document.querySelector("#ttitle").textContent === title, title);
    await page.waitForFunction(() => document.querySelector("#tplay").ariaLabel === "Pause");
  };
  await open2(1, 0.8);
  await starts(page);
  assert.ok((await page.textContent("#tnow")) < "0:05", await page.textContent("#tnow")); // it didn't jump to where the finger was
  await page.click("#tback");
  await page.waitForFunction(() => document.querySelector("#tune").hidden);
  await page.waitForTimeout(500);
  // One that plays already: on its title, where one press pauses it.
  const box = await page.locator(".tunerow.on strong").boundingBox();
  await press(page, box.x + 10, box.y + box.height / 2);
  await page.waitForFunction(() => !document.querySelector("#tune").hidden && document.querySelector("#tplay").ariaLabel === "Pause");
  assert.ok((await page.textContent("#tnow")) >= "0:01", "it goes on from where it was");
  await page.click("#tback");
  await page.waitForFunction(() => document.querySelector("#tune").hidden);
  await page.waitForTimeout(500);
  // Two slow presses are play and pause, and one on the wave of the beat that plays still jumps.
  const wave = await page.locator(".tunerow.on .wave").boundingBox();
  await page.mouse.click(wave.x + wave.width / 2, wave.y + 20);
  await page.waitForFunction(() => Number(document.querySelector(".tunerow.on .wave").getAttribute("aria-valuenow")) >= 19);
  await page.mouse.click(box.x + 10, box.y + box.height / 2);
  await page.waitForSelector("#mplay[aria-label=Play]");
  await page.waitForTimeout(600);
  await page.mouse.click(box.x + 10, box.y + box.height / 2);
  await page.waitForSelector("#mplay[aria-label=Pause]");
  assert.ok(await page.evaluate(() => document.querySelector("#tune").hidden));
  await close();
});

// Google sometimes takes a request and then says nothing.
const starts = (page) => page.waitForFunction(() => document.querySelector("#tnow").textContent > "0:00");
test("a beat plays although Drive leaves the first request without an answer", { skip }, async () => {
  const { page, drive, close } = await open(1);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  drive.silent = 1;
  await page.click(".tunerow .into");
  await starts(page);
  await page.waitForFunction(() => /\d/.test(document.querySelector("#meters small").textContent));
  await close();
});

test("a Drive that stays silent is called that, and Play asks it again", { skip, timeout: 60000 }, async () => {
  const { page, drive, close } = await open(1);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  drive.silent = Infinity;
  await page.click(".tunerow .into");
  await page.waitForFunction(() => /Waiting for Google Drive/.test(document.querySelector("#meters .offer").textContent));
  await page.waitForSelector("#tplay[aria-label=Play]");
  assert.match(await page.textContent("#meters .offer"), /Press play to try again/);
  drive.silent = 0;
  await page.click("#tplay");
  await starts(page);
  assert.equal(await page.getAttribute("#tplay", "aria-label"), "Pause");
  await close();
});

// Google blocks a whole network when it asks for much. Then every request for a sound ends in an error after 5 to 8 seconds, while
// Drive still answers what its files are.
const strip = (page) => page.textContent("#meters .offer");
const IPHONE = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" };
for (const [who, more] of [["", {}], [", on an iPhone too", IPHONE]]) {
  test(`a block by Google is called that after one request, and the next beat doesn't ask${who}`, { skip }, async () => {
    const { page, drive, close } = await open(3, "?tunes", more);
    await page.waitForTimeout(800);
    drive.blocked = true;
    await page.click(".tunerow .into");
    await page.waitForFunction(() => /holding downloads back/.test(document.querySelector("#meters .offer").textContent));
    assert.equal(await page.getAttribute("#tplay", "aria-label"), "Play");
    assert.equal(drive.asked, 1);
    await page.click("#tnext");
    await page.waitForTimeout(300);
    assert.match(await strip(page), /holding downloads back/);
    assert.deepEqual([await page.getAttribute("#tplay", "aria-label"), drive.asked], ["Play", 1]);
    drive.blocked = false;
    await page.click("#tplay"); // Play always asks
    await starts(page);
    await close();
  });

  test(`a beat that is kept here plays while Google blocks, without a request${who}`, { skip }, async () => {
    const { page, drive, close } = await open(2, "?tunes", more);
    await page.waitForTimeout(800);
    // As the page before this one kept it.
    await page.evaluate(async (size) => {
      const sound = await (await fetch("/drive/v3/files/s1")).blob();
      for (const id of ["s0", "s1"]) await (await caches.open(`clip-drop media ${id} ${size}`)).put("whole", new Response(sound));
    }, tone.length);
    Object.assign(drive, { blocked: true, asked: 0 });
    await page.goto(new URL("?tune=s1", page.url()).href);
    await page.click("#tplay");
    await starts(page);
    await page.waitForFunction(() => /\d/.test(document.querySelector("#meters small").textContent));
    await page.click("#tnext");
    await page.waitForFunction(() => /0$/.test(document.querySelector("#ttitle").textContent));
    await starts(page);
    assert.equal(drive.asked, 0);
    await close();
  });
}

// Three seconds of a tone, 24 bits. Drive calls it audio/x-flac.
const FLAC = { body: fs.readFileSync(new URL("tone.flac", import.meta.url)), type: "audio/x-flac", ext: "flac", long: 3 };

const moves = (page) => page.waitForFunction(() => document.querySelector("#tnow").textContent !== "0:00", null, { timeout: 8000 });

test("a FLAC that Google holds back is called that, and not a sound this browser can't play", { skip }, async () => {
  const { page, drive, close } = await open(1, "?tunes", { sound: FLAC });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  drive.blocked = true;
  await page.click(".tunerow button");
  await page.waitForFunction(() => /Google is holding/.test(document.body.innerText), null, { timeout: 12000 });
  assert.doesNotMatch(await page.innerText("body"), /can't play/);
  await close();
});

test("on an iPhone a FLAC plays under its right name, and comes from Drive once", { skip }, async () => {
  const { page, drive, close } = await open(1, "?tunes", { sound: FLAC, ...IPHONE, before: () => Object.defineProperty(Navigator.prototype, "vendor", { get: () => "Apple Computer, Inc." }) });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.waitForTimeout(300);
  const names = [];
  page.on("response", (answer) => answer.url().includes("/media/") && names.push(answer.headers()["content-type"]));
  await page.click(".tunerow .into");
  await moves(page);
  await page.waitForTimeout(500);
  assert.deepEqual([...new Set(names)], ["audio/flac"]);
  assert.equal(drive.sent, FLAC.body.length);
  await close();
});

test("a FLAC that a browser reads but doesn't play is heard as a WAV with the same samples", { skip }, async () => {
  // Such a browser: whatever isn't a WAV fails in its player.
  const { page, drive, close } = await open(1, "?tunes", { sound: FLAC, ...IPHONE, before: () => {
    Object.defineProperty(Navigator.prototype, "vendor", { get: () => "Apple Computer, Inc." });
    const { set, get } = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src");
    const waves = new Set();
    const make = URL.createObjectURL;
    URL.createObjectURL = (blob) => {
      const url = make.call(URL, blob);
      if (blob.type === "audio/wav") waves.add(url), (window.asWave = blob);
      return url;
    };
    Object.defineProperty(HTMLMediaElement.prototype, "src", { get, set(url) { set.call(this, waves.has(url) ? url : url.startsWith("blob:") ? make.call(URL, new Blob(["no"])) : "none.flac"); } });
  } });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.waitForTimeout(300);
  await page.click(".tunerow .into");
  await moves(page);
  const heard = Buffer.from(await page.evaluate(async () => [...new Uint8Array(await window.asWave.slice(44).arrayBuffer())]));
  assert.equal(createHash("md5").update(heard).digest("hex"), FLAC.body.subarray(26, 42).toString("hex")); // a FLAC holds the MD5 of its own samples
  assert.ok(drive.asked <= 2, `${drive.asked} requests`);
  await close();
});

test("the line in the small player and the bar of something that goes up stay thin lines at every width", { skip }, async () => {
  const { page, close } = await open(3);
  await page.click(".tunerow .open");
  await page.waitForSelector("#mini:not([hidden])");
  // the bar as manage.mjs writes it
  await page.evaluate(() => document.querySelector("#view").insertAdjacentHTML("beforeend", '<div class="sending"><strong>a</strong><div class="line"><i style="transform:scaleX(.5)"></i></div></div>'));
  for (const width of [390, 900, 1300]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(600); // the small player glides to its place
    const [mini, line, done, bar, part] = await page.evaluate(() => ["#mini", "#mini .line", "#mini .line i", ".sending .line", ".sending .line i"].map((one) => {
      const { left, right, top, bottom, width, height } = document.querySelector(one).getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    }));
    const all = `${width}: ${JSON.stringify({ mini, line, done, bar, part })}`;
    assert.ok(Math.abs(line.height - 2) < 0.1 && line.left > mini.left + 40 && line.right < mini.right - 80 && line.bottom < mini.bottom, all);
    assert.ok(done.height <= 2.1 && done.right <= line.right + 0.1, all);
    assert.ok(Math.abs(bar.height - 6) < 0.1 && bar.width > 200 && part.height <= 6.1 && Math.abs(part.width - bar.width / 2) < 1, all);
  }
  await close();
});
