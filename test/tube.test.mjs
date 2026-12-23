import assert from "node:assert/strict";
import { test } from "node:test";
import { isLink, linkName, linkOf, postId, withLink } from "../docs/clips.mjs";
import { videoIn } from "../docs/tube.mjs";

test("a YouTube video is found in every address people paste, and nowhere else", () => {
  for (const text of ["abcdefgh-_1", "https://youtu.be/abcdefgh-_1?si=x", "youtube.com/watch?v=abcdefgh-_1&t=3", "https://www.youtube.com/watch?app=desktop&v=abcdefgh-_1", "https://m.youtube.com/shorts/abcdefgh-_1", " https://www.youtube-nocookie.com/embed/abcdefgh-_1 "]) assert.equal(videoIn(text), "abcdefgh-_1", text);
  for (const text of ["", "https://example.com/watch?v=abcdefgh-_1", "https://youtube.com.example.com/watch?v=abcdefgh-_1", "too short", "abcdefgh-_12", "javascript:abcdefgh-_1"]) assert.equal(videoIn(text), "", text);
});

test("the YouTube version comes from the clip itself or from the small file beside it", () => {
  const links = [{ id: "note", name: linkName("clipB", "abcdefgh-_1") }];
  assert.ok(isLink(links[0]));
  assert.ok(!isLink({ name: "notes.txt" }));
  assert.equal(postId(withLink({ id: "clipB" }, links)), "abcdefgh-_1");
  assert.equal(postId(withLink({ id: "clipA", properties: { youtube: "12345678901" } }, links)), "12345678901");
  assert.equal(postId({ properties: { youtube: '"><script>' } }), "");
  assert.equal(linkOf(links, "clipA"), undefined);
});
