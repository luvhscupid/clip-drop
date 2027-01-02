// Drop a clip, say where it is going, and it is made ready for there. The clip itself goes on this page as it is,
// when the owner is signed in; only the app gets the copy. The copy is made by fit-worker.js, on this device.
import { clipText, escapeHtml, postId, recordedAt, sizeText } from "./clips.mjs";
import { askFiles, icon } from "./glass.mjs";
import { putText, waitingHtml } from "./manage.mjs";
import { nameFor } from "./owner.mjs";
import { copyStarts, fitting } from "./turns.mjs";
import { nextTry } from "./later.mjs";
import { APPS, copyName, keptWidth, plan, tooWide } from "./fitplan.mjs";

const SHELF = "clip-drop-copies"; // see fit-worker.js
const PART = 8 * 1024 * 1024; // of a clip that comes from Drive
const PHONE = matchMedia("(pointer: coarse)").matches;
const WHERE = {
  tiktok: { open: "https://www.tiktok.com/tiktokstudio/upload?from=webapp", site: "TikTok", hint: "drop the saved copy there and press Post", hd: "Before you post, open <b>More options</b> in TikTok and turn on <b>Upload HD</b> (some versions call it Allow high-quality uploads). It can be off by default.", desk: "If TikTok Studio shows a switch for HD or high quality, leave it on." },
  instagram: { open: "https://www.instagram.com/", site: "Instagram", hint: "press Create there, drop the saved copy in and share it", hd: "Before you share, open <b>More options</b> in Instagram and turn on <b>Upload at highest quality</b> under Media quality." },
  youtube: { open: "https://studio.youtube.com/", site: "YouTube Studio", hint: "press Create there and drop the saved copy in" },
};
const SEEN = { unlisted: "Unlisted", public: "Public", private: "Private" };
const VIDEO = /\.(mp4|mov|m4v|mkv|webm)$/i;
// The small Chrome helper in docs/helper/, for someone who has it: it puts the copy in TikTok Studio. See clip.js there.
const CHROME = !PHONE && Boolean(navigator.userAgentData?.brands.some((one) => one.brand === "Chromium"));
const HOW = `<details class="extra"><summary>Skip the saving next time</summary><p>A small helper for Chrome puts the copy into TikTok Studio for you. It only works on this page and on TikTok's upload page, and it never presses Post.</p><ol><li><a href="helper/clip-drop-tiktok.zip" download>Download the helper</a>, then right-click the file and choose <b>Extract all</b>. Keep that folder.</li><li>Type <b>chrome://extensions</b> in the address bar and press Enter.</li><li>Turn on <b>Developer mode</b> at the top right, press <b>Load unpacked</b> and choose the folder.</li><li>Reload this page. Your next TikTok copy goes over with one press.</li></ol></details>`;
export const isVideo = (file) => file.type.startsWith("video/") || VIDEO.test(file.name);

const kept = (name, fallback) => {
  try {
    return localStorage[`clip-drop fit ${name}`] ?? fallback;
  } catch {
    return fallback;
  }
};
const keep = (name, value) => {
  try {
    localStorage[`clip-drop fit ${name}`] = value;
  } catch { /* a private window */ }
};
const forget = (name) => {
  try {
    delete localStorage[`clip-drop fit ${name}`];
  } catch { /* a private window */ }
};
// "about 20 seconds", said roughly on purpose.
export function leftText(part, took) {
  if (part < 0.04 || took < 2500) return "";
  const left = (took / part - took) / 1000;
  return left < 8 ? "a few seconds left" : left < 75 ? `about ${Math.ceil(left / 10) * 10} seconds left` : `about ${Math.round(left / 60)} ${Math.round(left / 60) === 1 ? "minute" : "minutes"} left`;
}

// A line for a clip on its way, filled from saidOf.
const ACTS = { stop: "Stop", again: "Try again", now: "Try now", keys: "Your devices" };
export function putRow(row, said) {
  row.classList.toggle("bad", Boolean(said.bad));
  row.querySelector(".line").hidden = said.part === undefined;
  row.querySelector("i").style.transform = `scaleX(${said.part ?? 0})`;
  const [text, button] = [row.querySelector("span"), row.querySelector("button")];
  if (text.textContent !== said.text) text.textContent = said.text;
  button.textContent = ACTS[said.act] ?? "Copy link";
  button.hidden = !said.act && !said.id;
  const skip = row.querySelector("[data-skip]");
  if (skip) skip.hidden = !said.skip;
}
export const SKIP = '<button type="button" class="does" data-skip hidden>Skip YouTube</button>'; // only for a clip that waits for YouTube

