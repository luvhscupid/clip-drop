import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { tunes } from "../build.mjs";
import { factsOf, findTunes, heldBy, isSound, isTune, joinTunes, keyName, readName, readTune, sameTunes, tidyTune, tuneAsked, tuneName, tuneText, tuneUrl, tunesOf } from "../docs/beats.mjs";
import { measure } from "../docs/hear.mjs";
import { loudAt, spectrumAt, study } from "../docs/meters.mjs";
import { inkOfKey } from "../docs/sleeve.mjs";

const read = (name) => fs.readFileSync(new URL(`../docs/${name}`, import.meta.url), "utf8");
const wave = "a".repeat(110);
const take = (id, v) => ({ id, v, long: 60, wave });
const beat = (more) => ({ title: "Lamp", bpm: 142, key: 17, ink: -1, plain: false, takes: [take("s1", 1)], ...more });
const file = (id, name, more) => ({ id, name, mimeType: "audio/wav", size: "10", createdTime: "2026-12-20T10:00:00Z", ...more });
const tune = (id, of, about, more) => file(id, tuneName(of), { mimeType: "application/json", description: typeof about === "string" ? about : JSON.stringify(about), ...more });

test("tunes.js is made from the files as they are now, and index.html asks for that one, only when it's wanted", async () => {
  const built = read("tunes.js");
  assert.ok(built === tunes(), "run `node build.mjs` and commit docs/tunes.js");
  assert.equal(typeof (await import("../docs/tunes.js")).default, "function"); // it is a script that browsers can read
  const page = read("index.html");
  const hash = createHash("sha256").update(built).digest("hex").slice(0, 8);
  assert.ok(page.includes(`import(new URL("./tunes.js?${hash}", import.meta.url))`));
  assert.equal(page.match(/tunes\.js\?/g).length, 1);
  for (const heavy of ["BS.1770", "drawMeters", "#meters", "LUFS"]) assert.ok(!page.includes(heavy), heavy);
});

test("a beat keeps what the owner said and nothing else gets through", () => {
  assert.deepEqual(readTune(tuneText(beat({ flp: "p1" }))), beat({ flp: "p1" }));
  const odd = tidyTune({ title: "  a \n b ", bpm: "x", key: 24, ink: 12, plain: "yes", flp: "../x", takes: [{ id: "../../x" }, { id: "ok", v: 3, long: -1, wave: "<b>" }, { id: "ok", v: 4 }, { id: "b", v: 1 }, null] });
  assert.deepEqual(odd, { title: "a b", bpm: 0, key: -1, ink: -1, plain: false, takes: [{ id: "ok", v: 3, long: 0, wave: "" }, { id: "b", v: 4, long: 0, wave: "" }] });
  assert.equal(tidyTune(null).title, "New beat");
});

test("a beat with many versions still fits the text that comes with the list", () => {
  const many = beat({ takes: Array.from({ length: 70 }, (_, i) => take(`${"x".repeat(30)}${i}`, i + 1)) });
  const text = tuneText(many);
  assert.ok(text.length <= 6000, text.length);
  const { takes } = readTune(text);
  assert.equal(takes.length, 70);
  assert.ok(!takes[0].wave && takes.at(-1).wave === wave); // the newest keep their sound wave
});

test("the folder's beats, newest first, and their files show nowhere else", () => {
  const list = [
    file("s3", "c.wav", { createdTime: "2026-12-25T10:00:00Z" }),
    file("c2", "s1.cover.jpg", { mimeType: "image/jpeg", createdTime: "2026-12-24T11:00:00Z" }),
    file("c1", "s1.cover.jpg", { mimeType: "image/jpeg", createdTime: "2026-12-24T10:00:00Z" }),
    tune("t1", "s1", beat({ takes: [take("s1", 1), take("s2", 2), take("gone", 3)], flp: "p1" })),
    tune("t2", "s3", beat({ title: "New" })),
    tune("t3", "s3", beat({ title: "New", takes: [take("s3", 1)] }), { createdTime: "2026-12-26T10:00:00Z" }),
    tune("t4", "s9", "not json"),
    tune("t5", "s8", beat({ takes: [take("s8", 1)] })), // its sound is gone
    file("s1", "a.wav"), file("s2", "b.wav", { createdTime: "2026-12-21T10:00:00Z" }), file("p1", "a.flp"), file("x", "other.wav"),
  ];
  const beats = tunesOf(list);
  assert.deepEqual(beats.map(({ id, title, takes, files }) => [id, title, takes.map((one) => one.id), files]), [["s3", "New", ["s1", "s3"], ["t2", "t3"]], ["s1", "Lamp", ["s1", "s2"], ["t1"]]]);
  assert.equal(beats[1].cover.id, "c2");
  assert.equal(beats[1].project.id, "p1");
  assert.ok(!heldBy(beats).has("x") && ["s1", "s2", "s3", "p1"].every((id) => heldBy(beats).has(id)));
  assert.equal(tunesOf(list, (id) => id === "t5").length, 3); // written a moment ago: its sound is there, the list is behind
  assert.ok(isTune({ name: "a-_1.tune.json" }) && !isTune({ name: "a b.tune.json" }));
});

