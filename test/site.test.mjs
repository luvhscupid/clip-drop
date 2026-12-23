import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { build } from "../build.mjs";
import vm from "node:vm";
import { bitrate, cardHtml, clipText, dayName, downloadUrl, driveHtml, fileHtml, fileKind, find, isClip, isFile, listHtml, listUrl, openUrl, previewHtml, previewUrl, recordedAt, selectedId, shareUrl, sizeText, startAt, stillUrl, videoUrl } from "../docs/clips.mjs";
import { busyness, download, hev1Offset, keepClip, readIndex, takeKept, tidyKept } from "../docs/player.mjs";

const cfg = { apiKey: "key1", folderId: "folder1", siteUrl: "https://me.github.io/clip-drop" };

test("listUrl asks Drive for the folder's clips, newest first", () => {
  const url = new URL(listUrl(cfg));

  assert.equal(url.origin + url.pathname, "https://www.googleapis.com/drive/v3/files");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    q: "'folder1' in parents and trashed=false",
    orderBy: "createdTime desc",
    fields: "files(id,name,mimeType,createdTime,size,thumbnailLink,videoMediaMetadata(durationMillis))",
    pageSize: "1000",
    key: "key1",
  });
});

test("selectedId only accepts a plain Drive id", () => {
  assert.equal(selectedId("?v=aZ09_-x"), "aZ09_-x");
  for (const search of ["", "?x=1", "?v=", "?v=a.b", "?v=..%2Fx", "?v=%22onerror", "?v=a%0A"]) {
    assert.equal(selectedId(search), null, search);
  }
});

test("a clip Drive has to play goes to Drive's player or to Drive itself", () => {
  assert.equal(videoUrl(cfg, "id1"), "https://www.googleapis.com/drive/v3/files/id1?alt=media&key=key1");
  assert.equal(previewUrl("id1"), "https://drive.google.com/file/d/id1/preview");
  assert.equal(openUrl("id1"), "https://drive.google.com/file/d/id1/view");

  assert.ok(previewHtml("id1").includes(`<iframe src="${previewUrl("id1")}"`));
  assert.ok(driveHtml({ id: "id1" }).includes(`<a class="pill w" href="${openUrl("id1")}">`));
});

test("the page checks the folder listing before it plays a shared clip", () => {
  const app = fs.readFileSync(new URL("../docs/app.mjs", import.meta.url), "utf8");

  assert.ok(app.includes("listUrl(cfg)"));
  assert.ok(app.includes("const file = clips.find((one) => one.id === id);\n    if (file) return showPlayer("));
  assert.ok(app.includes("This clip isn't on this page"));
});

test("index.html is one file, made from the files as they are now", () => {
  const page = fs.readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");

  assert.ok(page === build(), "run `node build.mjs` and commit docs/index.html");
  const loads = [...page.matchAll(/(?:from |import\(|<script[^>]*src=|<link rel="stylesheet" href=)"([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(loads, ["./config.js"]);
});

test("the index is found with one read when it is at the end, and by walking when it isn't", async () => {
  const box = (type, ...inside) => {
    const body = Buffer.concat(inside);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length + 8);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, body]);
  };
  const moov = box("moov", box("mvhd", Buffer.alloc(100)));
  const video = box("mdat", Buffer.concat([Buffer.alloc(400000), Buffer.from("moov mvhd moov"), Buffer.alloc(1000)]));
  for (const [file, most] of [[Buffer.concat([box("ftyp", Buffer.alloc(8)), video, moov]), 1], [Buffer.concat([box("ftyp", Buffer.alloc(8)), moov, video]), 4]]) {
    let reads = 0;
    const index = await readIndex(async (start, end) => (reads++, new Uint8Array(file.subarray(start, end))), file.length);
    assert.equal(index.at, file.indexOf(moov));
    assert.deepEqual(Buffer.from(index.bytes), moov);
    assert.ok(reads <= most, `${reads} reads`);
  }
});

test("watched clips are kept until there is no room, oldest out first", async () => {
  const held = new Map();
  const shelf = {
    keys: async () => [...held.keys()],
    match: async (key) => held.get(key)?.clone(),
    delete: async (key) => held.delete(key),
    put: async (key, answer) => (held.delete(key), held.set(key, answer)),
  };
  const store = { open: async () => shelf, has: async () => true };
  const lots = { quota: 1e12, usage: 0 };
  const big = (letter) => Object.defineProperty(new Blob([letter]), "size", { value: 250 * 1024 * 1024 });

  assert.equal(await takeKept("a", store), null);
  assert.equal(await keepClip("a", big("a"), store, { quota: 3e8, usage: 0 }), false);
  for (const id of ["a", "b", "c"]) assert.equal(await keepClip(id, big(id), store, lots), true);
  assert.deepEqual([...held.keys()], ["kept/b", "kept/c"]);
  assert.equal(await (await takeKept("c", store)).text(), "c");
  await tidyKept(["c"], store);
  assert.deepEqual([...held.keys()], ["kept/c"]);
});

