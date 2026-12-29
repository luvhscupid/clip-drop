// Visitors' comments, as far as the page goes: what it asks, what it sends, and what it takes from an answer.
import assert from "node:assert/strict";
import test from "node:test";
import { changeNotes, joinNotes, tidyNotes, withComment } from "../docs/notes.mjs";

globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { agoText, everybody, makeVisitors, marksHtml, tidyTheirs } = await import("../docs/visitors.mjs");

const ID = "aaaaaaaaaaaaaaaa";
function world({ known = false, answers = [] } = {}) {
  const asked = [];
  let time = 1e12;
  const fetch = async (url, init) => {
    const body = init?.body && JSON.parse(init.body);
    asked.push(body ?? url);
    const [status, answer] = answers.shift() ?? [200, body?.do === "say" ? { comment: { id: ID, at: body.at, text: body.text, made: time } } : { open: true, ticket: `t${asked.length}`, comments: [] }];
    if (status === 0) throw new TypeError("network");
    return { ok: status < 300, status, json: async () => answer };
  };
  const visitors = makeVisitors({ cfg: { comments: "https://c.test/api" }, owner: { known: () => known, commentsNote: async () => "note" } }, { fetch, now: () => time, wait: async (ms) => void (time += ms), store: {} });
  return { visitors, asked, pass: (ms) => (time += ms) };
}

test("the switch lives in the clip's small file, and nothing else there changes it", () => {
  assert.deepEqual(tidyNotes({ note: "x" }), { note: "x", comments: [] }); // as it always was
  const open = tidyNotes({ open: true });
  assert.equal(open.open, true);
  for (const wrong of [1, "true", {}, null]) assert.equal("open" in tidyNotes({ open: wrong }), false);
  assert.equal(withComment(open, { at: 1, text: "a" }).open, true);
  assert.equal(joinNotes([open, tidyNotes({ note: "n" })]).open, true);
  assert.equal(changeNotes(open, { note: "" }, { note: "new" }).open, true); // opened meanwhile on another device
  assert.equal(changeNotes(open, open, { ...open, open: false }).open, undefined);
  assert.equal(changeNotes(tidyNotes({}), {}, open).open, true);
});

test("a comment goes with the ticket that came with the list, and once more with a new one if that is too old", async () => {
  const one = world();
  await one.visitors.of("clip1");
  assert.equal((await one.visitors.say("clip1", { at: 2, text: "W" })).guest, true);
  assert.deepEqual(one.asked[1], { do: "say", item: "clip1", at: 2, text: "W", ticket: "t1" });
  one.pass(21 * 3600e3);
  await one.visitors.say("clip1", { at: 3, text: "W" });
  assert.equal(one.asked.at(-1).ticket, "t3");
  const two = world({ answers: [[200, { open: true, ticket: "old", comments: [] }], [403, { error: "stale" }]] });
  await two.visitors.of("clip1");
  await two.visitors.say("clip1", { at: 2, text: "W" });
  assert.deepEqual(two.asked.filter((one) => one.do).map(({ ticket }) => ticket), ["old", "t3"]);
});

test("what goes wrong is said in plain words, whatever the answer", async () => {
  const say = async (...answer) => {
    const { visitors } = world({ answers: [[200, { open: true, ticket: "t", comments: [] }], answer] });
    await visitors.of("clip1");
    return visitors.say("clip1", { at: 1, text: "x" }).catch((error) => visitors.inWords(error));
  };
  assert.match(await say(422, { error: "link" }), /Links/);
  assert.match(await say(0), /No connection/);
  assert.match(await say(500, { error: "trouble" }), /Try again/);
  assert.match(await say(500, null), /Try again/);
});

test("the list may be some seconds old, except after a change or for the owner", async () => {
  const guest = world();
  await guest.visitors.of("clip1");
  assert.equal(guest.asked[0], "https://c.test/api?item=clip1");
  await guest.visitors.say("clip1", { at: 1, text: "x" });
  await guest.visitors.of("clip1");
  assert.match(guest.asked.at(-1), /&now=\d+$/);
  guest.pass(61_000);
  await guest.visitors.of("clip1");
  assert.doesNotMatch(guest.asked.at(-1), /now/);
  const owner = world({ known: true });
  await owner.visitors.of("clip1");
  assert.match(owner.asked[0], /&now=/);
  await owner.visitors.remove([ID]);
  assert.deepEqual(owner.asked[1], { do: "remove", ids: [ID], owner: "note" });
});

test("a closed clip gives null, and a strange answer nothing strange", async () => {
  assert.equal(await world({ answers: [[200, { open: false, comments: [] }]] }).visitors.of("clip1"), null);
  assert.deepEqual(tidyTheirs(null), []);
  assert.deepEqual(tidyTheirs([null, 5, {}, { id: 1, at: 1, text: "x" }, { id: "a", at: -1, text: "x" }, { id: "a", at: "1", text: "x" }, { id: "a", at: 1, text: " " }]), []);
  assert.equal([...tidyTheirs([{ id: "a", at: 1, text: "😀".repeat(500) }])[0].text].length, 120);
});

test("the marks hold no words, and only the owner's have a letter", () => {
  const all = everybody([{ at: 5, text: "own" }], tidyTheirs([{ id: "a", at: 1, text: '"><img src=x>' }]));
  assert.equal(marksHtml(all, 10, all[0]), '<i class="guest lands" style="left:10%"></i><i class="" style="left:50%">C</i>');
  assert.equal(agoText(0, 5 * 3600e3), "5 hours ago");
});
