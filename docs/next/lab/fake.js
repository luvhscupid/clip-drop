// A pretend Google for the test page: sign-in, and a Drive that lives in this tab. Nothing here reaches the real one.
const base = new URL("../", location.href).href;
const real = window.fetch.bind(window);
const DAY = "2026-12-22T15:";
// Its own storage, gone with the tab, so nothing pretend stays behind for the real page.
Object.defineProperty(window, "localStorage", { value: Object.create({
  getItem(key) { return this[key] ?? null; },
  setItem(key, value) { this[key] = String(value); },
  removeItem(key) { delete this[key]; },
}) });
localStorage.setItem("clip-drop owner", "1");
let count = 0;
const files = new Map();
const add = (file) => (files.set(file.id, { createdTime: new Date().toISOString(), mine: true, ...file }), file.id);
window.fakeDrive = { files, log: [], breakAt: 0 };
const ready = real("lab/sample.mp4?3").then((r) => r.blob()).then((blob) => {
  add({ id: "clipA", name: "Replay 2026-12-22 22-18-47.mp4", mimeType: "video/mp4", blob, createdTime: DAY + "19:00Z", videoMediaMetadata: { durationMillis: "16000" } });
  add({ id: "clipB", name: "By hand 2026-12-22 20-53-37.mp4", mimeType: "video/mp4", blob, createdTime: DAY + "13:00Z", mine: false, videoMediaMetadata: { durationMillis: "16000" } });
  add({ id: "clipA_vtt", name: "clipA.subtitles.vtt", mimeType: "text/vtt", blob: new Blob(["WEBVTT\n\n00:00:01.000 --> 00:00:05.000\nThe first saved line, long enough to need two rows on a narrow phone screen\n\n00:00:05.500 --> 00:00:15.000\nSecond line\n"]) });
});
const reply = (body, status = 200, headers = {}) => new Response(body === null ? null : typeof body === "string" || body instanceof Blob ? body : JSON.stringify(body), { status, headers });
const shape = ({ blob, mine, trashed, ...file }) => ({ ...file, size: String(blob.size), capabilities: { canTrash: mine } });
window.fetch = async (input, init = {}) => {
  const url = new URL(input, location.href);
  if (url.host !== "www.googleapis.com") return real(input, init);
  await ready;
  const method = init.method ?? "GET";
  const token = init.headers?.Authorization;
  fakeDrive.log.push(`${method} ${url.pathname}${url.searchParams.has("uploadType") ? " " + url.searchParams.get("uploadType") : ""}`);
  if (token && token !== "Bearer good") return reply({}, 401);
  if (method !== "GET" && !token) return reply({}, 401);
  const id = url.pathname.split("/files/")[1]?.split("/")[0];
  if (!id && method === "GET") return reply({ files: [...files.values()].filter((f) => !f.trashed && (!token || f.mine)).map(shape) });
  if (id === "folder") return reply({ capabilities: { canAddChildren: true } });
  if (!id) {
    if (url.searchParams.get("uploadType") === "resumable") {
      const next = `new${++count}`;
      sessions.set(next, { ...JSON.parse(init.body), mimeType: init.headers["X-Upload-Content-Type"], parts: [], got: 0 });
      return reply({}, 200, { Location: `https://www.googleapis.com/upload/session/${next}` });
    }
    const [, meta, body] = init.body.split(/\r\n\r\n/);
    return reply({ id: add({ id: `text${++count}`, ...JSON.parse(meta.split("\r\n--")[0]), blob: new Blob([body.split("\r\n--")[0]]) }) });
  }
  const file = files.get(id);
  if (!file) return reply({}, 404);
  if (method === "GET" && url.searchParams.get("alt") === "media") {
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(init.headers?.Range ?? "") ?? [];
    return a ? reply(file.blob.slice(+a, +b + 1), 206) : reply(file.blob);
  }
  if (method === "PATCH") {
    if (!file.mine) return reply({}, 403);
    if (url.searchParams.get("uploadType") === "media") file.blob = new Blob([init.body]);
    else Object.assign(file, JSON.parse(init.body));
  }
  return reply({ id });
};
const sessions = new Map();
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// An upload that breaks once at 40%, to see that it goes on from there.
window.XMLHttpRequest = class {
  upload = {};
  status = 0;
  open(method, url) { this.session = sessions.get(url.split("/").pop()); }
  setRequestHeader(name, value) { this.range = value; }
  getResponseHeader() { return this.session.got ? `bytes=0-${this.session.got - 1}` : null; }
  abort() { this.stopped = true; }
  async send(body) {
    const one = this.session;
    fakeDrive.log.push(`PUT ${this.range}`);
    if (body) for (let sent = 0; sent < body.size; ) {
      const next = Math.min(body.size, sent + Math.ceil(body.size / 12));
      await pause(150);
      if (this.stopped) return this.onabort();
      one.parts.push(body.slice(sent, next));
      one.got += next - sent;
      sent = next;
      this.upload.onprogress({ loaded: sent });
      if (!one.broke && sent > body.size * 0.4) {
        one.broke = true;
        return this.onerror();
      }
    }
    const size = Number(this.range.split("/")[1]);
    this.status = one.got === size ? 200 : 308;
    this.responseText = "{}";
    if (this.status === 200) {
      const { parts, got, broke, parents, ...file } = one;
      this.responseText = JSON.stringify({ id: add({ id: `up${++count}`, ...file, blob: new Blob(parts) }) });
    }
    this.onload();
  }
};
window.google = { accounts: { oauth2: {
  initTokenClient: (options) => ({ requestAccessToken: () => setTimeout(() => options.callback({ access_token: "good", expires_in: 3599 }), 300) }),
  hasGrantedAllScopes: () => true,
  revoke() {},
} } };
if (location.search.includes("log")) setInterval(() => { const box = document.getElementById("log"); if (box) box.textContent = fakeDrive.log.slice(-14).join("\n"); }, 500);

// The test browser has no file chooser: this hands the page its own sample through the same input.
new MutationObserver(() => {
  const input = document.querySelector("#pick");
  if (!input || document.querySelector("#sampleIn")) return;
  if (!location.search.includes("log")) return;
  const button = document.createElement("button");
  button.id = "sampleIn";
  button.textContent = "test: hand in the sample and a text file";
  button.onclick = async () => {
    const box = new DataTransfer();
    box.items.add(new File([await (await fetch("lab/sample.mp4")).blob()], "sample.mp4", { type: "video/mp4" }));
    box.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }));
    input.files = box.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  input.closest(".act").after(button);
}).observe(document, { childList: true, subtree: true });

// On a phone nobody can look at the console, so the test page says in words what a tap on "Choose files" did.
new MutationObserver(() => {
  const choose = document.querySelector("#choose");
  if (!choose || document.querySelector("#told")) return;
  const told = document.createElement("p");
  told.id = "told";
  told.style.cssText = "margin:12px 0 0;font-size:14px";
  told.textContent = "Test page: tap Choose files";
  choose.closest(".act").after(told);
  const input = document.querySelector("#pick");
  choose.addEventListener("click", () => (told.textContent = "Test page: tap received, asked the phone for files"));
  input.addEventListener("cancel", () => (told.textContent = "Test page: files opened, nothing picked"));
  input.addEventListener("change", () => (told.textContent = "Test page: files picked"));
}).observe(document, { childList: true, subtree: true });
