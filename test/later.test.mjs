import assert from "node:assert/strict";
import test from "node:test";
import { nextTry } from "../docs/later.mjs";
import { makeOwner } from "../docs/owner.mjs";

const at = (text) => Date.parse(text);
const HOUR = 3600e3;

test("a channel that is full is asked again a few times a day, not more", () => {
  const now = at("2026-12-30T15:00:00Z");
  for (const tries of [0, 1, 20]) assert.equal(nextTry("uploadLimitExceeded", tries, now) - now, 4 * HOUR);
});

test("a day's allowance for the page comes back at midnight in California, winter and summer", () => {
  assert.equal(new Date(nextTry("quotaExceeded", 0, at("2026-12-30T15:00:00Z"))).toISOString(), "2026-12-31T08:05:00.000Z");
  assert.equal(new Date(nextTry("quotaExceeded", 3, at("2026-07-10T06:59:00Z"))).toISOString(), "2026-07-10T07:05:00.000Z");
});

test("too many requests at once wait minutes at first, then longer, four hours at most", () => {
  assert.deepEqual([0, 1, 2, 9].map((tries) => nextTry("rateLimitExceeded", tries, 0) / 60e3), [10, 20, 40, 240]);
});

/* ---- the owner's side ---- */
const door = { signedIn: () => true, canYouTube: () => true, signIn: async () => {}, pass: async () => "t", signOut() {} };
async function withNet({ fetch, put }, work) {
  const real = [globalThis.fetch, globalThis.XMLHttpRequest];
  globalThis.fetch = fetch;
  globalThis.XMLHttpRequest = class {
    upload = {};
    open(_, url) { this.url = url; }
    setRequestHeader(_, range) { this.range = range; }
    getResponseHeader() { return null; }
    send() {
      const { status, text = "" } = put(this.url, this.range);
      this.status = status;
      this.responseText = text;
      this.onload();
    }
  };
  try {
    return await work(makeOwner({ clientId: "c", folderId: "f", apiKey: "k" }, door));
  } finally {
    [globalThis.fetch, globalThis.XMLHttpRequest] = real;
  }
}
const no = (reason) => JSON.stringify({ error: { errors: [{ reason }] } });
const file = new Blob(["12345"]);
const about = () => ({ title: "a", privacy: "unlisted", kids: false });

test("a full YouTube is told apart from every other refusal, at the start and at the end of an upload", async () => {
  for (const reason of ["uploadLimitExceeded", "quotaExceeded", "rateLimitExceeded"]) {
    await withNet({ fetch: async () => new Response(no(reason), { status: 400 }) }, (owner) => assert.rejects(owner.post(file, about()), { full: reason, plain: true }));
    await withNet({ fetch: async () => new Response("{}", { headers: { Location: "https://up/1" } }), put: () => ({ status: 400, text: no(reason) }) }, (owner) => assert.rejects(owner.post(file, about()), { full: reason, plain: true }));
  }
  await withNet({ fetch: async () => new Response(no("invalidTitle"), { status: 400 }) }, (owner) => assert.rejects(owner.post(file, about()), (error) => error.plain && !error.full));
  await withNet({ fetch: async () => new Response("{}", { headers: { Location: "https://up/1" } }), put: () => ({ status: 400, text: "<html>" }) }, (owner) => assert.rejects(owner.post(file, about()), (error) => error.plain && !error.full));
});

test("a video that got there after all is found, and a line that is dead says nothing either way", async () => {
  const ask = (put) => withNet({ put }, (owner) => owner.arrived("https://up/1", 5));
  assert.deepEqual(await ask((url, range) => (assert.equal(range, "bytes */5"), { status: 200, text: '{"id":"v1"}' })), { id: "v1", channel: "" });
  assert.equal(await ask(() => ({ status: 308 })), null);
  assert.equal(await ask(() => ({ status: 404 })), null);
  await assert.rejects(ask(() => ({ status: 0 })), { plain: true });
  await assert.rejects(ask(() => ({ status: 503 })), { plain: true });
});

// One file in Drive that several devices look at.
const drive = (properties = {}) => {
  const it = { properties, wrote: 0 };
  it.fetch = async (url, { method = "GET", body } = {}) => {
    if (method === "PATCH") {
      it.wrote++;
      Object.assign(it.properties, JSON.parse(body).properties);
    }
    return Response.json({ id: "x", trashed: false, properties: { ...it.properties } });
  };
  return it;
};
const wait = async () => {};
test("one device at a time sends a clip to YouTube", async () => {
  const there = drive();
  await withNet(there, async (owner) => {
    await owner.claim("x", "pc", wait);
    await assert.rejects(owner.claim("x", "phone", wait), { taken: true });
    await owner.claim("x", "pc", wait); // its own doesn't stand in its way
  });
  there.properties.posting = `gone ${Date.now() - 3 * HOUR}`;
  await withNet(there, (owner) => owner.claim("x", "phone", wait)); // a device that never came back
  // Both saw a free clip: the one that wrote last has it.
  const both = drive();
  await withNet(both, (owner) => assert.rejects(owner.claim("x", "pc", async () => void (both.properties.posting = `phone ${Date.now()}`)), { taken: true }));
});
