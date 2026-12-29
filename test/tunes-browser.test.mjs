// The Tunes tab in a real browser, over a pretend Drive that counts what it sends. It needs Playwright and a Chromium, which this
// project doesn't bring along, so without them these tests are skipped:
//   PLAYWRIGHT=/path/to/node_modules/playwright CHROMIUM=/path/to/chromium node --test test/tunes-browser.test.mjs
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
// 40 seconds of a tone, as a WAV: 48,000 a second, two sides, 16 bits.
const LONG = 40;
const wav = Buffer.alloc(44 + LONG * 48000 * 4);
wav.write("RIFF");
wav.writeUInt32LE(wav.length - 8, 4);
wav.write("WAVEfmt ", 8);
[[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, 48000, 4], [28, 192000, 4], [32, 4, 2], [34, 16, 2], [40, wav.length - 44, 4]].forEach(([at, value, bytes]) => wav.writeUIntLE(value, at, bytes));
wav.write("data", 36);
for (let i = 0; i < LONG * 48000; i++) for (const side of [0, 2]) wav.writeInt16LE(Math.round(9000 * Math.sin(i * 0.03)), 44 + i * 4 + side);

let browser;
before(async () => skip || (browser = await createRequire(import.meta.url)(PLAYWRIGHT).chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox", "--headless=shell", "--autoplay-policy=no-user-gesture-required"] })));
after(() => browser?.close());

async function open(beats, address = "?tunes") {
  const drive = { sent: 0 };
  const made = "2026-12-28T10:00:00Z";
  const files = Array.from({ length: beats }, (_, i) => [
    { id: `s${i}`, name: `beat ${i}.wav`, mimeType: "audio/wav", size: String(wav.length), createdTime: made },
    { id: `t${i}`, name: `s${i}.tune.json`, mimeType: "application/json", size: "1", createdTime: made, description: JSON.stringify({ title: `Beat ${i}`, takes: [{ id: `s${i}`, v: 1, long: LONG, wave: "a".repeat(110) }] }) },
  ]).flat();
  const server = http.createServer(async (ask, answer) => {
    const { pathname } = new URL(ask.url, "http://x");
    if (pathname === "/drive/v3/files") return answer.end(JSON.stringify({ files }));
    if (pathname.startsWith("/drive/")) {
      const [, from, to] = /bytes=(\d+)-(\d*)/.exec(ask.headers.range ?? "") ?? [];
      const last = to ? Number(to) : wav.length - 1;
      answer.writeHead(from ? 206 : 200, { "content-type": "audio/wav", "content-length": last - (from ?? 0) + 1, ...(from && { "content-range": `bytes ${from}-${last}/${wav.length}` }) });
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
    answer.end(/\.(html|m?js)$/.test(name) ? String(body).replaceAll("https://www.googleapis.com", `http://localhost:${server.address().port}`) : body);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } });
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
  assert.equal(drive.sent, wav.length);
  await close();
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
