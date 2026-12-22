// clip-drop uploader: `node uploader/upload.mjs login` once, then `node uploader/upload.mjs <clip>`.
import child_process from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FILES_URL = "https://www.googleapis.com/drive/v3/files";

const appFile = (name) => path.join(process.env.APPDATA, "clip-drop", name);
// The BOM strip is for hand-written files: Notepad and PowerShell add one.
const readJson = (name) => JSON.parse(fs.readFileSync(appFile(name), "utf8").replace(/^\uFEFF/, ""));
const writeJson = (name, value) => fs.writeFileSync(appFile(name), JSON.stringify(value, null, 2));

function log(line) {
  try {
    fs.mkdirSync(path.dirname(appFile("log.txt")), { recursive: true });
    fs.appendFileSync(appFile("log.txt"), `${new Date().toISOString()} ${line.replace(/[\r\n]+/g, " ")}\n`);
  } catch (err) {
    console.error(`could not write log.txt: ${err.message}`);
  }
}

function run(cmd, args, { input, hidden = true } = {}) {
  return new Promise((resolve, reject) => {
    const child = child_process.spawn(cmd, args, { windowsHide: hidden, stdio: ["pipe", "ignore", "ignore"] });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited with ${code}`))));
    child.stdin.on("error", () => {}); // a dead child already rejects above
    child.stdin.end(input); // powershell.exe can hang on an open stdin
  });
}

// Play() returns at once, so the process has to stay alive while the sound plays.
const sound = (name) =>
  run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `[System.Media.SystemSounds]::${name}.Play(); Start-Sleep -Milliseconds 1500`])
    .catch(() => {});

// One try: the response, if one came, and what to report if it is no good.
async function request(url, init) {
  try {
    const res = await globalThis.fetch(url, init);
    return { res, problem: `HTTP ${res.status}` };
  } catch (err) {
    return { problem: err.cause?.code ?? err.message };
  }
}

// The error for an answer that another try cannot fix.
async function refusal(what, res) {
  const { error } = await res.json().catch(() => ({}));
  if (res.status === 400 && error === "invalid_grant") return new Error("sign-in lost (invalid_grant): run login again");
  return new Error(`${what} answered ${res.status}: ${error?.message ?? error ?? "no details"}`);
}

// Network errors and 5xx: 3 tries in total, 1 s then 2 s apart.
async function send(url, init) {
  const what = new URL(url).pathname; // no query: the upload session id stays out of the log
  for (let attempt = 1; ; attempt++) {
    const { res, problem } = await request(url, init);
    if (res?.ok) return res;
    if (res && res.status < 500) throw await refusal(what, res);
    if (attempt === 3) throw new Error(`${what} failed after 3 tries: ${problem}`);
    await sleep(attempt * 1000);
  }
}

const CHUNK = 8 * 1024 * 1024; // Drive takes multiples of 256 KiB, except for the last piece

// Sends the clip through the resumable session one piece at a time. After a network error or 5xx,
// Drive is asked which byte it wants next; 3 failures without that byte moving on end the upload.
// shortcut: a 308 that confirms nothing new is not counted, cap those if Drive is ever seen repeating them.
async function putChunks(url, file, size) {
  const what = new URL(url).pathname;
  const fd = fs.openSync(file, "r");
  try {
    let offset = 0;
    let failures = 0;
    let askStatus = false;
    for (;;) {
      let body;
      let range = `bytes */${size}`;
      if (!askStatus) {
        const buffer = Buffer.alloc(Math.min(CHUNK, size - offset));
        body = buffer.subarray(0, fs.readSync(fd, buffer, 0, buffer.length, offset));
        range = `bytes ${offset}-${offset + body.length - 1}/${size}`;
      }
      // manual: Drive's 308 means "send more", it is not a redirect to follow
      const { res, problem } = await request(url, { method: "PUT", headers: { "content-range": range }, body, redirect: "manual" });
      if (res?.ok) return res;
      askStatus = res?.status !== 308;
      if (!askStatus) {
        const next = Number(res.headers.get("range")?.split("-")[1] ?? -1) + 1; // no Range: nothing arrived
        if (next > offset) failures = 0;
        offset = next;
        continue;
      }
      if (res && res.status < 500) throw await refusal(what, res);
      if (++failures === 3) throw new Error(`${what} failed after 3 tries: ${problem}`);
      await sleep(failures * 1000);
    }
  } finally {
    fs.closeSync(fd);
  }
}

async function getToken(params) {
  const { client_id, client_secret } = readJson("client.json").installed;
  const res = await send(TOKEN_URL, { method: "POST", body: new URLSearchParams({ client_id, client_secret, ...params }) });
  return res.json();
}

const postJson = (url, token, body, headers) =>
  send(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json; charset=UTF-8", ...headers },
    body: JSON.stringify(body),
  });

const makePublic = (id, token) => postJson(`${FILES_URL}/${id}/permissions`, token, { type: "anyone", role: "reader" });

async function upload(file) {
  const { size } = fs.statSync(file);
  if (!size) throw new Error("clip file is empty");
  const { folderId, siteUrl } = readJson("config.json");
  if (!folderId) throw new Error("no folderId in config.json: run login again");
  if (!siteUrl) throw new Error("no siteUrl in config.json: add it (see README)");
  let refresh_token;
  try {
    ({ refresh_token } = readJson("token.json"));
  } catch (err) {
    throw new Error(`not signed in: run login again (${err.message})`);
  }

  const { access_token } = await getToken({ grant_type: "refresh_token", refresh_token });
  const session = await postJson(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable",
    access_token,
    { name: path.basename(file), parents: [folderId] },
    { "x-upload-content-type": "video/mp4" },
  );
  const put = await putChunks(session.headers.get("location"), file, size);
  const { id } = await put.json();
  // A fresh token: the first one lasts about an hour and a long upload can outlive it.
  const fresh = await getToken({ grant_type: "refresh_token", refresh_token });
  await makePublic(id, fresh.access_token);

  const link = `${siteUrl}/?v=${id}`;
  await run("clip.exe", [], { input: link }).catch((err) => {
    throw new Error(`${err.message}; the clip is uploaded, copy its link from here: ${link}`);
  });
  return link;
}

function waitForCode(server, state) {
  return new Promise((resolve, reject) => {
    server.on("request", (req, res) => {
      const query = new URL(req.url, "http://127.0.0.1").searchParams;
      // Anything without our state (favicon, another program) is ignored.
      if (query.get("state") !== state) return res.writeHead(404).end();
      const code = query.get("code");
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      res.end(code ? "Signed in. You can close this tab." : "Sign-in failed. Run login again.", () => server.closeAllConnections());
      server.close();
      if (code) resolve(code);
      else reject(new Error(`sign-in refused: ${query.get("error")}`));
    });
  });
}

async function login() {
  const { client_id } = readJson("client.json").installed;
  let config = {};
  try {
    config = readJson("config.json");
  } catch (err) {
    if (err.code !== "ENOENT") throw err; // never overwrite a config we could not parse
  }

  const code_verifier = crypto.randomBytes(32).toString("base64url");
  const state = crypto.randomBytes(16).toString("base64url");
  const server = http.createServer();
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const redirect_uri = `http://127.0.0.1:${server.address().port}`;
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id,
    redirect_uri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/drive.file",
    code_challenge: crypto.createHash("sha256").update(code_verifier).digest("base64url"),
    code_challenge_method: "S256",
    access_type: "offline",
    prompt: "consent",
    state,
  })}`;
  const callback = waitForCode(server, state);
  console.log(url);
  // Not hidden, or the browser window could be. If it fails, the printed URL still works.
  run("rundll32", ["url.dll,FileProtocolHandler", url], { hidden: false }).catch(() => {});

  const tokens = await getToken({ grant_type: "authorization_code", code: await callback, code_verifier, redirect_uri });
  if (!tokens.refresh_token) throw new Error("Google sent no refresh token: run login again");
  writeJson("token.json", { refresh_token: tokens.refresh_token });

  if (!config.folderId) {
    const res = await postJson(FILES_URL, tokens.access_token, { name: "clip-drop", mimeType: "application/vnd.google-apps.folder" });
    const { id } = await res.json();
    await makePublic(id, tokens.access_token);
    config.folderId = id;
    writeJson("config.json", config);
  }
  console.log(`Signed in. folderId for docs/config.js: ${config.folderId}`);
}

const [arg] = process.argv.slice(2);
if (!arg) {
  console.error("usage: node uploader/upload.mjs login | <clip file>");
  process.exitCode = 1;
} else if (arg === "login") {
  try {
    await login();
  } catch (err) {
    log(`FAILED login: ${err.message}`);
    console.error(err.message);
    process.exitCode = 1;
  }
} else {
  try {
    const link = await upload(arg);
    await sound("Asterisk");
    log(`OK ${arg} -> ${link}`);
    console.log(link);
  } catch (err) {
    log(`FAILED ${arg}: ${err.message}`);
    console.error(err.message);
    await sound("Hand");
    process.exitCode = 1;
  }
}
