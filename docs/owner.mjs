// What only the owner can do: upload, rename, delete, save subtitles. Google does the checking, not this page:
// every change needs a token that Google gives for the owner alone, and Drive refuses everybody else.
// The permission (drive.file) covers only files made by this Google project: the OBS uploader's and this page's.
import { WORDS, linkName, videoUrl, wordsOf } from "./clips.mjs";
import { byAge } from "./notes.mjs";
import { makeDoor } from "./passkey.mjs";

const FILES = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const YOUTUBE = "https://www.googleapis.com/auth/youtube.upload"; // asked for only when something goes to YouTube: it can add videos, not see or change others
const MARK = "clip-drop owner in"; // only decides which buttons this browser shows, and only a sign-in that worked puts it there
const OLD = ["clip-drop owner", "clip-drop owner was here"]; // from when opening ?owner was enough, so these prove nothing
const LEFT = "clip-drop upload "; // an unfinished upload, so picking the same file again goes on where it stopped

const store = {
  get: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, value); } catch { /* private windows can refuse */ } },
  drop: (key) => { try { localStorage.removeItem(key); } catch { /* same */ } },
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const said = (text) => Object.assign(new Error(text), { plain: true }); // a message fit for the screen

// YouTube's words for "no more videos now". The error carries the word as `full`: such a clip can go up later.
const FULL = {
  uploadLimitExceeded: "YouTube takes no more uploads from this account today.",
  quotaExceeded: "YouTube takes no more uploads from this page today.",
  rateLimitExceeded: "YouTube takes no more uploads from this page right now.",
};
const isFull = (why) => Object.assign(said(FULL[why]), { full: why });
const CLAIM = 2 * 3600e3; // how long a device can take to send one clip, before another one may

// The name to give a clip in Drive for a title. The date OBS wrote stays, because the page reads the time from it.
export function nameFor(file, title) {
  const [ending = ""] = /\.\w{2,4}$/.exec(file.name) ?? [];
  const [stamp = ""] = /\d{4}-\d\d-\d\d[ _]\d\d-\d\d-\d\d/.exec(file.name) ?? [];
  const words = title.replace(/\s+/g, " ").trim();
  return `${[words || (stamp ? "Replay" : "Clip"), stamp].filter(Boolean).join(" ")}${ending}`;
}

// One PUT of an upload. Gives { status, range, text }, with status 0 when the connection broke.
export function put(url, body, range, onSent, signal) {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest(); // fetch can't tell how much has been sent
    const done = () => resolve({ status: request.status, range: request.status ? request.getResponseHeader("Range") : null, text: request.responseText });
    request.open("PUT", url);
    request.setRequestHeader("Content-Range", range);
    if (body) request.upload.onprogress = (event) => onSent(event.loaded);
    request.onload = request.onerror = request.onabort = done;
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    request.send(body);
  });
}

// Sends the rest of a file through a resumable session. After a break Drive is asked what it has, and that is where it goes on.
// Gives Drive's answer, or null when the session is gone and a new one is needed.
export async function sendAll(url, file, { onProgress = () => {}, signal, ask = false, send = put, wait = pause, tries = 8, to = "Google Drive" } = {}) {
  let offset = 0;
  let broken = 0;
  for (;;) {
    const from = offset;
    const answer = ask
      ? await send(url, null, `bytes */${file.size}`, () => {}, signal)
      : await send(url, file.slice(offset), `bytes ${offset}-${file.size - 1}/${file.size}`, (sent) => onProgress(Math.min(1, (from + sent) / file.size)), signal);
    if (signal?.aborted) throw new DOMException("stopped", "AbortError");
    if (answer.status === 200 || answer.status === 201) return JSON.parse(answer.text);
    if (answer.status === 404 || answer.status === 410) return null;
    if (answer.status === 308) {
      offset = Number(answer.range?.split("-")[1] ?? -1) + 1; // no Range: nothing arrived
      if (offset > from) broken = 0;
      onProgress(offset / file.size);
      if (ask) {
        ask = false;
        continue;
      }
    } else if (answer.status && answer.status < 500 && answer.status !== 429) {
      const why = to === "YouTube" && Object.keys(FULL).find((one) => String(answer.text).includes(`"${one}"`)); // it can also say so at the end
      if (why) throw isFull(why);
      throw said(answer.status === 403 && to === "Google Drive" ? "Google Drive refused the file. The Drive may be full." : `${to} refused the file (${answer.status}).`);
    }
    if (++broken >= tries) throw said("The connection keeps breaking.");
    await wait(Math.min(15000, 1000 * 2 ** (broken - 1)));
    ask = true;
  }
}