test("a list that only has new links to the same covers is the same list", () => {
  const list = (link, more) => tunesOf([file("c1", "s1.cover.jpg", { mimeType: "image/jpeg", thumbnailLink: link }), tune("t1", "s1", beat(more)), file("s1", "a.wav")]);
  assert.ok(sameTunes(list("https://lh3.googleusercontent.com/a=s220"), list("https://lh3.googleusercontent.com/b=s220")));
  assert.ok(!sameTunes(list("https://lh3.googleusercontent.com/a=s220"), list(undefined))); // Google has the picture ready by now
  assert.ok(!sameTunes(list("x"), list("x", { title: "Other" })));
  assert.ok(sameTunes([], []));
});

test("no version is lost when two devices made one", () => {
  const both = joinTunes([beat({ takes: [take("a", 1), take("b", 2)] }), beat({ title: "Later", takes: [take("a", 1), take("c", 2)] })]);
  assert.equal(both.title, "Later");
  assert.deepEqual(both.takes.map(({ id, v }) => `${id}${v}`), ["a1", "b2", "c3"]);
  assert.equal(joinTunes([]), null);
});

test("nothing is said about a tempo or key that nobody gave", () => {
  assert.equal(factsOf(beat()), "142 BPM, F minor");
  assert.equal(factsOf(beat({ bpm: 0 })), "F minor");
  assert.equal(factsOf(beat({ bpm: 0, key: -1 })), "");
  assert.equal(keyName(6), "F♯ major");
  assert.equal(inkOfKey(-1, "Sock"), inkOfKey(-1, "sock")); // the title gives the plain cover its colour then
  assert.deepEqual(readName("Sock.mp3"), { title: "Sock", bpm: 0, key: -1, v: 0 });
  assert.deepEqual(readName("moth lamp v4 142bpm Fmin.wav"), { title: "moth lamp", bpm: 142, key: 17, v: 4 });
  assert.deepEqual(readName("Night C#m v2.flac"), { title: "Night", bpm: 0, key: 13, v: 2 });
});

test("beats are found by title, tempo and key, and have an address of their own", () => {
  const some = [beat(), beat({ title: "Sock", bpm: 0, key: 6 })];
  const found = (words) => findTunes(some, words).map((one) => one.title).join();
  assert.equal(found("142"), "Lamp");
  assert.equal(found("f# major"), "Sock");
  assert.equal(found("lam"), "Lamp");
  assert.deepEqual(tuneAsked("?tune=a_-1&take=2&t=5"), { id: "a_-1", take: 2 });
  for (const search of ["", "?tune=", "?tune=a.b", "?tune=%22x"]) assert.equal(tuneAsked(search), null, search);
  assert.equal(tuneUrl({ siteUrl: "https://me.github.io/clip-drop" }, "s1", 2, 7.9), "https://me.github.io/clip-drop/?tune=s1&take=2&t=7");
  assert.ok(isSound({ name: "a.FLAC", type: "" }) && isSound({ name: "a", mimeType: "audio/wav" }) && !isSound({ name: "a.flp", type: "" }));
});

