// OBS cannot run here, so this only checks the script's text.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const lua = fs.readFileSync(new URL("../obs/clip-drop.lua", import.meta.url), "utf8").replace(/--.*$/gm, "");

test("the OBS script only saves: it starts no uploader", () => {
  assert.match(lua, /event == obs\.OBS_FRONTEND_EVENT_REPLAY_BUFFER_SAVED then replay_saved\(\)/);
  assert.match(lua, /frontend\.obs_frontend_get_last_replay\(\)/);
  assert.match(lua, /libobs\.bfree\(pointer\)/);
  assert.doesNotMatch(lua, /upload\.mjs|node/);
});

test("a sound says whether the clip was saved", () => {
  assert.match(lua, /ffi\.cdef \[\[[^\]]*MessageBeep\(unsigned int/);
  assert.match(lua, /if pointer == nil then(?:(?!\breturn\b)[\s\S])*user32\.MessageBeep\(0x10\)/);
  assert.match(lua, /fresh = fresh \+ 1\s+user32\.MessageBeep\(0x40\)/);
});

test("the page opens after the game, once, only with new clips, and through Explorer", () => {
  assert.match(lua, /if open_after and fresh > 0 then open_page\(\) end\s+fresh = 0/);
  assert.match(lua, /REPLAY_BUFFER_STOPPED then game_over\(\)/);
  assert.match(lua, /function script_unload\(\) game_over\(\) end/);
  assert.equal(lua.match(/ShellExecuteW\(nil/g).length, 1);
  assert.match(lua, /wide\("explorer\.exe"\)/);
  // The script finds the page's address in the page's own settings.
  const pattern = /siteUrl:\s*"(https:\/\/[\w.\-/]+)"/;
  assert.match(fs.readFileSync(new URL("../docs/config.js", import.meta.url), "utf8"), pattern);
});
