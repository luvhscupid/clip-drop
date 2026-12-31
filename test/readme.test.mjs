import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("README names every command, file and value the setup needs", () => {
  const readme = read("README.md");
  // Read from the code, so the README cannot drift from it.
  const placeholders = read("docs/config.js").match(/YOUR_[A-Z0-9_]+/g) ?? ["`apiKey`", "`folderId`", "`siteUrl`"]; // filled in here
  const logText = read("uploader/google.mjs").match(/\(invalid_grant\): ([^"]+)"/)?.[1];
  assert.ok(placeholders, "no YOUR_ placeholders in docs/config.js");
  assert.ok(logText, "no invalid_grant log text in uploader/google.mjs");

  const wanted = [
    "node uploader/upload.mjs login",
    'node uploader/upload.mjs "',
    "APPDATA\\clip-drop\\client.json",
    "APPDATA\\clip-drop\\config.json",
    '"siteUrl"',
    "obs\\clip-drop.lua",
    "In production",
    ...placeholders,
    logText,
  ];
  assert.deepEqual(wanted.filter((text) => !readme.includes(text)), []);
});

test("the privacy page tells of every server that somebody's request can reach", async () => {
  const { default: cfg } = await import("../docs/config.js");
  const page = read("docs/privacy.html").replace(/<[^>]*>/g, "");
  const ours = [cfg.server, cfg.comments, cfg.cards].filter(Boolean);
  assert.equal(page.match(/small server on Vercel/g).length, ours.length, ours.join(", "));
  assert.equal(/Share button/.test(page), Boolean(cfg.cards));
});

test("the set-up names every server of this page's owner that somebody else has to take out", async () => {
  const { default: cfg } = await import("../docs/config.js");
  const step = /^5\. Take .*$/m.exec(read("README.md"))[0];
  const servers = Object.keys(cfg).filter((name) => name !== "siteUrl" && /^https?:/.test(cfg[name]));
  assert.deepEqual(servers.filter((name) => !step.includes(`\`${name}\``)), []);
});
