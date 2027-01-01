import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { clipText, recordedAt } from "../docs/clips.mjs";
import { makeOwner, nameFor, sendAll } from "../docs/owner.mjs";
import { soundTrack } from "../docs/sound.mjs";
import { badRows, captions, fromDraft, fromVtt, isSubtitles, phrases, subtitlesName, subtitlesOf, tidy, toDraft, toVtt } from "../docs/subtitles.mjs";

const SIZE = 1000;
const file = { size: SIZE, slice: (from) => ({ from }) };
// answers: one function for each request, given (body, range)
const drive = (...answers) => {
  const asked = [];
  return { asked, wait: async () => {}, send: async (url, body, range, onSent) => (asked.push(range), answers.shift()(body, range, onSent)) };
};
const done = () => ({ status: 200, range: null, text: '{"id":"new"}' });

test("an upload that goes well is one request", async () => {
  const { asked, ...fake } = drive(done);
  assert.deepEqual(await sendAll("u", file, fake), { id: "new" });
  assert.deepEqual(asked, ["bytes 0-999/1000"]);
});

test("after a break the upload asks Drive what it has and goes on from there", async () => {
  const seen = [];
  const { asked, ...fake } = drive(
    (body, range, sent) => (sent(500), { status: 0 }),
    () => ({ status: 308, range: "bytes=0-399" }),
    (body, range, sent) => (sent(600), done()),
  );
  await sendAll("u", file, { ...fake, onProgress: (part) => seen.push(part) });
  assert.deepEqual(asked, ["bytes 0-999/1000", "bytes */1000", "bytes 400-999/1000"]);
  assert.deepEqual(seen, [0.5, 0.4, 1]);
});

test("a lost session gives null, a full Drive and a dead connection give a message to show", async () => {
  assert.equal(await sendAll("u", file, drive(() => ({ status: 404 }))), null);
  await assert.rejects(sendAll("u", file, drive(() => ({ status: 403 }))), { plain: true, message: /may be full/ });
  await assert.rejects(sendAll("u", file, { ...drive(...Array(20).fill(() => ({ status: 0 }))), tries: 3 }), { plain: true, message: /keeps breaking/ });
});

test("a cover goes up byte for byte, with its name, its place and its kind", async () => {
  const [old, sent] = [globalThis.fetch, []];
  globalThis.fetch = async (url, init = {}) => (sent.push([url, init]), Response.json({ id: "c1" }));
  try {
    const door = { signedIn: () => true, pass: async () => "t", signOut() {} };
    const bytes = Uint8Array.from({ length: 5000 }, (_, i) => (i * 37) % 256);
    assert.equal(await makeOwner({ folderId: "f", server: "s", apiKey: "k" }, door).picture("a.cover.jpg", new Blob([bytes], { type: "image/jpeg" })), "c1");
    const [url, { method, headers, body }] = sent[0];
    assert.ok(method === "POST" && url.includes("uploadType=multipart") && headers.Authorization === "Bearer t");
    const all = Buffer.from(await body.arrayBuffer());
    const edge = `--${headers["Content-Type"].split("boundary=")[1]}`;
    const [, facts, picture, end] = all.toString("latin1").split(edge);
    assert.deepEqual(JSON.parse(facts.split("\r\n\r\n")[1]), { name: "a.cover.jpg", parents: ["f"], mimeType: "image/jpeg" });
    const from = picture.indexOf("\r\n\r\n") + 4;
    assert.ok(Buffer.from(picture.slice(from, -2), "latin1").equals(Buffer.from(bytes)));
    assert.equal(end, "--");
  } finally {
    globalThis.fetch = old;
  }
});

test("a new title keeps the time OBS wrote and the ending", () => {
  const clip = { name: "Replay 2026-12-22 22-18-05.mp4", createdTime: "2026-12-23T00:00:00Z" };
  const renamed = { ...clip, name: nameFor(clip, "  Rooftop   run ") };
  assert.equal(renamed.name, "Rooftop run 2026-12-22 22-18-05.mp4");
  assert.equal(clipText(renamed).title, "Rooftop run");
  assert.deepEqual(recordedAt(renamed), recordedAt(clip));
  assert.equal(nameFor(renamed, ""), "Replay 2026-12-22 22-18-05.mp4");
  assert.equal(nameFor({ name: "IMG_1.MOV" }, "Beach"), "Beach.MOV");
});

