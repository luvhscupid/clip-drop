// The sign-in on the page's side, against a server that is made up here. The real server has its own tests.
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeDoor } from "../docs/passkey.mjs";

// answers: what the server says to each kind of question, in turn. An Error is a line that broke.
function world(answers, more = {}) {
  let held;
  const asked = [];
  const kept = { get: async () => held, set: async (value) => void (held = value) };
  const fetch = async (address, { body }) => {
    const { do: what, ...rest } = JSON.parse(body);
    asked.push([what, rest]);
    const all = answers[what];
    const said = Array.isArray(all) && all.length > 1 ? all.shift() : [all].flat()[0];
    if (said instanceof Error) throw said;
    return { ok: !said.error, json: async () => said };
  };
  const door = makeDoor({ server: "https://server.example", clientId: "c", phone: false, kept, name: "Firefox", origin: "https://page.example", fetch, askGoogle: async () => "code", ...more });
  return { door, asked, key: () => held?.publicKey, count: (what) => asked.filter(([one]) => one === what).length };
}
const IN = { "pc-challenge": { challenge: "c" }, "pc-sign-in": { session: "s", sessionFor: 3600, step: "1", device: "pc", google: { token: "t", expiresIn: 3600 } } };
const LINK = { ticket: "t", link: "https://page.example/#pair=t" };

test("closing Google's window leaves this PC the key it is let in with", async () => {
  let closed = false;
  const { door, key, count } = world({ ...IN, google: LINK }, { askGoogle: async () => {
    if (closed) throw Object.assign(new Error("closed"), { code: "google_closed" });
    return "code";
  } });
  await door.connectGoogle();
  const mine = key();
  await door.signIn();
  closed = true;
  await assert.rejects(door.connectGoogle({ startOver: true }), { code: "google_closed" });
  assert.equal(key(), mine);
  assert.equal(count("google"), 1);
});

test("a new key that the server doesn't take gives its place back, and one that it may have taken stays", async () => {
  const { door, key } = world({ google: [LINK, { error: "not_owner" }, new Error("line")], "pc-ask": { error: "slow_down" } });
  await door.connectGoogle();
  const mine = key();
  await assert.rejects(door.connectGoogle({ startOver: true }), { code: "not_owner" });
  assert.equal(key(), mine);
  await assert.rejects(door.askPc(), { code: "slow_down" });
  assert.equal(key(), mine);
  await assert.rejects(door.connectGoogle({ startOver: true }), { code: "offline" });
  assert.notEqual(key(), mine);
});

test("Google not answering for a moment isn't called an access that has ended", async () => {
  const { door, count } = world({ ...IN, google: LINK, "pc-sign-in": { ...IN["pc-sign-in"], google: null }, token: [{ error: "google_down" }, { google: { token: "later", expiresIn: 3600 } }] });
  await door.connectGoogle();
  await door.signIn();
  assert.equal(door.needsGoogle(), false);
  await assert.rejects(door.pass(), { code: "google_down" });
  assert.equal(await door.pass(), "later");
  assert.equal(await door.pass(), "later");
  assert.equal(count("token"), 2);
});

test("an access that Google did end is still called that", async () => {
  const { door, count } = world({ ...IN, google: LINK, "pc-sign-in": { ...IN["pc-sign-in"], google: null, googleGone: true } });
  await door.connectGoogle();
  await door.signIn();
  assert.equal(door.needsGoogle(), true);
  await assert.rejects(door.pass(), { code: "google_gone" });
  assert.equal(count("token"), 0);
});

test("inside another site's page nothing is asked of the server, so no tap there can let anybody in", async () => {
  const { door, asked } = world({ ...IN, google: LINK, "pc-look": { code: "1" } }, { phone: true });
  Object.assign(globalThis, { self: globalThis, top: {} });
  try {
    for (const act of [() => door.signIn(), () => door.lookPc("#approve=r"), () => door.connectGoogle()]) await assert.rejects(act(), { code: "wrong_site" });
  } finally {
    delete globalThis.self;
    delete globalThis.top;
  }
  assert.deepEqual(asked, []);
});

test("with YouTube's box left empty the door says so, and asks for a new pass only when YouTube is wanted", async () => {
  const pass = (token, youtube) => ({ google: { token, expiresIn: 3600, youtube } });
  const { door, count } = world({ ...IN, google: [LINK, pass("both", true)], "pc-sign-in": { ...IN["pc-sign-in"], ...pass("drive", false) }, token: [pass("still", false), pass("other tab", true)] });
  await door.connectGoogle();
  assert.equal(door.needsYouTube(), false, "nobody is in yet");
  await door.signIn();
  assert.deepEqual([door.needsYouTube(), door.needsGoogle(), door.canYouTube()], [true, false, false]);
  assert.equal(await door.pass(), "drive");
  assert.equal(count("token"), 0);
  assert.equal(await door.pass(true), "still");
  assert.equal(door.needsYouTube(), true);
  assert.equal(await door.pass(true), "other tab"); // connected again on the devices page meanwhile
  assert.equal(door.needsYouTube(), false);
  assert.equal(await door.pass(true), "other tab");
  assert.equal(count("token"), 2);
  await door.reconnectGoogle();
  assert.deepEqual([await door.pass(true), door.needsYouTube()], ["both", false]);
});
