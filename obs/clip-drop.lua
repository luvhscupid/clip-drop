-- clip-drop: uploads every saved replay with uploader/upload.mjs, without a window.
obs = obslua
local ffi = require("ffi")

ffi.cdef [[
char *obs_frontend_get_last_replay(void);
void bfree(void *ptr);
int MultiByteToWideChar(unsigned int codepage, unsigned long flags, const char *str, int len, wchar_t *out, int outlen);
intptr_t ShellExecuteW(void *hwnd, const wchar_t *verb, const wchar_t *file, const wchar_t *args, const wchar_t *dir, int show);
int MessageBeep(unsigned int type);
]]
-- The obslua binding cannot free the returned path, so it is read and freed through ffi.
local frontend = ffi.load("obs-frontend-api")
local libobs = ffi.load("obs")
local shell32 = ffi.load("shell32")
local user32 = ffi.load("user32")

-- UTF-8 to UTF-16, so non-ASCII folder names survive.
local function wide(text)
    local size = ffi.C.MultiByteToWideChar(65001, 0, text, -1, nil, 0)
    local out = ffi.new("wchar_t[?]", size)
    ffi.C.MultiByteToWideChar(65001, 0, text, -1, out, size)
    return out
end

local function upload_last_replay()
    local pointer = frontend.obs_frontend_get_last_replay()
    if pointer == nil then
        obs.script_log(obs.LOG_WARNING, "clip-drop: OBS gave no path for the saved replay")
        user32.MessageBeep(0x10) -- the Windows failure sound: no uploader is there to play it
        return
    end
    local clip = ffi.string(pointer)
    libobs.bfree(pointer)

    local args = string.format('"%s../uploader/upload.mjs" "%s"', script_path(), clip)
    local result = shell32.ShellExecuteW(nil, wide("open"), wide("node.exe"), wide(args), nil, 0)
    if result <= 32 then
        obs.script_log(obs.LOG_WARNING,
            "clip-drop: could not start Node.js (error " .. tonumber(result) .. "), clip not uploaded: " .. clip)
        user32.MessageBeep(0x10)
    end
end

function script_load()
    if not pcall(function() return frontend.obs_frontend_get_last_replay end) then
        obs.script_log(obs.LOG_WARNING, "clip-drop: needs OBS 29 or newer, replays will not be uploaded")
        return
    end
    obs.obs_frontend_add_event_callback(function(event)
        if event == obs.OBS_FRONTEND_EVENT_REPLAY_BUFFER_SAVED then upload_last_replay() end
    end)
end