// Google's own window as the way in, for a page without the sign-in server: take `server` out of config.js and this is used.
function googleDoor(cfg) {
  let token = null;
  let until = 0;
  let youtubeToo = false;
  let library;
  const door = {
    // Google's sign-in code, loaded before the tap that needs it: phones block a window that opens late.
    prepare: () => (library ??= new Promise((resolve, reject) => {
      if (globalThis.google?.accounts?.oauth2) return resolve();
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.onload = () => resolve();
      script.onerror = () => {
        library = undefined;
        reject(said("Google's sign-in did not load."));
      };
      document.head.append(script);
    })),
    signedIn: () => Boolean(token && Date.now() < until),
    canYouTube: () => youtubeToo,
    async signIn(youtube) {
      await door.prepare();
      const answer = await new Promise((resolve, reject) => {
        google.accounts.oauth2.initTokenClient({
          client_id: cfg.clientId,
          scope: youtube || youtubeToo ? `${SCOPE} ${YOUTUBE}` : SCOPE,
          prompt: "", // asks for consent only the first time
          callback: resolve,
          error_callback: ({ type }) => reject(said(type === "popup_failed_to_open" ? "Your browser blocked Google's window. Allow pop-ups for this page, then try again." : "Google's window was closed before you signed in.")),
        }).requestAccessToken();
      });
      if (answer.error || !answer.access_token) throw said("Google did not let you in.");
      const { hasGrantedAllScopes } = google.accounts.oauth2;
      if (!hasGrantedAllScopes(answer, SCOPE)) throw said("Tick the Google Drive box in Google's window, or this page can't add clips.");
      youtubeToo = hasGrantedAllScopes(answer, YOUTUBE);
      if (youtube && !youtubeToo) throw said("Tick the YouTube box in Google's window, or this page can't upload there.");
      const folder = await fetch(`${FILES}/${cfg.folderId}?fields=capabilities(canAddChildren)`, { headers: { Authorization: `Bearer ${answer.access_token}` } });
      if (!folder.ok || !(await folder.json()).capabilities?.canAddChildren) throw said("That Google account can't change this page. Use the one your clips are in.");
      token = answer.access_token;
      until = Date.now() + (Number(answer.expires_in) - 60) * 1000;
    },
    async pass() {
      if (!door.signedIn()) throw said("Your sign-in ran out. Sign in again.");
      return token;
    },
    signOut() {
      if (token) globalThis.google?.accounts?.oauth2.revoke?.(token, () => {});
      token = null;
      youtubeToo = false;
    },
  };
  return door;
}

const NOT_IN = ["unknown_pc", "pc_moved_on", "bad_pc", "unknown_passkey"]; // the server doesn't take this device, or no longer
const TO_KEYS = [...NOT_IN, "google_gone", "no_youtube"]; // settled on the devices page, not here

