import assert from "node:assert/strict";
import { test } from "node:test";
import { changeNotes, commentAt, commentNear, isNotes, joinNotes, notesName, notesOf, readNotes, secondsOf, withComment } from "../docs/notes.mjs";

test("notes are read as they should be, whatever the file holds", () => {
  assert.deepEqual(readNotes('{"note":"  my\\nbest ","comments":[{"at":9,"text":"b"},{"at":2.04,"text":" a "},{"at":-1,"text":"x"},{"at":"no","text":"x"},{"at":3,"text":""},null]}'), { note: "my best", comments: [{ at: 2, text: "a" }, { at: 9, text: "b" }] });
  assert.deepEqual(readNotes("[]"), { note: "", comments: [] });
  assert.ok(isNotes({ name: notesName("abc-1") }) && !isNotes({ name: "my.notes.txt" }));
  assert.deepEqual(notesOf([{ name: "a.notes.json" }], "b"), []);
});

test("a new comment joins what is there, once", () => {
  const there = { note: "n", comments: [{ at: 9, text: "b" }] };
  const both = { note: "n", comments: [{ at: 2.1, text: "a" }, { at: 9, text: "b" }] };
  assert.deepEqual(withComment(there, { at: 2.12, text: " a " }), both);
  assert.deepEqual(withComment(both, { at: 2.1, text: "a" }), both);
  assert.deepEqual(withComment(there, { at: 1, text: "  " }), there);
});

test("a comment shows when playback reaches it, and a mark is easy to hit", () => {
  const comments = [{ at: 5, text: "a" }, { at: 6, text: "b" }];
  assert.deepEqual([4.9, 5, 6, 9.9, 10.1].map((now) => commentAt(comments, now)?.text), [undefined, "a", "b", "b", undefined]);
  assert.equal(commentNear(comments, 0.18, 30, 300)?.text, "a"); // 4 px from the first, 6 from the second
  assert.equal(commentNear(comments, 0.5, 30, 300), undefined);
  assert.deepEqual(["0:07", "1:02.5", "7", "x", "1:2:3"].map(secondsOf), [7, 62.5, 7, NaN, NaN]);
});

test("a change made here leaves what the other device wrote", () => {
  const a = { at: 1, text: "a" };
  const b = { at: 2, text: "b" };
  const phone = { at: 7, text: "from the phone" };
  const before = { note: "old", comments: [a, b] };
  const now = { note: "old", comments: [a, b, phone] };
  assert.deepEqual(changeNotes(now, before, { note: "new", comments: [a, b] }), { note: "new", comments: [a, b, phone] });
  assert.deepEqual(changeNotes(now, before, { note: "old", comments: [b] }), { note: "old", comments: [b, phone] });
  assert.deepEqual(changeNotes(now, before, { note: "old", comments: [{ at: 1, text: "A" }, b] }), { note: "old", comments: [{ at: 1, text: "A" }, b, phone] });
  assert.deepEqual(changeNotes({ note: "from the phone", comments: [b] }, before, { note: "old", comments: [a, b, { at: 3, text: "c" }] }), { note: "from the phone", comments: [b, { at: 3, text: "c" }] }, "what was deleted there stays deleted");
  assert.deepEqual(changeNotes(now, before, { note: "", comments: [] }), { note: "", comments: [phone] });
});

test("two notes files for one clip read as one", () => {
  const files = [{ id: "late", name: "c.notes.json", createdTime: "2026-12-27T02:00:00Z" }, { id: "x", name: "d.notes.json" }, { id: "early", name: "c.notes.json", createdTime: "2026-12-27T01:00:00Z" }];
  assert.deepEqual(notesOf(files, "c").map((file) => file.id), ["early", "late"]);
  const one = { note: "phone", comments: [{ at: 7, text: "p" }, { at: 1, text: "both" }] };
  assert.deepEqual(joinNotes([one, { note: "", comments: [{ at: 1, text: "both" }, { at: 2, text: "pc" }] }]), { note: "phone", comments: [{ at: 1, text: "both" }, { at: 2, text: "pc" }, { at: 7, text: "p" }] });
  assert.deepEqual(joinNotes([]), { note: "", comments: [] });
});
