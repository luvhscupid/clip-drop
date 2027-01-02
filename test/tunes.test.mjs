import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { build, markOf, tunes } from "../build.mjs";
import { besideIn, factsOf, findTunes, groupsFor, heldBy, inGroup, isLossless, isSound, isTune, joinTunes, keyName, leadOf, moveIn, orderText, readName, readOrder, readTune, sameTunes, soundType, tidyTune, tuneAsked, tuneName, tuneText, tuneUrl, tunesOf, wordOf } from "../docs/beats.mjs";
import { measure } from "../docs/hear.mjs";
import { POINTS, RATE, loudAt, pitchOf, spectrumAt, study } from "../docs/meters.mjs";
import { inkOfKey, movesAs } from "../docs/sleeve.mjs";

const read = (name) => fs.readFileSync(new URL(`../docs/${name}`, import.meta.url), "utf8");
const wave = "a".repeat(110);
const take = (id, v) => ({ id, v, long: 60, wave });
const beat = (more) => ({ title: "Lamp", bpm: 142, key: 17, ink: -1, plain: false, takes: [take("s1", 1)], ...more });
const file = (id, name, more) => ({ id, name, mimeType: "audio/wav", size: "10", createdTime: "2026-12-20T10:00:00Z", ...more });
const tune = (id, of, about, more) => file(id, tuneName(of), { mimeType: "application/json", description: typeof about === "string" ? about : JSON.stringify(about), ...more });