test("subtitles survive being saved and read", () => {
  const lines = [{ from: 1.25, to: 3, text: "a <b> & c --> d" }, { from: 3661.5, to: 3662, text: "two\nrows" }];
  assert.deepEqual(fromVtt(toVtt(lines)), lines);
  assert.deepEqual(fromVtt("WEBVTT\r\n\r\n1\r\n00:01.000 --> 00:02.500 line:90%\r\n<i>hey</i>\r\n"), [{ from: 1, to: 2.5, text: "hey" }]);
  assert.deepEqual(fromVtt("not subtitles"), []);
});

test("subtitles belong to a clip by its id and don't show as a file", () => {
  const text = { id: "t1", name: subtitlesName("aZ_-9") };
  assert.ok(isSubtitles(text) && !isSubtitles({ name: "notes.vtt" }));
  assert.equal(subtitlesOf([{ name: "x" }, text], "aZ_-9"), text);
});

test("lines corrected by hand keep their times, and new ones get an end", () => {
  const before = [{ from: 3.2, to: 5, text: "behind you" }, { from: 8, to: 9, text: "nice" }];
  assert.equal(toDraft(before), "0:03.2 behind you\n0:08.0 nice");
  assert.equal(toDraft([{ from: 59.96, to: 61, text: "a" }]), "1:00.0 a");
  assert.deepEqual(fromDraft(toDraft(before), before), before);
  const after = fromDraft("0:08.0 nice shot\n0:03.2 behind you\n\n1:02 go", before);
  assert.deepEqual(after.map(({ from, text }) => [from, text]), [[3.2, "behind you"], [8, "nice shot"], [62, "go"]]);
  assert.ok(after.every(({ from, to }) => to > from));
  assert.deepEqual(badRows("0:01 ok\nno time\n0:02"), ["no time", "0:02"]);
});

test("what the speech model makes up in noise is left out, and long sentences are cut", () => {
  const long = "we have to go around the red building before they come back with the tank and the other squad";
  const lines = tidy([
    { from: 0, to: 2, text: " [Music]" }, { from: 2, to: 4, text: " Terima kasih telah menonton!" }, { from: 4, to: 5, text: " Go go go" },
    { from: 5, to: 6, text: " Go go go" }, { from: 6, to: 20, text: ` ${long}` }, { from: 40, to: 41, text: "late" },
  ], 30);
  assert.equal(lines[0].text, "Go go go");
  assert.equal(lines.slice(1).map((line) => line.text).join(" "), long);
  assert.ok(lines.every((line) => line.text.length <= 62 && line.to > line.from && line.to <= 30));
});

test("signs the model falls into when nothing is said are left out, and lines don't overlap", () => {
  const lines = tidy([{ from: 0, to: 1, text: " ʻɪʰɪʳɪʷɪʸʰ" }, { from: 1, to: 3.4, text: " What?" }, { from: 3, to: 4, text: " Yeah." }]);
  assert.deepEqual(lines, [{ from: 1, to: 3, text: "What?" }, { from: 3, to: 4, text: "Yeah." }]);
});

test("words become lines at pauses and at the ends of sentences", () => {
  const words = [[2, 2.4, " Behind"], [2.4, 2.8, " you."], [2.9, 3.2, " Now."], [6, 6.3, " Got"], [6.3, 6.6, " him"]].map(([from, to, text]) => ({ from, to, text }));
  assert.deepEqual(phrases(words).map(({ from, text }) => [from, text.trim()]), [[2, "Behind you. Now."], [6, "Got him"]]);
});

test("a clip without readable sound gives no sound track", () => {
  assert.equal(soundTrack(null), null);
  assert.equal(soundTrack({ at: 0, bytes: new Uint8Array(8) }), null);
});

test("the page holds no secret and asks for the narrow permissions only", () => {
  const read = (name) => fs.readFileSync(new URL(`../docs/${name}`, import.meta.url), "utf8");
  for (const name of ["config.js", "index.html", "passkey.mjs", "owner.mjs", "manage.mjs"]) assert.ok(!/client_secret|GOCSPX|refresh_token|ya29\./.test(read(name)), name);
  for (const name of ["owner.mjs", "passkey.mjs"]) assert.deepEqual(read(name).match(/googleapis\.com\/auth\/[\w.]+/g), ["googleapis.com/auth/drive.file", "googleapis.com/auth/youtube.upload"], name);
});

