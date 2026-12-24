-- clip-drop: a saved replay stays on this PC, with a sound to say so. Nothing is uploaded from here.
-- After the game it can open the page where you pick which clips to share.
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

local fresh = 0 -- clips saved since the page was last opened from here
local open_after = true

local function warn(text) obs.script_log(obs.LOG_WARNING, "clip-drop: " .. text) end

-- UTF-8 to UTF-16, so non-ASCII folder names survive.
local function wide(text)
    local size = ffi.C.MultiByteToWideChar(65001, 0, text, -1, nil, 0)
    local out = ffi.new("wchar_t[?]", size)
    ffi.C.MultiByteToWideChar(65001, 0, text, -1, out, size)
    return out
end

-- The page's address, from the same file the page itself uses.
local function site()
    local file = io.open(script_path() .. "../docs/config.js", "r")
    if not file then return nil end
    local text = file:read("*a")
    file:close()
    return text:match('siteUrl:%s*"(https://[%w%.%-_/]+)"')
end

-- Through Explorer, which runs as the normal user: OBS may run as administrator, and a browser started by it would too.
local function open_page()
    local address = site()
    if not address then return warn("no page address in docs/config.js, so the page was not opened") end
    local result = shell32.ShellExecuteW(nil, wide("open"), wide("explorer.exe"), wide('"' .. address .. '/?new"'), nil, 1)
    if result <= 32 then warn("could not open the page (error " .. tonumber(result) .. ")") end
end

local function replay_saved()
    local pointer = frontend.obs_frontend_get_last_replay()
    if pointer == nil then
        warn("OBS gave no path for the saved replay")
        user32.MessageBeep(0x10) -- the Windows failure sound
        return
    end
    local clip = ffi.string(pointer)
    libobs.bfree(pointer)
    fresh = fresh + 1
    user32.MessageBeep(0x40) -- the Windows "Asterisk" sound: the clip is safe
    obs.script_log(obs.LOG_INFO, "clip-drop: saved on this PC, not uploaded: " .. clip)
end

local function game_over()
    if open_after and fresh > 0 then open_page() end
    fresh = 0
end

function script_description()
    return "Your replay key saves the clip on this PC and plays a sound. Nothing is uploaded. Afterwards you pick on your clip page which clips to share."
end

function script_properties()
    local all = obs.obs_properties_create()
    obs.obs_properties_add_bool(all, "open_after", "Open my clip page when I stop the replay buffer or close OBS, if there are new clips")
    obs.obs_properties_add_button(all, "open_now", "Open my clip page now", function()
        open_page()
        return false
    end)
    return all
end

function script_defaults(settings) obs.obs_data_set_default_bool(settings, "open_after", true) end

function script_update(settings) open_after = obs.obs_data_get_bool(settings, "open_after") end

function script_load()
    if not pcall(function() return frontend.obs_frontend_get_last_replay end) then
        return warn("needs OBS 29 or newer. Replays are saved, but without the sound and the page")
    end
    obs.obs_frontend_add_event_callback(function(event)
        if event == obs.OBS_FRONTEND_EVENT_REPLAY_BUFFER_SAVED then replay_saved() end
        if event == obs.OBS_FRONTEND_EVENT_REPLAY_BUFFER_STOPPED then game_over() end
    end)
end

-- Also when OBS closes, which may end the script before it hears that the buffer stopped.
function script_unload() game_over() end