test("tunes.js is made from the files as they are now, and index.html asks for that one, only when it's wanted", async () => {
  const built = read("tunes.js");
  assert.ok(built.includes(`from ${markOf(tunes())}.`), "run `node build.mjs` and commit docs/tunes.js");
  assert.equal(typeof (await import("../docs/tunes.js")).default, "function"); // it is a script that browsers can read
  const page = build();
  const hash = createHash("sha256").update(tunes()).digest("hex").slice(0, 8);
  assert.ok(page.includes(`import(new URL("./tunes.js?${hash}", import.meta.url))`));
  // Beside that it is only fetched ahead: by a link to a beat, and once the page has come to rest. Always the same file.
  // The press may break a long line within a name, as \ and a new line, which a browser reads as nothing.
  for (const one of [page, read("index.html").replace(/\\\n/g, "")]) assert.deepEqual(one.match(/tunes\.js\?\w+/g), Array(3).fill(`tunes.js?${hash}`));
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

test("a beat's group is one of four, and a file from before it had one stays as it is", () => {
  const old = JSON.stringify(beat());
  assert.equal(tuneText(JSON.parse(old)), old);
  assert.equal(readTune(tuneText(beat({ group: "scrapped" }))).group, "scrapped");
  for (const group of ["Finished", "toString", "", null, 3, ["snippet", "x"], {}]) assert.ok(!("group" in tidyTune(beat({ group }))), JSON.stringify(group));
  // Two devices: the newer file says it, also that there is none any more.
  assert.equal(joinTunes([beat({ group: "snippet" }), beat({ group: "finished" })]).group, "finished");
  assert.equal(joinTunes([beat({ group: "snippet" }), beat()]).group, undefined);
  const list = (group) => tunesOf([tune("t1", "s1", beat({ group })), file("s1", "a.wav")]);
  assert.equal(list("incomplete")[0].group, "incomplete");
  assert.ok(!sameTunes(list("incomplete"), list("finished")) && !sameTunes(list("incomplete"), list())); // so the page draws it anew
  assert.deepEqual(findTunes(list("incomplete"), "incompl").length, 1);
});

test("the owner chooses from every group, a visitor from those that change the list", () => {
  const some = (...groups) => groups.map((group, i) => ({ id: `b${i}`, group }));
  const every = ["finished", "snippet", "incomplete", "scrapped"];
  assert.deepEqual(groupsFor(some(undefined, undefined), true), every);
  assert.deepEqual(groupsFor([], true), []);
  assert.deepEqual(groupsFor(some(undefined, undefined), false), []);
  assert.deepEqual(groupsFor(some("scrapped", undefined, "finished"), false), ["finished", "scrapped"]);
  assert.deepEqual(groupsFor(some("snippet", undefined), false), ["snippet"]);
  assert.deepEqual(groupsFor(some("snippet", "snippet"), false), []); // it would be the same list
  assert.equal(inGroup(some("snippet", undefined), "").length, 2);
});

test("next and previous stay in the group the beat was started from", () => {
  const some = ["finished", "snippet", "finished", undefined, "finished"].map((group, i) => ({ id: `b${i}`, group }));
  const walk = (id, by, group) => besideIn(some, id, by, group)?.id;
  assert.deepEqual([walk("b0", 1), walk("b4", 1), walk("b0", -1)], ["b1", "b0", "b4"]);
  assert.deepEqual([walk("b0", 1, "finished"), walk("b4", 1, "finished"), walk("b0", -1, "finished")], ["b2", "b0", "b4"]);
  assert.equal(walk("b1", 1, "snippet"), "b1"); // the only one
  assert.deepEqual([walk("b3", 1, "finished"), walk("b3", -1, "finished")], ["b4", "b2"]); // put into another one while it played
  assert.equal(walk("b2", 1, "scrapped"), "b2"); // nothing left in there
  assert.deepEqual([walk("gone", 1), walk("gone", -1), besideIn([], "x", 1)], ["b0", "b4", undefined]);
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
  assert.deepEqual(readName("Fm 90 bpm dream.wav"), { title: "dream", bpm: 90, key: 17, v: 0 });
  assert.equal(readName("Cmin 140.wav").key, 12);
  assert.deepEqual(readName("I Am fire Gm.wav"), { title: "I Am fire", bpm: 0, key: 19, v: 0 });
  for (const name of ["I Am Legend", "who am i", "get em", "A Major Problem", "call me a major", "Here I Am", "3 AM", "Late Night FM", "wait a min"]) assert.deepEqual(readName(`${name}.wav`), { title: name, bpm: 0, key: -1, v: 0 }); // words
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
  const cards = { siteUrl: "https://me.github.io/clip-drop", cards: "https://cards.example" }; // where chat apps find a title and a picture
  assert.equal(tuneUrl(cards, "s1"), "https://cards.example/tune/s1");
  assert.equal(tuneUrl(cards, "s1", 2), "https://cards.example/tune/s1?take=2");
  assert.equal(tuneUrl(cards, "s1", 0, 7.9), "https://cards.example/tune/s1?t=7");
  assert.equal(tuneUrl(cards, "s1", 2, 7.9), "https://cards.example/tune/s1?take=2&t=7");
  assert.equal(tuneUrl({ siteUrl: "https://me.github.io/clip-drop" }, "s1"), "https://me.github.io/clip-drop/?tune=s1");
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

test("a sound that took another's place keeps its day, and the old one shows nowhere", () => {
  const made = "2026-12-20T10:00:00.000Z";
  // The beat's first file can't be changed here, so a newer one beside it has the last word.
  const list = [
    file("s2", "new.flac", { mimeType: "audio/flac", createdTime: "2026-12-29T10:00:00Z" }), file("s1", "old.mp3"),
    tune("t1", "s1", beat()), tune("t2", "s1", beat({ title: "Now", takes: [{ ...take("s2", 1), made }], gone: ["s1", "../x"] }), { createdTime: "2026-12-29T10:00:01Z" }),
  ];
  const [one, ...more] = tunesOf(list);
  assert.equal(more.length, 0);
  assert.deepEqual([one.id, one.title, one.made, one.takes.map(({ id }) => id), one.gone], ["s1", "Now", made, ["s2"], ["s1"]]);
  assert.ok(heldBy([one]).has("s1"), "it isn't a loose file");
  assert.equal(tunesOf([list[1], list[2], tune("t2", "s1", beat({ takes: [], gone: ["s1"] }), { createdTime: "2026-12-29T10:00:01Z" })]).length, 0); // taken out for good
  assert.ok(isLossless(one.takes[0]) && isLossless({ name: "a.WAV", type: "" }) && isLossless({ name: "a", mimeType: "audio/x-wav" }) && !isLossless({ name: "a.mp3", mimeType: "audio/mpeg" }));
});

// style.css has names for the clips that lift a thing out of its place. One of them once laid the cover's options over the
// whole sheet of a beat, so that Save couldn't be pressed.
test("nothing in a beat's sheets takes a clip's rule that lifts it out of its place", () => {
  const css = read("style.css").replace(/\/\*[^]*?\*\//g, "");
  const lifts = new Set();
  for (const [, names, rules] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/position:(absolute|fixed)/.test(rules)) for (const one of names.split(",")) {
    const alone = /^\s*\.([\w-]+)$/.exec(one);
    if (alone) lifts.add(alone[1]);
  }
  assert.ok(lifts.has("cover"));
  const code = read("tunes.mjs").replace(/const BODY = `[^]*?`;\n/, ""); // the player itself uses some of them on purpose
  const used = [...code.matchAll(/class="([^"]*)"/g)].flatMap(([, names]) => names.split(/[\s${}?:]+/));
  assert.deepEqual([...new Set(used)].filter((name) => lifts.has(name) && name !== "ghost" && name !== "unseen"), []); // those are the mark on the wave, and words for a screen reader
});

test("a file is asked for with an input that stands in the page", () => {
  for (const name of fs.readdirSync(new URL("../docs/", import.meta.url)).filter((one) => one.endsWith(".mjs") && one !== "glass.mjs")) assert.ok(!/createElement\("input"\)/.test(read(name)), name);
  const ask = /export function askFiles[^]*?\n}\n/.exec(read("glass.mjs"))[0];
  assert.ok(ask.indexOf("document.body.append(input)") > 0 && ask.indexOf("document.body.append(input)") < ask.indexOf("input.click()"));
});

test("how loud a beat is goes for both sounds while they fade", async (t) => {
  const were = [globalThis.Audio, globalThis.document];
  t.after(() => ([globalThis.Audio, globalThis.document] = were));
  globalThis.document = { hidden: false };
  globalThis.Audio = class extends EventTarget { volume = 1; paused = true; src = ""; play() { this.paused = false; } pause() { this.paused = true; } load() {} removeAttribute() { this.src = ""; } };
  const { makeHands } = await import("../docs/hand.mjs");
  const hands = makeHands({});
  assert.equal(await hands.settled, true);
  hands.volume(0.5);
  assert.equal(hands.now.volume, 0.25);
  hands.now.play();
  const old = hands.now;
  const next = hands.next(true, 0);
  assert.equal(next.volume, 0);
  next.play();
  next.dispatchEvent(new Event("playing"));
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.ok(old.paused && Math.abs(next.volume - 0.25) < 1e-9, next.volume);
  hands.volume(0);
  assert.equal(next.volume, 0);
});

test("a cover that moves is told from what is in the file, and goes with its own still picture", async () => {
  const frame = [0x21, 0xf9, 4, 0, 5, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
  const gif = (many) => new Blob([new TextEncoder().encode("GIF89a"), new Uint8Array([1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255]), ...Array(many).fill(new Uint8Array(frame)), new Uint8Array([0x3b])]);
  assert.equal(await movesAs(gif(3)), "gif");
  assert.equal(await movesAs(gif(1)), ""); // one picture is a picture
  const webp = (flags) => new Blob(["RIFF", new Uint8Array(4), "WEBPVP8X", new Uint8Array(4), new Uint8Array([flags, 0, 0, 0])]);
  assert.equal(await movesAs(webp(2)), "webp");
  assert.equal(await movesAs(webp(16)), "");
  assert.equal(await movesAs(new Blob(["GIF as a name only"])), "");
  const on = (day) => ({ createdTime: `2026-12-${day}T10:00:00Z` });
  const list = (still, moving) => tunesOf([file("m", "s1.cover.gif", { mimeType: "image/gif", ...on(moving) }), file("c", "s1.cover.jpg", { mimeType: "image/jpeg", ...on(still) }), tune("t", "s1", beat()), file("s1", "a.wav")])[0];
  assert.equal(list(24, 24).moves.id, "m");
  assert.equal(list(25, 24).moves, undefined); // a newer still picture took its place
});

test("the quick way to the spectrum gives what the plain formula gives", () => {
  const size = 4096;
  const left = Float32Array.from({ length: size }, (_, i) => 0.4 * Math.sin(i * 0.031) + 0.2 * Math.sin(i * 0.9) + 0.05 * Math.sin(i * i * 0.0003));
  const right = left.map((one, i) => one * 0.5 + 0.1 * Math.sin(i * 0.2));
  const seen = spectrumAt({ left, right, unit: 1, long: size }, size / RATE);
  const strength = (k) => {
    let [x, y] = [0, 0];
    for (let i = 0; i < size; i++) {
      const one = ((left[i] + right[i]) / 2) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
      x += one * Math.cos((2 * Math.PI * k * i) / size);
      y -= one * Math.sin((2 * Math.PI * k * i) / size);
    }
    return 20 * Math.log10(Math.max((Math.hypot(x, y) * 4) / size, 1e-6));
  };
  for (const i of [0, 7, 40, 77, 101, POINTS - 1]) {
    const bin = (step) => (pitchOf(i + step) * size) / RATE;
    const [under, part] = [Math.floor(bin(0)), bin(0) % 1];
    const soft = part * part * (3 - 2 * part);
    let top = strength(under) * (1 - soft) + strength(under + 1) * soft;
    for (let k = Math.ceil(bin(-0.5)); k <= bin(0.5); k++) top = Math.max(top, strength(k));
    assert.ok(Math.abs(top - seen[i]) < 0.01, `${i}: ${top} and ${seen[i]}`);
  }
});

test("a sound has the name that every browser knows, whatever Drive calls it", () => {
  assert.equal(soundType({ name: "stars.flac", mimeType: "audio/x-flac" }), "audio/flac");
  assert.equal(soundType({ name: "stars", mimeType: "audio/x-flac" }), "audio/flac");
  assert.equal(soundType({ name: "a.b.WAV", mimeType: "audio/x-wav" }), "audio/wav");
  assert.equal(soundType({ name: "beat.mp3", type: "" }), "audio/mpeg");
  assert.equal(soundType({ name: "odd", mimeType: "" }), "");
});

test("a short beat doesn't bring the next one before its middle, however large that is", () => {
  const [small, large] = [7e6, 33e6];
  assert.deepEqual([leadOf(28, large), leadOf(28, small), leadOf(13, small)], [14, 14, 6.5]);
  assert.deepEqual([leadOf(135, large), leadOf(135, small)], [60, 20]); // a long one as before
  const code = fs.readFileSync(new URL("../docs/tunes.mjs", import.meta.url), "utf8");
  assert.match(code, /long\(\) - nowAt\(\) > leadOf\(long\(\), take\.size\)/); // and the page goes by it
});

test("the owner's order: new beats first, unknown ones stay, and it fits the text that comes with the list", () => {
  const id = (name) => name.padEnd(33, "x");
  const list = (order, ...names) => [...names.map((name, i) => tune(`t${name}`, id(name), beat({ title: name, takes: [take(id(name), 1)] }), { createdTime: `2026-12-2${9 - i}T10:00:00Z` })), ...names.map((name, i) => file(id(name), `${name}.wav`, { createdTime: `2026-12-2${9 - i}T10:00:00Z` })), ...(order === undefined ? [] : [file("o", "order.tune.json", { mimeType: "application/json", description: order })])];
  const titles = (...all) => tunesOf(list(...all)).map(({ title }) => title).join("");
  const words = (names) => JSON.stringify({ order: [...names].map((name) => name.padEnd(10, "x")).join(" ") });
  assert.equal(titles(undefined, "A", "B", "C"), "ABC"); // nobody has moved anything
  assert.equal(titles(words("CAB"), "A", "B", "C"), "CAB");
  assert.equal(titles(words("CB"), "N", "A", "B", "C"), "NACB");
  assert.equal(titles(words("CZAB"), "A", "B", "C"), "CAB");
  for (const broken of ["", "no", "[]", "null", '{"order":7}', '{"order":["A"]}', '{"order":"<b> ../x"}']) assert.equal(titles(broken, "A", "B", "C"), "ABC", broken);
  assert.ok(!sameTunes(tunesOf(list(words("AB"), "A", "B")), tunesOf(list(words("BA"), "A", "B"))));

  const [a, b, c, z] = ["a", "b", "c", "z"];
  assert.deepEqual(moveIn([a, b, c], { word: a, after: b }), [b, a, c]);
  assert.deepEqual(moveIn([a, b, c], { word: c, before: a }), [c, a, b]);
  assert.deepEqual(moveIn([a, b, c], { word: a, after: z }), [a, b, c]); // the neighbour is gone

  // As many beats as a folder's list can hold, and beats of long ago that nobody knows any more.
  const many = Array.from({ length: 500 }, (_, i) => ({ id: `1${String(i).padStart(9, "k")}${"y".repeat(23)}` }));
  const all = many.map(wordOf);
  assert.equal(new Set(all).size, 500);
  assert.ok(orderText(all, many).length <= 6000);
  assert.deepEqual(readOrder(orderText(["zzz", ...Array.from({ length: 90 }, (_, i) => `old${i}`.padEnd(10, "x")), ...all], many)), all);
});