test("subtitles follow the page when it swaps to its second video element", () => {
  const element = () => {
    const track = new EventTarget();
    Object.assign(track, { cues: [], activeCues: [], addCue(cue) { this.cues.push(cue); }, removeCue(cue) { this.cues.splice(this.cues.indexOf(cue), 1); } });
    return Object.assign(new EventTarget(), { track, addTextTrack: () => track });
  };
  globalThis.document = { createElement: () => ({ textContent: "" }) };
  globalThis.VTTCue = class { constructor(from, to, text) { Object.assign(this, { from, to, text }); } };
  const [first, second] = [element(), element()];
  const host = { appendChild(node) { return (this.node = node); } };
  let shown = first;
  const lines = captions([first, second], () => shown, host);
  shown = second;
  lines.show(true);
  lines.set([{ from: 1, to: 2, text: "hello" }]);
  second.track.activeCues = second.track.cues;
  second.track.dispatchEvent(new Event("cuechange"));
  assert.equal(host.node.textContent, "hello");
  assert.equal(host.hidden, false);
  lines.show(false);
  assert.equal(host.hidden, true);
  delete globalThis.document;
  delete globalThis.VTTCue;
});

test("no on... handler can return false by accident, which would cancel the tap or the key", () => {
  for (const name of ["app", "manage", "owner", "glass"]) {
    const code = fs.readFileSync(new URL(`../docs/${name}.mjs`, import.meta.url), "utf8");
    assert.doesNotMatch(code, /\.on(click|key\w+|mousedown|touch\w+|submit) = (async )?(\([^)]*\)|\w+) => [^{\n]*(&&|===)/, name);
  }
});

test("the page asks the door for a token at each request, and a refused one gets a second try", async () => {
  const { makeOwner } = await import("../docs/owner.mjs");
  const real = globalThis.fetch;
  const used = [];
  let n = 0;
  let signIns = 0;
  const door = { phone: false, signedIn: () => true, canYouTube: () => false, signIn: async () => void signIns++, pass: async () => `t${++n}`, signOut() {}, prepare: async () => {} };
  globalThis.fetch = async (url, init) => {
    used.push(init.headers.Authorization);
    return used.length === 2 ? new Response("{}", { status: 401 }) : new Response(JSON.stringify({ files: [{ id: "a", capabilities: { canTrash: true } }] }));
  };
  try {
    const owner = makeOwner({ clientId: "c", server: "https://s", folderId: "f" }, door);
    assert.equal(owner.signedIn(), false);
    await Promise.all([owner.signIn(), owner.signIn()]);
    assert.equal(signIns, 1);
    assert.ok(owner.signedIn() && owner.can("a"));
    await owner.rename("a", "b");
    assert.deepEqual(used, ["Bearer t1", "Bearer t2", "Bearer t3"]);
    await assert.rejects(owner.signIn(true), (error) => owner.wantsKeys(error));
  } finally {
    globalThis.fetch = real;
  }
});

test("an upload to YouTube goes on once Google is connected again in another tab, without a reload", async () => {
  const { makeOwner } = await import("../docs/owner.mjs");
  const real = globalThis.fetch;
  let ticked = false;
  let youtube = false;
  const door = { phone: false, signedIn: () => true, canYouTube: () => youtube, signIn: async () => {}, signOut() {}, pass: async (wanted) => ((youtube = Boolean(wanted && ticked)), "t") };
  globalThis.fetch = async () => new Response('{"files":[]}');
  try {
    const owner = makeOwner({ clientId: "c", server: "https://s", folderId: "f" }, door);
    await assert.rejects(owner.signIn(true), { code: "no_youtube" });
    ticked = true;
    await owner.signIn(true);
  } finally {
    globalThis.fetch = real;
  }
});

