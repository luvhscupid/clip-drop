// OBS cannot run here, so this only checks the script's text.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

test("the OBS script uploads each saved replay in a hidden window", () => {
  const lua = fs.readFileSync(new URL("../obs/clip-drop.lua", import.meta.url), "utf8").replace(/^\s*--.*$/gm, "");

  assert.match(lua, /event == obs\.OBS_FRONTEND_EVENT_REPLAY_BUFFER_SAVED/);
  assert.match(lua, /frontend\.obs_frontend_get_last_replay\(\)/);
  assert.match(lua, /libobs\.bfree\(pointer\)/);
  assert.match(lua, /uploader\/upload\.mjs/);
  assert.match(lua, /shell32\.ShellExecuteW\(.*, nil, 0\)/);
});
