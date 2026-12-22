import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { cardHtml, listUrl, openUrl, playerHtml, previewUrl, selectedId, shareUrl, videoUrl, viewHtml } from "../docs/clips.mjs";

const cfg = { apiKey: "key1", folderId: "folder1", siteUrl: "https://me.github.io/clip-drop" };
// What the browser reads back from an attribute written with &amp;.
const attribute = (url) => url.replaceAll("&", "&amp;");

test("listUrl asks Drive for the folder's clips, newest first", () => {
  const url = new URL(listUrl(cfg));

  assert.equal(url.origin + url.pathname, "https://www.googleapis.com/drive/v3/files");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    q: "'folder1' in parents and trashed=false",
    orderBy: "createdTime desc",
    fields: "files(id,name,createdTime)",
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