// page: what app.mjs lends. page.sheets: the owner's upload line, from manage.mjs.
export function makeFitter(page) {
  const { owner, openSheet, closeSheet, toast, chip } = page;
  const jobs = [];
  let job; // the one on screen
  let sheet;
  let toPage = kept("page", "on") === "on";
  const open = () => sheet?.isConnected;
  let helper = false; // whether the Chrome helper answered
  addEventListener("message", ({ source, origin, data }) => {
    if (source !== window || origin !== location.origin || !data?.helper) return;
    helper = true;
    const one = data.id && jobs.find((some) => some.handId === data.id);
    if (one) one.handed = data.helper;
    draw();
  });
  window.postMessage({ clipdrop: "hello" }, location.origin);
  // A clip that goes straight up from the My PC tab, see upload(). before: it isn't on YouTube yet, and still can be.
  const whyOf = (one) => (one.state === "failed" ? one.why : one.post?.why);
  const before = (one) => Boolean(one.direct && !one.landed && !one.later && !whyOf(one));
  const coming = (one) => Boolean(one.state === "reading" && one.source && one.app);
  const busy = () => jobs.some((one) => ["queued", "working"].includes(one.state) || coming(one) || one.post?.state === "goes" || before(one) || (one.landed && !one.up) || (one.later && (one.trying || !["done", "failed"].includes(one.up?.state))));
  // A phone that locks its screen stops all of it.
  let awake;
  const stayAwake = () => {
    if (busy() && !document.hidden) return void (awake ??= navigator.wakeLock?.request("screen").catch(() => undefined));
    awake?.then((lock) => lock?.release());
    awake = undefined;
  };
  document.addEventListener("visibilitychange", stayAwake);

  /* ---- work that is cut off. A phone closes the whole page when it runs short of memory, without a word ---- */
  const LOCK = "clip-drop copy"; // held while there is work, and gone with the page
  const MINE = `${LOCK} ${Math.random()}`; // each tab has its own, so two that are at work both show
  let quiet; // ends the time in which nothing else heavy runs
  let unlock;
  const sends = () => busy() || jobs.some((one) => one.landed && ["waits", "goes"].includes(one.up?.state));
  const hold = () => {
    if (!sends()) unlock = unlock?.();
    else if (!unlock) {
      unlock = () => {};
      navigator.locks?.request(MINE, () => new Promise((resolve) => (sends() ? (unlock = resolve) : resolve()))).catch(() => {});
    }
  };
  let wrote = 0;
  const forWork = () => {
    fitting(jobs.some((one) => ["queued", "working"].includes(one.state)));
    hold();
    if (!busy()) {
      quiet?.();
      if (quiet) forget("cut");
      quiet = undefined;
      return;
    }
    if (!quiet) {
      quiet = copyStarts();
      wrote = 0;
      // A closed page comes back from what the browser has stored for its address, and that can be a very old page.
      fetch(location.href, { cache: "reload" }).catch(() => {});
    }
    const mine = jobs.filter((some) => !some.direct); // the My PC tab remembers its own
    const one = mine.find((some) => some.state === "working") ?? mine.find(coming) ?? mine.find((some) => some.post?.state === "goes") ?? mine.find((some) => some.state === "queued");
    if (!one || Date.now() - wrote < 1500) return;
    wrote = Date.now();
    const { title, description, privacy, kids } = one.post ?? formOf(one);
    const leg = legOf(one);
    keep("cut", JSON.stringify({ title: titleOf(one), name: one.file?.name ?? one.source.name, source: one.source?.id, app: one.app, look: one.look, x: one.x, form: { title, description, privacy, kids }, leg, part: (leg === "up" ? one.post.part : one.part) ?? 0, clip: one.clip, size: one.file?.size ?? one.source?.size }));
  };
  addEventListener("pagehide", () => quiet && forget("cut")); // closed on purpose
  // Said on the next visit, once, with a way to start it again.
  async function wasCut(find) {
    const was = JSON.parse(kept("cut", "null"));
    const some = Object.values(left).filter((one) => !isSafe(one));
    if ((!was && !some.length) || !owner.known() && !was || busy() || document.querySelector(".sheet")) return;
    if (await elsewhere()) return; // another tab is at it
    if (!was) return wereCut(some);
    forget("cut");
    const before = JSON.parse(kept("cuts", "null"));
    const times = before?.name === was.name ? before.times + 1 : 1;
    keep("cuts", JSON.stringify({ name: was.name, times }));
    const source = was.source && find(was.source);
    const doing = { drive: "getting it from Drive", fit: "compressing", up: "uploading it to YouTube" }[was.leg];
    const { clip } = was;
    const cut = openSheet("Your clip was cut off", `<p>${PHONE ? "Your phone" : "The browser"} closed the page at ${Math.floor(was.part * 100)}%, while it was ${doing}: "${escapeHtml(was.title)}". That mostly happens when the memory runs out.</p>
<p>${was.leg === "up" ? "It may be on YouTube already, so look there first." : "Nothing was posted."} Your original is untouched.${PHONE && was.leg === "fit" && was.part > 0 ? ` ${source ? "It" : "Choose the same clip and it"} goes on from there.` : ""}${times > 1 ? ` This was time ${times} for this clip. A computer has more room for it.` : ""}</p>
<div class="act"><button type="button" class="pill w press" id="afresh">${source ? "Go on" : "Choose it"}</button><button type="button" class="pill press" id="leave">Not now</button></div>
<p class="note">${[clip ? `${clip.w} × ${clip.h}, ${Math.round(clip.fps)} fps` : "", was.size ? sizeText({ size: was.size }) : "", APPS[was.app]?.name].filter(Boolean).join(", ")}</p>`);
    cut.querySelector("#leave").onclick = closeSheet;
    cut.querySelector("#afresh").onclick = () => {
      if (source) return void pass(source, was);
      askFiles({ accept: "video/*" }, (files) => take(files, was));
    };
  }

  // The same, for clips that went straight up. The browser gives no file back by itself, so they are chosen once more.
  function wereCut(some) {
    if (new URLSearchParams(location.search).has("new")) return; // the My PC tab has the files, and says so itself
    const cut = openSheet(some.length === 1 ? "An upload was cut off" : `${some.length} uploads were cut off`, `<ul>${some.map((one) => `<li><strong>${escapeHtml(one.title)}</strong> ${one.youtube ? "is on YouTube, but its original isn't in Drive yet" : `isn't on ${one.waits ? "your page" : "YouTube"} yet`}</li>`).join("")}</ul><p>Choose the same ${some.length === 1 ? "clip" : "clips"} again, and ${some.length === 1 ? "it goes" : "they go"} on without another question. Nothing goes up twice.</p><div class="act"><button type="button" class="pill w press" id="afresh">Choose ${some.length === 1 ? "it" : "them"}</button><button type="button" class="pill press" id="leave">Forget ${some.length === 1 ? "it" : "them"}</button></div>`);
    cut.querySelector("#leave").onclick = () => {
      for (const key of Object.keys(left)) if (!isSafe(left[key])) wentOn({ key });
      closeSheet();
    };
    cut.querySelector("#afresh").onclick = () => askFiles({ accept: "video/*", multiple: true }, (files) => take(files));
  }

  // Copies stay in the browser's own storage until they are saved. What an earlier visit left there goes after some hours,
  // unless it still waits for YouTube.
  (async () => {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(SHELF);
    for await (const [name, handle] of folder) if (!Object.values(left).some((one) => one.copy === name) && Date.now() - (await handle.getFile()).lastModified > 6 * 3600e3) await folder.removeEntry(name);
  })().catch(() => {});
  addEventListener("beforeunload", (event) => busy() && event.preventDefault());

  /* ---- the work ---- */
  let worker;
  let running;
  const start = () => (worker ??= new Worker(new URL("./fit-worker.js?12", import.meta.url), { type: "module" }));
  const ask = (about, onPart = () => {}) => new Promise((resolve, reject) => {
    const one = start();
    one.onerror = (event) => {
      event.preventDefault?.();
      worker = undefined;
      reject(new Error(event.message || "the fitter did not start"));
    };
    one.onmessage = ({ data }) => {
      if (data.part !== undefined) return onPart(data);
      if (data.failed) return reject(Object.assign(new Error(data.failed), { plain: true, known: data.plain, stuck: data.stuck, detail: data.detail }));
      resolve(data);
    };
    one.postMessage(about);
  });
  // On a phone a copy is made in short pieces, each by a worker of its own, so nothing piles up in memory. A piece that
  // is done stays in the browser's storage: the same clip goes on from there, also after the page was closed.
  const alone = (about, onPart) => ask(about, onPart).finally(() => {
    worker?.terminate();
    worker = undefined;
  });
  // A busy graphics card can hand back old pictures (see `stuck` in fit-worker.js). Then the copy is made again, another way.
  async function copyOf(one, onPart, over) {
    for (let way = 0; ; way++) {
      try {
        return await copyBy(one, onPart, over, way);
      } catch (error) {
        if (!error.stuck || way === 2 || over()) throw error;
        console.warn(`the copy got stuck, and is made again another way (${way + 1})`);
        worker?.terminate(); // a fresh start for all of it
        worker = undefined;
      }
    }
  }
  async function copyBy(one, onPart, over, way) {
    const about = { file: one.file, app: one.app, how: { look: one.look, x: one.x, way } };
    if (!PHONE || way) return (await ask({ ...about, how: { ...about.how, compare: !one.direct } }, onPart)).done;
    try {
      const { plan: work } = await alone({ ...about, plan: true });
      if (work.same) return (await ask(about, onPart)).done;
      const all = work.cuts.length;
      const had = work.made.filter(Boolean).length;
      const began = performance.now();
      const tell = (n, part) => {
        const at = (n + part) / all;
        onPart({ part: at * 0.98, took: at > had / all ? ((performance.now() - began) * at) / (at - had / all) : 0 });
      };
      tell(had, 0);
      for (let n = 0, ready = had; n < all; n++) {
        if (work.made[n]) continue;
        for (let tries = 1, again = 0; ; tries++) {
          try {
            await alone({ file: one.file, work, piece: n, way: again }, ({ part }) => tell(ready, part));
            break;
          } catch (error) {
            if ((error.known && !error.stuck) || tries > 1) throw error;
            again = error.stuck ? 1 : 0;
            console.error(error.detail ?? error);
          }
        }
        ready++;
        await new Promise((resolve) => setTimeout(resolve, 60)); // the browser takes the memory back
        if (over()) return undefined; // stopped in between
      }
      const { done } = await alone({ file: one.file, work, join: true });
      return { ...done, took: performance.now() - began };
    } catch (error) {
      if (error.known) throw error;
      console.error(error.detail ?? error);
      return (await ask(about, onPart)).done; // in one go, as on a computer
    }
  }
  // Stops what is being made and clears it away.
  async function halt() {
    const old = worker;
    worker = undefined;
    if (!old) return;
    old.onmessage = ({ data }) => data.stopped && old.terminate();
    old.postMessage({ stop: true });
    setTimeout(() => old.terminate(), 1500);
  }
  let pumping = false;
  async function pump() {
    if (pumping) return;
    pumping = true;
    for (let one; (one = jobs.find((some) => some.state === "queued")); ) {
      running = one;
      const turn = (one.turn = {});
      one.state = "working";
      one.part = one.took = 0;
      draw();
      try {
        const done = await copyOf(one, ({ part, took }) => {
          if (one.turn !== turn) return;
          one.part = part;
          one.took = took;
          tick();
        }, () => one.turn !== turn);
        if (one.turn !== turn) return; // whoever ended that turn has begun a new round
        one.done = done;
        one.copy = new File([done.copy], copyName(one.file.name, one.app), { type: "video/mp4" });
        one.copyUrl = URL.createObjectURL(one.copy);
        one.state = "done";
        if (one.post) one.post.session = undefined; // that was for another copy
        if (one.auto) post(one);
        else if (!open()) toast(`Your ${APPS[one.app].name} copy is ready`);
      } catch (error) {
        console.error(error.detail ?? error);
        if (one.turn !== turn) return;
        one.state = "failed";
        one.why = error.plain ? error.message : "The copy could not be made. Reload the page and try again.";
        if (one.later) one.trying ? rest(one, one.why, { again: false }) : (one.state = "kept");
        else if (one.direct) fill();
      } finally {
        if (running === one) running = undefined;
      }
      draw();
    }
    pumping = false;
    worker?.terminate(); // gives its memory back
    worker = undefined;
  }
  // From the start again, with another crop, look or app.
  async function make(one) {
    if (one.copyUrl) URL.revokeObjectURL(one.copyUrl);
    const was = one.state;
    Object.assign(one, { copy: undefined, copyUrl: undefined, done: undefined, handed: undefined, handId: undefined, why: "", post: one.auto ? one.post : undefined, turn: undefined, state: "queued" });
    if (was === "working") {
      pumping = false; // the old round ends by itself: its turn is over
      await halt();
    }
    draw();
    pump();
  }

  /* ---- taking clips in ---- */
  // was: what a cut off clip had, to go on with.
  // to: the app that is picked at first.
  async function take(files, was, to) {
    if (!was && !to && page.beats([...files])) return; // the Tunes tab took them
    const videos = [...files].filter(isVideo);
    const others = [...files].filter((file) => !isVideo(file));
    if (others.length && !owner.known()) toast("Only videos work here");
    else if (!videos.length) {
      if (!others.length) return;
      if (!open() || !job) return page.sheets.addFiles([...also.splice(0), ...others]);
      also.push(...others); // they wait on the sheet that is there
      return draw();
    }
    if (!videos.length) return;
    // Everything that isn't on the page yet stays on the one sheet, until it is closed.
    const beside = owner.known() ? [...also, ...page.sheets.waiting(), ...others] : [];
    if (owner.known()) owner.prepare().catch(() => {}); // so Face ID opens on the tap that answers
    const fresh = videos.map(newJob);
    // Clips that were not given a place yet make room for the new ones, unless they are still on screen, one by one.
    if (!(open() && job && asksOne(job)) || to || was) clear();
    apart = Boolean(to || was);
    if (to) want = to;
    if (was) goOn(fresh[0], was);
    jobs.push(...fresh);
    job = fresh[0];
    whyNot = null;
    also = beside;
    show();
    // Clips that were cut off go on at once: the press on Upload was theirs already.
    const known = asksOne(job) ? fresh.filter((one) => left[keyOf(one.file)]) : [];
    if (known.length) {
      if (await owner.signIn(true).then(() => true, (error) => void (whyNot = { why: error.plain ? error.message : "The sign-in didn't work.", keys: owner.wantsKeys(error) }))) {
        send(known.map((one) => [one]));
        job = fresh.find((one) => jobs.includes(one) && !one.direct) ?? job; // the new ones still wait for their press
      }
      draw();
    }
    for (const one of fresh) if (!one.direct && jobs.includes(one) && !one.looks && one.state === "reading") await look(one);
  }
  // The owner's own question is only about the upload. The other apps are behind a button.
  let apart = false;
  let also = []; // other files that were picked with the clips: they go on the page with the same press
  let put = []; // and their rows, once they go
  let pressed = []; // files that got their yes, while the sign-in is still busy. What comes later needs a yes of its own
  const putPressed = () => (put = [...put, ...page.sheets.putFiles(pressed.splice(0), () => draw())]);
  const notPut = () => (also = [...pressed.splice(0), ...also]);
  const putHtml = () => put.map((one, i) => `<div class="sending" data-put="${i}"><strong>${escapeHtml(one.file.name)}</strong><div class="line"><i></i></div><div class="tail"><span role="status"></span><button type="button"></button></div></div>`).join("");
  const asksOne = (one) => owner.known() && !one.source && !apart;
  // A wide copy looks better on TikTok than a tall one with the whole clip in it, and cuts nothing off.
  const lookFor = (app) => (APPS[app]?.wide ? kept("wide-look", "blur") : kept("look", "crop"));
  const goOn = (one, { app, look, x, form }) => {
    Object.assign(one, { look, chosen: look, x, form });
    want = app;
  };
  const clear = () => jobs.filter((one) => ["ask", "reading", "failed"].includes(one.state) && !one.app).forEach(drop);
  async function look(one) {
    one.looks = true;
    try {
      // Its own worker, so a copy that is being made goes on.
      const reader = new Worker(new URL("./fit-worker.js?12", import.meta.url), { type: "module" });
      const { clip, failed } = await new Promise((resolve, reject) => {
        reader.onmessage = ({ data }) => resolve(data);
        reader.onerror = (event) => reject(new Error(event.message || "the fitter did not start"));
        reader.postMessage({ look: true, file: one.file });
      }).finally(() => reader.terminate());
      if (!jobs.includes(one)) return;
      one.clip = clip;
      one.cant = failed; // it can still go on the page as it is
    } catch (error) {
      console.error(error);
      one.cant = "This browser can't make copies. Try Chrome or Edge on a computer.";
    }
    one.looks = false;
    one.state = "ask";
    if (one.direct) return void (one.app && setOut(one)); // or straight() does, when it is this one's turn
    if (one.app) one.app === "page" ? (one.state = "kept") : one.cant ? Object.assign(one, { state: "failed", why: one.cant }) : make(one);
    draw();
  }

  /* ---- a clip that is on the page already ---- */
  function pass(file, was) {
    const waits = jobs.find((one) => one.later && !one.finished && entryOf(one) === file.id);
    if (waits) { // it was sent already, and a second one would be a second video
      job = waits;
      return show();
    }
    job = jobs.find((one) => one.source?.id === file.id);
    if (!job) {
      clear();
      job = { source: file, state: "ask", look: kept("look", "crop"), x: Number(kept("x", 0.5)), up: { id: file.id, state: "done", part: 1 } };
      jobs.push(job);
    }
    job.source = file; // as it is now
    want = "youtube";
    if (was) goOn(job, was);
    whyNot = null;
    show();
    const one = job;
    if (!one.file && one.state === "ask") one.finding = onDisk(one).catch(console.error);
  }
  // At the PC the clip's original can still be in the owner's folder. Then nothing has to come from Drive.
  // ask: whether the browser may put its own question about the folder, which it only does after a tap.
  async function onDisk(one, ask) {
    const { file, why } = await page.original(one.source, ask);
    if (one.file || one.app || !jobs.includes(one)) return;
    one.near = why;
    if (!file) return draw();
    one.disk = true;
    one.file = new File([file], one.source.name, { type: file.type || one.source.mimeType, lastModified: Number(recordedAt(one.source)) });
    one.url = URL.createObjectURL(one.file);
    await look(one); // the question stays on screen meanwhile
  }
  // The file can have gone from the folder in the meantime.
  async function redo(one) {
    if (one.source && one.disk && !(await one.file.slice(0, 1).arrayBuffer().catch(() => null))) Object.assign(one, { file: undefined, disk: false, near: "gone", clip: undefined, legs: ["drive", ...one.legs] });
    if (one.source && !one.file) pull(one);
    else if (one.cant) again(one);
    else make(one);
  }
  // It comes to this device first, in parts. They go to the browser's storage: a phone has no memory for a whole clip.
  async function pull(one) {
    const { signal } = (one.stop = new AbortController());
    Object.assign(one, { state: "reading", part: 0, why: "", held: false });
    draw();
    const { source } = one;
    const type = source.mimeType || "video/mp4";
    try {
      const { size, read } = page.sheets.inDrive(source, signal);
      const name = `from-drive ${source.id}`;
      const folder = await navigator.storage.getDirectory().then((root) => root.getDirectoryHandle(SHELF, { create: true })).catch(() => null);
      // All of it can be here still, from a time that was cut off. A part of it is never kept under this name.
      const had = await folder?.getFileHandle(name).then((there) => there.getFile()).catch(() => null);
      const whole = had?.size === size;
      const handle = whole ? null : await folder?.getFileHandle(name, { create: true }).catch(() => null);
      const out = await handle?.createWritable?.().catch(() => null);
      const parts = [];
      try {
        for (let at = whole ? size : 0, broken = 0; at < size; ) {
          let bytes;
          try {
            bytes = await read(at, Math.min(size, at + PART));
            if (!bytes.length) throw new Error("nothing came");
          } catch (error) {
            if (signal.aborted || error.held || ++broken > 5) throw error;
            await new Promise((resolve) => setTimeout(resolve, 1000 * broken));
            continue;
          }
          broken = 0;
          if (out) await out.write(bytes);
          else parts.push(new Blob([bytes]));
          at += bytes.length;
          one.part = at / size;
          tick();
          if (signal.aborted) throw new Error("stopped");
        }
        await out?.close();
      } catch (error) {
        await out?.abort().catch(() => {});
        await folder?.removeEntry(name).catch(() => {});
        throw error;
      }
      if (out || whole) one.drop = () => folder.removeEntry(name).catch(() => {});
      await arrived(one, new File(whole ? [had] : out ? [await handle.getFile()] : parts, source.name, { type, lastModified: Number(recordedAt(source)) }));
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      Object.assign(one, { state: "failed", held: Boolean(error.held), why: error.held
        ? "Google Drive won't hand over this clip right now, because it was loaded too often. If you still have it on this device, choose it. Otherwise try again tomorrow."
        : error.name === "QuotaExceededError" ? "There isn't enough free space on this device for this clip." : "The clip didn't come through from Drive. Check your connection and try again." });
      if (one.later) rest(one, one.held ? "Google Drive won't hand over this clip right now, because it was loaded too often." : one.why);
      draw();
    }
  }
  async function arrived(one, file) {
    Object.assign(one, { file, url: URL.createObjectURL(file), state: "reading", part: 1, held: false });
    draw();
    await look(one);
  }
  // A copy that went to YouTube is no longer needed here, and it is some hundred MB.
  function shed(one) {
    if (one.copyUrl) URL.revokeObjectURL(one.copyUrl);
    const name = one.done?.copy?.name ?? left[one.key]?.copy;
    one.copy = one.copyUrl = undefined;
    if (name) navigator.storage.getDirectory().then((root) => root.getDirectoryHandle(SHELF)).then((folder) => folder.removeEntry(name)).catch(() => {});
  }
  function drop(one) {
    if (!jobs.includes(one)) return;
    one.trying = undefined;
    one.stop?.abort();
    one.post?.stop?.abort(); // whoever took it away doesn't want it to arrive later
    one.turn = undefined;
    if (one.state === "working") {
      pumping = false;
      halt().then(pump);
    }
    one.drop?.();
    one.settled?.();
    if (one.url) URL.revokeObjectURL(one.url);
    if (one.direct) shed(one);
    else if (one.copyUrl) URL.revokeObjectURL(one.copyUrl);
    jobs.splice(jobs.indexOf(one), 1);
  }
  const titleOf = (one) => (one.source || one.file ? clipText(one.source ?? { name: one.file.name, createdTime: new Date(one.file.lastModified) }).title : one.post.title); // one from an earlier visit has no file here

  // The one press. It goes for every clip that was dropped with this one, and for YouTube it is the yes to the upload as well.
  let want = "youtube"; // the app that is picked on screen
  let entering = false;
  let whyNot = null; // { why, keys } when the sign-in failed
  async function go() {
    if (entering) return;
    const app = want;
    const first = job;
    const some = jobs.filter((one) => !one.app && ["ask", "reading"].includes(one.state));
    const posts = asksOne(job) || (app === "youtube" && owner.known());
    const all = asksOne(job); // straight up
    entering = true;
    whyNot = null;
    if (all) pressed = also.splice(0);
    draw();
    for (const one of some.filter((other) => other.source)) {
      await one.finding;
      if (one.near === "ask" && (owner.by !== "google" || owner.signedIn())) await onDisk(one, true).catch(console.error); // Google's window needs the tap for itself
    }
    try {
      if (posts) await owner.signIn(true); // before the work, so nothing is left to ask when it is done
      else if (some.some((one) => one.source && !one.file) && owner.known()) await owner.signIn().catch(() => {}); // Drive gives the owner more room
      page.changed();
    } catch (error) {
      console.error(error);
      whyNot = { why: error.plain ? error.message : "The sign-in didn't work.", keys: owner.wantsKeys(error) };
      notPut();
      return;
    } finally {
      entering = false;
      draw();
      if (whyNot && open()) sheet.querySelector("#fit [role=alert]")?.scrollIntoView({ block: "center" });
    }
    if (all) {
      putPressed();
      return void send(some.map((one) => [one, undefined, true])); // a cut off one too: what it says on the sheet counts
    }
    for (const one of some) {
      if (posts) {
        const { privacy, kids, description } = formOf(first);
        one.post = { ...formOf(one), privacy, kids, description, state: "ready" };
      }
      one.auto = posts;
      one.app = app;
      one.look = one.chosen ?? lookFor(app);
      one.legs = [...(one.source && !one.file ? ["drive"] : []), "fit", ...(posts ? ["up"] : [])];
      if (one.source && !one.file) {
        pull(one);
        continue;
      }
      one.wantsPage = !one.source && owner.known() && (app === "page" || toPage);
      if (app === "page") one.state = "kept";
      else if (one.cant) Object.assign(one, { state: "failed", why: one.cant });
      else if (one.clip) make(one);
    }
    draw();
    if (some.some((one) => one.wantsPage)) await addToPage(some, app === "youtube");
  }
  // What goes to YouTube with a clip.
  const formOf = (one) => (one.form ??= { title: titleOf(one), description: "", privacy: "unlisted", kids: false });
  // Straight from a tap, since Face ID and Google's window want one.
  async function addToPage(some, youtube = false) {
    const waiting = some.filter((one) => one.wantsPage && !one.up);
    for (const one of waiting) one.pageWhy = one.pageKeys = "";
    try {
      if (!owner.signedIn()) await owner.signIn(youtube && owner.by === "google"); // one window from Google for both
      page.changed();
      for (const one of waiting) one.up = page.sheets.send(one.file, () => {
        noteLink(one);
        tick();
      });
    } catch (error) {
      console.error(error);
      for (const one of waiting) stuck(one, error);
    }
    draw();
  }
  function stuck(one, error) {
    one.pageWhy = error.plain ? error.message : "The sign-in didn't work.";
    one.pageKeys = owner.wantsKeys(error);
  }
  // The clip on the page gets a link to its post, once both are up.
  async function noteLink(one) {
    if (one.later && one.up?.state === "done" && !one.entry) { // the clip is safe, and from here on YouTube has all the time it wants
      one.entry = one.up.id;
      wentOn(one, { page: one.entry });
      draw();
    }
    if (one.up?.state !== "done" || one.post?.state !== "done" || one.linked || one.post.privacy === "private") return;
    one.linked = true;
    await page.sheets.tie(one.up.id, one.post.id, one.file, one.post.tubed).then(() => one.direct && finish(one)).then(() => page.reload().catch(console.error)).catch((error) => {
      console.error(error);
      one.linked = false;
      if (one.direct || !canWait(one) || !jobs.includes(one)) return;
      const { id: youtube, tubed } = one.post;
      rest(one, "Your page couldn't be told yet."); // which tries once more at once
      wentOn(one, { youtube, tubed, session: undefined }); // known on the next visit too, or it would be a second video
      shed(one);
    });
  }

  async function post(one) {
    if (!jobs.includes(one)) return;
    if (one.later && !one.trying) return later(one); // it came to wait while its copy was being made, which is kept
    const about = one.post;
    Object.assign(about, { state: "goes", part: 0, why: "", keys: false, stop: new AbortController() });
    one.auto = false;
    draw();
    // Known on the next visit too, so that nobody sends a clip again whose answer was only lost.
    about.begun = (session) => one.direct && wentOn(one, { session, size: one.copy.size, ...copyOnShelf(one) });
    try {
      await owner.signIn(true);
      const file = await claim(one);
      if (about.stop.signal.aborted) throw new Error("stopped");
      if (one.later && !isOurs(one, file)) return passOver(one, file);
      Object.assign(about, await owner.post(one.copy, about, (part) => {
        about.part = part;
        tick();
      }, about.stop.signal), { state: "done", ...(Math.max(one.done.w, one.done.h) >= 3840 && { tubed: String(Date.now()) }) });
      if (!open()) toast("It's on YouTube");
      last = null;
      forget("full"); // it takes videos again
      if (one.later) await onTube(one);
      else if (one.direct) landed(one);
      else noteLink(one);
    } catch (error) {
      about.state = "ready";
      if (error.full || about.stop.signal.aborted || !about.session) unclaim(one); // after a broken line it may be there all the same
      if (!jobs.includes(one)) return;
      if (error.full && canWait(one)) {
        refused(one, error.full);
        for (const other of jobs.filter((some) => some === one || (before(some) && some.post?.state === "ready"))) later(other);
        if (!open()) toast("YouTube is full for now. It goes there later");
      } else if (one.later) {
        console.error(error);
        if (about.stop.signal.aborted) rest(one, "", { again: false });
        else rest(one, error.taken ? "" : error.plain ? error.message : "The connection was lost.", { again: !owner.wantsKeys(error), keys: owner.wantsKeys(error) });
      } else if (!about.stop.signal.aborted) {
        console.error(error);
        about.why = error.plain ? error.message : "The upload didn't work. Check your connection and try again.";
        about.keys = owner.wantsKeys(error);
      } else if (one.direct) return end(one);
      fill();
    }
    draw();
  }

  /* ---- straight up: one press for all of them, and nothing is asked on the way ----
     First every copy goes to YouTube, and each clip is on the page from then on. Then the originals go to Drive. */
  const how = { privacy: "unlisted", kids: false, ...JSON.parse(kept("how", "{}")) }; // how they go on YouTube
  const howText = () => `${{ unlisted: "Unlisted", public: "Public" }[how.privacy]}, ${how.kids ? "made for kids" : "not made for kids"}`;
  // What isn't finished, also after the page was closed. key: { name, title, privacy, kids, youtube, page }, the last two
  // being the ids it got so far. A clip is known by its name and its size. Also, for a video that was on its way: { session,
  // size, copy, w, h }, and for a clip that waits for YouTube: { waits, description, over }, see later().
  const left = JSON.parse(kept("left", "{}"));
  const keyOf = (file) => `${file.name}|${file.size}`;
  const wentOn = (one, news) => {
    const all = JSON.parse(kept("left", "{}")); // as it is now: another tab may have written
    if (news) all[one.key] = left[one.key] = { ...left[one.key], ...news };
    else {
      delete all[one.key];
      delete left[one.key];
    }
    keep("left", JSON.stringify(all));
  };
  addEventListener("storage", ({ key, newValue }) => { // and this one hears of it
    if (key !== "clip-drop fit left") return;
    for (const one of Object.keys(left)) delete left[one];
    Object.assign(left, JSON.parse(newValue ?? "{}"));
    recall();
    draw();
  });
  const entryOf = (one) => one.entry ?? one.up?.id ?? one.source?.id;
  const isSafe = (one) => Boolean(one?.waits && one.page); // nothing is missing but YouTube's word
  // A clip that waits can have another name on the PC than on the page.
  const jobOf = (file, key = keyOf(file)) => jobs.find((one) => one.direct && !one.finished && (one.key === key || (one.later && entryOf(one) && entryOf(one) === page.twin(file)?.id)));
  // Whether another tab of this page is at work.
  const elsewhere = async () => Boolean((await navigator.locks?.query().catch(() => null))?.held.some(({ name }) => name.startsWith(LOCK) && name !== MINE));
  const newJob = (file) => ({ file, url: URL.createObjectURL(file), state: "reading", look: kept("look", "crop"), x: Number(kept("x", 0.5)) });
  // key: what the clip is known by, when its file goes up under another name.
  // anew: it was picked and sent again, so what is on the screen now counts, unless its video is there already.
  async function straight(one, key = keyOf(one.file), anew = false) {
    const { file } = one;
    const was = left[key];
    const twin = page.twin(file);
    const title = one.form?.title.trim() || titleOf(one);
    const named = twin?.name ?? (title === titleOf(one) ? file.name : nameFor(file, title)); // on the page it has its name, see goUp()
    Object.assign(one, { direct: true, key, app: "youtube", auto: true, wantsPage: true, legs: ["fit", "up"], why: "" });
    one.post = { title, description: "", privacy: how.privacy, kids: how.kids, state: "ready", ...(was && { title: was.title, description: was.description ?? "", privacy: was.privacy, kids: was.kids, id: was.youtube, tubed: was.tubed }) };
    if (twin && postId(twin) && !was) {
      page.sheets.relight(file);
      return void Object.assign(one, { state: "kept", landed: true, finished: true, entry: twin.id });
    }
    const name = was?.name ?? named;
    if (name !== file.name) one.file = new File([file], name, { type: file.type, lastModified: file.lastModified });
    left[key] ??= { name, title, privacy: how.privacy, kids: how.kids };
    wentOn(one, { waits: undefined });
    if (was?.session && !was.youtube) { // it may have got there when the page was closed
      const made = await owner.arrived(was.session, was.size).catch(console.error);
      if (!jobs.includes(one)) return;
      if (made) {
        was.youtube = made.id;
        was.tubed = tubedOf(was);
        Object.assign(one.post, made, { tubed: was.tubed });
      }
    }
    if (was?.youtube) {
      Object.assign(one, { state: "kept", entry: was.page, linked: Boolean(was.page) });
      one.post.state = "done";
      return landed(one, true);
    }
    if (was && anew) {
      const news = { title, description: "", privacy: how.privacy, kids: how.kids };
      Object.assign(one.post, news);
      one.file = named === file.name ? file : new File([file], named, { type: file.type, lastModified: file.lastModified }); // its name is its title on the page
      wentOn(one, { name: named, ...news });
    }
    if (full()) return later(one);
    if (one.state === "reading") return one.looks ? undefined : look(one);
    setOut(one);
  }
  // Clips from the My PC tab: [{ file, key }]. anew: picked there, and not by "Go on".
  function upload(items, anew) {
    const some = items.map(({ file, key }) => [newJob(file), key, anew]);
    jobs.push(...some.map(([one]) => one));
    send(some);
  }
  async function send(some) {
    for (const [one, key = keyOf(one.file)] of some) {
      const same = jobs.find((other) => other !== one && other === jobOf(one.file, key)) ?? jobs.find((other) => other !== one && other.direct && !other.finished && other.key === key);
      const over = same && saidOf(same).bad; // that one got stuck: its file may be gone, and this one goes on from there
      if (over) drop(same);
      if (over && job === same) job = one;
      if (same && !over) { // it's on its way already, and a second one would be a second video
        drop(one);
        if (job === one) job = same;
      } else Object.assign(one, { direct: true, key, post: { state: "ready" } }); // seen as waiting at once
    }
    draw();
    for (const [one, key, anew] of some) if (jobs.includes(one)) await straight(one, key, anew);
    draw();
  }
  // HDR, or a kind of video this browser can't open: YouTube can, so it gets the clip itself.
  function asItIs(one) {
    const { w, h } = one.clip ?? {};
    const copy = new File([one.file], one.file.name, { type: one.file.type || "video/mp4" });
    Object.assign(one, { cant: "", state: "done", copy, copyUrl: URL.createObjectURL(copy), done: { w, h, same: true } });
    post(one);
  }
  function setOut(one) {
    if (one.later && !one.trying) return void (one.state = "kept");
    if (one.clip?.hdr || (one.cant && !one.cant.includes("can't be read"))) return asItIs(one);
    if (one.cant) {
      if (one.later) return rest(one, one.cant, { again: false });
      Object.assign(one, { state: "failed", why: one.cant });
      fill();
      draw();
    } else make(one);
  }
  async function landed(one, before = false) {
    wentOn(one, { youtube: one.post.id, tubed: one.post.tubed });
    try {
      if (before) one.entry ??= await owner.holds(one.post.id); // from another visit, whose answer may have got lost
      one.entry ??= await page.sheets.begin(one.file, one.post.id, one.post.tubed)?.catch(async (error) => (await owner.holds(one.post.id)) ?? Promise.reject(error));
      if (one.entry) {
        one.linked = true;
        wentOn(one, { page: one.entry });
        page.reload().catch(console.error);
      }
    } catch (error) {
      console.error(error); // then it gets there with the original
    }
    one.landed = true;
    shed(one);
    fill();
    draw();
  }
  // The originals, once nothing is on its way to YouTube any more.
  function fill() {
    if (jobs.some(before)) return;
    for (const one of jobs.filter((some) => some.direct && (some.landed || some.later) && !some.up)) {
      one.up = page.sheets.send(one.file, () => {
        if (one.landed && one.entry && one.up?.state === "done") finish(one);
        else noteLink(one);
        tick();
      }, one.entry);
    }
  }
  function finish(one) {
    if (one.finished || !jobs.includes(one)) return; // its original can still be on its way after the clip was taken away
    one.finished = true;
    if (one.post) one.post.why = "";
    one.trying = undefined;
    one.settled?.();
    wentOn(one);
    if (!open()) drop(one);
    draw();
  }
  // Stopped before it was on YouTube: nothing of it is anywhere.
  function end(one) {
    if (!jobs.includes(one)) return;
    drop(one); // with its copy, which is known by what comes off the list next
    wentOn(one);
    fill();
    if (job === one) {
      job = jobs.find((some) => some.direct);
      if (!job && open()) return also.length ? choose() : closeSheet(); // files can still wait for a yes
    }
    draw();
  }
  // How it is going with such a clip: { text, part, act }. act is what its button does: "stop", "again", "keys" or nothing.
  function saidOf(one) {
    if (one.later && !one.trying && !one.finished) return saidOfLater(one);
    const why = whyOf(one);
    if (why) return { text: why, act: one.post.keys ? "keys" : "again", bad: true };
    if (one.finished) return { text: "On your page and YouTube", id: one.entry ?? one.up?.id };
    if (one.landed) {
      const { state, part = 0 } = one.up ?? {};
      return state === "failed" ? { text: `It's on YouTube. The original isn't in Drive yet: ${one.up.why}`, act: "again", bad: true }
        : { text: `On YouTube. Original to Drive, ${Math.floor((state === "done" ? 1 : part) * 100)}%`, part: state === "done" ? 1 : part, id: one.entry };
    }
    if (one.post.state === "done") return { text: "On YouTube", part: 1 };
    if (["reading", "ask", "queued", "kept"].includes(one.state) && !coming(one)) return { text: "Waiting", part: 0, act: "stop" };
    const { short, bar } = going(one);
    return { text: one.post.state === "goes" ? short.replace("Uploading", "To YouTube") : short, part: bar, act: "stop" };
  }
  // From a tap.
  function act(one) {
    const { act: what } = saidOf(one);
    if (what === "stop") one.post.state === "goes" ? one.post.stop.abort() : stop(one);
    else if (what === "now") sendLater(one);
    else if (what === "keys") {
      window.open("keys/", "_blank");
      one.post.keys = false; // once this device is let in over there, the same button tries again
      tick();
    } else if (one.landed || one.later) retry(one);
    else if (one.state === "failed") {
      if (one.clip) return void make(one);
      Object.assign(one, { state: "reading", why: "", cant: "" });
      draw();
      look(one);
    } else if (what) post(one);
    else copyLink(saidOf(one).id);
  }
  const copyLink = (id) => navigator.clipboard.writeText(page.link(id)).then(() => toast(page.rough(id) ? "Link copied. The sharp version may need a few more minutes" : "Link copied"), () => toast("Your browser didn't let me copy it"));

  /* ---- clips that wait for YouTube ----
     Once it takes no more videos, the originals go to Drive and so on the page, and the uploads wait: over a closed page
     too, on this device. One of them asks again when it is time, and the others follow when that one was taken.
     Only clips the owner pressed Upload for get on this list. */
  let device; // a name for this browser, so that two of them don't send the same clip
  const deviceName = () => {
    device ??= kept("device", "") || crypto.randomUUID().slice(0, 8);
    keep("device", device);
    return device;
  };
  const LONG = 10 * 60e3; // until one that failed for another reason is tried again, longer each time
  let last = null; // { why, tries, until }, for a browser that keeps nothing
  const lastTime = () => JSON.parse(kept("full", JSON.stringify(last)));
  const full = () => lastTime()?.until > Date.now();
  function refused(one, why) {
    if (full() && !one.trying) return; // two were on their way at once
    const was = lastTime();
    const tries = was?.why === why ? was.tries + 1 : 0;
    last = { why, tries, until: nextTry(why, tries, Date.now()) };
    keep("full", JSON.stringify(last));
  }
  const tubedOf = ({ w, h }) => (Math.max(w, h) >= 3840 ? String(Date.now()) : undefined);
  const copyOnShelf = ({ done }) => (done?.copy ? { copy: done.copy.name, size: done.copy.size, w: done.w, h: done.h } : {});
  const fromShelf = async ({ copy, size } = {}) => {
    const file = copy && (await navigator.storage.getDirectory().then((root) => root.getDirectoryHandle(SHELF)).then((folder) => folder.getFileHandle(copy)).then((there) => there.getFile()).catch(() => null));
    return file?.size === size ? file : null;
  };
  // Its original is in Drive, or goes there.
  const canWait = (one) => Boolean(one.direct || (one.source ? owner.can(one.source.id) : one.wantsPage));
  function later(one) {
    const { title, description, privacy, kids } = one.post;
    if (!one.direct) { // from a clip's own sheet, or with a choice of its own
      const { name, size } = one.file && !one.source ? one.file : one.source;
      Object.assign(one, { key: `${name}|${size}`, entry: one.source?.id, over: postId(one.source ?? {}), linked: false, legs: ["fit", "up"] });
      left[one.key] = { name };
    }
    if (one.copyUrl) URL.revokeObjectURL(one.copyUrl);
    one.stop = undefined;
    // One that is being made or read just now is let finish: its copy is wanted later.
    const making = one.state === "working" || one.looks;
    Object.assign(one, { direct: true, later: true, trying: undefined, auto: making, seen: true, source: undefined, copyUrl: undefined, state: making ? one.state : "kept" });
    wentOn(one, { waits: true, title, description, privacy, kids, over: one.over || undefined, page: one.entry, session: one.post.session, ...copyOnShelf(one) });
    one.settled?.();
    if (one.up) noteLink(one);
    else fill();
    draw();
  }
  // Something else went wrong with one of them. The others go first.
  function rest(one, why, { again = true, keys = false } = {}) {
    one.rests = (one.rests ?? 0) + 1;
    one.notBefore = again ? Date.now() + Math.min(24, 2 ** (one.rests - 1)) * LONG : Infinity; // Infinity: on another visit, or with a press
    Object.assign(one.post, { why, keys, state: one.post.id ? "done" : "ready" });
    later(one);
  }
  function saidOfLater(one) {
    const { state, part = 0, why } = one.up ?? {};
    if (state === "failed") return { text: `The original isn't in Drive yet: ${why}`, act: "again", bad: true };
    if (state !== "done") return { text: `Original to Drive, ${Math.floor(part * 100)}%. YouTube later`, part };
    if (one.post.id) return { text: "On YouTube. Your page gets it from there later", act: "now" };
    if (one.post.keys) return { text: `On your page. ${one.post.why}`, act: "keys", skip: true };
    return { text: one.tap ? "On your page. Press Try now to send it to YouTube" : one.post.why ? `On your page, not on YouTube yet. ${one.post.why}` : "On your page. Goes to YouTube later", act: "now", skip: true };
  }
  function skip(one) {
    end(one);
    toast("It stays on your page");
  }
  // The clip was deleted here.
  const gone = (id) => jobs.filter((one) => one.app === "youtube" && !one.finished && entryOf(one) === id).forEach((one) => { // a copy for TikTok stays
    if (one.up && !["done", "failed"].includes(one.up.state)) page.sheets.halt(one.up);
    end(one);
  });
  // Those from an earlier visit or another tab, and an end to those that another tab has finished, skipped or deleted.
  function recall() {
    for (const one of jobs.filter((some) => some.later && !some.finished && !left[some.key])) drop(one);
    if (job && !jobs.includes(job)) {
      job = jobs.find((one) => one.direct);
      if (!job && open()) closeSheet();
    }
    for (const [key, was] of Object.entries(left)) {
      if (!isSafe(was) || jobs.some((one) => one.key === key)) continue;
      const { title, description = "", privacy, kids, youtube: id, tubed, page: entry, over, session } = was;
      jobs.push({ key, direct: true, later: true, seen: true, state: "kept", app: "youtube", look: kept("look", "crop"), x: 0.5, legs: ["fit", "up"], entry, over, up: { id: entry, state: "done", part: 1 }, post: { title, description, privacy, kids, id, tubed, session, state: id ? "done" : "ready" } });
    }
  }
  // One device at a time. Gives the clip as Drive has it now, or nothing for one that isn't there yet.
  async function claim(one) {
    const id = entryOf(one) ?? page.twin(one.file)?.id;
    if (!id || !owner.can(id)) return undefined;
    try {
      const file = await owner.claim(id, deviceName());
      one.claimed = id;
      return file;
    } catch (error) {
      if (one.later || error.taken) throw error;
      console.error(error); // what is pressed goes up all the same
    }
  }
  function unclaim(one) {
    if (one.claimed) owner.note(one.claimed, { posting: null }).catch(console.error);
    one.claimed = undefined;
  }
  // Another device may have sent it meanwhile, or the clip may be gone.
  const isOurs = (one, file) => !file || (!file.trashed && (!postId(file) || postId(file) === one.over));
  function passOver(one, file) {
    if (file.trashed) return end(one);
    finish(one);
    page.reload().catch(console.error);
  }
  // It is on YouTube, and the clip on the page hears of it.
  async function onTube(one) {
    const { id, tubed, privacy } = one.post;
    wentOn(one, { youtube: id, tubed, session: undefined });
    shed(one);
    if (privacy === "private") return finish(one);
    await noteLink(one);
    if (!one.finished && jobs.includes(one)) rest(one, "Your page couldn't be told yet.");
  }
  async function goUp(one, pressed) {
    const trying = (one.trying = {});
    const over = () => one.trying !== trying;
    Object.assign(one, { why: "", cant: "", notBefore: 0, tap: false, state: "reading" });
    Object.assign(one.post, { why: "", keys: false });
    draw();
    const settled = new Promise((resolve) => (one.settled = resolve));
    try {
      await owner.signIn(true);
      if (over()) return;
      const was = left[one.key];
      Object.assign(one.post, { session: was.session, id: was.youtube ?? one.post.id, tubed: was.tubed ?? one.post.tubed }); // another tab may have begun it, or got it there
      if (one.post.id) return void (await onTube(one));
      const file = await owner.now(one.entry);
      if (over()) return;
      if (!isOurs(one, file)) return passOver(one, file);
      if (file.name && file.name !== was.name) one.post.title = clipText(file).title; // renamed while it waited
      const copy = await fromShelf(was);
      if (over()) return;
      if (copy) {
        Object.assign(one, { state: "done", done: { copy, w: was.w, h: was.h }, copy: new File([copy], copyName(was.name, "youtube"), { type: "video/mp4" }) });
        post(one); // where one was on its way before, this first asks what became of it
        return void (await settled);
      }
      const made = was.session && (await owner.arrived(was.session, was.size));
      if (over()) return;
      if (made) {
        Object.assign(one.post, made, { state: "done", tubed: tubedOf(was) });
        return void (await onTube(one));
      }
      one.post.session = undefined; // that was for the copy that is gone
      // It is made again: from the clip as it was dropped, from the clip folder, or else from Drive.
      one.auto = true;
      const source = page.entry(one.entry) ?? { id: one.entry, name: was.name, size: one.key.slice(one.key.lastIndexOf("|") + 1), mimeType: "video/mp4", createdTime: Date.now() };
      const here = (await one.file?.slice(0, 1).arrayBuffer().then(() => one.file, () => null)) ?? (await page.original(source).catch(() => ({}))).file;
      if (over()) return;
      if (here) {
        one.file = new File([here], source.name, { type: here.type || source.mimeType, lastModified: Number(recordedAt(source)) });
        look(one);
      } else if (PHONE && !pressed) { // hundreds of MB, and not everywhere is Wi-Fi
        one.tap = true;
        rest(one, "", { again: false });
      } else {
        Object.assign(one, { source, legs: ["drive", "fit", "up"] });
        pull(one);
      }
      await settled;
    } catch (error) {
      if (over()) return;
      console.error(error);
      rest(one, error.plain ? error.message : "The connection was lost.", { again: !owner.wantsKeys(error), keys: owner.wantsKeys(error) });
    } finally {
      one.settled = undefined;
      draw();
    }
  }
  // Sends what waits, one after the other, and in one tab only. pressed: the one whose Try now it was.
  let sendingLater = false;
  async function sendLater(pressed) {
    recall();
    if (sendingLater) return pressed && toast("One is on its way already");
    // Without a press nobody is asked for Face ID, no graphics card is taken from a game, and new uploads go first.
    const next = () => (full() || !navigator.onLine || !(owner.by === "pc" || owner.signedIn()) || jobs.some(before) ? undefined
      : jobs.find((one) => one.later && !one.finished && one.up?.state === "done" && !(one.notBefore > Date.now()) && !one.looks && one.state === "kept" && ((!document.hidden && (PHONE || document.hasFocus())) || left[one.key]?.copy)));
    if (!owner.known() || !(pressed ?? next())) return;
    sendingLater = true;
    try {
      const all = async (lock) => {
        if (lock === null) return void (pressed && toast("Another tab is sending one right now"));
        for (let one = pressed ?? next(); one; one = next()) await goUp(one, one === pressed);
      };
      await (navigator.locks ? navigator.locks.request("clip-drop later", { ifAvailable: true }, all) : all());
    } finally {
      sendingLater = false;
    }
  }
  setInterval(() => sendLater(), 60e3);
  addEventListener("online", () => sendLater());
  addEventListener("focus", () => sendLater()); // the game can be on the other screen, with this page in sight all the time
  document.addEventListener("visibilitychange", () => document.hidden || sendLater());
  // Their lines on the sheet to add clips, where they are found again on a phone.
  let list;
  function showLater(place) {
    recall();
    list = { place, html: "" };
    tickLater();
  }
  function tickLater() {
    if (!list?.place.isConnected) return;
    const some = jobs.filter((one) => one.later && !one.finished);
    const html = some.length ? `<h3>Waiting for YouTube</h3><div class="ups">${some.map((one) => upRow(one)).join("")}</div>${laterNote()}` : "";
    if (html !== list.html) {
      list.html = list.place.innerHTML = html;
      wireUps(list.place);
    }
    for (const row of list.place.querySelectorAll("[data-up]")) if (jobs[row.dataset.up]) putRow(row, saidOf(jobs[row.dataset.up]));
  }
  const laterNote = () => {
    const at = full() && new Date(lastTime().until).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    const alone = owner.by === "pc"; // any other device comes back in only with a press
    return `<p class="note">YouTube takes only so many videos a day. ${alone || owner.signedIn() ? `These go there by themselves while this page is open${at ? `, and the next try is at ${at}` : ""}. If you close it, ${alone ? "they go on" : "press Try now"} when you open it again.` : `Press Try now${at ? ` after ${at}` : ""} to send them.`}</p>`;
  };

  /* ---- the screen ---- */
  // While a phone works on a clip, one picture of it takes the place of the film, which would need a decoder and its memory.
  const stillFor = (one) => PHONE && making(one) && one.still;
  function grab(film, one) {
    if (!PHONE || one.still || !film.videoWidth || film.readyState < 2) return;
    const w = Math.min(800, film.videoWidth);
    const board = Object.assign(document.createElement("canvas"), { width: w, height: Math.round((w * film.videoHeight) / film.videoWidth) });
    board.getContext("2d").drawImage(film, 0, 0, board.width, board.height);
    one.still = board.toDataURL("image/jpeg", 0.8);
  }
  const frame = (one) => {
    const wide = one.clip ? `${one.clip.w} / ${one.clip.h}` : "16 / 9";
    const tall = APPS[one.app]?.tall;
    const blurred = tall && one.clip && tooWide(one.clip) && one.look === "blur" && !APPS[one.app].wide;
    const cropped = tall && one.clip && tooWide(one.clip) && one.look === "crop";
    const shape = blurred ? "9 / 16" : wide;
    return `<div class="shot${blurred ? " tall" : ""}" style="--shape:${shape};--kept:${one.clip ? keptWidth(one.clip) : 1}">${blurred ? "<canvas width=\"27\" height=\"48\" aria-hidden=\"true\"></canvas>" : ""}${stillFor(one) ? `<img src="${escapeHtml(stillFor(one))}" alt="">` : one.url ? `<video src="${one.url}" muted loop playsinline autoplay aria-label="Your clip"></video>` : one.source && page.still(one.source, 800) ? `<img src="${escapeHtml(page.still(one.source, 800))}" alt="">` : ""}${cropped ? `<div class="keep" role="slider" tabindex="0" aria-label="What stays in the picture" aria-valuemin="0" aria-valuemax="100"></div>` : ""}</div>`;
  };
  const tweak = (one) => (APPS[one.app]?.tall && one.clip && tooWide(one.clip) && !one.post && ["queued", "working", "done"].includes(one.state)
    ? `<div class="pick"><button type="button" data-look="crop" aria-pressed="${one.look === "crop"}">Fill the screen</button><button type="button" data-look="blur" aria-pressed="${one.look === "blur"}">Whole picture</button></div>${one.look === "crop" ? `<p class="note">Cuts off ${Math.round(100 - keptWidth(one.clip) * 100)}% of the width. Drag the bright part to choose what stays.</p>` : APPS[one.app].wide ? `<p class="note">Nothing is cut off. TikTok shows it wide, with black above and below.</p>` : ""}` : "");
  const many = () => (jobs.length > 1 && !job.direct ? `<div class="jobs">${jobs.map((one, i) => one.direct ? "" : `<button type="button" data-job="${i}" aria-pressed="${one === job}"><strong>${escapeHtml(titleOf(one))}</strong><span></span></button>`).join("")}</div>` : "");
  const pageLine = (one) => (one.wantsPage ? `<div class="sending" id="onpage"><strong>The original, on your page</strong><div class="line"><i></i></div><div class="tail"><span></span><button type="button" id="again"></button></div></div>` : "");

  const formHtml = ({ title, description, privacy, kids }, alone = true) => `${alone ? `<label for="posttitle">Title on YouTube</label><input type="text" id="posttitle" maxlength="100" value="${escapeHtml(title)}" autocomplete="off">` : `<p class="note">On YouTube each clip gets its own title.</p>`}
<div class="pick three" role="group" aria-label="Who can see it on YouTube">${Object.entries(SEEN).map(([value, name]) => `<button type="button" data-seen="${value}" aria-pressed="${privacy === value}">${name}</button>`).join("")}</div>
<details class="extra"${description ? " open" : ""}><summary>Description</summary><textarea id="about" aria-label="Description on YouTube" maxlength="1600">${escapeHtml(description)}</textarea></details>
<label class="tick"><input type="checkbox" id="kids"${kids ? " checked" : ""}> This video is made for kids</label>`;
  const certify = (press) => `<p class="note">By clicking "${press}", you certify that the content you are uploading complies with the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener">YouTube Terms of Service</a>, including its Community Guidelines. Please be sure not to violate others' copyright or privacy rights. <a href="privacy.html" target="_blank">Privacy</a></p>`;
  const whyHtml = (about) => (about?.why ? `<p class="note bad" role="alert">${escapeHtml(about.why)}${about.keys ? ' <a href="keys/" target="_blank">Your devices</a>' : ""}</p>` : "");

  const upBody = (one) => {
    const some = jobs.filter((other) => !other.app).length;
    const all = some + also.length;
    return `<div class="up">${frame(one)}</div>${one.cant ? `<p class="note">${one.cant.includes("can't be read") ? escapeHtml(one.cant) : "This browser can't make a copy of this clip, so YouTube gets the clip itself."}</p>` : ""}
<label for="posttitle">Title</label><input type="text" id="posttitle" maxlength="100" value="${escapeHtml(formOf(one).title)}" autocomplete="off">
${howHtml()}
${pressed.length + also.length ? `<h3>Also going on your page</h3>${waitingHtml(pressed, false)}${waitingHtml(also)}` : ""}${whyHtml(whyNot)}
<div class="act"><button type="button" class="pill w press" id="start"${entering || (some < 2 && !also.length && one.cant?.includes("can't be read")) ? " disabled" : ""}>${entering ? "One moment" : all > 1 ? `Upload all ${all}` : "Upload"}</button><button type="button" class="pill press" id="others">Other apps</button></div>${certify("Upload")}`;
  };
  const howHtml = () => `<div class="pick" role="group" aria-label="Who can see it on YouTube">${["unlisted", "public"].map((value) => `<button type="button" data-how="${value}" aria-pressed="${how.privacy === value}">${SEEN[value]}</button>`).join("")}</div><label class="tick"><input type="checkbox" id="howkids"${how.kids ? " checked" : ""}> Made for kids</label>`;
  // Its buttons, on whichever sheet they are.
  function wireHow(place, then = () => {}) {
    const save = () => {
      keep("how", JSON.stringify(how));
      then();
    };
    for (const button of place.querySelectorAll("[data-how]")) button.onclick = () => {
      how.privacy = button.dataset.how;
      for (const one of place.querySelectorAll("[data-how]")) one.setAttribute("aria-pressed", one === button);
      save();
    };
    const box = place.querySelector("#howkids");
    if (box) box.onchange = () => {
      how.kids = box.checked;
      save();
    };
  }
  const upRow = (one) => `<div class="sending" data-up="${jobs.indexOf(one)}"><strong>${escapeHtml(one.post.title ?? titleOf(one))}</strong><div class="line"><i></i></div><div class="tail"><span role="status"></span><button type="button"></button>${SKIP}</div></div>`;
  const wireUps = (place) => {
    for (const row of place.querySelectorAll("[data-up]")) {
      row.querySelector("button").onclick = () => { act(jobs[row.dataset.up]); };
      row.querySelector("[data-skip]").onclick = () => { skip(jobs[row.dataset.up]); };
    }
  };
  // All that went straight up, one under the other.
  const upsBody = () => {
    const ups = jobs.filter((one) => one.direct);
    return `<div class="ups">${putHtml()}${ups.map(upRow).join("")}</div>${ups.some((one) => one.later && !one.finished) ? laterNote() : ""}<p class="note"${ups.every((one) => one.finished || (one.later && !one.trying && one.up?.state === "done")) && ups.some((one) => !one.finished) ? " hidden" : ""}>${ups.every((one) => one.finished) && put.every((one) => one.state === "done") ? ups.some((one) => one.post.tubed) ? "All done. YouTube is still making the sharp version, so give it a few minutes before you share." : "All done. Your friends can watch now." : "Keep this page open until it's done. You can close this window meanwhile."}</p><div class="act"><button type="button" class="pill press" id="more">Add more</button></div>`;
  };
  function askBody(one) {
    const some = jobs.filter((other) => !other.app).length;
    const mine = owner.known();
    if (one.cant && mine && !one.source) want = "page";
    if (want === "page" && (!mine || one.source)) want = "youtube";
    const apps = [["youtube", "YouTube"], ["tiktok", "TikTok"], ["instagram", "Instagram"], ...(mine && !one.source ? [["page", "Just my page"]] : [])];
    const posts = want === "youtube" && mine;
    const press = posts ? "Compress and upload to YouTube" : want === "page" ? "Put it on my page" : `Compress for ${APPS[want].name}`;
    const from = !one.source ? "" : one.disk ? "It's made from the original on this PC, so nothing comes from Drive. " : one.file ? "" : {
      ask: `Your browser may ask to look in your clip folder first. If the clip isn't there, ${sizeText(one.source)} come from Drive. `,
      gone: `The clip isn't in your clip folder on this PC, so ${sizeText(one.source)} come from Drive first. `,
      unset: `${sizeText(one.source)} come from Drive first. Choose your clip folder under My PC, and clips that are still on this PC are used from there. `,
    }[one.near] ?? `${sizeText(one.source)} come from Drive first${PHONE ? ", so use Wi-Fi" : ""}. `;
    const after = { youtube: mine ? "" : "The copy is made on this device. Nothing is uploaded.", page: "It goes up as it is.", tiktok: "You get a copy to save and post on TikTok, with the whole clip in it unless you choose otherwise.", instagram: "You get a tall copy to save and post on Instagram." }[want];
    return `${one.source ? "" : frame(one)}${some > 1 ? `<h3>Where are these ${some} clips going?</h3>` : ""}
<div class="pick apps${apps.length}" role="group" aria-label="Where is it going?">${apps.map(([id, name]) => `<button type="button" data-app="${id}" aria-pressed="${want === id}"${one.cant && id !== "page" ? " disabled" : ""}>${name}</button>`).join("")}</div>
${one.cant ? `<p class="note bad">${escapeHtml(one.cant)}</p>` : ""}${posts ? formHtml(formOf(one), some < 2) : ""}
${!one.source && mine && want !== "page" ? `<label class="tick"><input type="checkbox" id="too"${toPage ? " checked" : ""}> Put the original on my page too</label>` : ""}
${from || after || postId(one.source ?? {}) ? `<p class="note">${from}${after}${posts && postId(one.source ?? {}) ? " It is on YouTube already: this upload takes that one's place in the player." : ""}</p>` : ""}${posts ? certify(press) : ""}${whyHtml(whyNot)}
<div class="act"><button type="button" class="pill w press" id="start"${entering || (one.cant && want !== "page") ? " disabled" : ""}>${entering ? "One moment" : press}</button></div>`;
  }
  function doneBody(one) {
    const { w, h, card, same, close } = one.done;
    const less = one.copy.size < one.file.size ? ` instead of ${sizeText(one.file)}` : "";
    const how = same ? `. ${APPS[one.app].name} takes this clip as it is, so its picture wasn't compressed` : card ? ", made on your graphics card" : "";
    // From the worst of five moments, before the app compresses it again. 40 dB and up is very hard to tell apart by eye.
    const kept = close ? ` Checked against your clip: ${close >= 40 ? "very hard to tell apart" : close >= 35 ? "close, with a little fine detail lost" : "some fine detail is lost"} (${Math.round(close)} dB).` : "";
    const facts = `<p class="note">${w ? `${w} × ${h}, ` : ""}${sizeText(one.copy)}${less}${how}.${kept}</p>`;
    const save = `<a class="pill press" id="keepit" href="${one.copyUrl}" download="${escapeHtml(one.copy.name)}">${icon("down")}Save the copy</a>`;
    if (one.app !== "youtube" || !owner.known()) {
      const { open: address, site, hint, hd, desk } = WHERE[one.app];
      const hand = PHONE && navigator.canShare?.({ files: [one.copy] });
      if (helper && one.app === "tiktok") {
        const said = {
          goes: "TikTok Studio is opening in a new tab. Keep this page open until your clip is there. If TikTok asks you to sign in, do that and the clip follows.",
          given: "TikTok Studio has your clip. Check it there and press Post.",
          failed: "TikTok Studio didn't open. Save the copy and drop it there yourself.",
        }[one.handed] ?? "Opens TikTok Studio with this clip already in it. You check it there and press Post.";
        return `${facts}<p role="status">${said}</p><p class="note">${desk}</p><div class="act"><button type="button" class="pill w press" id="intotiktok">${one.handed ? "Open it again" : "Put it in TikTok Studio"}</button>${save}</div>`;
      }
      return `${facts}<p>${hand ? `Share it to ${site}, or save it first.` : `Saves the copy and opens ${site}: ${hint}.`}</p>${hd && PHONE ? `<p>${hd}</p>` : desk && !PHONE ? `<p class="note">${desk}</p>` : ""}<div class="act">${hand ? `<button type="button" class="pill w press" id="share">Share it</button>` : `<button type="button" class="pill w press" id="go" data-to="${address}">Save and open ${site}</button>`}${save}</div>${CHROME && one.app === "tiktok" ? HOW : ""}`;
    }
    one.post ??= { ...formOf(one), state: "ready" };
    const { state, privacy, id, channel } = one.post;
    if (state === "done") return `<p>It's on YouTube${channel ? `, on ${escapeHtml(channel)}` : ""}, ${SEEN[privacy].toLowerCase()}. YouTube may need a while before it shows 4K.</p>${facts}<div class="act"><a class="pill w press" href="https://youtu.be/${escapeHtml(id)}" target="_blank" rel="noopener">Open on YouTube</a>${save}</div>`;
    return `${facts}${formHtml(one.post)}${whyHtml(one.post)}${certify("Upload to YouTube")}<div class="act"><button type="button" class="pill w press" id="upload">Upload to YouTube</button>${save}</div>`;
  }
  // One line for all of it: from Drive, compressing, uploading.
  const HEAVY = { drive: 3, fit: 4, up: 3 };
  const legOf = (one) => (coming(one) ? "drive" : one.post?.state === "goes" ? "up" : "fit");
  const making = (one) => coming(one) || ["queued", "working"].includes(one.state) || one.post?.state === "goes";
  const goingHtml = () => `<div class="sending" id="making"><strong></strong><div class="line"><i></i></div><div class="tail"><span role="status"></span><button type="button" id="stop">Stop</button></div></div><p class="note">${job.disk ? "Made from the original on this PC. " : ""}Keep this page open until it's done.</p>`;
  function going(one) {
    const leg = legOf(one);
    const legs = one.legs?.includes(leg) ? one.legs : [leg];
    const part = (leg === "up" ? one.post.part : one.part) ?? 0;
    const sum = (some) => some.reduce((all, name) => all + HEAVY[name], 0);
    const at = legs.indexOf(leg);
    const full = `${Math.floor(part * 100)}%`;
    return {
      bar: (sum(legs.slice(0, at)) + HEAVY[leg] * part) / sum(legs),
      title: { drive: "Getting the clip from Drive", fit: `Compressing for ${APPS[one.app].name}`, up: "Uploading to YouTube" }[leg],
      text: [legs.length > 1 ? `Step ${at + 1} of ${legs.length}` : "", leg === "drive" ? `${full} of ${sizeText(one.source)}` : leg === "up" ? `${full} of ${sizeText(one.copy)}` : one.state === "queued" ? "waiting for the one before it" : [full, leftText(part, one.took ?? 0)].filter(Boolean).join(", ")].filter(Boolean).join(": "),
      short: `${{ drive: "From Drive", fit: "Compressing", up: "Uploading" }[leg]}, ${full}`,
    };
  }
  const body = (one) => (!one.direct && ["ask", "reading"].includes(one.state) && !one.app && asksOne(one) ? upBody(one) : `${bodyOf(one)}${one.direct ? "" : putHtml()}${also.length ? `<h3>Not on your page yet</h3>${waitingHtml(also)}<div class="act"><button type="button" class="pill press" id="putalso">${putText(also)}</button></div>` : ""}`);
  function bodyOf(one) {
    if (one.direct) return upsBody();
    if (making(one)) return `${frame(one)}${one.post ? "" : tweak(one)}${goingHtml()}${pageLine(one)}`;
    if (one.state === "reading") return `${frame(one)}<p class="note">Reading the clip</p>`;
    if (one.state === "ask") return askBody(one);
    if (one.state === "kept") return `${frame(one)}${pageLine(one)}<div class="act"><button type="button" class="pill w press" id="more">Add another</button></div>`;
    if (one.state === "failed") return `<p class="bad" role="alert">${escapeHtml(one.why)}</p>${pageLine(one)}<div class="act">${one.held ? `<button type="button" class="pill w press" id="here">Choose the file</button>` : ""}<button type="button" class="pill${one.held ? "" : " w"} press" id="redo">Try again</button><button type="button" class="pill press" id="other">Another app</button></div>`;
    return `${frame(one)}${tweak(one)}${doneBody(one)}${pageLine(one)}<div class="ends"><button type="button" class="out" id="other">Make it for another app</button><button type="button" class="out" id="more">Add another clip</button></div>`;
  }

  const idle = (one) => !one.app && !one.direct && !one.source && ["ask", "reading"].includes(one.state); // it waits for a press
  function show() {
    if (!job) return choose();
    sheet = openSheet(titleOf(job), `<div id="fit"></div>`);
    sheet.classList.add("fits");
    // Clips and files that wait for their press. What was typed for the others is kept with them.
    sheet.unsaved = () => also.length > 0 || (!entering && jobs.some(idle));
    drawn = "";
    draw();
  }
  let drawn = "";
  function draw() {
    pill();
    if (!open() || !job || !jobs.includes(job)) return;
    const place = sheet.querySelector("#fit");
    if (!place) return;
    sheet.querySelector("header h2").textContent = job.direct ? "Your uploads" : asksOne(job) && !job.app && jobs.filter((one) => !one.app).length > 1 ? "Your clips" : titleOf(job);
    // The film keeps playing where only the words under it change.
    const film = place.querySelector(".shot video");
    const at = film?.currentTime;
    if (film && making(job) && film.src === job.url) grab(film, job);
    const html = many() + body(job);
    if (html === drawn) return tick();
    drawn = html;
    if (film && PHONE) {
      film.pause();
      film.removeAttribute("src"); // Safari keeps a film's memory for a while otherwise
      film.load();
    }
    place.innerHTML = html;
    wire(place, at);
    tick();
  }
  const pageText = (one) => {
    if (one.pageWhy) return one.pageWhy;
    if (!one.up) return "Waiting for your sign-in";
    const { state, part, why, words } = one.up;
    return { waits: "Waiting", goes: `${Math.floor(part * 100)}% of ${sizeText(one.file)}`, done: `There now. ${words ?? ""}`.trim(), failed: why }[state];
  };
  const putSaid = ({ file, part, state, why }) => ({
    waits: { text: "Waiting", part: 0, act: "stop" },
    goes: { text: `${Math.floor(part * 100)}% of ${sizeText(file)}`, part, act: "stop" },
    done: { text: "On your page", part: 1 },
    failed: { text: why, act: "again", bad: true },
  })[state];
  const stateText = (one) => ({ reading: coming(one) ? `From Drive ${Math.floor((one.part ?? 0) * 100)}%` : "Reading", ask: asksOne(one) ? "Ready" : "Where to?", queued: "Waiting", working: `${APPS[one.app]?.name} ${Math.floor((one.part ?? 0) * 100)}%`, done: one.post?.state === "done" ? "Posted" : one.post?.state === "goes" ? going(one).short : `${APPS[one.app]?.name} copy ready`, failed: "Didn't work", kept: "Your page" })[one.state];
  function tick() {
    pill();
    if (!open() || !job) return;
    const fill = (id, part, text) => {
      const row = sheet.querySelector(id);
      if (!row) return;
      row.querySelector("i").style.transform = `scaleX(${part})`;
      row.querySelector("span").textContent = text;
    };
    for (const row of sheet.querySelectorAll("[data-put]")) putRow(row, putSaid(put[row.dataset.put]));
    for (const row of sheet.querySelectorAll("[data-up]")) if (jobs[row.dataset.up]) putRow(row, saidOf(jobs[row.dataset.up]));
    if (making(job)) {
      const { bar, title, text } = going(job);
      fill("#making", bar, text);
      const head = sheet.querySelector("#making strong");
      if (head) head.textContent = title;
    }
    fill("#onpage", job.up?.state === "done" ? 1 : job.up?.part ?? 0, job.wantsPage ? pageText(job) : "");
    const again = sheet.querySelector("#again");
    if (again) {
      again.hidden = !(job.pageWhy || !job.up || job.up.state === "failed");
      again.textContent = job.pageKeys ? "Your devices" : job.up || job.pageWhy ? "Try again" : "Sign in";
    }
    sheet.querySelectorAll("[data-job]").forEach((button) => (button.querySelector("span").textContent = stateText(jobs[button.dataset.job])));
  }
  // While the sheet is closed, a small button leads back to the work.
  const wrong = (one) => Boolean(!one.finished && (one.direct ? saidOf(one).bad : one.app && whyOf(one)));
  function pill() {
    stayAwake();
    forWork();
    page.moved();
    tickLater();
    const one = jobs.find((some) => some.state === "working") ?? jobs.find(coming) ?? jobs.find((some) => some.post?.state === "goes") ?? jobs.find((some) => wrong(some) && !some.known) ?? jobs.findLast((some) => some.state === "done" && !some.seen && !some.direct);
    for (const some of jobs) some.known = wrong(some) && (some.known || open()); // said until its sheet was open once
    chip.hidden = open() || !one;
    if (chip.hidden) return;
    chip.textContent = making(one) ? going(one).short : wrong(one) ? (one.direct || one.app === "youtube" ? "An upload didn't work" : `${APPS[one.app].name} copy didn't work`) : one.post?.state === "done" ? "It's on YouTube" : `${APPS[one.app].name} copy is ready`;
    chip.onclick = () => {
      job = one;
      show();
    };
  }

  /* ---- what the buttons do. In braces: a handler that gives false would cancel the tap ---- */
  function wire(place, at) {
    const on = (id, act) => {
      const button = place.querySelector(id);
      if (button) button.onclick = () => { act(button); };
    };
    const film = place.querySelector(".shot video");
    if (film) {
      if (at) film.currentTime = at;
      film.onerror = () => film.parentElement.classList.add("unseen-film");
      // The graphics card is wanted elsewhere while a copy is made.
      if (["queued", "working"].includes(job.state)) film.onloadeddata = () => {
        film.pause();
        grab(film, job);
        if (stillFor(job)) draw();
      };
    }
    const back = place.querySelector(".shot canvas");
    const seen = film ?? place.querySelector(".shot img");
    if (back && seen) {
      const pen = back.getContext("2d");
      const paint = () => {
        if (!seen.isConnected) return;
        const [sw, sh] = film ? [film.videoWidth, film.videoHeight] : [seen.naturalWidth, seen.naturalHeight];
        const w = (sh * 9) / 16;
        if (sw) pen.drawImage(seen, (sw - w) / 2, 0, w, sh, 0, 0, 27, 48);
        if (film || !sw) setTimeout(paint, seen.paused ? 400 : 100);
      };
      paint();
    }
    if (job.state === "done") job.seen = true;
    for (const button of place.querySelectorAll("[data-app]")) button.onclick = () => {
      want = button.dataset.app;
      whyNot = null;
      draw();
    };
    for (const button of place.querySelectorAll("[data-job]")) button.onclick = () => {
      job = jobs[button.dataset.job];
      draw();
    };
    for (const button of place.querySelectorAll("[data-look]")) button.onclick = () => {
      if (job.look === button.dataset.look) return;
      job.look = button.dataset.look;
      job.chosen = undefined;
      keep(APPS[job.app]?.wide ? "wide-look" : "look", job.look);
      make(job);
    };
    // What is typed is kept at once, so nothing that is drawn anew loses it.
    const form = job.post?.state === "ready" ? job.post : formOf(job);
    for (const button of place.querySelectorAll("[data-seen]")) button.onclick = () => {
      form.privacy = button.dataset.seen;
      for (const one of place.querySelectorAll("[data-seen]")) one.setAttribute("aria-pressed", one === button);
    };
    for (const [id, name, value] of [["#posttitle", "title", "value"], ["#about", "description", "value"], ["#kids", "kids", "checked"]]) {
      const field = place.querySelector(id);
      if (field) field.oninput = () => { form[name] = field[value]; };
    }
    on("#start", go);
    on("#others", () => {
      apart = true;
      want = "tiktok";
      draw();
    });
    wireHow(place);
    for (const button of place.querySelectorAll("[data-leave]")) button.onclick = () => {
      also.splice(button.dataset.leave, 1);
      draw();
      (place.querySelector("[data-leave]") ?? place.querySelector("#start"))?.focus();
    };
    on("#putalso", async (button) => {
      button.disabled = true;
      pressed.push(...also.splice(0));
      try {
        if (!owner.signedIn()) await owner.signIn();
        putPressed();
      } catch (error) {
        console.error(error);
        notPut();
        drawn = "";
        toast(page.sheets.inWords(error));
      }
      draw();
    });
    for (const row of place.querySelectorAll("[data-put]")) row.querySelector("button").onclick = () => {
      const one = put[row.dataset.put];
      one.state === "failed" ? page.sheets.signedIn(() => page.sheets.again(one)) : page.sheets.halt(one);
    };
    wireUps(place);
    const too = place.querySelector("#too");
    if (too) too.onchange = () => {
      toPage = too.checked;
      keep("page", toPage ? "on" : "off");
    };
    on("#upload", () => post(job));
    on("#share", () => navigator.share({ files: [job.copy], title: titleOf(job) }).catch(() => {}));
    on("#intotiktok", () => {
      job.handId ??= crypto.randomUUID();
      job.handed = "goes";
      // TikTok starts the caption with the file's name, so the clip's title goes there.
      window.postMessage({ clipdrop: "tiktok", id: job.handId, file: job.copy, name: `${titleOf(job).replace(/[\\/]/g, " ")}.mp4` }, location.origin);
      draw();
    });
    on("#go", (button) => {
      place.querySelector("#keepit").click();
      window.open(button.dataset.to, "_blank", "noopener");
    });
    on("#again", () => (job.pageKeys ? toKeys(job) : job.up ? retry(job) : addToPage([job], job.app === "youtube")));
    on("#stop", () => (job.post?.state === "goes" ? job.post.stop.abort() : stop(job)));
    on("#redo", () => redo(job));
    on("#other", () => again(job));
    on("#here", () => {
      const one = job;
      page.sheets.fileFor(one.source, (text) => (place.querySelector("[role=alert]").textContent = text), (file) => arrived(one, file));
    });
    on("#more", () => {
      job = undefined;
      choose();
    });
    crop(place.querySelector(".keep"));
  }
  // Once this device is let in over there, the same button tries again.
  function toKeys(one) {
    window.open("keys/", "_blank");
    one.pageKeys = false;
    tick();
  }
  async function retry(one) {
    try {
      if (!owner.signedIn()) await owner.signIn();
      page.sheets.again(one.up);
    } catch (error) {
      stuck(one, error);
      tick();
    }
  }
  function stop(one) {
    const was = one.state;
    one.turn = undefined;
    one.stop?.abort();
    if (one.later) {
      one.state = "kept"; // nothing of it goes on
      rest(one, "", { again: false });
    } else if (one.direct) end(one);
    else again(one);
    if (was !== "working") return;
    pumping = false;
    halt().then(pump);
  }
  // Back to the question, with the same clip. What is on the page already stays there.
  function again(one) {
    if (one.copyUrl) URL.revokeObjectURL(one.copyUrl);
    Object.assign(one, { app: undefined, state: "ask", copy: undefined, copyUrl: undefined, done: undefined, handed: undefined, handId: undefined, post: undefined, auto: false, seen: false, linked: false });
    whyNot = null;
    draw();
  }

  // The bright part of the picture is what a tall screen keeps.
  function crop(part) {
    if (!part) return;
    const shot = part.parentElement;
    const one = job;
    const keptPart = keptWidth(one.clip);
    const put = (x) => {
      one.x = Math.min(1, Math.max(0, x));
      if (Math.abs(one.x - 0.5) < 0.025) one.x = 0.5;
      shot.style.setProperty("--spot", one.x);
      part.ariaValueNow = Math.round(one.x * 100);
    };
    put(one.x);
    let from = null;
    let timer;
    const settle = () => {
      keep("x", one.x);
      clearTimeout(timer);
      timer = setTimeout(() => jobs.includes(one) && make(one), 350);
    };
    shot.onpointerdown = (event) => {
      if (event.button) return;
      const box = shot.getBoundingClientRect();
      const under = (event.clientX - box.left) / box.width;
      const left = one.x * (1 - keptPart);
      // A press outside the bright part brings it there.
      if (under < left || under > left + keptPart) put((under - keptPart / 2) / (1 - keptPart));
      from = { at: event.clientX, x: one.x, wide: box.width * (1 - keptPart), was: left };
      clearTimeout(timer);
      shot.setPointerCapture(event.pointerId);
    };
    shot.onpointermove = (event) => {
      if (from) put(from.x + (event.clientX - from.at) / from.wide);
    };
    shot.onpointerup = shot.onpointercancel = () => {
      if (!from) return;
      const moved = Math.abs(one.x * (1 - keptPart) - from.was) > 0.002;
      from = null;
      if (moved) settle();
    };
    part.onkeydown = (event) => {
      const by = { ArrowLeft: -0.05, ArrowRight: 0.05 }[event.key];
      if (!by) return;
      event.preventDefault();
      put(one.x + by);
      settle();
    };
  }

  // The empty sheet: drop or choose.
  function choose() {
    job = undefined;
    page.sheets.addFiles(also.splice(0));
  }

  /* ---- dropping, anywhere on the page ---- */
  const over = (on) => document.documentElement.classList.toggle("dropping", on);
  const carries = (event) => [...(event.dataTransfer?.types ?? [])].includes("Files");
  let leaving;
  addEventListener("dragover", (event) => {
    if (!carries(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    over(true);
    clearTimeout(leaving);
    leaving = setTimeout(over, 250, false); // "dragleave" comes for every element passed
  });
  addEventListener("drop", (event) => {
    if (!carries(event)) return;
    event.preventDefault();
    over(false);
    take(event.dataTransfer.files);
  });

  function closed() {
    also = [];
    put = put.filter((one) => one.state !== "done");
    if (!entering) jobs.filter(idle).forEach(drop);
    jobs.filter((one) => one.finished).forEach(drop);
    if (!jobs.includes(job)) job = undefined;
    pill();
  }

  return {
    take, pass, upload, jobOf, saidOf, act, skip, gone, sendLater, showLater, elsewhere, wasCut, closed, howText, howHtml, wireHow, certify, copyLink,
    isLeft: (file) => Boolean(left[keyOf(file)]) && !isSafe(left[keyOf(file)]),
    leave: (file) => wentOn({ key: keyOf(file) }),
    show: () => {
      const bad = jobs.find((one) => wrong(one) && (one.direct || !one.known)); // the list of uploads has "Add more", the sheet of one copy hasn't, so that comes once
      if (busy() || jobs.some((one) => one.state === "done" && !one.seen)) job = jobs.findLast((one) => one.app) ?? jobs[0];
      else if (bad) job = bad;
      else return choose();
      show();
    },
  };
}