test("a shared link can start at a second", () => {
  assert.equal(shareUrl(cfg, "id1"), "https://me.github.io/clip-drop/?v=id1");
  assert.equal(shareUrl(cfg, "id1", 7.9), "https://me.github.io/clip-drop/?v=id1&t=7");
  assert.equal(startAt("?v=id1&t=7"), 7);
  for (const search of ["?v=id1", "?t=x", "?t=-3"]) assert.equal(startAt(search), 0, search);
});

test("cardHtml links to the clip and escapes its name", () => {
  const html = cardHtml({ id: "id1", name: `<img onerror=x> & "q".mp4`, createdTime: "2026-12-01T10:00:00.000Z" });

  assert.ok(html.includes('href="?v=id1"'));
  assert.ok(html.includes("&lt;img onerror=x&gt; &amp; &quot;q&quot;"));
  assert.ok(!html.includes("<img"));
});

test("videos are clips, anything else in the folder is a file", () => {
  const one = (mimeType, name = "a.bin", size = "100") => ({ id: "f1", name, mimeType, size, createdTime: "2026-12-01T10:00:00Z" });

  assert.ok(isClip(one("video/mp4")) && !isFile(one("video/mp4")));
  assert.ok(isFile(one("audio/mpeg")) && !isClip(one("audio/mpeg")));
  for (const type of ["folder", "shortcut", "document"]) assert.ok(!isFile(one(`application/vnd.google-apps.${type}`)), type);
  assert.equal(fileKind(one("image/png")).kind, "Picture");
  assert.equal(fileKind(one("application/octet-stream", "beat.flp")).kind, "FLP");
  assert.equal(fileKind(one("text/plain", "big.txt", "900000")).preview, "");

  const html = fileHtml(one("application/zip", "<b>kit</b>.zip"), (name) => `[${name}]`);
  assert.ok(html.includes("&lt;b&gt;kit&lt;/b&gt;.zip") && !html.includes("<b>"));
  assert.ok(html.includes(downloadUrl("f1").replaceAll("&", "&amp;")));
});

test("sizes and bitrates read as people say them", () => {
  assert.deepEqual(["2100", "2516582", "90177536", "4080218931"].map((size) => sizeText({ size })), ["2 KB", "2.4 MB", "86 MB", "3.8 GB"]);
  assert.equal(Math.round(bitrate({ size: "212000000", videoMediaMetadata: { durationMillis: "16000" } })), 106);
  assert.equal(bitrate({ size: "5" }), 0);
});

test("search looks through titles, days and files", () => {
  const files = [
    { id: "a", name: "Rooftop run.mp4", mimeType: "video/mp4", createdTime: "2026-12-22T15:20:00Z" },
    { id: "b", name: "Replay 2026-12-22 19-00-00.mp4", mimeType: "video/mp4", createdTime: "2026-12-22T15:20:00Z" },
    { id: "c", name: "Rooftop beat.mp3", mimeType: "audio/mpeg", createdTime: "2026-12-22T15:20:00Z" },
  ];
  const ids = (words) => { const { clips, others } = find(files, words); return [...clips, ...others].map((file) => file.id).join(); };

  assert.equal(ids(" ROOF "), "a,c");
  assert.equal(ids("audio"), "c");
  assert.equal(ids("nothing"), "");
});

test("a clip is called by when it was recorded, or by the name it was given in Drive", () => {
  const now = new Date(2026, 11, 22, 23, 0);
  const replay = { id: "a", name: "Replay 2026-12-21 20-53-37.mp4", createdTime: "2026-12-22T15:20:19.526Z" };
  const text = clipText(replay, now);

  assert.deepEqual(recordedAt(replay), new Date(2026, 11, 21, 20, 53, 37));
  assert.equal(text.title, text.time);
  assert.equal(text.day, "Yesterday");
  assert.equal(clipText({ ...replay, name: "Last man standing.mp4" }, now).title, "Last man standing");
  // A title next to the time OBS wrote keeps both.
  for (const name of ["Last man standing 2026-12-21 20-53-37.mp4", "Replay 2026-12-21 20-53-37 Last man standing.mp4", "Last man standing - Replay 2026-12-21 20-53-37.mp4"]) {
    const both = clipText({ ...replay, name }, now);
    assert.deepEqual([both.title, both.time, both.day], ["Last man standing", text.time, "Yesterday"], name);
  }
  assert.equal(dayName(new Date(2026, 11, 18), now), "Friday 18 December");
});

test("the list is ordered by recording time, not upload time", () => {
  const early = { id: "early", name: "Replay 2026-12-22 19-00-00.mp4", createdTime: "2026-12-22T15:20:00Z" };
  const late = { id: "late", name: "Replay 2026-12-22 22-00-00.mp4", createdTime: "2026-12-22T15:10:00Z" };

  const html = listHtml([early, late]);
  assert.ok(html.indexOf("?v=late") < html.indexOf("?v=early"));
  assert.ok(html.startsWith('<a class="clip hero" href="?v=late"'));
});