test("a full Drive is called that, and not a file that was added by hand", async () => {
  const { makeOwner } = await import("../docs/owner.mjs");
  const owner = makeOwner({ clientId: "c", server: "https://s", folderId: "f", apiKey: "k" }, { signedIn: () => true, pass: async () => "t", signOut() {} });
  const real = globalThis.fetch;
  const says = async (status, reason) => {
    globalThis.fetch = async () => new Response(reason ? JSON.stringify({ error: { errors: [{ reason }] } }) : "no", { status });
    return owner.rename("a", "b").then(() => "", (error) => error.message);
  };
  try {
    assert.match(await says(403, "storageQuotaExceeded"), /Drive is full/);
    assert.match(await says(403, "userRateLimitExceeded"), /short break/);
    assert.match(await says(429, "rateLimitExceeded"), /short break/);
    assert.match(await says(403, "appNotAuthorizedToFile"), /by hand/);
    assert.match(await says(403), /by hand/);
    assert.match(await says(404), /by hand/);
    assert.match(await says(500), /answered 500/);
  } finally {
    globalThis.fetch = real;
  }
});

test("when the check after an upload fails, another try doesn't send the file again", async () => {
  const { makeOwner } = await import("../docs/owner.mjs");
  const owner = makeOwner({ clientId: "c", folderId: "f", apiKey: "k" }, { signedIn: () => true, pass: async () => "t", signOut() {} });
  const names = ["fetch", "XMLHttpRequest", "localStorage"];
  const was = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  const kept = new Map();
  const sent = [];
  let begun = 0;
  let down = true;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) } });
  Object.defineProperty(globalThis, "fetch", { configurable: true, writable: true, value: async (url) => {
    if (url.includes("uploadType=resumable")) return begun++, new Response("{}", { headers: { Location: "https://up/1" } });
    return down ? Promise.reject(new TypeError("Failed to fetch")) : new Response("{}");
  } });
  Object.defineProperty(globalThis, "XMLHttpRequest", { configurable: true, writable: true, value: class {
    upload = {};
    open() {}
    setRequestHeader(_, range) { sent.push(range); }
    getResponseHeader() { return null; }
    send() {
      Object.assign(this, { status: 200, responseText: '{"id":"v1"}' });
      this.onload();
    }
  } });
  try {
    const file = Object.assign(new Blob(["12345"]), { name: "a.mp4", lastModified: 1 });
    await assert.rejects(owner.upload(file, () => {}));
    down = false;
    assert.equal(await owner.upload(file, () => {}), "v1");
    assert.deepEqual([begun, sent], [1, ["bytes 0-4/5", "bytes */5"]]);
    assert.equal(kept.size, 0);
  } finally {
    names.forEach((name, i) => (was[i] ? Object.defineProperty(globalThis, name, was[i]) : delete globalThis[name]));
  }
});

test("a video whose answer was lost is asked for, not sent a second time", async () => {
  const { makeOwner } = await import("../docs/owner.mjs");
  const door = { signedIn: () => true, canYouTube: () => true, signIn: async () => {}, pass: async () => "t", signOut() {} };
  const owner = makeOwner({ clientId: "c", folderId: "f", apiKey: "k" }, door);
  const [fetchWas, requestWas] = [globalThis.fetch, globalThis.XMLHttpRequest];
  const asked = [];
  let begun = 0;
  globalThis.fetch = async () => (begun++, new Response("{}", { headers: { Location: "https://up/new" } }));
  globalThis.XMLHttpRequest = class {
    upload = {};
    open(_, url) { this.url = url; }
    setRequestHeader(_, range) { asked.push(`${this.url} ${range}`); }
    getResponseHeader() { return null; }
    send() {
      this.status = this.url === "https://up/gone" ? 404 : 200;
      this.responseText = '{"id":"v1"}';
      this.onload();
    }
  };
  try {
    const file = new Blob(["12345"]);
    assert.equal((await owner.post(file, { title: "a", privacy: "unlisted", kids: false, session: "https://up/old" })).id, "v1");
    assert.deepEqual([begun, asked], [0, ["https://up/old bytes */5"]]);
    const about = { title: "a", privacy: "unlisted", kids: false, session: "https://up/gone" };
    await owner.post(file, about);
    assert.equal(begun, 1, "a session that is gone: from the start");
    assert.equal(about.session, "https://up/new");
  } finally {
    [globalThis.fetch, globalThis.XMLHttpRequest] = [fetchWas, requestWas];
  }
});

