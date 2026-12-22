import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { cardHtml, clipText, dayName, listHtml, listUrl, moreHtml, openUrl, playerHtml, previewUrl, recordedAt, selectedId, shareUrl, stillUrl, videoUrl, viewHtml } from "../docs/clips.mjs";
import { download, hev1Offset } from "../docs/player.mjs";

const cfg = { apiKey: "key1", folderId: "folder1", siteUrl: "https://me.github.io/clip-drop" };
// What the browser reads back from an attribute written with &amp;.
const attribute = (url) => url.replaceAll("&", "&amp;");

test("listUrl asks Drive for the folder's clips, newest first", () => {
  const url = new URL(listUrl(cfg));

  assert.equal(url.origin + url.pathname, "https://www.googleapis.com/drive/v3/files");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    q: "'folder1' in parents and trashed=false",
    orderBy: "createdTime desc",
    fields: "files(id,name,createdTime,size,thumbnailLink,videoMediaMetadata(durationMillis))",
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

test("playerHtml plays the file, falls back to Drive's player and always links to Drive", () => {
  assert.equal(videoUrl(cfg, "id1"), "https://www.googleapis.com/drive/v3/files/id1?alt=media&key=key1");
  assert.equal(previewUrl("id1"), "https://drive.google.com/file/d/id1/preview");
  assert.equal(openUrl("id1"), "https://drive.google.com/file/d/id1/view");

  const video = playerHtml(cfg, "id1", false);
  const fallback = playerHtml(cfg, "id1", true);
  assert.ok(video.includes(`<video controls autoplay muted playsinline aria-label="Clip" src="${attribute(videoUrl(cfg, "id1"))}">`));
  assert.ok(fallback.includes(`<iframe src="${previewUrl("id1")}"`));
  for (const html of [video, fallback]) assert.ok(html.includes(`<a href="${openUrl("id1")}">Open in Drive</a>`));
});

test("viewHtml plays only a clip that is in the folder listing", () => {
  assert.equal(viewHtml(cfg, [{ id: "a" }, { id: "id1" }], "id1"), playerHtml(cfg, "id1", false));
  for (const files of [[{ id: "a" }], []]) {
    const html = viewHtml(cfg, files, "id1");
    assert.ok(html.includes("This clip isn't on this page."));
    assert.ok(html.includes('<a href="./">'));
    assert.doesNotMatch(html, /<video|<iframe|id1/);
  }
});

test("the page checks the folder listing before it shows a shared clip", () => {
  const page = fs.readFileSync(new URL("../docs/index.html", import.meta.url), "utf8");

  assert.ok(page.includes("listUrl(cfg)"));
  assert.ok(page.includes("viewHtml("));
  assert.ok(!page.includes("playerHtml(cfg, id, false)"));
});

test("cardHtml has a Copy link button and escapes the clip name", () => {
  const html = cardHtml(cfg, { id: "id1", name: `<img onerror=x> & "q".mp4`, createdTime: "2026-12-01T10:00:00.000Z" });

  assert.equal(shareUrl(cfg, "id1"), "https://me.github.io/clip-drop/?v=id1");
  assert.ok(html.includes(`data-copy="${shareUrl(cfg, "id1")}"`));
  assert.match(html, />Copy link<\/button>/);
  assert.ok(html.includes("&lt;img onerror=x&gt; &amp; &quot;q&quot;.mp4"));
  assert.ok(!html.includes("<img"));
});

test("a clip is called by when it was recorded, or by the name it was given in Drive", () => {
  const now = new Date(2026, 11, 22, 23, 0);
  const replay = { id: "a", name: "Replay 2026-12-21 20-53-37.mp4", createdTime: "2026-12-22T15:20:19.526Z" };
  const text = clipText(replay, now);

  assert.deepEqual(recordedAt(replay), new Date(2026, 11, 21, 20, 53, 37));
  assert.equal(text.title, text.time);
  assert.equal(text.day, "Yesterday");
  assert.equal(clipText({ ...replay, name: "Last man standing.mp4" }, now).title, "Last man standing");
  assert.equal(dayName(new Date(2026, 11, 18), now), "Friday 18 December");
});

test("the list is ordered by recording time, not upload time", () => {
  const early = { id: "early", name: "Replay 2026-12-22 19-00-00.mp4", createdTime: "2026-12-22T15:20:00Z" };
  const late = { id: "late", name: "Replay 2026-12-22 22-00-00.mp4", createdTime: "2026-12-22T15:10:00Z" };

  const html = listHtml(cfg, [early, late]);
  assert.ok(html.indexOf("?v=late") < html.indexOf("?v=early"));
  assert.doesNotMatch(moreHtml(cfg, [early, late], "late"), /v=late/);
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
  const find = (file) => hev1Offset(async (start, end) => new Uint8Array(file.subarray(start, end)), file.length);

  assert.equal(await find(clip("hev1")), clip("hev1").lastIndexOf("hev1"));
  assert.equal(await find(clip("avc1")), -1);
  assert.equal(await find(Buffer.alloc(64)), -1);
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

test("a clip is fetched whole on a slow connection and left to stream on a fast one", async () => {
  const MB = 1024 * 1024;
  const bytes = Buffer.alloc(41 * MB, "0123456789");
  bytes.write("end!", bytes.length - 4);
  // seconds: how long the clip plays. Each piece takes one second on this clock, whatever the lane.
  const load = async (seconds) => {
    let clock = 0;
    let asked = 0;
    const seen = [];
    const get = async (start, end) => {
      asked += end - start;
      clock += 1000;
      return new Blob([bytes.subarray(start, end)]);
    };
    const clip = await download(get, bytes.length, seconds, (part) => seen.push(part), () => clock);
    return { clip, asked, seen };
  };

  const slow = await load(5);
  assert.ok(bytes.equals(Buffer.from(await slow.clip.arrayBuffer())));
  assert.equal(slow.asked, bytes.length);
  assert.equal(slow.seen.at(-1), 1);
  const fast = await load(60);
  assert.equal(fast.clip, null);
  assert.ok(fast.asked < bytes.length);
});