export function makeOwner(cfg, door = cfg.server ? makeDoor({ server: cfg.server, clientId: cfg.clientId }) : googleDoor(cfg)) {
  const by = !cfg.server ? "google" : door.phone ? "phone" : "pc";
  let inside = false; // came in on this visit, and the list below is there
  let mine = new Set(); // files the permission covers
  let entering;
  let passing;

  // A token for one request, never kept here. Past the hour the PC comes back in by itself, and the iPhone asks for Face ID.
  const fresh = async (again = by !== "google") => {
    try {
      if (by === "phone" && !door.signedIn()) await door.signIn().catch(refused);
      return await door.pass().catch(refused);
    } catch (error) {
      if (error.code === "signed_out" && again) return fresh(false);
      if (TO_KEYS.includes(error.code)) inside = false;
      if (error.code === "cancelled") throw said("Your hour is up. Do that again and use Face ID.");
      throw error;
    }
  };
  const pass = () => (passing ??= fresh().finally(() => (passing = undefined))); // together, or several requests would each ask for Face ID

  const call = async (url, init = {}, again = by !== "google") => {
    const answer = await fetch(url, { ...init, headers: { Authorization: `Bearer ${await pass()}`, ...init.headers } });
    if (answer.ok) return answer;
    if (answer.status === 401) {
      door.signOut(); // only forgets the token
      if (again) return call(url, init, false);
      throw said("Your sign-in ran out. Sign in again.");
    }
    const why = answer.status === 403 || answer.status === 429 ? (await answer.json().catch(() => null))?.error?.errors?.[0]?.reason ?? "" : "";
    if (why === "storageQuotaExceeded") throw said("Your Google Drive is full. Make room there and empty its trash, because what is in the trash counts too.");
    if (/rateLimit|dailyLimit/i.test(why)) throw said("Google wants a short break. Try again in a minute.");
    if (answer.status === 403 || answer.status === 404) throw Object.assign(said("Drive doesn't let this page change that file. It was probably added in Drive by hand, so change it there."), { status: answer.status });
    throw said(`Google Drive answered ${answer.status}. Try again in a minute.`);
  };
  // A file's facts and what is in it, in one request.
  const both = (facts, type, text) => {
    const edge = "clip-drop-edge";
    return { headers: { "Content-Type": `multipart/related; boundary=${edge}` }, body: `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(facts)}\r\n--${edge}\r\nContent-Type: ${type}; charset=UTF-8\r\n\r\n${text}\r\n--${edge}--` };
  };
  const json = (method, body) => ({ method, headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify(body) });

  // A small file that came into the folder another way: Drive doesn't show it to this page as the owner's, but to anyone it does.
  const FACTS = "id,createdTime,trashed,size,description,version";
  async function fromOutside(id) {
    const answer = await fetch(`${FILES}/${id}?fields=${FACTS}&key=${cfg.apiKey}`, { cache: "no-store" });
    if (answer.status === 404) return;
    if (!answer.ok) throw said("Google wants a short break. Try again in a minute.");
    const facts = await answer.json();
    if (facts.trashed || wordsOf(facts) !== null) return facts;
    const words = await fetch(videoUrl(cfg, id), { cache: "no-store" });
    if (!words.ok) throw said("Google wants a short break. Try again in a minute."); // its refusal isn't what is in the file
    return { ...facts, text: await words.text() };
  }

  const unmark = () => [MARK, ...OLD].forEach(store.drop);
  const refused = (error) => {
    if (NOT_IN.includes(error.code)) store.drop(MARK); // this device was taken out on the devices page
    throw error;
  };
  const repeat = (text) => ({ description: text.length <= WORDS ? text : "" });
  const written = new Map(); // id of a small file: { version, text } as this page wrote it last

  const owner = {
    // Whether the owner got in on this device before. Their buttons show, and each still asks for the sign-in.
    known: () => Boolean(cfg.clientId && store.get(MARK)),
    // Once, for a browser with an old mark: the owner's PC proves itself with its key, without a word, and keeps its buttons.
    // Any other loses them. Nobody is asked for Face ID or shown Google's window for this: ?owner is the way in for those.
    async settle() {
      if (!cfg.clientId || owner.known() || !store.get(OLD[0])) return false;
      try {
        if (by === "pc") await owner.signIn();
      } catch (error) {
        if (!NOT_IN.includes(error.code)) {
          console.error(error); // no answer, so nothing is known yet: the next visit, then
          return false;
        }
      }
      if (!owner.known()) unmark();
      return owner.known();
    },
    by, // the way in: "pc", "phone" or "google"
    signedIn: () => inside && (by === "pc" || door.signedIn()),
    wantsKeys: (error) => by !== "google" && TO_KEYS.includes(error?.code),
    can: (id) => mine.has(id),
    // Google limits how much anyone can fetch with the page's own key; as the owner there is far more room.
    pass: async (id) => (owner.signedIn() && mine.has(id) ? { Authorization: `Bearer ${await pass()}` } : {}),
    // Before a tap, so that Face ID or Google's window can open at once. The PC needs nothing.
    prepare: async () => void (by !== "pc" && !owner.signedIn() && (await door.prepare())),

    // The PC: nothing shows. The iPhone: Face ID. Each one costs a write at the server, so only when there is something to do.
    async signIn(youtube = false) {
      if (!owner.signedIn() || (by === "google" && youtube && !door.canYouTube())) {
        await (entering ??= (async () => {
          await door.signIn(youtube).catch(refused);
          await owner.look();
          inside = true;
          unmark();
          store.set(MARK, "1");
        })().finally(() => (entering = undefined)));
      }
      if (youtube) {
        await pass(); // whether YouTube is allowed comes with it
        if (by !== "google" && !door.canYouTube()) await door.pass(true).catch(refused);
        if (!door.canYouTube()) throw Object.assign(said("Google doesn't let this page into your YouTube yet. Connect Google again on the devices page and tick YouTube."), { code: "no_youtube" });
      }
    },
    // What the comments server takes as the owner's word. Google's window alone has no such thing.
    async commentsNote() {
      await owner.signIn();
      if (!door.commentsNote) throw said("This needs the sign-in server.");
      return door.commentsNote();
    },
    signOut() {
      door.signOut();
      inside = false;
      mine = new Set();
      unmark();
    },
    // Asked with the owner's token, Drive lists only what this page may change.
    async look() {
      const query = new URLSearchParams({ q: `'${cfg.folderId}' in parents and trashed=false`, fields: "files(id,capabilities(canTrash))", pageSize: "1000" });
      const { files } = await (await call(`${FILES}?${query}`)).json();
      mine = new Set(files.filter((file) => file.capabilities?.canTrash).map((file) => file.id));
    },

    // into: the entry that begin() made for it.
    async upload(file, onProgress, signal, into = "") {
      if (!file.size) throw said("This file is empty.");
      const key = `${LEFT}${file.name}|${file.size}|${file.lastModified}${into && `|${into}`}`;
      let session = store.get(key);
      let made = session && (await sendAll(session, file, { onProgress, signal, ask: true }));
      while (!made) {
        const answer = await call(`${UPLOAD}${into && `/${into}`}?uploadType=resumable&fields=id`, {
          ...(into ? json("PATCH", {}) : json("POST", { name: file.name, parents: [cfg.folderId] })),
          headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": file.type || "application/octet-stream", "X-Upload-Content-Length": String(file.size) },
          signal,
        });
        session = answer.headers.get("Location");
        if (!session) throw said("Google Drive did not start the upload. Try again in a minute.");
        store.set(key, session); // good for a week, for this one file only
        made = await sendAll(session, file, { onProgress, signal });
      }
      mine.add(made.id);
      await owner.open(made.id);
      store.drop(key); // last: if that check fails, another try asks Google about this upload and doesn't send it all again
      return made.id;
    },
    // A clip that is on YouTube is on the page before its file is in Drive: empty at first, and upload() fills it. Gives its id.
    async begin(file, post, tubed) {
      const made = await (await call(`${FILES}?fields=id`, json("POST", { name: file.name, parents: [cfg.folderId], mimeType: file.type || "video/mp4", properties: { youtube: post, ...(tubed && { tubed }) } }))).json();
      mine.add(made.id);
      await owner.open(made.id).catch(console.error); // upload() looks again. Without its id the clip would get a second entry
      return made.id;
    },
    // The entry that has this video already, when the answer to begin() never came. Gives its id.
    async holds(post) {
      const query = new URLSearchParams({ q: `'${cfg.folderId}' in parents and trashed=false and properties has { key='youtube' and value='${post}' }`, fields: "files(id,properties,capabilities(canTrash))" });
      const { files } = await (await call(`${FILES}?${query}`)).json();
      const one = files.find((file) => file.properties?.youtube === post && file.capabilities?.canTrash);
      if (one) mine.add(one.id);
      return one?.id;
    },
    // Files take the folder's "anyone with the link". Seen the way a friend's browser sees it, and set by hand if not.
    async open(id) {
      const seen = await fetch(`${FILES}/${id}?fields=id&key=${cfg.apiKey}`).catch(() => null);
      if (!seen?.ok) await call(`${FILES}/${id}/permissions`, json("POST", { type: "anyone", role: "reader" }));
    },
    // Small facts kept with a clip, which anyone who can see it can read: { youtube: id }.
    note: (id, properties) => call(`${FILES}/${id}?fields=id`, json("PATCH", { properties })),
    // begun: called with the address the upload goes to, so that a page that was closed can ask what became of it.
    // Gives { id, channel }. Who may see it is always said: YouTube takes silence for "public".
    // about.session is what a broken try left: it may have arrived after all, and a second one would be a second video.
    async post(file, about, onProgress, signal) {
      const { title, description = "", privacy, kids } = about;
      const sent = (made) => ({ id: made.id, channel: made.snippet?.channelTitle ?? "" });
      const had = about.session && (await sendAll(about.session, file, { onProgress, signal, ask: true, to: "YouTube" }).catch((error) => {
        if (signal?.aborted || error.full || error.message === "The connection keeps breaking.") throw error;
      }));
      if (had?.id) return sent(had);
      about.session = undefined;
      const facts = {
        snippet: { title: title.replace(/[<>]/g, "").trim().slice(0, 100) || "Clip", description: description.replace(/[<>]/g, ""), categoryId: "20" }, // gaming
        status: { privacyStatus: privacy, selfDeclaredMadeForKids: kids },
        paidProductPlacementDetails: { hasPaidProductPlacement: false },
      };
      const begin = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,paidProductPlacementDetails", {
        ...json("POST", facts),
        headers: { Authorization: `Bearer ${await pass()}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(file.size) },
        signal,
      });
      if (!begin.ok) {
        const why = (await begin.json().catch(() => null))?.error?.errors?.[0]?.reason;
        if (begin.status === 401 && why !== "youtubeSignupRequired") door.signOut();
        if (FULL[why]) throw isFull(why);
        throw said({ youtubeSignupRequired: "That Google account has no YouTube channel yet. Make one on YouTube, then try again." }[why] ?? (begin.status === 401 ? "Your sign-in ran out. Sign in again." : `YouTube did not start the upload (${why ?? begin.status}).`));
      }
      const session = begin.headers.get("Location");
      about.session = session;
      about.begun?.(session);
      const made = session && (await sendAll(session, file, { onProgress, signal, to: "YouTube" }));
      if (!made?.id) throw said("YouTube lost the upload. Try again.");
      return sent(made);
    },
    // Whether an upload from an earlier visit got there after all. Gives { id, channel }, or null when it didn't.
    async arrived(session, size) {
      const answer = await put(session, null, `bytes */${size}`, () => {});
      if (answer.status === 200 || answer.status === 201) {
        const made = JSON.parse(answer.text);
        return { id: made.id, channel: made.snippet?.channelTitle ?? "" };
      }
      if (!answer.status || answer.status >= 500) throw said("The connection keeps breaking."); // nobody knows, and a second one would be a second video
      return null;
    },
    // A clip as Drive has it now: { name, createdTime, trashed, properties }.
    now: (id) => call(`${FILES}/${id}?fields=name,createdTime,trashed,properties`, { cache: "no-store" }).then((answer) => answer.json(), (error) => {
      if (error.status === 404) return { trashed: true };
      throw error;
    }),
    // Before a clip that is in Drive goes to YouTube its entry says which device is at it, so that no other one sends it too.
    // Drive has no lock: whoever still stands there a moment after writing has it. Gives the clip as now() does.
    async claim(id, device, wait = pause) {
      const look = async () => {
        const file = await owner.now(id);
        const [by, since] = String(file.properties?.posting ?? "").split(" ");
        if (by && by !== device && Date.now() - since < CLAIM) throw Object.assign(said("Another device is sending this clip right now."), { taken: true });
        return file;
      };
      const file = await look();
      if (file.trashed) return file;
      await owner.note(id, { posting: `${device} ${Date.now()}` });
      await wait(1500);
      return look();
    },
    rename: (id, name) => call(`${FILES}/${id}?fields=id`, json("PATCH", { name })),
    // Drive's trash, not gone: it can be put back for 30 days.
    trash: (id) => call(`${FILES}/${id}?fields=id`, json("PATCH", { trashed: true })),
    restore: (id) => call(`${FILES}/${id}?fields=id`, json("PATCH", { trashed: false })),

    // Which YouTube video is the same clip. link is the small file that says it for a clip the page may not write on.
    // tubed: when a 4K copy got there, see maybeRough.
    async tie(id, post, link, bars, tubed) {
      if (mine.has(id)) return void (await owner.note(id, { youtube: post || null, tubed: tubed || null, posting: null, ...(bars && { bars }) }));
      if (link) await owner.trash(link.id);
      if (post) await owner.make(linkName(id, post), "text/plain", `https://youtu.be/${post}\n`, { ...(bars && { bars }), ...(tubed && { tubed }) });
    },
    // Subtitles are a small text file beside the clip, and so are notes. The clip itself is never touched. Gives its id.
    async saveSubtitles(name, text, id, type = "text/vtt") {
      if (!id) return owner.make(name, type, text);
      const { version } = await (await call(`${UPLOAD}/${id}?uploadType=multipart&fields=id,version`, { method: "PATCH", ...both(repeat(text), type, text) })).json();
      written.set(id, { version, text });
      return id;
    },
    // The small files with this name as Drive holds them now, oldest first: [{ id, text }]. ids: those the page knows of,
    // because Drive's list can be a moment behind. An answer from before this page's own last change gives way to that.
    async beside(name, ids = []) {
      const query = new URLSearchParams({ q: `'${cfg.folderId}' in parents and trashed=false and name='${name}'`, fields: "files(id,name,capabilities(canTrash))", pageSize: "100" });
      const { files } = await (await call(`${FILES}?${query}`)).json();
      for (const file of files) if (file.capabilities?.canTrash) mine.add(file.id); // made on another device since this one looked
      const known = new Set([...files.filter((file) => file.name === name).map((file) => file.id), ...ids]);
      const there = await Promise.all([...known].map(async (id) => {
        const facts = await call(`${FILES}/${id}?fields=${FACTS}`, { cache: "no-store" }).then((answer) => answer.json(), (error) => {
          if (!error.status) throw error;
          return fromOutside(id); // deleted, or not this page's to change
        });
        if (!facts || facts.trashed) return;
        const last = written.get(id);
        if (last && Number(facts.version) < Number(last.version)) return { ...facts, text: last.text };
        return { ...facts, text: wordsOf(facts) ?? facts.text ?? await (await call(videoUrl(cfg, id), { cache: "no-store" })).text() };
      }));
      return there.filter(Boolean).sort(byAge);
    },
    // A picture beside a clip, seen by whoever sees the clips.
    async picture(name, blob) {
      const { headers, body } = both({ name, parents: [cfg.folderId], mimeType: blob.type }, blob.type, "");
      const end = body.lastIndexOf("\r\n--");
      const made = await (await call(`${UPLOAD}?uploadType=multipart&fields=id`, { method: "POST", headers, body: new Blob([body.slice(0, end), blob, body.slice(end)]) })).json();
      mine.add(made.id);
      await owner.open(made.id);
      return made.id;
    },
    // For a file from before its words were in its description too.
    repeat: (id, text) => call(`${FILES}/${id}?fields=id`, json("PATCH", repeat(text))),
    // A small text file in the folder, seen by whoever sees the clips.
    async make(name, type, text, properties) {
      const made = await (await call(`${UPLOAD}?uploadType=multipart&fields=id`, { method: "POST", ...both({ name, parents: [cfg.folderId], mimeType: type, properties, ...repeat(text) }, type, text) })).json();
      mine.add(made.id);
      await owner.open(made.id);
      return made.id;
    },
  };
  return owner;
}