test("the sound wave follows the sound, and the loudness is right", async () => {
  const rate = 48000;
  const sound = Float32Array.from({ length: rate * 8 }, (_, i) => (i < rate * 4 ? 0.1 : 1) * Math.sin((2 * Math.PI * 997 * i) / rate));
  const { long, wave: signs } = await measure(sound, sound, rate);
  assert.equal(long, 8);
  assert.match(signs, /^[0-9a-z]{110}$/);
  assert.ok(signs.at(-1) === "z" && parseInt(signs[5], 36) < 5);
  // ITU-R BS.1770: a full 997 Hz tone on one side only reads -3.01.
  const one = await study(sound.subarray(rate * 4), new Float32Array(rate * 4));
  assert.ok(Math.abs(one.whole + 3.01) < 0.05, one.whole);
  assert.ok(Math.abs(loudAt(one, 3.5) + 3.01) < 0.05);
  // The sound is kept in half the room, and says the same.
  assert.ok(one.left instanceof Int16Array && one.left.length === rate * 4);
  for (let i = 100; i < 200; i++) assert.ok(Math.abs(one.left[i] * one.unit - sound[rate * 4 + i]) < 1e-4);
  assert.ok(Math.abs(Math.max(...spectrumAt(one, 2)) + 6) < 1.5, "a tone on one side only, in the middle of both");
  const silent = await study(new Float32Array(rate), new Float32Array(rate));
  assert.ok(silent.left.every((some) => some === 0) && Number.isFinite(silent.unit));
});

test("from one beat to the next: no gap on a computer, one element on an iPhone or with the screen locked", async (t) => {
  const made = [];
  const world = { lets: true, hidden: false };
  class Sound extends EventTarget {
    constructor() { super(); this.paused = true; this.loud = 1; this.src = ""; made.push(this); }
    get volume() { return this.loud; }
    set volume(to) { if (world.lets) this.loud = to; }
    play() { this.paused = false; }
    pause() { this.paused = true; }
    load() {}
    removeAttribute() { this.src = ""; }
  }
  const old = { Audio: globalThis.Audio, document: globalThis.document };
  Object.assign(globalThis, { Audio: Sound, document: { get hidden() { return world.hidden; } } });
  t.after(() => Object.assign(globalThis, old));
  const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));
  const { makeHands } = await import("../docs/hand.mjs");
  const hands = makeHands({});
  await wait(90);
  const first = hands.now;
  Object.assign(first, { src: "a" }).play();
  const second = hands.next(true, 0);
  assert.notEqual(second, first);
  Object.assign(second, { src: "b" }).play();
  assert.deepEqual([first.paused, first.volume, second.volume], [false, 1, 0]); // it plays on until the next one sounds
  second.dispatchEvent(new Event("playing"));
  await wait(400);
  assert.deepEqual([first.paused, first.src, second.volume, hands.now === second], [true, "", 1, true]);
  assert.equal(hands.next(false, 0), second); // it came to its end by itself
  world.hidden = true;
  assert.equal(hands.next(true, 0), second);
  world.hidden = false;
  world.lets = false;
  const phone = makeHands({});
  await wait(90);
  phone.now.play();
  assert.equal(phone.next(true, 0), phone.now);
});

test("every button of the beat's page and the small player has its icon", () => {
  const code = read("tunes.mjs");
  const glass = read("glass.mjs");
  const body = /const BODY = `([^]*?)`;\n/.exec(code)[1];
  const ids = [...body.matchAll(/\$\{round\("(\w+)"/g)].map((found) => found[1]);
  for (const [, tag, inside] of body.matchAll(/<(?:button|a)\b([^>]*)>([^<]*)/g)) if (/class="[^"]*\b(round|press)\b/.test(tag) && !inside.trim() && !tag.includes("${")) ids.push(/id="(\w+)"/.exec(tag)[1]);
  const given = Object.fromEntries([.../Object\.entries\(\{ (tback: [^}]*) \}\)\) put\(/.exec(code)[1].matchAll(/(\w+): "(\w+)"/g)].map(([, id, name]) => [id, name]));
  assert.ok(ids.length >= 16 && ids.includes("tprev") && ids.includes("mnext"), ids.join());
  for (const id of ids) if (id !== "mplay") { // which of its two it shows is set as soon as a beat plays
    assert.ok(given[id], `#${id} has no icon`);
    assert.ok(new RegExp(`^  ${given[id]}: '<`, "m").test(code) || new RegExp(`\\b${given[id]}: ['"\`]<`).test(glass), `there is no icon "${given[id]}"`);
  }
});
