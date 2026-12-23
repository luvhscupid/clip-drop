// What only the owner can do: upload, rename, delete, save subtitles. Google does the checking, not this page:
// every change needs a token that Google gives after the owner signs in, and Drive refuses everybody else.
// The permission (drive.file) covers only files made by this Google project: the OBS uploader's and this page's.
const FILES = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const YOUTUBE = "https://www.googleapis.com/auth/youtube.upload"; // asked for only when something goes to YouTube: it can add videos, not see or change others
const MARK = "clip-drop owner"; // only decides which buttons this browser shows
const LEFT = "clip-drop upload "; // an unfinished upload, so picking the same file again goes on where it stopped

const store = {
  get: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, value); } catch { /* private windows can refuse */ } },
  drop: (key) => { try { localStorage.removeItem(key); } catch { /* same */ } },
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const said = (text) => Object.assign(new Error(text), { plain: true }); // a message fit for the screen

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
      throw said(answer.status === 403 && to === "Google Drive" ? "Google Drive refused the file. The Drive may be full." : `${to} refused the file (${answer.status}).`);
    }
    if (++broken >= tries) throw said("The connection keeps breaking.");
    await wait(Math.min(15000, 1000 * 2 ** (broken - 1)));
    ask = true;
  }
}

export function makeOwner(cfg) {
  let token = null;
  let until = 0;
  let mayPost = false; // whether the token covers YouTube too
  let client;
  let library;
  let mine = new Set(); // files the permission covers

  // Google's own sign-in code. Loaded only for the owner, before the tap that needs it: phones block a window that opens late.
  const prepare = () => (library ??= new Promise((resolve, reject) => {
    if (globalThis.google?.accounts?.oauth2) return resolve();
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = () => resolve();
    script.onerror = () => {
      library = undefined;
      reject(said("Google's sign-in did not load."));
    };
    document.head.append(script);
  }));

  const call = async (url, init = {}) => {
    const answer = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...init.headers } });
    if (answer.ok) return answer;
    if (answer.status === 401) {
      token = null;
      throw said("Your sign-in ran out. Sign in again.");
    }
    if (answer.status === 403 || answer.status === 404) throw said("Drive doesn't let this page change that file. It was probably added in Drive by hand, so change it there.");
    throw said(`Google Drive answered ${answer.status}. Try again in a minute.`);
  };
  const json = (method, body) => ({ method, headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify(body) });

  const owner = {
    known: () => Boolean(cfg.clientId && store.get(MARK)),
    expect: () => store.set(MARK, "1"), // the owner's address was opened here: show the buttons from now on, each asks for the sign-in
    signedIn: (youtube = false) => Boolean(token && Date.now() < until && (mayPost || !youtube)),
    can: (id) => mine.has(id),
    // Google limits how much anyone can fetch with the page's own key; as the owner there is far more room.
    pass: (id) => (owner.signedIn() && mine.has(id) ? { Authorization: `Bearer ${token}` } : {}),
    prepare,

    // The one place a token comes from, for Drive and for YouTube. Call it straight from a tap, after prepare() has finished.
    async signIn(youtube = false) {
      if (owner.signedIn(youtube)) return;
      const answer = await new Promise((resolve, reject) => {
        client = google.accounts.oauth2.initTokenClient({
          client_id: cfg.clientId,
          scope: youtube || mayPost ? `${SCOPE} ${YOUTUBE}` : SCOPE,
          prompt: "", // asks for consent only the first time
          callback: resolve,
          error_callback: ({ type }) => reject(said(type === "popup_failed_to_open" ? "Your browser blocked Google's window. Allow pop-ups for this page, then try again." : "Google's window was closed before you signed in.")),
        });
        client.requestAccessToken();
      });
      if (answer.error || !answer.access_token) throw said("Google did not let you in.");
      if (!google.accounts.oauth2.hasGrantedAllScopes(answer, SCOPE)) throw said("Tick the Google Drive box in Google's window, or this page can't add clips.");
      if (youtube && !google.accounts.oauth2.hasGrantedAllScopes(answer, YOUTUBE)) throw said("Tick the YouTube box in Google's window, or this page can't upload there.");
      mayPost = google.accounts.oauth2.hasGrantedAllScopes(answer, YOUTUBE);
      token = answer.access_token;
      until = Date.now() + (Number(answer.expires_in) - 60) * 1000;
      const folder = await fetch(`${FILES}/${cfg.folderId}?fields=capabilities(canAddChildren)`, { headers: { Authorization: `Bearer ${token}` } });
      if (!folder.ok || !(await folder.json()).capabilities?.canAddChildren) {
        token = null;
        store.drop(MARK);
        throw said("That Google account can't change this page. Use the one your clips are in.");
      }
      store.set(MARK, "1");
      await owner.look();
    },
    signOut() {
      if (token) globalThis.google?.accounts?.oauth2.revoke?.(token, () => {});
      token = null;
      mayPost = false;
      mine = new Set();
      store.drop(MARK);
    },
    // Asked with the owner's token, Drive lists only what this page may change.
    async look() {
      const query = new URLSearchParams({ q: `'${cfg.folderId}' in parents and trashed=false`, fields: "files(id,capabilities(canTrash))", pageSize: "1000" });
      const { files } = await (await call(`${FILES}?${query}`)).json();
      mine = new Set(files.filter((file) => file.capabilities?.canTrash).map((file) => file.id));
    },

    async upload(file, onProgress, signal) {
      if (!file.size) throw said("This file is empty.");
      const key = `${LEFT}${file.name}|${file.size}|${file.lastModified}`;
      let session = store.get(key);
      let made = session && (await sendAll(session, file, { onProgress, signal, ask: true }));
      while (!made) {
        const answer = await call(`${UPLOAD}?uploadType=resumable&fields=id`, {
          ...json("POST", { name: file.name, parents: [cfg.folderId] }),
          headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": file.type || "application/octet-stream", "X-Upload-Content-Length": String(file.size) },
          signal,
        });
        session = answer.headers.get("Location");
        if (!session) throw said("Google Drive did not start the upload. Try again in a minute.");
        store.set(key, session); // good for a week, for this one file only
        made = await sendAll(session, file, { onProgress, signal });
      }
      store.drop(key);
      mine.add(made.id);
      await owner.open(made.id);
      return made.id;
    },
    // Files take the folder's "anyone with the link". Seen the way a friend's browser sees it, and set by hand if not.
    async open(id) {
      const seen = await fetch(`${FILES}/${id}?fields=id&key=${cfg.apiKey}`).catch(() => null);
      if (!seen?.ok) await call(`${FILES}/${id}/permissions`, json("POST", { type: "anyone", role: "reader" }));
    },
    // Small facts kept with a clip, which anyone who can see it can read: { youtube: id }.
    note: (id, properties) => call(`${FILES}/${id}?fields=id`, json("PATCH", { properties })),
    // Gives { id, channel }. Who may see it is always said: YouTube takes silence for "public".
    async post(file, { title, privacy, kids }, onProgress, signal) {
      const about = {
        snippet: { title: title.replace(/[<>]/g, "").trim().slice(0, 100) || "Clip", categoryId: "20" }, // gaming
        status: { privacyStatus: privacy, selfDeclaredMadeForKids: kids },
        paidProductPlacementDetails: { hasPaidProductPlacement: false },
      };
      const begin = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,paidProductPlacementDetails", {
        ...json("POST", about),
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(file.size) },
        signal,
      });
      if (!begin.ok) {
        const why = (await begin.json().catch(() => null))?.error?.errors?.[0]?.reason;
        if (begin.status === 401 && why !== "youtubeSignupRequired") token = null;
        throw said({
          youtubeSignupRequired: "That Google account has no YouTube channel yet. Make one on YouTube, then try again.",
          uploadLimitExceeded: "YouTube takes no more uploads from this account today.",
          quotaExceeded: "YouTube takes no more uploads from this page today.",
          rateLimitExceeded: "YouTube takes no more uploads from this page right now.",
        }[why] ?? (begin.status === 401 ? "Your sign-in ran out. Sign in again." : `YouTube did not start the upload (${why ?? begin.status}).`));
      }
      const session = begin.headers.get("Location");
      const made = session && (await sendAll(session, file, { onProgress, signal, to: "YouTube" }));
      if (!made?.id) throw said("YouTube lost the upload. Try again.");
      return { id: made.id, channel: made.snippet?.channelTitle ?? "" };
    },
    rename: (id, name) => call(`${FILES}/${id}?fields=id`, json("PATCH", { name })),
    // Drive's trash, not gone: it can be put back for 30 days.
    trash: (id) => call(`${FILES}/${id}?fields=id`, json("PATCH", { trashed: true })),
    restore: (id) => call(`${FILES}/${id}?fields=id`, json("PATCH", { trashed: false })),

    // Subtitles are a small text file beside the clip. The clip itself is never touched.
    async saveSubtitles(name, text, id) {
      if (id) return void (await call(`${UPLOAD}/${id}?uploadType=media&fields=id`, { method: "PATCH", headers: { "Content-Type": "text/vtt; charset=UTF-8" }, body: text }));
      const edge = "clip-drop-subtitles-edge";
      const body = `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [cfg.folderId], mimeType: "text/vtt" })}\r\n--${edge}\r\nContent-Type: text/vtt; charset=UTF-8\r\n\r\n${text}\r\n--${edge}--`;
      const made = await (await call(`${UPLOAD}?uploadType=multipart&fields=id`, { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${edge}` }, body })).json();
      mine.add(made.id);
      await owner.open(made.id);
    },
  };
  return owner;
}
