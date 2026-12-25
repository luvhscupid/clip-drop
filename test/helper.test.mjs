import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { zip } from "../build.mjs";

const read = (name, how) => fs.readFileSync(new URL(`../docs/helper/${name}`, import.meta.url), how);

test("the helper to download is made from the files as they are now", () => {
  assert.ok(read("clip-drop-tiktok.zip").equals(zip()), "run `node build.mjs` and commit docs/helper/clip-drop-tiktok.zip");
});

test("the helper may only touch clip-drop and TikTok's upload page, and presses nothing", () => {
  const manifest = JSON.parse(read("manifest.json", "utf8"));
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.deepEqual(manifest.content_scripts.flatMap((one) => one.matches), ["https://luvhscupid.github.io/clip-drop/*", "https://www.tiktok.com/tiktokstudio/upload*"]);
  for (const name of ["background.js", "clip.js", "studio.js"]) assert.ok(!/cookie|localStorage|\.click\(|submit|fetch\(|XMLHttpRequest/.test(read(name, "utf8")), name);
});

test("only a TikTok tab that clip-drop opened gets something", async () => {
  const store = {};
  const sent = [];
  let listen;
  const chrome = {
    tabs: { create: async () => ({ id: 7 }), sendMessage: async (tab, message) => (sent.push([tab, message.to, message.studio]), { size: 5 }) },
    storage: { session: { get: async (name) => ({ [name]: store[name] }), set: async (all) => Object.assign(store, all), remove: async (name) => delete store[name] } },
    runtime: { onMessage: { addListener: (one) => (listen = one) } },
  };
  vm.runInNewContext(read("background.js", "utf8"), { chrome });
  const from = (tab, to) => new Promise((done) => listen({ to }, { tab: { id: tab } }, done));

  assert.equal((await from(3, "open")).studio, 7);
  assert.equal(JSON.stringify(await from(8, "what")), "{}");
  assert.deepEqual(sent, []);
  assert.equal((await from(7, "what")).size, 5);
  await from(7, "given");
  assert.equal(JSON.stringify(await from(7, "piece")), "{}"); // a reload of that tab gets nothing twice
  assert.deepEqual(sent, [[3, "what", 7], [3, "given", 7]]);
});