test("stills come only from Google's image host", () => {
  const still = (thumbnailLink) => stillUrl({ thumbnailLink }, 640);

  assert.equal(still("https://lh3.googleusercontent.com/drive-storage/abc=s220"), "https://lh3.googleusercontent.com/drive-storage/abc=s640");
  for (const link of [undefined, "javascript:alert(1)", "https://evil.example/lh3.googleusercontent.com/a", 'https://lh3.googleusercontent.com/"onerror=x']) {
    assert.equal(still(link), "", link);
  }
});

const box = (type, body, head = Buffer.alloc(4)) => {
  head.writeUInt32BE(8 + body.length);
  return Buffer.concat([head, Buffer.from(type), body]);
};
const clip = (label) =>
  Buffer.concat([
    box("ftyp", Buffer.alloc(8)),
    box("mdat", Buffer.from("stsd hev1 in the picture data is not a label")),
    box("moov", box("stsd", Buffer.concat([Buffer.alloc(8), box(label, Buffer.alloc(20))]))),
  ]);

test("hev1Offset finds the label only where the MP4 index holds it", async () => {
  const find = async (file) => hev1Offset(await readIndex(async (start, end) => new Uint8Array(file.subarray(start, end)), file.length));

  assert.equal(await find(clip("hev1")), clip("hev1").lastIndexOf("hev1"));
  assert.equal(await find(clip("avc1")), -1);
  assert.equal(await find(Buffer.alloc(64)), -1);
});

test("busyness follows the size of the video's frames, not the sound's", async () => {
  const numbers = (...list) => Buffer.concat(list.map((n) => { const four = Buffer.alloc(4); four.writeUInt32BE(n); return four; }));
  const track = (kind, sizes) => box("trak", box("mdia", Buffer.concat([
    box("hdlr", Buffer.concat([Buffer.alloc(8), Buffer.from(kind), Buffer.alloc(12)])),
    box("minf", box("stbl", box("stsz", numbers(0, 0, sizes.length, ...sizes)))),
  ])));
  const quietThenBusy = Array.from({ length: 80 }, (_, i) => (i < 40 ? 1000 : 9000));
  const file = Buffer.concat([box("mdat", Buffer.alloc(30)), box("moov", Buffer.concat([track("soun", Array(80).fill(7)), track("vide", quietThenBusy)]))]);
  const index = await readIndex(async (start, end) => new Uint8Array(file.subarray(start, end)), file.length);

  assert.deepEqual(busyness(index, 8), [0, 0, 0, 0, 1, 1, 1, 1]);
  assert.equal(busyness(index, 200), null);
  assert.equal(busyness(null, 8), null);
  assert.equal(busyness({ at: 0, bytes: new Uint8Array(40).fill(255) }, 8), null);
});

test("the media worker serves any range and changes only the label", async () => {
  const file = clip("hev1");
  const label = file.lastIndexOf("hev1");
  const wanted = Buffer.from(file);
  wanted.write("hvc1", label);
  const handlers = {};
  vm.runInNewContext(fs.readFileSync(new URL("../docs/media-worker.js", import.meta.url), "utf8"), {
    addEventListener: (type, handler) => (handlers[type] = handler),
    location: { origin: "https://me.github.io" },
    URL, URLSearchParams, Response, TransformStream, Number, String,
    fetch: async (url, { headers }) => {
      assert.equal(url, videoUrl(cfg, "id1"));
      const [start, end] = headers.Range.match(/\d+/g).map(Number);
      const bytes = new Uint8Array(file.subarray(start, end + 1));
      // three bytes at a time, so the label is cut across chunks
      const body = new ReadableStream({
        start(controller) {
          for (let i = 0; i < bytes.length; i += 3) controller.enqueue(bytes.slice(i, i + 3));
          controller.close();
        },
      });
      return new Response(body, { status: 206 });
    },
  });
  const ask = async (range, path = "media/id1") => {
    let answer;
    const request = new Request(`https://me.github.io/clip-drop/${path}?size=${file.length}&label=${label}&key=key1`, { headers: range ? { range } : {} });
    handlers.fetch({ request, respondWith: (promise) => (answer = promise) });
    return answer;
  };

  for (const [start, end] of [[0, 1], [0, file.length - 1], [label - 1, label + 1], [label + 2, label + 9], [label + 4, label + 5]]) {
    const response = await ask(`bytes=${start}-${end}`);
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-range"), `bytes ${start}-${end}/${file.length}`);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), wanted.subarray(start, end + 1));
  }
  assert.equal((await ask("bytes=99999-")).status, 416);
  assert.equal(await ask("", "style.css"), undefined);
});

test("download puts the pieces back together in order", async () => {
  const bytes = Buffer.alloc(10 * 1024 * 1024 + 7, "0123456789");
  const seen = [];
  const clip = await download(
    async (start, end) => {
      await new Promise((resolve) => setTimeout(resolve, start ? 0 : 20)); // the first piece arrives last
      return new Blob([bytes.subarray(start, end)]);
    },
    bytes.length,
    (part) => seen.push(part),
  );

  assert.ok(bytes.equals(Buffer.from(await clip.arrayBuffer())));
  assert.equal(seen.length, 3);
  assert.equal(seen.at(-1), 1);
});