// What this browser keeps, and a door that lets the owner in or says why not.
async function atTheDoor({ phone = false, says, had = {}, server = "https://s" }) {
  const kept = new Map(Object.entries(had));
  const real = [globalThis.fetch, globalThis.localStorage, console.error];
  globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  globalThis.fetch = async () => Response.json({ files: [] });
  console.error = () => {};
  const it = { kept, tries: 0, says };
  const door = {
    phone, signedIn: () => false, canYouTube: () => false, prepare: async () => {}, signOut() {},
    async signIn() {
      it.tries++;
      if (it.says) throw Object.assign(new Error(it.says), { code: it.says, plain: true });
    },
    pass: async () => "t",
  };
  it.owner = makeOwner({ clientId: "c", server, folderId: "f" }, door);
  it.over = () => ([globalThis.fetch, globalThis.localStorage, console.error] = real);
  return it;
}
const OLD = { "clip-drop owner": "1", "clip-drop owner was here": "1" }; // left by opening ?owner, signed in or not

test("the owner's buttons come with a sign-in that worked, and go with the sign-out", async () => {
  const it = await atTheDoor({ says: "cancelled" });
  try {
    await assert.rejects(it.owner.signIn());
    assert.deepEqual([it.owner.known(), it.kept.size], [false, 0]); // nothing is left behind
    it.says = "";
    await it.owner.signIn();
    assert.equal(it.owner.known(), true);
    it.owner.signOut();
    assert.deepEqual([it.owner.known(), it.kept.size], [false, 0]);
  } finally {
    it.over();
  }
});

test("an old mark, from opening ?owner alone, shows no button until the device has proved itself", async () => {
  const cases = [
    { name: "the owner's PC", known: true, tries: 1, left: ["clip-drop owner in"] },
    { name: "a browser without a key", says: "unknown_pc", known: false, tries: 1, left: [] },
    { name: "a PC that was taken out", says: "bad_pc", known: false, tries: 1, left: [] },
    { name: "no connection", says: "offline", known: false, tries: 2, left: Object.keys(OLD) }, // asked again the next time
    { name: "a phone: no Face ID out of nowhere", phone: true, known: false, tries: 0, left: [] },
    { name: "a visitor", had: {}, known: false, tries: 0, left: [] },
  ];
  for (const { name, known, tries, left, ...more } of cases) {
    const it = await atTheDoor({ had: OLD, ...more });
    try {
      assert.equal(it.owner.known(), false, name);
      const back = await it.owner.settle();
      await it.owner.settle();
      assert.deepEqual([back, it.owner.known(), [...it.kept.keys()], it.tries], [known, known, left, tries], name);
    } finally {
      it.over();
    }
  }
});

test("a device that was taken out loses the buttons at its next try, a cancelled Face ID doesn't cost them", async () => {
  for (const [phone, says, stays] of [[false, "unknown_pc", false], [false, "pc_moved_on", false], [true, "unknown_passkey", false], [true, "cancelled", true], [false, "offline", true], [false, "google_gone", true]]) {
    const it = await atTheDoor({ phone, says, had: { "clip-drop owner in": "1" } });
    try {
      await assert.rejects(it.owner.signIn());
      assert.equal(it.owner.known(), stays, says);
    } finally {
      it.over();
    }
  }
});

test("no button of the owner's goes by anything else than that", () => {
  const all = ["app", "tunes", "manage", "desk", "fitter"].map((name) => fs.readFileSync(new URL(`../docs/${name}.mjs`, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(all, /owner\.(before|expect)|clip-drop owner|Sign in to comment/);
  assert.match(fs.readFileSync(new URL("../docs/page.html", import.meta.url), "utf8"), /id="talk"[^>]* hidden/);
});

test("a small file that Google holds back is an error, not the words of its refusal", async () => {
  const old = globalThis.fetch;
  globalThis.fetch = async (url, { headers } = {}) => {
    const { pathname, search } = new URL(url);
    if (pathname.endsWith("/files")) return Response.json({ files: [] });
    if (/alt=media/.test(search)) return Response.json({ error: { errors: [{ reason: "downloadQuotaExceeded" }] } }, { status: 403 });
    return headers?.Authorization ? Response.json({}, { status: 404 }) : Response.json({ id: "t1", size: "90", createdTime: "2026-12-29T10:00:00Z" }); // only anyone, not this page, sees it
  };
  try {
    const door = { signedIn: () => true, pass: async () => "t", signOut() {} };
    await assert.rejects(makeOwner({ folderId: "f", server: "s", apiKey: "k" }, door).beside("a.tune.json", ["t1"]), { plain: true, message: /short break/ });
  } finally {
    globalThis.fetch = old;
  }
});
