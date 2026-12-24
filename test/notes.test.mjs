import assert from "node:assert/strict";
import { test } from "node:test";
import { commentAt, commentNear, isNotes, notesName, notesOf, readNotes, secondsOf } from "../docs/notes.mjs";

test("notes are read as they should be, whatever the file holds", () => {
  assert.deepEqual(readNotes('{"note":"  my\\nbest ","comments":[{"at":9,"text":"b"},{"at":2.04,"text":" a "},{"at":-1,"text":"x"},{"at":"no","text":"x"},{"at":3,"text":""},null]}'), { note: "my best", comments: [{ at: 2, text: "a" }, { at: 9, text: "b" }] });
  assert.deepEqual(readNotes("[]"), { note: "", comments: [] });
  assert.ok(isNotes({ name: notesName("abc-1") }) && !isNotes({ name: "my.notes.txt" }));
  assert.equal(notesOf([{ name: "a.notes.json" }], "b"), undefined);
});

test("a comment shows when playback reaches it, and a mark is easy to hit", () => {
  const comments = [{ at: 5, text: "a" }, { at: 6, text: "b" }];
  assert.deepEqual([4.9, 5, 6, 9.9, 10.1].map((now) => commentAt(comments, now)?.text), [undefined, "a", "b", "b", undefined]);
  assert.equal(commentNear(comments, 0.18, 30, 300)?.text, "a"); // 4 px from the first, 6 from the second
  assert.equal(commentNear(comments, 0.5, 30, 300), undefined);
  assert.deepEqual(["0:07", "1:02.5", "7", "x", "1:2:3"].map(secondsOf), [7, 62.5, 7, NaN, NaN]);
});
