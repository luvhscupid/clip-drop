// build.mjs puts this and the files it imports into index.html.
import cfg from "./config.js";
import { WORDS, bitrate, cantPlayHtml, cardHtml, clipText, coverName, dayName, downloadUrl, escapeHtml, fileHtml, fileKind, find, isClip, isCover, isFile, isLink, linkOf, listHtml, listUrl, lostHtml, maybeRough, neitherHtml, newestFirst, noTubeHtml, postId, refusedHtml, selectedId, shareUrl, sizeText, startAt, startIn, stillUrl, tubeWhy, videoUrl, withCover, withLink, wordsOf } from "./clips.mjs";
import { BARS, barsSvg, choices, clockText, icon, scrubber, still } from "./glass.mjs";
import { commentAt, commentNear, isNotes, joinNotes, notesName, notesOf, readNotes, withComment } from "./notes.mjs";
import { findTunes, heldBy, inOrder, isSound, isTune, sameTunes, tuneAsked, tuneName, tunesOf } from "./beats.mjs";
import { tubeDeck } from "./tube.mjs";
import { GLOW_TYPE, filesOf, glowName, glowUrl, glowsUrl, isGlow, isOld, makeLight, readColours, wholeOf } from "./ambient.mjs";
import { wallCss, wallsOf } from "./walls.mjs";
import { cellsOf, cellsText, makeRoom, readCells } from "./room.mjs";
import { everybody, makeVisitors, marksHtml, some } from "./visitors.mjs";
import { makeCalm } from "./calm.mjs";
import { makeOwner } from "./owner.mjs";
import { makeTools } from "./manage.mjs";
import { makeFitter } from "./fitter.mjs";
import { makeDesk } from "./desk.mjs";
import { APPLE, addressOf, beginVisit, blocks, busyness, hev1Offset, keptWhole, readIndex, settled, thrifty, tidyKept, watch } from "./player.mjs";
import { captions, fromVtt, isSubtitles, subtitlesName, subtitlesOf } from "./subtitles.mjs";

window.clipsStep = "starting";
const times = {}; // what ?stats shows: milliseconds since the page was asked for
const mark = (name) => (times[name] ??= Math.round(performance.now()));
mark("script");
const $ = (name) => document.getElementById(name);
const page = document.documentElement;
// Two video elements: one shows the open clip, the other gets the clip that is likely next ready. They swap places.
let video = $("video");
let spare = $("spare");
const deck = tubeDeck($("tube")); // YouTube's player, which takes the place of the open one
const onVideo = (type, act) => {
  for (const one of [video, spare, deck]) one.addEventListener(type, (event) => event.target === video && act());
};
const player = $("player");
const stage = $("stage");
const reel = $("reel");
const light = makeLight({ place: player.querySelector(".glows"), player, stage, foot: player.querySelector(".foot"), time: () => wanted ?? video.currentTime, still, words: () => wordsNow() });
const wantStats = new URLSearchParams(location.search).has("stats"); // see stats.mjs
const HEAVY = 100; // Mbps
const PHONE = matchMedia("(pointer: coarse)").matches;
const LEVELS = !PHONE && !(APPLE && navigator.maxTouchPoints > 1); // the page sets how loud it is. An iPad with a mouse says it is a Mac

let files; // the folder, as Drive lists it, without the subtitles
let texts = []; // the subtitles in it
let noted = []; // the notes and comments in it
let covers = []; // the bright covers of clips that start dark
let links = []; // which clips have a YouTube version, where the clip itself can't say so
let clips = []; // newest first
let beats = []; // the owner's beats, in the order they are shown. Their sounds and small files show nowhere else
const TABS = ["clips", "tunes", "files", "new"]; // from left to right. "new" is for the clips on the owner's PC
let tab = "clips";
let finding = false;
let words = "";
let current = null; // the open clip
let closeClip = () => {};
let engine; // what player.mjs gave for the open clip
let cameFromList = false;
let rate = 1;
let full = false;
let turned = false; // it is an iPhone's, held sideways

// A short move, for who wants moves. The curve is one that a phone's graphics chip can do by itself.
const move = (one, frames, duration, easing = POP) => (still.matches ? undefined : one?.animate(frames, { duration, easing }));

// Everything that can be pressed gives way under the finger, also at a tap that is over at once. In a list it waits a
// moment, since a finger there may be about to scroll.
let pushed = null; // { one, at, later }
document.addEventListener("pointerdown", (event) => {
  const one = event.button ? null : event.target.closest?.(".press, .clip, .open");
  if (!one) return;
  const push = () => {
    mine.at = performance.now();
    one.classList.add("down");
  };
  const mine = (pushed = { one, push, at: 0 });
  if (one.matches(".press")) push();
  else mine.later = setTimeout(push, 70);
}, { capture: true, passive: true });
for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, () => {
  if (!pushed) return;
  const { one, push, at, later } = pushed;
  pushed = null;
  clearTimeout(later);
  if (type === "pointerup" && !at) push();
  setTimeout(() => pushed?.one !== one && one.classList.remove("down"), type === "pointerup" ? Math.max(0, 130 - (performance.now() - (at || performance.now()))) : 0);
}, { capture: true, passive: true });

let toastTimer;
function toast(text) {
  $("toast").textContent = text;
  $("toast").classList.add("on");
  if (turned) wake(); // it is said on the row, never on YouTube's picture
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("on"), 2600);
}
const POP = "cubic-bezier(.3,1.4,.5,1)";
const put = (button, name, label) => {
  if (button.dataset.icon !== name) {
    button.innerHTML = icon(name);
    if (button.dataset.icon) move(button.firstChild, [{ transform: "scale(.55)", opacity: 0.2 }, { transform: "none", opacity: 1 }], 260);
  }
  button.dataset.icon = name;
  if (label) button.ariaLabel = label;
};
document.addEventListener("load", (event) => event.target.matches?.("#view .still img") && mark("first cover"), true);
// A still that won't load leaves the plain tile behind it.
// Drive's links to stills run out after some hours, so one from a kept list gets a second chance with the new link.
let broken = false;
document.addEventListener("error", (event) => {
  const image = event.target;
  if (!image.matches?.("#view img")) return;
  // One further down only loads when it comes into sight, maybe long after the new list came: it gets that list's link.
  const id = image.closest("[data-id], [data-file]")?.dataset;
  const link = stillUrl(files?.find((file) => file.id === (id?.id ?? id?.file)) ?? {}, 640).slice(0, -5);
  if (link && image.src.startsWith("https:") && !image.src.startsWith(link)) {
    const swap = (text) => text.replace(/https:\/\/[^\s,]+(?==s\d)/g, link);
    if (image.srcset) image.srcset = swap(image.srcset);
    image.src = swap(image.src);
    return;
  }
  image.remove();
  broken = true;
}, true);

/* ---- the page takes its colour from the clip ---- */
const NEUTRAL = "#17120f";
const looks = new Map(); // id: { colour, dark }

// Small things kept in this browser so the next visit has them at once: the list, covers and shapes.
// A private window can refuse, and the storage can be full: then they are asked for again.
const keep = (name, value) => {
  try {
    localStorage[`clip-drop ${name}`] = value;
  } catch { /* see above */ }
};
const kept = (name) => {
  try {
    return localStorage[`clip-drop ${name}`];
  } catch { /* see above */ }
};
const unkeep = (name) => {
  try {
    localStorage.removeItem(`clip-drop ${name}`);
  } catch { /* see above */ }
};
function forgetDeleted() {
  tidyKept([...clips, ...beats.flatMap((beat) => beat.takes)].map((file) => file.id)).catch(() => {});
  try {
    for (const key of Object.keys(localStorage)) {
      const id = /^clip-drop (?:still|shape|glow|look|tried|unread|half) (.+)$/.exec(key)?.[1];
      if (id && ![...clips, ...beats].some((one) => one.id === id)) localStorage.removeItem(key);
    }
  } catch { /* see above */ }
}

const BLACK = "none"; // kept in place of a picture for a clip that is black from start to end
const made = new Map(); // id: a still taken from the clip itself, as a data address
function loadStills() {
  for (const { id } of clips) {
    const picture = made.has(id) ? "" : kept(`still ${id}`);
    if (picture?.startsWith("data:")) made.set(id, picture);
  }
}

// What a clip's index says: { bars, label }. bars is its shape, or null; label is where H.265 is labelled, or -1.
const shapes = new Map();
function shapeOf(file) {
  if (!shapes.has(file.id)) {
    try {
      const shape = JSON.parse(kept(`shape ${file.id}`));
      if (shape) shapes.set(file.id, shape);
    } catch { /* not read yet */ }
  }
  return shapes.get(file.id);
}
function setShape(file, index) {
  if (!index) return;
  const shape = { bars: busyness(index, BARS)?.map((bar) => Math.round(bar * 100) / 100) ?? null, label: hev1Offset(index) };
  shapes.set(file.id, shape);
  keep(`shape ${file.id}`, JSON.stringify(shape));
}

// The shape is also kept with the clip, a letter for each bar, so that a clip on YouTube needs nothing from its video in Drive.
const barsText = (file) => shapeOf(file)?.bars?.map((bar) => Math.round(bar * 35).toString(36)).join("") ?? "";
const savedBars = (file) => String(file.properties?.bars ?? linkOf(links, file.id)?.properties?.bars ?? "");
function barsOf(file) {
  const text = savedBars(file);
  return shapeOf(file)?.bars ?? (text.length === BARS && /^[0-9a-z]+$/.test(text) ? [...text].map((one) => parseInt(one, 36) / 35) : undefined);
}

// source is a picture or canvas this page may read.
function measure(source) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const pen = canvas.getContext("2d");
  pen.imageSmoothingQuality = "high";
  pen.drawImage(source, 0, 0, 1, 1);
  const rgb = [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
  const top = Math.max(...rgb);
  const dark = top < 14;
  return { dark, top, colour: dark ? NEUTRAL : `rgb(${rgb.map((one) => Math.round(Math.max(8, 44 * (one / top) ** 1.6))).join(" ")})` };
}
const lamps = new Map(); // the colours of each clip's still, for the light on the page
const room = makeRoom({ canvas: $("room"), view: $("view"), cells: (id) => lamps.get(id) ?? null });
function lookOf(file) {
  if (!looks.has(file.id)) {
    // Known from the last visit, as long as it is the same picture: then nothing is asked for, and the cover needn't wait.
    const which = made.has(file.id) ? "own" : file.cover ?? "drive";
    const [picture, dark, colour, text] = (kept(`look ${file.id}`) ?? "").split("|");
    const cells = readCells(text ?? "");
    if (colour && cells && picture === which) {
      lamps.set(file.id, cells);
      return looks.set(file.id, Promise.resolve({ dark: dark === "dark", colour })).get(file.id);
    }
    looks.set(file.id, new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.referrerPolicy = "no-referrer";
      image.onerror = () => resolve({ colour: NEUTRAL, dark: false });
      image.onload = () => {
        try {
          const look = measure(image);
          const cells = cellsOf(image);
          lamps.set(file.id, cells);
          room.soon();
          resolve(look);
          keep(`look ${file.id}`, [which, look.dark ? "dark" : "", look.colour, cellsText(cells)].join("|"));
        } catch {
          image.onerror();
        }
      };
      image.src = stillOf(file, 32) || "data:,";
    }));
  }
  return looks.get(file.id);
}
const onTunes = () => tab === "tunes" || Boolean(tuneAsked(location.search)); // or a beat is open that was found from another tab
const showing = () => current ?? (onTunes() ? null : clips[0]); // there the colour comes from a beat
let base = NEUTRAL;
let dusk = false; // the lights are down: a clip or a beat plays, and nobody does anything
const DAYLIGHT = matchMedia("(prefers-color-scheme: light)");
let walls; // what the page sinks to then
function paper() {
  walls = wallsOf(navigator.userAgent, DAYLIGHT.matches, !matchMedia("(display-mode: browser)").matches);
  page.style.setProperty("--above", walls.above);
  page.style.setProperty("--walls", wallCss(walls));
  page.classList.toggle("daylight", walls.light);
}
paper();
DAYLIGHT.addEventListener("change", () => {
  paper();
  lightsOut(dusk);
});
const bars = () => (document.querySelector("meta[name=theme-color]").content = turned ? "#000" : dusk ? walls.above : base); // a phone's own bars take that colour
function ground(colour = NEUTRAL) {
  page.style.setProperty("--ground", (base = colour));
  bars();
}
// Whoever wants less movement keeps the page as it is: only the buttons go.
function lightsOut(down) {
  dusk = down && !still.matches;
  bars();
  if (current || !dusk) light.sink(dusk, walls);
}
// Around the list it is dark, with a trace of the newest clip's colour, so that the light of the clips shows.
const dim = (colour) => (colour === NEUTRAL ? "#0b0907" : colour.replace(/\d+/g, (one) => Math.round(one * 0.4)));
async function tint(file) {
  if (!file && onTunes()) return void tunes?.tint();
  const { colour = NEUTRAL } = file ? await lookOf(file) : {};
  if (file === showing()) ground(!current && tab === "clips" ? dim(colour) : colour);
}
const stillOf = (file, size) => made.get(file.id) ?? stillUrl(file, size);

// Drive takes its still from the start of a clip, which is often a black loading screen. Such a clip gets the
// brightest frame from these places, or the first that is bright enough. Gives a data address, BLACK when there is
// nothing to see anywhere, or "" when it could not look.
const PLACES = [0.5, 0.85, 0.25, 0.97];
const BRIGHT = 70; // of 255, the average over the picture
let stopLooking = () => {};
// here: the clip's file on this device, if there is one. Then nothing comes from Drive.
function brightFrame(file, here) {
  return new Promise((resolve) => {
    let best = { top: 0, picture: BLACK };
    const clip = document.createElement("video");
    const canvas = document.createElement("canvas");
    let place = 0;
    const done = (picture = "") => {
      clearTimeout(late);
      clip.onerror = clip.onseeked = clip.onloadedmetadata = null;
      clip.removeAttribute("src");
      clip.load();
      clip.remove();
      if (here) URL.revokeObjectURL(address);
      resolve(picture);
    };
    const address = here ? URL.createObjectURL(here) : videoUrl(cfg, file.id);
    const late = setTimeout(done, 30000);
    stopLooking = () => done();
    const look = () => (place < PLACES.length ? (clip.currentTime = clip.duration * PLACES[place++]) : done(best.picture));
    clip.crossOrigin = "anonymous";
    clip.muted = clip.playsInline = true;
    clip.preload = "auto";
    clip.onerror = () => done();
    // An iPhone draws nothing from a video that has never played, so it plays muted for a moment first. If that is
    // refused (Low Power Mode), the seek is tried all the same.
    clip.onloadedmetadata = async () => {
      if (!clip.videoWidth) return done();
      const k = 960 / Math.max(clip.videoWidth, clip.videoHeight); // its own shape, or a tall clip would be squashed
      canvas.width = Math.round(clip.videoWidth * k);
      canvas.height = Math.round(clip.videoHeight * k);
      await Promise.race([clip.play().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 8000))]);
      if (!clip.onseeked) return;
      clip.pause();
      look();
    };
    clip.onseeked = async () => {
      // "seeked" can come before the frame is ready to draw
      await new Promise((resolve) => {
        clip.requestVideoFrameCallback?.(resolve);
        setTimeout(resolve, 400);
      });
      if (!clip.onseeked) return;
      try {
        canvas.getContext("2d").drawImage(clip, 0, 0, canvas.width, canvas.height);
        const { dark, top } = measure(canvas);
        if (!dark && top > best.top) best = { top, picture: canvas.toDataURL("image/jpeg", 0.75) };
        if (best.top >= BRIGHT) done(best.picture);
        else look();
      } catch {
        done();
      }
    };
    clip.className = "peek";
    clip.setAttribute("aria-hidden", "true");
    clip.src = address;
    document.body.append(clip);
  });
}

const bright = new Set(); // covers that have been seen: they are there at once the next time
// A dark clip never shows as a black box: until a frame is found, and if none is, its cover is the clip's own shape.
const placeOf = (file) => $("view").querySelector(`[data-id="${file.id}"] .still`);
async function cover(file) {
  const place = placeOf(file);
  if (!place) return;
  const picture = made.get(file.id);
  if (picture) {
    place.querySelector(".cover")?.remove();
    let image = place.querySelector("img");
    if (!image) place.prepend((image = new Image()));
    image.alt = "";
    image.removeAttribute("srcset");
    image.src = picture;
    image.classList.add("seen");
  } else if ((await lookOf(file)).dark) {
    if (!place.isConnected || made.has(file.id)) return;
    place.querySelector(".cover")?.remove();
    place.insertAdjacentHTML("afterbegin", `<span class="cover">${barsSvg(barsOf(file))}</span>`);
  } else {
    bright.add(file.id);
    place.querySelector("img")?.classList.add("seen");
  }
}
const closed = async () => {
  while (current) await new Promise((resolve) => setTimeout(resolve, 1000));
};
async function fixDarkStills() {
  const dark = [];
  for (const file of clips) if (!made.has(file.id) && (await lookOf(file)).dark) dark.push(file);
  dark.length = Math.min(dark.length, 24);
  // Every clip's shape first: it is one small read, and a frame can take a while. The open clip comes before both.
  // What Drive didn't hand over a moment ago it won't now, and asking counts.
  const lately = (file) => Date.now() - Number(kept(`tried ${file.id}`) ?? 0) < 3600e3;
  const tried = (file) => keep(`tried ${file.id}`, Date.now());
  for (const file of dark) {
    if (barsOf(file) || shapeOf(file) || lately(file)) continue; // known, and drawn already
    await closed();
    const read = async (start, end) => {
      const answer = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}` } });
      if (answer.status !== 206) throw new Error(`Drive answered ${answer.status}`);
      return new Uint8Array(await answer.arrayBuffer());
    };
    setShape(file, await readIndex(read, Number(file.size) || 0).catch(() => (tried(file), null)));
    cover(file);
  }
  mark("shapes");
  for (const file of dark) {
    if (kept(`still ${file.id}`) === BLACK) continue;
    let picture;
    let here;
    do {
      await closed();
      here = owner.known() ? (await desk.original(file).catch(() => ({}))).file : null;
      if (!here && lately(file)) break;
      picture = await brightFrame(file, here);
    } while (!picture && current); // a clip was opened meanwhile
    if (!picture) {
      if (!here && !lately(file)) tried(file);
      continue;
    }
    keep(`still ${file.id}`, picture);
    if (picture === BLACK) continue;
    made.set(file.id, picture);
    mark(`made ${dark.indexOf(file) + 1}`);
    looks.delete(file.id);
    cover(file);
    if (file === showing()) tint(file);
  }
}
// What was found is kept beside the clip, once, by the owner: no other browser has to load the clip to look for it again.
const covered = new Set();
async function shareCovers() {
  const some = clips.filter((file) => made.has(file.id) && !covered.has(file.id) && !covers.some(({ name }) => name === coverName(file.id)));
  if (!some.length || (!owner.signedIn() && owner.by !== "pc")) return; // nobody is asked for Face ID for this
  for (const { id } of some) covered.add(id);
  try {
    await owner.signIn();
    for (const { id } of some) if (clips.some((file) => file.id === id)) await owner.picture(coverName(id), await (await fetch(made.get(id))).blob());
  } catch (error) {
    console.error(error); // the next visit, then
  }
}
async function begun() {
  if (owner.known() && owner.by === "pc") mend();
  await fixDarkStills();
  if (owner.known()) shareCovers();
  if (!current && tab === "clips") ready(clips[0]);
}

/* ---- clips, files and search ---- */
const notice = (title, text) => `<div class="notice"><h2>${title}</h2><p>${text}</p></div>`;
const rows = (some) => `<div class="files">${some.map((file) => fileHtml(cfg, file, icon)).join("")}</div>`;

let drawn = ""; // what a search has found and shown
function home() {
  const others = files.filter(isFile);
  $("head").textContent = finding ? "Search" : { clips: "cupid-drop", tunes: "Cupid's tunes", files: "Cupid's files", new: "On your PC" }[tab];
  if (tab !== "new" || words.trim()) desk.hide();
  const view = $("view");
  $("home").classList.toggle("walled", tab === "clips");
  if (words.trim()) {
    const found = { ...find(files, words), beats: findTunes(beats, words) };
    const now = [...found.clips, ...found.beats, ...found.others].map((one) => one.id).join() || `none ${words}`;
    if (now === drawn) return; // another letter, the same clips: they stay as they are
    drawn = now;
    const cards = found.clips.length ? `<section><h2>Clips</h2><div class="grid">${found.clips.map((file) => cardHtml(file, undefined, true)).join("")}</div></section>` : "";
    const tunesHtml = found.beats.length ? `<section><h2>Tunes</h2><div id="foundtunes"></div></section>` : "";
    view.innerHTML = found.clips.length || found.beats.length || found.others.length
      ? (tab === "tunes" ? tunesHtml + cards : cards + tunesHtml) + (found.others.length ? `<section><h2>Files</h2>${rows(found.others)}</section>` : "")
      : notice(`Nothing called "${escapeHtml(words.trim())}"`, tab === "tunes" ? "Try a title, a tempo like 142, or a key like F minor." : "Try a clip title, a day, or a kind of file such as audio or zip.");
    if (found.beats.length) withTunes(() => $("foundtunes") && now === drawn && tunes.found($("foundtunes"), found.beats));
  } else if (tab === "clips") {
    view.innerHTML = clips.length ? listHtml(clips) : notice("No clips yet", "They show up here once they're shared.");
  } else if (tab === "tunes") {
    if (tunes) tunes.list(view);
    else {
      view.innerHTML = '<div class="waiting" role="status"><span class="unseen">Loading tunes</span></div>';
      withTunes(() => tab === "tunes" && !words.trim() && home());
    }
  } else if (tab === "new") {
    desk.show(view);
  } else {
    view.innerHTML = others.length ? rows(others) : notice("No files yet", "Anything dropped into the clip-drop folder in Google Drive shows up here.");
  }
  if (!words.trim()) drawn = "";
  for (const file of clips) {
    if (bright.has(file.id)) placeOf(file)?.querySelector("img")?.classList.add("seen");
    cover(file);
  }
  room.lay();
  for (const go of view.querySelectorAll(".go")) go.innerHTML = icon("play");
}

/* ---- beats: everything about them is a file of its own, which nobody gets who only looks at clips ---- */
let tunes; // what tunes.mjs gave, once it is here
let getting;
const loadTunes = () => (getting ??= import("./tunes.mjs").then(async ({ makeTunes }) => {
  // The plain covers are drawn with the page's own letters, so those come first.
  await Promise.race([document.fonts?.load("700 100px Archivo"), new Promise((resolve) => setTimeout(resolve, 1500))]).catch(() => {});
  tunes = makeTunes({
    cfg, owner, visitors, sheets, openSheet, closeSheet, leave, toast, move, reload, go, ground, lightsOut, keep, kept, notesFor, thrifty,
    apple: APPLE, address: (file) => addressOf(cfg, file), whole: keptWhole, settled, blocks: (id) => blocks(cfg, id),
    beats: () => beats,
    shown: onTunes,
    notesOf: (file) => notesOf(noted, file.id),
    hush: () => video.pause(),
    onLeave: (then) => (leaveSheet = then),
    swap(address) {
      history.replaceState(null, "", new URL(address, location.origin + location.pathname));
      show();
    },
    // Drive's list can be a moment behind, so what was just written or deleted is known from here.
    wrote: (name, id, text) => scribbled.set(id, { at: Date.now(), file: { id, name, mimeType: "application/json", createdTime: new Date().toISOString(), description: text } }),
    dropped: (ids) => ids.forEach((id) => scribbled.set(id, { at: Date.now(), file: null })),
    // Another order of the same beats. saved: Drive has it, and the next visit begins with it.
    arrange(order, saved = false) {
      beats = inOrder([...beats], order);
      const old = saved && kept("list");
      if (old) keep("list", JSON.stringify(catchUp(JSON.parse(old))));
    },
  });
}).catch((error) => {
  getting = undefined; // the next try asks again
  throw error;
}));
function withTunes(then) {
  if (tunes) return then();
  loadTunes().then(then, (error) => {
    console.error(error);
    if (tab !== "tunes") return toast("The tunes didn't load. Check your connection");
    $("view").innerHTML = `${notice("The tunes didn't load", "Check your connection and try again.")}<button type="button" class="pill w">Try again</button>`;
    $("view").querySelector("button").onclick = show;
  });
}
// Once the page has come to rest its file is brought along, so that the tab opens at once: 38 KB, for whoever has beats to open.
const bringTunes = () => setTimeout(() => {
  if (!tunes && !getting && beats.length && !navigator.connection?.saveData && !document.hidden) document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", fetchPriority: "low", href: "./tunes.js" }));
}, 2500);
// A press that begins on that tab sends for it, so it's there sooner when the finger lifts.
$("dock").addEventListener("pointerdown", ({ target }) => target.dataset.value === "tunes" && !tunes && loadTunes().catch(() => {}), { passive: true });
const scribbled = new Map(); // id of a file: how it is since this page wrote it, for as long as the list may not know
function catchUp(list) {
  if (!scribbled.size) return list;
  for (const [id, { at }] of scribbled) if (Date.now() - at > 60000) scribbled.delete(id);
  const known = new Set(list.map(({ id }) => id));
  const more = [...scribbled].filter(([id, { file }]) => file && !known.has(id)).map(([, { file }]) => file);
  return [...more, ...list.filter(({ id }) => scribbled.get(id)?.file !== null).map((file) => ({ ...file, ...(scribbled.has(file.id) && { description: scribbled.get(file.id).file.description }) }))];
}

let setTab = () => {};
let docked = ""; // what the bar was built for
function dock() {
  const place = $("dock");
  const now = finding ? "" : `bar ${owner.known()}`;
  if (now && now === docked) return setTab(tab); // the same glass stays, so the lens can glide
  docked = now;
  if (!finding) {
    place.innerHTML = `<div></div><button type="button" class="round glass press" id="search" aria-label="Search">${icon("find")}</button>${owner.known() ? `<button type="button" class="round glass press" id="add">${icon("plus")}</button>` : ""}`;
    setTab = choices(place.firstChild, [
      { value: "clips", label: "Clips", html: `${icon("clips")}<b>Clips</b>` },
      { value: "tunes", label: "Tunes", html: `${icon("tunes")}<b>Tunes</b>` },
      { value: "files", label: "Files", html: `${icon("files")}<b>Files</b>` },
      ...(owner.known() && desk.here ? [{ value: "new", label: "Clips on your PC", html: `${icon("pc")}<b>My PC</b>` }] : []),
    ], tab, (wanted) => {
      if (wanted === tab) return;
      if (wanted !== "new") return go(wanted === "clips" ? "./" : `?${wanted}`);
      if (!owner.signedIn()) setTab(tab); // it goes there once the owner is in
      sheets.signedIn(() => go("?new"));
    });
    // How far a tab's picture is from the middle of it, for when the bar is small. On a phone it stands over its word, in the middle.
    const middle = () => {
      const one = place.querySelector(".lens .on");
      const style = getComputedStyle(one);
      place.style.setProperty("--mid", style.flexDirection === "column" ? "0px" : `${(one.lastChild.offsetWidth + parseFloat(style.columnGap)) / 2}px`);
      if ($("add")) $("add").ariaLabel = tab === "tunes" ? "Add a beat" : "Add clips or files";
    };
    const move = setTab;
    setTab = (to) => {
      move(to);
      middle();
    };
    middle();
    $("search").onclick = () => {
      finding = true;
      dock();
      home();
    };
    if ($("add")) $("add").onclick = () => { tab === "tunes" ? withTunes(() => tunes.add()) : fitter.show(); };
    return;
  }
  place.innerHTML = `<div class="find glass">${icon("find")}<input id="words" type="search" placeholder="${tab === "tunes" ? "Title, 142 or F minor" : "Clips, tunes and files"}" aria-label="Search" autocomplete="off" enterkeyhint="search"><button type="button" class="round press" id="done" aria-label="Close search">${icon("x")}</button></div>`;
  shrink(false);
  $("words").value = words;
  $("words").oninput = (event) => {
    words = event.target.value;
    home();
  };
  $("words").onkeydown = (event) => {
    if (event.key === "Escape") $("done").click();
  };
  $("words").focus();
  $("done").onclick = () => {
    finding = false;
    words = "";
    dock();
    home();
    $("dock").focus({ preventScroll: true }); // not a button: the space bar plays a beat
    for (const one of $("dock").children) move(one, [{ transform: "scale(.8)", opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: "none" }], 380);
  };
}

// On a phone the bar gets small on the way down and comes back on the way up, at the top, or at a touch.
let sizing;
function shrink(small) {
  if ($("dock").classList.contains("tiny") === small) return;
  $("dock").classList.add("sizing"); // the lens keeps step with the glass around it
  $("dock").classList.toggle("tiny", small);
  clearTimeout(sizing);
  sizing = setTimeout(() => $("dock").classList.remove("sizing"), 460);
}
if (matchMedia("(pointer: coarse)").matches) {
  let turned = 0; // where the last change of direction was
  let last = 0;
  addEventListener("scroll", () => {
    if (current || finding) return;
    const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight)); // an iPhone bounces past both ends
    if ((y > last) !== (last > turned)) turned = last;
    last = y;
    if (y < 40 || turned - y > 16) shrink(false);
    else if (y - turned > 16) shrink(true);
  }, { passive: true });
  $("dock").addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".seg") || !$("dock").classList.contains("tiny")) return;
    event.stopPropagation(); // this touch only opens the bar
    shrink(false);
    turned = last;
  }, true);
  $("dock").addEventListener("focusin", (event) => event.target.matches(":focus-visible") && shrink(false));
}

/* ---- subtitles ---- */
const subtitles = captions([video, spare], () => video, $("lines"));
let wantLines = true;
try {
  wantLines = localStorage["clip-drop subtitles"] !== "off";
} catch { /* on, then */ }
deck.addEventListener("tick", subtitles.draw);
const read = new Map(); // id of a small text file: what it says, or the promise of it
// Asked for once, also when two ask at the same time. What failed is asked for again.
function reading(file, how) {
  if (!read.has(file.id)) {
    const mine = textIn(file).then(how);
    read.set(file.id, mine);
    mine.catch(() => read.get(file.id) === mine && read.delete(file.id));
  }
  return read.get(file.id);
}
// What a small text file in the folder says.
async function textIn(file) {
  const words = wordsOf(file);
  if (words !== null) return words;
  // The owner has more room at Google than the page's own key. The PC comes in without asking anybody.
  if (owner.known() && owner.by === "pc") await owner.signIn().catch(() => {});
  const theirs = await owner.pass(file.id).catch(() => ({}));
  const answer = await fetch(videoUrl(cfg, file.id), { cache: "no-cache", headers: theirs });
  if (!answer.ok) throw new Error(`Drive answered ${answer.status}`);
  const text = await answer.text();
  if (theirs.Authorization) await owner.repeat(file.id, text).catch(console.error); // so that everybody gets it with the list
  return text;
}
// Once, for the owner: what Google may hold back later goes where everybody can always read it. That is the words of
// files from before Dec 24, 2026, and the shape of clips that play from YouTube.
let mending;
const mend = () => (mending ??= (async () => {
  const old = [...noted, ...texts].filter((file) => wordsOf(file) === null && Number(file.size) <= WORDS);
  const flat = clips.filter((file) => postId(file) && !savedBars(file));
  if (!old.length && !flat.length) return;
  if (!owner.signedIn()) {
    if (owner.by !== "pc") return void (mending = undefined); // nobody is asked for Face ID for this
    await owner.signIn();
  }
  for (const file of old) if (owner.can(file.id)) await textIn(file).catch(console.error);
  for (const file of flat) {
    if (!shapeOf(file)?.bars) await learn(file).catch(console.error);
    const bars = barsText(file);
    const keeper = owner.can(file.id) ? file : linkOf(links, file.id);
    if (!bars || !keeper || !owner.can(keeper.id)) continue;
    await owner.note(keeper.id, { bars }).catch(console.error);
    keeper.properties = { ...keeper.properties, bars };
    if (file === current) wave.bars(barsOf(file));
  }
})().catch(console.error));
// The shape of a clip from its small index: from the file on this PC, or else a bit of the one in Drive.
async function learn(file) {
  const here = (await desk.original(file).catch(() => ({}))).file;
  const read = here
    ? async (start, end) => new Uint8Array(await here.slice(start, end).arrayBuffer())
    : async (start, end) => {
      const answer = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}`, ...(await owner.pass(file.id)) } });
      if (answer.status !== 206) throw new Error(`Drive answered ${answer.status}`);
      return new Uint8Array(await answer.arrayBuffer());
    };
  setShape(file, await readIndex(read, Number(file.size)));
}
/* ---- the light in a clip's own colours. Whatever goes wrong with it, the clip just keeps its still ---- */
// The colours come when a clip is opened, a few KB, and are kept for the visit. id: the text, or null when it has none.
const lights = new Map();
// Where on the player the light has to leave words and buttons readable.
function wordsNow() {
  const W = player.clientWidth;
  const at = (one) => {
    const box = { x: 0, y: 0, w: one.offsetWidth, h: one.offsetHeight };
    for (let el = one; el && el !== player; el = el.offsetParent) {
      box.x += el.offsetLeft;
      box.y += el.offsetTop;
    }
    return box;
  };
  const picture = at(stage);
  const buttons = [$("back"), $("share")].filter((one) => one.offsetHeight).map(at);
  const low = Math.max(0, ...buttons.map((one) => one.y + one.h));
  const under = [$("lines"), $("asks"), $("info"), player.querySelector(".controls")].filter((one) => one.offsetHeight && !stage.contains(one)).map((one) => at(one).y + (one.id === "lines" ? 12 : parseFloat(getComputedStyle(one).paddingTop) || 0));
  const top = Math.min(...under);
  const right = player.classList.contains("aside") ? parseFloat(getComputedStyle(player).paddingRight) || 0 : 0;
  return [
    ...(low && picture.y - low >= 24 ? [{ x: 0, y: 0, w: W, h: low }] : buttons), // a row over the picture, or a button on each side of it
    ...(under.length ? [{ x: 0, y: top, w: W, h: 9999 }] : []),
    ...(right ? [{ x: W - right, y: 0, w: right, h: 9999 }] : []),
  ];
}
const wholeIn = (files) => wholeOf(files.map((one) => ({ id: one.id, text: wordsOf(one) })));
async function askGlow(id) { // { text, ids }, see wholeOf
  const answer = await fetch(glowUrl(cfg, id));
  if (!answer.ok) throw new Error(`Drive answered ${answer.status}`);
  return wholeIn((await answer.json()).files.filter((one) => one.name === glowName(id)));
}
const askLight = async (id) => (await askGlow(id)).text;
const hasLight = (id) => Boolean(lights.get(id)) && !isOld(lights.get(id));
async function showLight(file) {
  light.show(lights.get(file.id));
  if (lights.has(file.id)) return;
  const text = await askLight(file.id).catch((error) => console.error(error));
  if (text === undefined) return; // it didn't answer: the next time, then
  if (!lights.get(file.id)) lights.set(file.id, text);
  if (file === current) light.show(lights.get(file.id));
}
// The owner's part: reads them from the clip's file on this device and keeps them beside it for everybody.
const learning = new Set(); // ids that are at it now
const WEEK = 7 * 864e5; // a clip that couldn't be read is tried again after a week: the browser may have learnt it by then
const HOUR = 3600e3; // and one that took too long after an hour: the PC was busy. It goes on from where it was
const good = (there) => Boolean(there.text) && !isOld(there.text); // one from before gives way to a new one
async function learnGlow(id, file, wait = 20000, signal = undefined) {
  if (learning.has(id) || hasLight(id)) return;
  learning.add(id);
  const known = () => clips.some((one) => one.id === id);
  const was = known(); // Drive's list can be a moment behind with a new one
  // Meanwhile the clip can be deleted, or the owner gone.
  const wanted = () => !signal?.aborted && owner.known() && (!was || known());
  try {
    let there = await askGlow(id); // from before
    if (!wanted()) return;
    let text = there.text;
    if (!good(there)) {
      text = await readColours(file, wait, signal, kept(`half ${id}`), (some) => keep(`half ${id}`, some)).catch((error) => {
        if (!signal?.aborted) keep(`unread ${id}`, Date.now() + (error.late ? HOUR : WEEK));
        throw error;
      });
      keep(`half ${id}`, text); // so that it needn't be read again if Drive doesn't take it now
      if (!wanted()) return;
      there = await askGlow(id); // from another tab
      if (!wanted()) return;
      if (good(there)) text = there.text;
      else for (const [i, one] of filesOf(text).entries()) await owner.saveSubtitles(glowName(id), one, there.ids[i], GLOW_TYPE);
    }
    unkeep(`half ${id}`);
    unkeep(`unread ${id}`);
    lights.set(id, text);
    if (current?.id === id) light.show(text);
  } catch (error) {
    if (!signal?.aborted) console.error(error);
  } finally {
    learning.delete(id);
  }
}
// Clips from before there was such a light: on the owner's PC, from the clip folder, while nothing else is going on. It stops
// when a clip is opened and goes on when it is closed. Nothing comes from Drive for it, and nobody is asked for anything.
let reader = null; // what stops it, while it runs
let looked = new Set(); // clips that were looked for on this visit
async function learnOld() {
  const mine = () => desk.here && owner.by === "pc" && owner.known();
  if (reader || !mine()) return;
  const stop = (reader = new AbortController());
  const calm = () => mine() && !stop.signal.aborted && !current && !document.hidden && $("chip").hidden && !$("sheet").firstChild;
  try {
    let have;
    for (const file of clips) {
      if (!calm()) break;
      const { id } = file;
      if (looked.has(id) || learning.has(id) || hasLight(id) || Date.now() < Number(kept(`unread ${id}`) ?? 0)) continue;
      const here = (await desk.original(file)).file;
      if (!calm()) break;
      if (here) have ??= Object.groupBy((await (await fetch(glowsUrl(cfg))).json()).files, (one) => one.name);
      if (!calm()) break;
      looked.add(id);
      if (!here || good(wholeIn(have[glowName(id)] ?? []))) continue;
      await learnGlow(id, here, 60000, stop.signal);
      if (stop.signal.aborted) looked.delete(id);
    }
  } catch (error) {
    console.error(error);
  }
  reader = null;
  if (stop.signal.aborted && !current) learnOld(); // it was closed again while this one was still stopping
}
async function linesOf(file) {
  const text = subtitlesOf(texts, file.id);
  if (!text) return [];
  return reading(text, fromVtt);
}
let draft = null; // { id, lines }: what the owner is writing in the panel beside the clip, shown before it is saved
const draftOf = (file) => (draft?.id === file.id ? draft.lines : null);
const hasLines = (file) => (draftOf(file) ? draftOf(file).length > 0 : Boolean(subtitlesOf(texts, file.id)));
// One kind of subtitles at a time: the clip's own, or YouTube's when it has none. What showTube() puts here sees to it.
let oneKind = () => {};
async function showLines(file) {
  const written = draftOf(file);
  const has = hasLines(file);
  if (file === current) oneKind();
  $("cc").hidden = !has && !owner.known(); // the owner can have them made
  has ? $("cc").setAttribute("aria-pressed", wantLines) : $("cc").removeAttribute("aria-pressed");
  $("cc").setAttribute("aria-busy", sheets.making(file));
  $("cc").dataset.word = !has ? "Make subtitles" : `Subtitles ${wantLines ? "on" : "off"}`;
  $("cc").ariaLabel = has ? "Subtitles" : "Make subtitles";
  subtitles.set(written ?? []);
  subtitles.show(wantLines && has);
  player.classList.toggle("worded", wantLines && has);
  fit();
  if (written) return;
  const lines = await linesOf(file).catch(() => []);
  if (file === current && !draftOf(file)) subtitles.set(lines);
}
$("cc").onclick = () => {
  if (!subtitlesOf(texts, current.id) && !draftOf(current)?.length) return beside ? toast("Use Write from speech, under Subtitles") : sheets.makeLines(current);
  wantLines = !wantLines;
  try {
    localStorage["clip-drop subtitles"] = wantLines ? "on" : "off";
  } catch { /* kept for this visit only */ }
  showLines(current);
  toast(wantLines ? "Subtitles on" : "Subtitles off");
};

let saves = false; // a download is on its way: the page stays, so nothing is asked. Before all others that ask: they are heard in this order
addEventListener("beforeunload", (event) => saves && event.stopImmediatePropagation());
/* ---- the owner's buttons. What they do is in manage.mjs ---- */
const owner = makeOwner(cfg);
const visitors = makeVisitors({
  cfg, owner, openSheet, closeSheet, toast, go,
  signedIn: (then) => sheets.signedIn(then),
  about(id) {
    const file = clips.find((one) => one.id === id);
    if (file) return { title: clipText(file).title, address: `?v=${id}` };
    const beat = beats.find((one) => one.takes.some((take) => take.id === id));
    return beat ? { title: beat.title, address: `?tune=${beat.id}` } : null;
  },
});
const sheets = makeTools({
  cfg, owner, visitors, openSheet, closeSheet, leave, toast, linesOf, reload,
  time: () => video.currentTime,
  textOf: (file) => subtitlesOf(texts, file.id),
  notesOf: (file) => notesOf(noted, file.id),
  // Drive's list can be a moment behind, so what was just written is known from here.
  wrote(file, id, notes) {
    const name = notesName(file.id);
    noted = noted.filter((one) => one.name !== name);
    if (!id) return;
    noted.push({ id, name });
    read.set(id, notes);
    wroteAt.set(id, Date.now());
  },
  // The same for subtitles, or the panel would show the old ones again and take its own change for another device's.
  wroteWords(file, id, lines) {
    const name = subtitlesName(file.id);
    const old = subtitlesOf(texts, file.id);
    texts = texts.filter((one) => one.name !== name);
    if (!id) return void (old && scribbled.set(old.id, { at: Date.now(), file: null }));
    texts.push({ id, name });
    read.set(id, lines);
    wroteAt.set(id, Date.now());
  },
  linkOf: (file) => linkOf(links, file.id),
  learnGlow,
  // The same video, as far as its size tells: no two clips have the same number of bytes.
  twin: (file) => clips.find((one) => Number(one.size) === file.size),
  barsText,
  learnShape: async (file, { read, size }) => setShape(file, await readIndex(read, size).catch(() => null)),
  busy: (file) => file === current && showLines(file),
  // Subtitles as they are being written.
  preview(file, lines) {
    if (file !== current || !beside) return;
    draft = { id: file.id, lines };
    showLines(file);
  },
  changed,
  take: (files) => fitter.take(files),
  showLater: (place) => fitter.showLater(place),
  gone: (id) => fitter.gone(id),
  pass: (file) => fitter.pass(file),
});
// Everybody reads the comments. The buttons are only there where the owner has signed in, and the one to comment also for
// visitors, at a clip the owner has opened for it.
function ownButtonsShow() {
  $("edit").hidden = !owner.known();
  $("talk").hidden = !owner.known() && !theirs;
}
function changed() {
  const address = new URL(location);
  if (!owner.known() && address.searchParams.has("owner")) { // signed out: the next reload shouldn't bring the PC back in
    address.searchParams.delete("owner");
    history.replaceState(history.state, "", address);
    shownAt = location.href;
  }
  dock();
  ownButtonsShow();
  if (owner.signedIn()) {
    visitors.settle().catch(console.error);
    mend();
    shareCovers();
  }
  fitter.sendLater();
  looked = new Set(); // the clip folder may be open now
  learnOld();
  if (tab === "new" && !owner.known()) go("./");
  if (tab === "tunes" && !finding) home();
  tunes?.changed();
  if (current) {
    showPost(current);
    showLines(current);
  }
}
const fitter = makeFitter({
  owner, sheets, closeSheet, toast, reload, changed, chip: $("chip"), still: stillOf,
  original: (file, ask) => desk.original(file, ask),
  moved: () => desk.moved(),
  link: (id) => shareUrl(cfg, id),
  entry: (id) => clips.find((one) => one.id === id),
  rough: (id) => clips.some((one) => one.id === id && maybeRough(one)),
  twin: (file) => clips.find((one) => Number(one.size) === file.size),
  openSheet(...about) {
    video.pause();
    return openSheet(...about);
  },
  // Sounds that are dropped on the Tunes tab, or on its open sheet, are for there. Anywhere else they go to Files, as ever.
  beats(files) {
    if (tunes) return tunes.takes(files);
    if (!onTunes() || !owner.known() || !files.some(isSound)) return false;
    withTunes(() => tunes.takes(files));
    return true;
  },
});
const desk = makeDesk({
  openSheet, closeSheet, toast,
  twin: (file) => clips.find((one) => Number(one.size) === file.size),
  fitter,
  take: (some) => fitter.take(some, undefined, "tiktok"),
  wantsKeys: (error) => owner.wantsKeys(error),
  async signIn() {
    await owner.signIn(true);
    changed();
  },
});
$("edit").onclick = () => {
  const played = plays();
  if (!owner.signedIn()) video.pause(); // the sign-in lies over it
  sheets.clipSheet(current, () => played && video.paused && video.play().catch(() => {}));
};

/* ---- the owner's note, and comments on the play bar ---- */
let comments = [];
let theirs = null; // what visitors wrote at the open clip, or null where they can't
let everyone = []; // both, in their order
function mix() {
  everyone = everybody(comments, theirs ?? []);
  $("talks").hidden = !theirs || !everyone.length;
  $("talks").textContent = some(everyone.length, "comment");
  pointed = null;
  marked = 0;
  ownButtonsShow();
  fit();
  if (current) speak();
}
// Only an open clip asks the comments server. Without an answer everything stays as it was.
async function showTheirs(file, open) {
  const got = open && visitors.on ? await visitors.of(file.id).catch(console.error) : null;
  if (got === undefined || file !== current || JSON.stringify(got) === JSON.stringify(theirs) || (sent && theirs)) return;
  theirs = got;
  if (!got && composing && !owner.known()) compose(false);
  mix();
}
const forget = (ids) => {
  theirs = theirs?.filter(({ id }) => !ids.includes(id)) ?? null;
  mix();
};
$("talks").onclick = () => visitors.talkSheet({ own: comments, theirs: theirs ?? [], jump: (at) => seekTo(at), gone: forget });
// What visitors wrote since the owner last looked, over the list. Nobody else sees that button.
async function showNews() {
  if (!visitors.on || !owner.known()) return;
  if (owner.by === "pc") await visitors.settle().catch(console.error); // silently, an iPhone after its next Face ID
  if (!noted.some(({ description }) => !description || /"open":true/.test(description))) return;
  const got = await visitors.news().catch((error) => (console.error(error), null));
  if (!got) return;
  $("news").hidden = !got.fresh;
  $("news").textContent = some(got.fresh, "new comment");
  $("news").onclick = () => {
    $("news").hidden = true;
    visitors.newsSheet(got, (ids) => theirs && forget(ids));
  };
}
let pointed = null; // the comment under the mouse
const wroteAt = new Map(); // id of a notes file: when this page wrote it last
const lately = (id) => Date.now() - wroteAt.get(id) < 60000; // Drive's list, and what it says of a file, can be behind that long
async function notesFor(file) {
  return joinNotes(await Promise.all(notesOf(noted, file.id).map((beside) => reading(beside, readNotes))));
}
async function showNotes(file, fresh = true) {
  const put = (notes) => {
    comments = notes.comments;
    $("note").textContent = notes.note;
    $("note").hidden = !notes.note;
    mix();
  };
  landed = null;
  if (fresh) {
    theirs = null;
    put({ note: "", comments: [] }); // not the last clip's
  }
  const notes = await notesFor(file).catch((error) => (console.error(error), null));
  if (file !== current) return;
  if (notes) {
    put(notes);
    showTheirs(file, notes.open);
  } else toast("The comments didn't load. Google is holding them back in this browser"); // never gone without a word
}
let marked = 0; // the length that the marks were placed for
function speak() {
  const all = length();
  const marks = $("wave").querySelector(".marks");
  if (all !== marked) {
    marked = all;
    marks.innerHTML = all ? marksHtml(everyone, all, landed) : "";
  }
  if (composing) follow(all);
  const one = pointed ?? commentAt(everyone, wanted ?? video.currentTime);
  const said = $("said");
  [...marks.children].forEach((mark, i) => mark.classList.toggle("on", everyone[i] === one));
  if (one !== shown) said.getAnimations().forEach((move) => move.cancel());
  const fresh = one !== shown;
  shown = one;
  said.hidden = !one || !all || Boolean(composing);
  if (said.hidden) return void (shown = null);
  if (said.textContent !== one.text) said.textContent = one.text; // only ever as text: a visitor may have written it
  const room = said.parentNode.clientWidth;
  const spot = Math.min(1, one.at / all) * room;
  const left = Math.max($("talk").offsetWidth && $("talk").offsetWidth + 8, Math.min(room - said.offsetWidth, spot - 18)); // beside the owner's button
  said.style.left = `${left}px`;
  said.style.setProperty("--tip", `${Math.max(14, Math.min(said.offsetWidth - 14, spot - left))}px`);
  if (fresh && !still.matches) said.animate([{ opacity: 0, transform: "translateY(-10px) scale(.7)" }, { opacity: 1, offset: 0.4 }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3,1.4,.5,1)" });
}
let shown = null; // the comment in the bubble

/* ---- writing one, right under the bar. The clip waits meanwhile, and the bar still moves the moment ---- */
let composing = null; // { file, at, was }
let unsaved = 0; // comments on their way to Drive
let sent = 0; // visitors' ones on their way to their server
let landed = null; // the comment that has just come down on the bar
function follow(all) {
  if (video.paused && !video.seeking) composing.at = Math.round((wanted ?? video.currentTime) * 10) / 10;
  $("saying").placeholder = `Comment at ${clockText(composing.at)}`;
  let ghost = $("wave").querySelector(".ghost");
  if (!ghost) $("wave").append((ghost = Object.assign(document.createElement("i"), { className: `ghost${owner.known() ? "" : " guest"}`, textContent: owner.known() ? "C" : "" })));
  ghost.style.left = `${all ? Math.min(1, composing.at / all) * 100 : 0}%`;
}
const drafts = new Map(); // id of a clip: a comment that was written there and not sent
// done: the words were sent, or crossed out. Otherwise they are there again the next time.
function compose(on, done) {
  if (Boolean(composing) === on) return;
  const before = composing;
  composing = on ? { file: current, at: 0, was: plays() } : null;
  $("write").hidden = !on;
  player.classList.toggle("writes", on);
  if (on) {
    video.pause();
    $("saying").value = drafts.get(current.id) ?? "";
    composing.at = Math.round(video.currentTime * 10) / 10;
    $("saying").focus({ preventScroll: true }); // inside the tap, or an iPhone keeps its keyboard down
    $("saying").scrollIntoView({ block: "nearest" });
  } else {
    const text = $("saying").value;
    if (done || !text.trim()) drafts.delete(before.file.id);
    else drafts.set(before.file.id, text);
    $("saying").value = "";
    $("saying").blur();
    $("wave").querySelector(".ghost")?.remove();
  }
  if (current) speak();
  fit();
  return before;
}
function sendComment() {
  const text = $("saying").value;
  if (!text.trim()) return $("saying").focus();
  if (!owner.known()) return sendTheirs(text);
  sheets.signedIn(() => {
    if (!composing) return;
    const { file, at, was } = compose(false, true);
    const old = { note: $("note").textContent, comments };
    const next = withComment(old, { at, text });
    const mine = (landed = next.comments.find((one) => one.at === at && !comments.includes(one)));
    comments = next.comments; // on the bar at once, in Drive a moment later
    mix();
    if (was) video.play().catch(() => {});
    unsaved++;
    sheets.addComment(file, { at, text }).finally(() => unsaved--).then((all) => {
      // What another device wrote meanwhile shows as well, once nothing of this one is on its way.
      if (file === current && !composing && !unsaved && JSON.stringify(all) !== JSON.stringify({ note: $("note").textContent, comments })) showNotes(file, false);
    }, (error) => {
      console.error(error);
      toast(sheets.inWords(error));
      // The words aren't lost, wherever the owner is by now.
      const join = (other) => [text, other].filter((one) => one?.trim()).join(" ");
      if (file !== current) return void drafts.set(file.id, join(drafts.get(file.id)));
      if (composing) $("saying").value = join($("saying").value);
      comments = comments.filter((one) => one.at !== at || one.text !== mine?.text);
      mix();
      if (composing) return;
      compose(true);
      seekTo(at);
      $("saying").value = text;
    });
  });
}
// A visitor's goes to the comments server instead of the owner's Drive.
function sendTheirs(text) {
  const fax = $("write").elements.fax.value;
  const { file, at, was } = compose(false, true);
  const mine = (landed = { at, text: text.replace(/\s+/g, " ").trim(), guest: true });
  theirs = [...(theirs ?? []), mine]; // on the bar at once
  mix();
  if (was) video.play().catch(() => {});
  sent++;
  visitors.say(file.id, { at, text, fax }).finally(() => sent--).then((made) => {
    if (file !== current) return;
    if (!theirs?.includes(mine)) return void showNotes(file, false); // they were elsewhere in between
    theirs = theirs.map((one) => (one === mine ? made : one)); // as everybody gets it
    if (landed === mine) landed = made;
    mix();
  }, (error) => {
    console.error(error);
    toast(visitors.inWords(error));
    if (file !== current || !theirs?.includes(mine)) return void drafts.set(file.id, text); // the words aren't lost
    theirs = error.code === "closed" ? null : theirs.filter((one) => one !== mine);
    mix();
    if (!theirs) return;
    if (composing) return void ($("saying").value ||= text);
    compose(true); // the words aren't lost
    seekTo(at);
    $("saying").value = text;
  });
}
$("talk").onclick = () => compose(true);
const unsay = (done) => compose(false, done).was && video.play().catch(() => {});
$("unsaid").onclick = () => void unsay(true);
$("write").onsubmit = (event) => {
  event.preventDefault();
  sendComment();
};
$("write").onkeydown = (event) => {
  event.stopPropagation(); // letters are words here, not the player's keys
  if (event.key === "Escape") unsay();
};
// A tap beside it puts away an empty one. Words stay until they are sent or crossed out.
player.addEventListener("pointerdown", (event) => {
  if (!composing || event.target.closest("#write, #wave, .keys, #sheet")) return;
  event.stopPropagation();
  swiped = Date.now();
  if ($("saying").value.trim()) $("saying").blur();
  else unsay();
}, true);
$("wave").addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  const box = $("wave").getBoundingClientRect();
  const spot = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
  if (length()) wave.aim(spot, clockText(spot * length()));
  pointed = $("wave").classList.contains("grab") ? null : commentNear(everyone, (event.clientX - box.left) / box.width, length(), box.width) ?? null;
  speak();
});
$("wave").addEventListener("pointerleave", () => {
  wave.aim(null);
  pointed = null;
  if (current) speak();
});
/* ---- the player ---- */
const wave = scrubber($("wave"), scrub);
const length = () => (Number.isFinite(video.duration) && video.duration) || Number(current?.videoMediaMetadata?.durationMillis) / 1000 || 0;
const around = (step) => clips[(clips.indexOf(current) + step + clips.length) % clips.length];

let sayTimer;
function say(text, side = "", stay = false) {
  $("say").textContent = text;
  $("say").className = `say on ${side}`;
  clearTimeout(sayTimer);
  if (!stay) sayTimer = setTimeout(() => $("say").classList.remove("on"), 700);
}

function draw() {
  if (!current) return;
  const all = length();
  wave.draw(all ? Math.min(1, (wanted ?? video.currentTime) / all) : 0);
  $("now").textContent = clockText(wanted ?? video.currentTime);
  wave.tell($("now").textContent);
  $("length").textContent = all ? clockText(all) : "";
  $("wave").ariaValueMax = all.toFixed(1);
  $("wave").ariaValueNow = video.currentTime.toFixed(1);
  $("wave").ariaValueText = `${clockText(video.currentTime)} of ${clockText(all)}`;
  speak();
  loads();
}
// How far it has loaded from here on.
function loads() {
  const { buffered, currentTime } = video;
  const all = length();
  if (!all || !buffered.length) return wave.got(null);
  let to = currentTime;
  for (let i = 0; i < buffered.length; i++) if (buffered.start(i) <= currentTime + 0.5) to = Math.max(to, buffered.end(i));
  wave.got(to / all);
}
function buttons() {
  const paused = video.paused || video.ended;
  put($("play"), paused ? "play" : "pause", paused ? "Play" : "Pause");
  put($("mute"), video.muted ? "off" : "on", "Sound"); // pressed says whether it is on
  $("mute").dataset.word = `Sound ${video.muted ? "off" : "on"}`;
  $("mute").setAttribute("aria-pressed", !video.muted);
  $("loud").hidden = !video.muted && !LEVELS; // a browser may start a clip without sound, and nobody looks for that behind the gear
  if (LEVELS) {
    const to = video.muted ? 0 : Math.round(Math.sqrt(video.volume) * 100);
    put($("loud"), to ? "on" : "off", video.muted ? "Turn sound on" : "Volume");
    $("level").value = to;
    $("level").style.setProperty("--to", `${to}%`);
    $("level").ariaValueText = `${to}%`;
  }
  const leave = full && canFill();
  $("full").hidden = video === deck && !canFill(); // YouTube's own button does it there, in one tap
  put($("full"), leave ? "small" : "full", leave ? "Leave full screen" : "Full screen");
  $("wave").classList.toggle("run", !paused);
}
function ring(part) {
  $("load").hidden = part === null;
  $("load").classList.toggle("spin", part === undefined);
  $("load").querySelector("circle + circle").style.strokeDashoffset = 100 - (part ?? 0.25) * 100;
  $("loaded").textContent = part === undefined ? "" : `${Math.floor((part ?? 0) * 100)}%`;
  $("early").hidden = part === undefined;
}

let wanted = null; // where to seek once the phone has finished the last seek
function seekTo(seconds) {
  const to = Math.max(0, Math.min(length() - 0.05, seconds));
  if (!video.readyState) return;
  if (video.seeking) wanted = to;
  else video.currentTime = to;
  $("wave").classList.remove("run"); // jump, don't glide
  draw();
}

/* ---- a clip gets ready before it is opened ----
   Most of the wait is Drive's: about a second for each of the first requests. So the browser may ask for the start of
   one clip ahead of time: the newest one, one that a finger or mouse rests on, or the next one when the open clip has
   nothing left to load. Only ever one, only its first part, and never while a phone is playing. */
function ready(file, asked = false) {
  if (!file || tubeFirst(file)) return; // for one on YouTube Drive isn't needed
  if (file === current || spare.dataset.clip === file.id) return;
  if (!asked && thrifty()) return;
  if (PHONE && bitrate(file) >= HEAVY) return; // it asks first
  if (shapeOf(file)?.label > 0) return; // H.265 takes another way: see player.mjs
  if (spare.getAttribute("src")) return; // it holds one already, which stays ready
  spare.dataset.clip = file.id;
  spare.preload = asked ? "auto" : "metadata";
  settled().then(() => {
    if (spare.dataset.clip === file.id && !spare.getAttribute("src")) spare.src = addressOf(cfg, file);
  });
}
function unready() {
  if (!spare.dataset.clip) return;
  delete spare.dataset.clip;
  spare.removeAttribute("src");
  spare.load();
}
const loaded = () => video.duration && video.buffered.length && video.buffered.end(video.buffered.length - 1) > video.duration - 0.3;
const readyNext = () => current && video !== deck && clips.length > 1 && (video.ended || (!PHONE && loaded())) && ready(around(1));
onVideo("ended", readyNext);
onVideo("progress", readyNext);
onVideo("progress", loads);
// A finger that stays on a card for a moment is a tap, not a scroll.
let resting;
const rest = (event) => {
  clearTimeout(resting);
  const card = event.target.closest?.("a[data-id]");
  if (card) resting = setTimeout(() => ready(clips.find((file) => file.id === card.dataset.id), true), event.pointerType === "mouse" ? 120 : 60);
};
$("view").addEventListener("pointerdown", rest);
$("view").addEventListener("pointerover", (event) => event.pointerType === "mouse" && rest(event));
for (const type of ["pointercancel", "pointerleave", "pointermove"]) $("view").addEventListener(type, (event) => (event.pointerType !== "mouse" || type === "pointerleave") && clearTimeout(resting));

let playedBefore = false;
let caught = null; // a tap on a comment's mark goes to its moment; a finger that moves on is free again
const plays = () => !video.paused || Boolean(video.starting); // YouTube's player takes a moment to begin
function scrub(part, step) {
  if (step === "start") {
    const one = commentNear(everyone, part, length(), $("wave").clientWidth);
    caught = one && { part, to: one.at / length() };
  }
  if (caught && part !== null && Math.abs(part - caught.part) * $("wave").clientWidth < 8) part = caught.to;
  else caught = null;
  if (step === "start") {
    playedBefore = plays();
    video.pause();
  }
  if (part !== null) {
    wanted = null;
    if (step === "start") wave.leap();
    seekTo(part * length());
    wave.draw(part);
    $("now").textContent = clockText(part * length());
    wave.tell($("now").textContent);
  }
  if (step === "end" && playedBefore) video.play().catch(() => {});
  wake();
}
function skip(seconds) {
  wave.leap();
  seekTo((wanted ?? video.currentTime) + seconds);
  say(seconds > 0 ? "5 s ahead" : "5 s back", seconds > 0 ? "right" : "left");
  wake();
}
function toggle() {
  const heavy = $("over").querySelector("[data-heavy], [data-again]");
  if (heavy) return heavy.click();
  if (!video.getAttribute("src")) return;
  if (video.paused) video.play().catch(() => {});
  else video.pause();
}
function setRate(value) {
  rate = Number(value);
  video.defaultPlaybackRate = video.playbackRate = rate;
}

for (const type of ["play", "pause", "ended", "volumechange", "loadedmetadata"]) onVideo(type, () => {
  buttons();
  draw();
  wake();
});
// Four times a second is enough for the scrubber: it glides in between, and the phone is left to the video.
onVideo("timeupdate", () => {
  if (wanted !== null || $("wave").classList.contains("grab")) return;
  $("wave").classList.toggle("run", !video.paused);
  draw();
});
onVideo("seeked", () => {
  if (wanted === null) return;
  const to = wanted;
  wanted = null;
  video.currentTime = to;
});
let stall;
onVideo("waiting", () => {
  clearTimeout(stall);
  stall = setTimeout(() => $("load").hidden && !video.paused && ring(), 500);
});
onVideo("play", () => video.classList.contains("hide") && ring());
onVideo("play", () => current && tunes?.hush()); // one sound at a time
$("sheet").addEventListener("play", ({ target }) => target.muted || tunes?.hush(), true); // also with a clip on the owner's PC
onVideo("pause", () => $("load").classList.contains("spin") && ring(null));
onVideo("playing", () => {
  clearTimeout(stall);
  ring(null);
  video.classList.remove("hide");
});

function start(file, from, quiet) {
  $("over").innerHTML = "";
  ring();
  const closed = new AbortController();
  const { signal } = closed;
  let waiting = from;
  let moment = from; // where it is, also after the video was taken away: another way to it goes on from there
  const place = () => {
    if (waiting) video.currentTime = Math.min(waiting, Math.max(0, video.duration - 1));
  };
  if (video.readyState) place();
  video.addEventListener("loadedmetadata", place, { signal });
  video.addEventListener("playing", () => (waiting = 0), { signal });
  video.addEventListener("timeupdate", () => !waiting && video.readyState && (moment = video.currentTime), { signal });
  video.addEventListener("seeking", () => video.readyState && (moment = video.currentTime), { signal }); // it may never get there
  video.addEventListener("emptied", () => (waiting = moment = wanted ?? moment), { signal });
  engine = watch(cfg, file, video, (part) => {
    ring(part ?? undefined);
    if (part === null) setTimeout(() => video.paused && !signal.aborted && ring(null), 300); // the phone refused to start it
  }, (refused, why, lost) => {
    moment = wanted ?? moment;
    ring(null);
    if (wantStats && refused) say(`Google: ${why || "no reason"}`, "", true);
    video.pause();
    const post = postId(file);
    $("over").innerHTML = lost ? lostHtml(moment >= 1 ? clockText(moment) : "") : post && noTube.has(file.id) ? neitherHtml(post, refused ? why : null) : refused ? refusedHtml(post, why) : cantPlayHtml(cfg, file, post);
    const tube = $("over").querySelector("[data-tube]");
    if (tube) tube.onclick = () => {
      showTube(file, moment);
    };
    const again = $("over").querySelector("[data-again]");
    if (again) again.onclick = () => {
      const side = noTube.delete(file.id) ? undefined : "drive"; // both once more, or the one that was asked for
      openClip(file, moment, side);
    };
  }, shapeOf(file), quiet);
  if (video.paused) ring(null);
  engine.index.then((index) => {
    if (!index) return;
    setShape(file, index);
    if (!signal.aborted) wave.bars(shapeOf(file).bars);
  });
  if (wantStats) import("./stats.mjs").then(({ showStats }) => signal.aborted || showStats(player.querySelector(".controls"), video, engine.facts, signal));
  closeClip = () => {
    closed.abort();
    engine.stop();
    closeClip = () => {};
  };
}

// A clip that is on YouTube plays from there, and from Drive when YouTube can't. side: the one that was asked for.
function openClip(file, from = 0, side = tubeFirst(file) ? "youtube" : "drive", quiet = false) {
  compose(false);
  closeClip();
  clearTimeout(resting);
  video.pause();
  video.classList.add("hide");
  if (spare.dataset.clip === file.id) {
    [video, spare] = [spare, video];
    video.muted = spare.muted;
    video.volume = spare.volume;
    video.ariaHidden = null;
    spare.ariaHidden = "true";
    delete video.dataset.clip;
    video.preload = "auto";
  } else unready();
  current = file;
  sideways();
  $("sides").hidden = side === "youtube" || !postId(file);
  stopLooking(); // the open clip gets the whole line
  wanted = null;
  clearTimeout(stall);
  ring(null);
  setRate(rate);
  wave.bars(barsOf(file));

  [...reel.children].forEach((pane, i) => {
    const image = pane.firstElementChild;
    const url = stillOf(around(i - 1), 1000);
    if (image.getAttribute("src") !== url) url ? (image.src = url) : image.removeAttribute("src");
  });
  reel.style.transform = "";
  const glows = [...player.querySelectorAll(".glow")];
  const old = glows.find((glow) => glow.classList.contains("on"));
  const glow = glows.find((one) => one !== old);
  const small = stillOf(file, 32);
  if (small) glow.src = small;
  else glow.removeAttribute("src");
  glow.classList.toggle("on", Boolean(small));
  old?.classList.remove("on");
  tint(file);
  reader?.abort(); // the open clip gets all that this computer has
  showLight(file);

  const { title, name, time, day } = clipText(file);
  $("title").textContent = $("name").textContent = title;
  $("when").textContent = name ? `${day}, ${time}` : day;
  showPost(file);
  $("save").href = downloadUrl(cfg, file.id);
  document.title = `${title}, ${day} - cupid-drop`;
  buttons();
  draw();
  showLines(file);
  showNotes(file);

  if (side === "youtube") return showTube(file, from);
  const load = bitrate(file);
  if (load < HEAVY || !matchMedia("(pointer: coarse)").matches) return start(file, from, quiet);
  $("over").innerHTML = `<div class="heavy"><b>Heavy clip, ${Math.round(load)} Mbps</b><p>It may stutter on a phone, even on good Wi-Fi.</p><div><button type="button" class="pill w" data-heavy>Play anyway</button>${postId(file) ? '<button type="button" class="pill" data-tube>YouTube version</button>' : ""}</div></div>`;
  $("over").querySelector("[data-heavy]").onclick = () => start(file, from);
  if (postId(file)) $("over").querySelector("[data-tube]").onclick = () => {
    showTube(file, from);
  };
}

/* ---- the YouTube version of a clip. Drive is for downloads, for clips that aren't posted, and for when YouTube fails ---- */
// Only then there is a way back. What failed a moment ago gets a new chance.
$("sides").onclick = () => {
  noTube.delete(current.id);
  openClip(current, video.currentTime);
};
const noTube = new Set(); // clips that YouTube couldn't play on this visit
function tubeFirst(file) {
  return Boolean(postId(file)) && !noTube.has(file.id);
}
function showPost(file) {
  $("sides").hidden = !postId(file) || player.classList.contains("tubed");
  if (!postId(file) && player.classList.contains("tubed")) openClip(file);
}
// The same buttons as for the clip itself. ownButtons: with YouTube's in the picture as well, for its quality menu, and
// only for the clip that is open. They go again when the mouse leaves the picture after using them. That takes a
// new player, and YouTube keeps the picked quality for it (seen in Chrome on Dec 24, 2026; its documentation doesn't say).
let ownButtons = false;
const canFill = () => Boolean(player.requestFullscreen);
function showTube(file, at = 0) {
  closeClip(); // Drive has nothing to do meanwhile
  ownButtons = false; // every clip starts with a clean picture
  $("sides").hidden = true;
  const kept = video;
  kept.pause();
  ring(null);
  $("over").innerHTML = "";
  $("tube").hidden = false;
  deck.muted = kept.muted;
  video = deck;
  wanted = null;
  setRate(rate);
  const lines = $("lines");
  stage.after(lines);
  player.classList.add("tubed");
  fit();
  const id = postId(file);
  // An iPhone gives its whole screen to a video only, never to a page. A tap on this page doesn't count in
  // YouTube's picture, so only YouTube's own full screen button can do it. On an iPhone YouTube's buttons are always on.
  const closed = new AbortController();
  let slow; // its player never answers: something on the way holds it back
  const wait = (on = true) => {
    player.classList.toggle("awaits", on);
    fit();
  };
  // YouTube's documentation names no way to turn its subtitles off again, so a player that was opened with them makes
  // place for one without. A paused clip stays paused at its moment.
  let theirs = false;
  let begun = false; // the player that is there has played
  const open = (from, rest = false) => {
    theirs = wantLines && !hasLines(file);
    begun = false;
    wait(false);
    $("sharp").textContent = "HD";
    $("sharp").ariaLabel = "Choose the quality with YouTube's own buttons";
    $("sharp").setAttribute("aria-pressed", ownButtons);
    deck.open(id, {
      at: from,
      own: ownButtons || !canFill(),
      wide: !canFill(),
      rest,
      captions: theirs, // ours are shown when there are any
      sharp: (label) => ($("sharp").textContent = label || "HD"),
      blocked() {
        // Whoever comes from a link hasn't tapped anything yet, and sound needs that. It starts without, as from Drive.
        // An iPhone stops when the sound comes on later, so there it asks for the tap.
        if (APPLE || deck.muted || navigator.userActivation?.hasBeenActive !== false) return wait();
        deck.muted = true;
        deck.play();
        setTimeout(() => !closed.signal.aborted && deck.paused && wait(), 2500);
      },
      fail(code) {
        clearTimeout(slow);
        const known = noTube.has(file.id); // it was asked for all the same: then the page says what is wrong
        const now = deck.currentTime || from;
        noTube.add(file.id);
        if (!known) {
          toast(`${tubeWhy(code)}, so here's Drive`);
          return openClip(file, now, "drive", !deck.asked || document.hidden); // it stays paused if somebody paused it, or put the page away
        }
        deck.stop();
        player.classList.add("lost");
        $("over").innerHTML = noTubeHtml(id);
        $("over").querySelector("[data-back]").onclick = () => openClip(file, at, "drive");
      },
    });
    clearTimeout(slow);
    slow = setTimeout(() => deck.readyState || deck.failed?.(), 15000);
    buttons();
    draw();
  };
  $("sharp").onclick = () => {
    showGears(false);
    if (!canFill()) return toast("Pick the quality under the gear in the video");
    ownButtons = !ownButtons;
    open(deck.currentTime);
    if (ownButtons) toast("Pick it under the gear in the video. Then it is clean again");
  };
  deck.addEventListener("playing", () => {
    begun = true;
    wait(false);
  }, { signal: closed.signal });
  // A new video is rough until YouTube has made its 4K version. A player only knows what was there when it was opened,
  // so looking again takes a new one.
  let looks = false;
  const rough = () => {
    const there = deck.sharpThere();
    const soon = maybeRough(file) && !there;
    if ($("soon").hidden === soon) {
      $("soon").hidden = !soon;
      fit();
    }
    if (looks && there !== null) {
      looks = false;
      toast(there ? "The sharp version is there. Pick 4K under the gear" : "Not yet. Give it a few more minutes");
    }
  };
  deck.addEventListener("loadedmetadata", rough, { signal: closed.signal });
  deck.addEventListener("playing", rough, { signal: closed.signal });
  $("soon").querySelector("button").onclick = () => {
    looks = true;
    open(deck.currentTime);
  };
  // The page can't see what is pressed in YouTube's picture, only that something was, and that the mouse has left.
  let done = false;
  let tidying;
  const tidy = () => {
    clearTimeout(tidying);
    if (ownButtons && done && !deck.paused) tidying = setTimeout(() => {
      if (closed.signal.aborted || deck.paused) return;
      ownButtons = done = false;
      open(deck.currentTime);
    }, 1200);
  };
  $("tube").addEventListener("pointerleave", (event) => {
    done = event.pointerType === "mouse" && ownButtons && document.activeElement?.parentNode === $("tube");
    tidy();
  }, { signal: closed.signal });
  $("tube").addEventListener("pointerenter", () => {
    done = false;
    clearTimeout(tidying);
  }, { signal: closed.signal });
  deck.addEventListener("playing", tidy, { signal: closed.signal });
  closeClip = () => {
    closeClip = oneKind = () => {};
    closed.abort();
    clearTimeout(slow);
    wait(false);
    deck.stop();
    video = kept;
    video.muted = deck.muted;
    if (LEVELS) video.volume = deck.volume;
    $("tube").hidden = true;
    $("over").before(lines);
    $("soon").hidden = true;
    player.classList.remove("tubed", "lost");
    fit();
  };
  showLines(file);
  wake();
  open(at);
  oneKind = () => {
    const wants = wantLines && !hasLines(file);
    if (wants === theirs || (wants && beside)) return; // an empty box may be filled again in a moment
    open(Math.min(deck.currentTime, Math.max(0, length() - 0.1)), begun ? deck.paused : !deck.asked); // paused, or not asked to play before it answered
  };
}

const moving = () => [reel, $("tube")]; // what goes along with the finger
let stepping = false;
async function step(by, from = 0) {
  if (stepping || beside || !current || clips.length < 2) return;
  stepping = true;
  const file = around(by);
  learnt();
  const slides = still.matches ? [] : moving().map((one) => one.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${-by * 104}%)` }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" }));
  const url = new URL(`?v=${file.id}${wantStats ? "&stats" : ""}`, location);
  const was = current;
  await slides[0]?.finished.catch(() => {});
  const here = current === was && !$("sheet").firstChild; // or the player was closed meanwhile, or Share or the pencil pressed: that is for this clip
  if (here) {
    history.replaceState(null, "", url);
    shownAt = location.href;
    openClip(file);
  }
  for (const slide of slides) slide.cancel();
  for (const one of moving()) one.style.transform = "";
  // An iPhone can stand still for two seconds right here, while it puts YouTube's player away. What is there by then stays on
  // the screen, so the new title may not begin unseen.
  if (here) move($("info"), [{ transform: `translateY(${by * 22}px)`, opacity: 0.6 }, { transform: "none", opacity: 1 }], 360);
  stepping = false;
  wake();
}

/* ---- touch: tap, double tap at the sides, hold for slow motion, swipe for the next clip ----
   A swipe may begin anywhere but on what is dragged itself: the play bar and the sliding choices. YouTube's picture keeps
   its touches to itself, so there it begins below or above it. */
let swiped = 0;
for (const area of [stage, player]) {
  let touch = null;
  let holdTimer;
  let held = false;
  let tapTimer;
  let lastTap = 0;
  area.addEventListener("pointerdown", (event) => {
    if (event.button || !event.isPrimary) return;
    if (area === stage ? event.target.closest("button, a") : stage.contains(event.target) || event.target.closest("#wave, .seg, #gears, .slide, #sheet, #write") || player.classList.contains("tall")) return;
    // A thumb rolls a little on a button, and that is still a press.
    touch = { x: event.clientX, y: event.clientY, at: Date.now(), dy: 0, woke: calm.woke(), slack: event.target.closest("button, a") ? 30 : 10 };
    if (area !== stage) return;
    area.setPointerCapture(event.pointerId);
    holdTimer = setTimeout(() => {
      if (!touch || video.paused) return;
      held = true;
      video.playbackRate = 0.25;
      say("Slow motion", "", true);
    }, 380);
  });
  area.addEventListener("pointermove", (event) => {
    if (!touch || held) return;
    const dy = event.clientY - touch.y;
    if (!touch.dy) {
      const dx = Math.abs(event.clientX - touch.x);
      if (Math.max(dx, Math.abs(dy)) <= touch.slack) return;
      clearTimeout(holdTimer);
      if (dx > Math.abs(dy) || beside) return void (touch = null); // what is being edited belongs to this clip
      area.setPointerCapture(event.pointerId); // a button under the finger isn't pressed any more
    }
    touch.dy = dy || 1;
    if (!stepping && !still.matches && clips.length > 1) for (const one of moving()) one.style.transform = `translateY(${dy}px)`;
  });
  const end = (event) => {
    clearTimeout(holdTimer);
    if (!touch) return;
    const { dy, at, woke } = touch;
    touch = null;
    if (held) {
      held = false;
      video.playbackRate = rate;
      $("say").classList.remove("on");
      return;
    }
    if (dy) {
      swiped = Date.now();
      const far = Math.abs(dy) > 56 || Math.abs(dy) / (Date.now() - at) > 0.45;
      if (event.type === "pointerup" && far && current && clips.length > 1 && !stepping) return step(dy < 0 ? 1 : -1, dy);
      if (stepping) return;
      for (const one of moving()) {
        one.style.transform = "";
        if (!still.matches) one.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 300, easing: "ease-out" });
      }
      return;
    }
    if (area !== stage || event.type !== "pointerup") return;
    const box = stage.getBoundingClientRect();
    const across = (event.clientX - box.left) / box.width;
    const side = across < 0.36 ? -1 : across > 0.64 ? 1 : 0;
    if (side && Date.now() - lastTap < 300) {
      clearTimeout(tapTimer);
      lastTap = Date.now();
      return skip(side * 5);
    }
    lastTap = Date.now();
    if (woke) return; // it brought the buttons back, and that is all
    if (video === deck && !video.paused) return; // beside YouTube's picture, on an iPhone held sideways: it sends the buttons away (calm.mjs)
    if (side) tapTimer = setTimeout(toggle, 260);
    else toggle();
  };
  area.addEventListener("pointerup", end);
  area.addEventListener("pointercancel", end);
}
player.addEventListener("click", (event) => {
  if (Date.now() - swiped > 350) return;
  event.preventDefault();
  event.stopPropagation();
}, true);
// A mouse has a wheel. One roll is one clip: what a touchpad sends on afterwards doesn't count.
let rolled = 0;
let quiet;
player.addEventListener("wheel", (event) => {
  if ($("sheet").firstChild || event.ctrlKey || player.classList.contains("tall") || event.target.closest("#gears, .slide")) return;
  clearTimeout(quiet);
  quiet = setTimeout(() => (rolled = 0), 160);
  if (rolled === null) return;
  rolled += event.deltaY * (event.deltaMode ? 30 : 1);
  if (Math.abs(rolled) < 50) return;
  step(Math.sign(rolled));
  rolled = null;
}, { passive: true });
// Nothing on the page shows that a swipe works, so it is said once.
const learnt = () => keep("swipes", "yes");
function teach() {
  if (clips.length < 2 || kept("swipes")) return;
  setTimeout(() => {
    if (!current || kept("swipes") || $("sheet").firstChild || $("toast").classList.contains("on")) return;
    toast(PHONE ? "Swipe up for the next clip" : "Scroll for the next clip");
    learnt();
  }, 2500);
}

/* ---- the gear: what is needed now and then ---- */
const geared = () => player.classList.contains("geared");
function showGears(on) {
  $("gear").setAttribute("aria-expanded", on);
  player.classList.toggle("geared", on);
  if (on) setSpeed(rate);
  if (full) fit();
  wake();
}
// A tap beside it only puts it away.
player.addEventListener("pointerdown", (event) => {
  if (!geared() || event.target.closest("#gears, #gear, #sheet")) return;
  const row = full && (turned || video === deck); // there it is a row of its own, in nobody's way
  if (row) return;
  event.stopPropagation();
  swiped = Date.now();
  showGears(false);
}, true);

/* ---- the picture is as large as what is under it leaves room for ---- */
function fit() {
  if (player.hidden) return;
  besideFit();
  const pad = getComputedStyle(player);
  const beside = [player.querySelector(".bar"), $("asks"), player.querySelector(".foot"), ...(video === deck ? [$("lines")] : [])];
  const rest = beside.reduce((all, one) => all + one.offsetHeight, parseFloat(pad.paddingTop) + parseFloat(pad.paddingBottom));
  player.style.setProperty("--rest", `${Math.ceil(rest)}px`);
  light.fit(); // before the next line: what holds the light is as long as the page
  const lean = player.classList.contains("lean");
  player.classList.toggle("tall", !full && !lean && player.scrollHeight > player.clientHeight + 1); // then a finger scrolls, and swipes only on the picture
  if (!lean) return;
  const last = [foot, $("asks"), $("lines"), stage].find((one) => one.offsetHeight && one.offsetParent === player);
  page.style.setProperty("--under", `${last.offsetTop + last.offsetHeight}px`);
}
/* ---- a panel beside the clip, which plays on: at the side on a wide screen, below it on a phone ----
   lean: the picture with one row of buttons, for a small screen. A phone's keyboard covers the page without making it
   smaller, and may push it up, so both keep to what can still be seen. */
let beside = false;
const foot = player.querySelector(".foot");
const ASIDE = matchMedia("(min-width: 900px), (min-width: 640px) and (orientation: landscape)");
let seen = 0; // how much of the page's height that was
function besideFit() {
  const { scale = 1, height = innerHeight, offsetTop = 0 } = window.visualViewport ?? {};
  if (!beside || scale > 1.01) return; // two fingers made it larger: nothing moves under them
  const aside = ASIDE.matches;
  for (const [name, on] of Object.entries({
    aside,
    lean: !aside || innerWidth < 1000 || innerHeight <= 560,
    low: !aside && height < 480, // the words being typed are in the panel, so their row goes first
    lowest: !aside && height < 360,
  })) player.classList.toggle(name, on);
  page.style.setProperty("--seen", `${Math.round(height)}px`);
  page.style.setProperty("--pushed", `${Math.round(offsetTop)}px`);
  if (Math.abs(height - seen) > 40) requestAnimationFrame(showField); // a keyboard came or went
  seen = height;
}
// The field that is typed in stays in sight. Not by scrollIntoView: that would move the page as well.
function showField() {
  const field = document.activeElement;
  const box = $("sheet").querySelector(".beside [role=dialog]");
  if (!box?.contains(field) || !field.matches("input, textarea")) return;
  const [at, room] = [field.getBoundingClientRect(), box.getBoundingClientRect()];
  if (at.top < room.top + 12 || at.bottom > room.bottom - 12) box.scrollTop += at.top - room.top - 12;
}
function setBeside(on) {
  if (beside === on) return;
  beside = on;
  player.classList.toggle("beside", on);
  if (!on) player.classList.remove("aside", "lean", "low", "lowest");
  seen = 0;
  player.scrollTop = 0;
  if (draft) {
    draft = null;
    if (current) showLines(current);
  }
  sideways();
  fit();
}
for (const type of ["resize", "scroll"]) window.visualViewport?.addEventListener(type, () => beside && fit());
ASIDE.addEventListener("change", () => beside && fit());
const watcher = new ResizeObserver(fit);
for (const one of [player, stage, player.querySelector(".foot"), $("lines"), $("asks")]) watcher.observe(one);
player.addEventListener("animationend", ({ animationName }) => animationName === "rise" && fit()); // while the buttons rise the page is longer than it will be
new ResizeObserver(() => player.style.setProperty("--long", `${$("length").offsetWidth}px`)).observe($("length")); // how far the time moves over when the length goes
new ResizeObserver(() => current && speak()).observe($("wave")); // a paused clip's bubble stays at its dot when the bar gets narrower

stage.addEventListener("contextmenu", (event) => event.preventDefault());

/* ---- the buttons go while the clip plays and nobody does anything ---- */
const calm = makeCalm({
  player,
  goes: () => Boolean(current) && !video.paused,
  // ownButtons: somebody is in YouTube's own menu.
  busy: () => beside || (turned && $("toast").classList.contains("on")) || stepping || ownButtons || Boolean(composing) || geared() || !$("slide").hidden || $("wave").classList.contains("grab") || Boolean($("sheet").firstChild || $("over").firstChild) || /\b(awaits|lost)\b/.test(player.className),
  at: () => video.currentTime,
  blind: () => video === deck,
  theirs: () => !canFill(),
  tell: lightsOut,
});
function wake() {
  calm.wake();
}

/* ---- full screen: ours on a computer, the phone's own on an iPhone, which shows a video best by itself ---- */
function fullscreen() {
  if (beside) return; // the panel would lie over the picture
  if (document.fullscreenElement) document.exitFullscreen();
  else if (canFill()) player.requestFullscreen().catch(() => {});
  else if (video !== deck) video.webkitEnterFullscreen?.();
}
function setFull(on) {
  full = on;
  player.classList.toggle("full", full);
  showGears(false);
  // A computer in full screen shows only what is inside the player.
  const place = document.fullscreenElement === player ? player : document.body;
  if ($("sheet").parentNode !== place) place.append($("sheet"), $("leaving"), $("toast")); // put in anew, a field in it would lose its keyboard
  buttons();
  wake();
  fit();
}
document.addEventListener("fullscreenchange", () => setFull(document.fullscreenElement === player));

/* ---- an iPhone that is turned sideways ----
   It gives its whole screen to a video only, never to a page, and not for a turn: it wants a tap on the video itself. So the
   clip gets all that Safari's bars leave. While it plays and nobody touches anything that is the picture alone, and a touch
   brings the row with the bar back (style.css: .turned). */
const SIDEWAYS = matchMedia("(orientation: landscape) and (max-height: 500px)");
const COVERS = document.querySelector("meta[name=viewport]").content;
function sideways() {
  const held = !canFill() && Boolean(current) && SIDEWAYS.matches;
  // While a page reaches under the notch, Safari draws the video in YouTube's frame that much too far to the right. So it
  // doesn't meanwhile. A new element, because of a changed one Safari doesn't always take notice after a turn.
  const was = document.querySelector("meta[name=viewport]");
  const content = held ? COVERS.replace(/,\s*viewport-fit=cover/, "") : COVERS;
  if (was.content !== content) was.replaceWith(Object.assign(document.createElement("meta"), { name: "viewport", content }));
  if (turned === (held && !beside)) return;
  turned = !turned;
  player.classList.toggle("turned", turned);
  bars();
  setFull(turned);
  if (turned) calm.rest();
}
SIDEWAYS.addEventListener("change", sideways);
// The picture grows when the row goes, and makes place when it comes. It has its new size at once and only looks as if it
// were on its way there, or YouTube would have to lay itself out at every step.
let frame = null;
new ResizeObserver(() => {
  const one = video === deck ? $("tube") : reel;
  const { offsetWidth: wide, offsetLeft: left, offsetTop: top } = one;
  const from = frame;
  frame = turned ? { one, wide, left, top, room: innerWidth } : null;
  if (!frame || from?.one !== one || from.room !== innerWidth || from.wide === wide || still.matches) return;
  one.animate([{ transformOrigin: "0 0", transform: `translate(${from.left - left}px,${from.top - top}px) scale(${from.wide / wide})` }, { transformOrigin: "0 0", transform: "none" }], { duration: 420, easing: "cubic-bezier(.3,.9,.3,1)" });
}).observe(stage);

/* ---- a still grows into the player, and shrinks back to its place ---- */
const cardOf = (file) => file && $("view").querySelector(`[data-id="${file.id}"]`);
async function fly(card, opening, top) {
  if (!card || still.matches || full) return;
  const small = card.querySelector(".still");
  const from = small.getBoundingClientRect();
  const to = stage.getBoundingClientRect();
  const scale = from.width / to.width;
  const cut = Math.max(0, (to.height * scale - from.height) / 2);
  // Two moves, since only the first is one that a phone's graphics chip can do.
  const placed = [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top - cut}px) scale(${scale})` }, { transform: `translateY(${opening ? 0 : top - to.top}px)` }];
  const shaped = [{ clipPath: `inset(${cut / scale}px 0 round ${parseFloat(getComputedStyle(small).borderRadius) / scale}px)` }, { clipPath: `inset(0px 0 round ${getComputedStyle(stage).borderRadius})` }];
  if (!opening) [placed, shaped].forEach((frames) => frames.reverse());
  card.classList.add("out");
  const clear = opening ? [{ backgroundColor: "transparent" }, {}] : [{}, { backgroundColor: "transparent" }];
  const fade = opening ? [{ opacity: 0 }, {}] : [{}, { opacity: 0 }];
  const how = { duration: opening ? 300 : 180, fill: opening ? "none" : "forwards" };
  player.animate(clear, how);
  for (const part of player.querySelectorAll(opening ? ".glow, .lit" : ".glow, .lit, .bar, .foot")) part.animate(fade, how);
  const flight = { duration: opening ? 480 : 340, easing: opening ? "cubic-bezier(.25,1.12,.4,1)" : "cubic-bezier(.3,.9,.3,1)", fill: opening ? "none" : "forwards" };
  stage.animate(shaped, { ...flight, easing: "cubic-bezier(.3,.9,.3,1)" });
  await stage.animate(placed, flight).finished.catch(() => {});
  card.classList.remove("out");
}

function showPlayer(file, from) {
  const first = !current;
  if (first) {
    if (!player.hidden) endMoves(); // it was still on its way out
    player.hidden = player.inert = false;
    page.classList.add("lock");
    if (!spare.dataset.clip) spare.load(); // inside the tap, so an iPhone lets it play with sound later
    $("home").inert = $("dock").inert = true;
    player.focus({ preventScroll: true }); // not a button: the space bar plays
  }
  openClip(file, from);
  if (first) {
    fit();
    fly(cardOf(file), true);
    teach();
  }
}
const endMoves = () => [player, ...player.querySelectorAll(".glow, .lit, .bar, .foot, .stage")].forEach((part) => part.getAnimations().forEach((one) => one.cancel()));
async function hidePlayer() {
  if (!current) return;
  showGears(false);
  compose(false);
  unready();
  const file = current;
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  light.whole();
  const { top } = stage.getBoundingClientRect(); // without YouTube's line of subtitles the picture sits a little lower
  closeClip();
  current = null;
  sideways();
  player.inert = true; // on its way out: a second press, a roll of the wheel or a swipe isn't meant for it any more
  wake();
  ring(null);
  $("over").innerHTML = "";
  video.classList.add("hide");
  document.title = "cupid-drop";
  tint(showing());
  const card = cardOf(file);
  const box = card?.getBoundingClientRect();
  if (box && (box.top < 0 || box.bottom > innerHeight)) card.scrollIntoView({ block: "center" });
  await fly(card, false, top);
  if (current) return;
  showLevel(false);
  player.hidden = true;
  light.stop();
  learnOld();
  endMoves();
  cameFromList = false;
  if ($("tune")?.hidden === false) return; // a beat was opened meanwhile
  page.classList.remove("lock");
  $("home").inert = $("dock").inert = false;
  card?.focus({ preventScroll: true });
}

/* ---- what clip-drop is ---- */
// A page of its own in about/, shown over this one: a copy that is being made or sent lives in this page and goes on.
// It is only asked for when somebody wants it, and leaves with its animations when they go back.
let cameToAbout = false;
const wantsAbout = () => new URLSearchParams(location.search).has("about");
async function showAbout() {
  if (!$("about").hidden) return;
  if (current) {
    await hidePlayer();
    if (!wantsAbout() || !$("about").hidden) return;
  }
  const frame = document.createElement("iframe");
  frame.title = document.title = "What is cupid-drop";
  frame.src = "about/";
  // Only this page knows how deep an iPhone's notch is, and the one inside has to start below it.
  const clear = () => frame.contentDocument?.documentElement?.style.setProperty("--notch", `${$("unabout").offsetTop - 12}px`);
  onresize = clear;
  frame.onload = () => {
    clear();
    frame.classList.add("in");
    frame.contentWindow.addEventListener("keydown", (event) => event.key === "Escape" && leaveAbout());
  };
  $("about").append(frame);
  $("about").hidden = false;
  page.classList.add("lock");
  $("home").inert = $("dock").inert = true;
  move($("about"), [{ transform: "translateX(44px)", opacity: 0 }, { transform: "none", opacity: 1 }], 340, "cubic-bezier(.2,.8,.2,1)");
  if (cameToAbout) $("unabout").focus({ preventScroll: true }); // on a link that was opened, it would only draw a ring
}
function hideAbout() {
  if ($("about").hidden) return;
  $("about").hidden = true;
  $("about").querySelector("iframe").remove();
  onresize = null;
  page.classList.remove("lock");
  $("home").inert = $("dock").inert = false;
  document.title = "cupid-drop";
  move($("home"), [{ transform: "translateX(-44px)", opacity: 0 }, { transform: "none", opacity: 1 }], 340, "cubic-bezier(.2,.8,.2,1)");
  if (cameToAbout) $("made").focus({ preventScroll: true });
  cameToAbout = false;
}
const leaveAbout = () => (cameToAbout ? history.back() : go("./"));
put($("unabout"), "back");
$("unabout").onclick = leaveAbout;
$("made").addEventListener("click", (event) => {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  cameToAbout = true;
  go("?about");
});

/* ---- addresses: ?v=<clip>&t=<second>, ?tunes, ?tune=<beat>&t=<second>, ?files, ?about, ?new for the owner, or none ---- */
function show() {
  shownAt = location.href;
  if (wantsAbout()) {
    tunes?.close(true);
    return showAbout(); // needs no list, so it doesn't wait for Drive
  }
  hideAbout();
  if (!files) return;
  closeSheet();
  const id = selectedId(location.search);
  const asked = new URLSearchParams(location.search);
  const tune = tuneAsked(location.search);
  const wantedTab = tune || asked.has("tunes") ? "tunes" : asked.has("files") ? "files" : asked.has("new") && desk.here && owner.signedIn() ? "new" : "clips";
  if (id) {
    tunes?.close();
    const file = clips.find((one) => one.id === id);
    if (file) return showPlayer(file, startIn(startAt(location.search), Number(file.videoMediaMetadata?.durationMillis) / 1000));
    hidePlayer();
    // The id is not repeated: anyone can put anything in a link.
    home();
    $("view").insertAdjacentHTML("afterbegin", notice("This clip isn't on this page", "It may have been deleted. The other clips are below."));
    return;
  }
  if (wantedTab !== tab && !(tune && finding)) { // a beat found on another tab leaves the search as it is
    const side = TABS.indexOf(wantedTab) > TABS.indexOf(tab) ? 44 : -44;
    tab = wantedTab;
    finding = false;
    words = "";
    dock();
    home();
    scrollTo(0, 0);
    // The page goes the way the lens went.
    for (const one of [$("head"), $("view")]) move(one, [{ transform: `translateX(${side}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], 340, "cubic-bezier(.2,.8,.2,1)");
  } else if ($("view").querySelector(".grid, .hero, .file") === null || $("view").querySelector(":scope > .notice")) {
    home();
  }
  hidePlayer();
  if (!tune) {
    tunes?.close();
    return void tint(showing());
  }
  withTunes(() => {
    const now = tuneAsked(location.search); // they may have gone elsewhere meanwhile
    if (now?.id !== tune.id || tunes.open(now, startAt(location.search))) return;
    tunes.close();
    $("view").querySelector(":scope > .notice")?.remove();
    $("view").insertAdjacentHTML("afterbegin", notice("This beat isn't on this page", beats.length ? "It may have been deleted. The other beats are below." : "It may have been deleted."));
  });
}
function go(address) {
  const url = new URL(address, location.origin + location.pathname);
  if (wantStats) url.searchParams.set("stats", "");
  history.pushState(null, "", url);
  show();
}
// Clips open without loading the page again. The browser still handles new tabs and the privacy page.
$("view").addEventListener("click", (event) => {
  const card = event.target.closest("a[data-id]");
  if (card && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    cameFromList = true;
    return go(`?v=${card.dataset.id}`);
  }
  const file = event.target.closest("[data-file]");
  if (file) fileSheet(files.find((one) => one.id === file.dataset.file));
});
let shownAt = location.href; // the address of what is on screen
addEventListener("popstate", () => {
  if (!wouldLose()) return show();
  history.pushState(null, "", shownAt); // back to where it was, until that is settled
  leave(() => history.back());
});
addEventListener("beforeunload", (event) => (wouldLose() || unsaved || sent || (composing && $("saying").value.trim())) && event.preventDefault());
const back = () => (cameFromList ? history.back() : go("./"));

// A refusal by Google, or a file that isn't there yet, would open as a page of code in this one's place. So it is asked first.
document.addEventListener("click", async (event) => {
  const link = event.target.closest?.("a[href]");
  if (!link?.href.startsWith(videoUrl(cfg, "").split("?")[0]) || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const { href } = link;
  const status = await fetch(href, { headers: { Range: "bytes=0-0" }, cache: "no-store", signal: AbortSignal.timeout(15000) }).then((answer) => (answer.body?.cancel(), answer.status), () => 0);
  if (status === 200 || status === 206) {
    saves = true;
    setTimeout(() => (saves = false), 1000);
    return location.assign(href);
  }
  const network = !status && (await blocks(cfg, new URL(href).pathname.split("/").at(-1))); // its page for that says nothing to this one
  toast({ 0: network ? "Google is holding downloads back for your network. Try again later" : "No connection to Google Drive", 404: "Google Drive can't find this file", 416: "This file isn't in Drive yet. Try again in a few minutes" }[status]
    ?? (status < 500 ? "Google is holding this file back for a while. Try again later" : "Google Drive didn't answer. Try again in a moment"));
});

/* ---- sheets ---- */
let sheetFrom = null;
let leaveSheet = () => {};
function closeSheet() {
  leaveSheet();
  leaveSheet = () => {};
  sendOff($("sheet").firstChild);
  $("sheet").innerHTML = "";
  setBeside(false);
  sheetFrom?.focus({ preventScroll: true });
  sheetFrom = null;
  fitter.closed();
}
// Whether closing the sheet loses something: what was typed since it opened, or what the sheet itself says.
const typed = new Map(); // a field: what it said before. null: something that wasn't typed has changed
const wouldLose = () => {
  const sheet = $("sheet").firstChild;
  return Boolean(sheet) && (sheet.unsaved ? sheet.unsaved() : [...typed].some(([field, before]) => field.edited && field.value !== before));
};
$("sheet").addEventListener("focusin", ({ target }) => target.matches("input, textarea") && !typed.has(target) && typed.set(target, target.value));
$("sheet").addEventListener("input", ({ target }) => {
  if (target.matches("select, [type=file], [type=checkbox]")) return;
  if (!typed.has(target)) typed.set(target, null);
  target.edited = true;
  $("sheet").querySelector(".sure")?.remove();
});
// Every way out that can be taken by accident. The X, and what a button of the sheet does, just closes it.
function leave(then = () => {}) {
  if ($("sheet").firstChild?.saving) return; // a moment, and it closes by itself or says what went wrong
  if (!wouldLose()) {
    closeSheet();
    return void then();
  }
  const box = $("sheet").querySelector("[role=dialog]");
  const from = box.querySelector(".sure") ? null : document.activeElement;
  box.querySelector(".sure")?.remove();
  box.insertAdjacentHTML("beforeend", '<div class="sure" role="alertdialog" aria-label="Close this?"><b>Close this? What\'s here isn\'t saved yet.</b><div class="act"><button type="button" class="pill w press">Keep it open</button><button type="button" class="pill press">Throw it away</button></div></div>');
  const [keep, drop] = box.querySelectorAll(".sure button");
  keep.onclick = () => {
    keep.closest(".sure").remove();
    (from?.isConnected ? from : box.querySelector(".x")).focus({ preventScroll: true });
  };
  drop.onclick = () => {
    closeSheet();
    then();
  };
  keep.focus({ preventScroll: true });
}
// The sheet itself is gone at once. What is seen leaving is a copy that nothing can touch.
function sendOff(sheet) {
  if (!sheet || still.matches) return;
  const copy = sheet.cloneNode(true);
  const every = (one, kind) => [...one.querySelectorAll(kind)];
  every(sheet, "input, textarea, select").forEach((field, i) => field.type !== "file" && (every(copy, "input, textarea, select")[i].value = field.value));
  every(sheet, "canvas").forEach((canvas, i) => canvas.width && canvas.height && every(copy, "canvas")[i].getContext("2d").drawImage(canvas, 0, 0));
  $("leaving").replaceChildren(copy);
  copy.firstChild.scrollTop = sheet.firstChild.scrollTop;
  setTimeout(() => copy.remove(), 240);
}
// A finger on the top of a sheet pulls it down, and away.
function pullable(sheet) {
  const box = sheet.firstChild;
  const top = box.querySelector("header");
  let from = null;
  let by = 0;
  let last = { y: 0, at: 0, speed: 0 };
  const go = (to) => {
    by = to > 0 ? to : to / 6; // up it only gives a little
    box.style.transform = `translateY(${by}px)`;
    sheet.style.setProperty("--shade", Math.max(0.2, 1 - Math.max(0, by) / 500));
  };
  top.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" || !event.isPrimary || event.target.closest("button")) return;
    from = event.clientY;
    last = { y: from, at: event.timeStamp, speed: 0 };
    top.setPointerCapture(event.pointerId);
    for (const one of box.getAnimations()) one.finish();
  });
  top.addEventListener("pointermove", (event) => {
    if (from === null) return;
    const took = event.timeStamp - last.at;
    if (took > 0) last = { y: event.clientY, at: event.timeStamp, speed: (event.clientY - last.y) / took };
    go(event.clientY - from);
  });
  const end = (event) => {
    if (from === null) return;
    from = null;
    if (event.type === "pointerup" && by > 0 && (by > Math.min(160, box.offsetHeight / 3) || last.speed > 0.5)) {
      leave();
      if (!sheet.isConnected) return;
    }
    move(box, [{ transform: `translateY(${by}px)` }, { transform: "none" }], 380);
    box.style.transform = "";
    sheet.style.removeProperty("--shade");
  };
  top.addEventListener("pointerup", end);
  top.addEventListener("pointercancel", end);
}
// aside: a panel beside the clip instead of a sheet over it. The player stays in use.
function openSheet(title, body, aside = false) {
  showGears(false);
  sheetFrom = document.activeElement;
  $("leaving").replaceChildren();
  typed.clear();
  $("sheet").innerHTML = `<div class="sheet${aside ? " beside" : ""}"><div class="glass" role="dialog" ${aside ? 'tabindex="-1"' : 'aria-modal="true"'} aria-label="${escapeHtml(title)}"><header><h2>${escapeHtml(title)}</h2><button type="button" class="round x press" aria-label="Close">${icon("x")}</button></header>${body}</div></div>`;
  const sheet = $("sheet").firstChild;
  // In braces: an on... handler that returns false cancels the tap, and with it every link and file button in the sheet.
  sheet.onclick = (event) => {
    if (event.target === sheet) leave();
  };
  // A tap meant for what was here a moment ago doesn't press what comes up under the finger.
  const opened = performance.now();
  sheet.addEventListener("click", (event) => {
    if (!event.isTrusted || !event.detail || performance.now() - opened > 450) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  sheet.querySelector(".x").onclick = closeSheet;
  pullable(sheet);
  setBeside(aside);
  (aside ? sheet.firstChild : sheet.querySelector(".x")).focus({ preventScroll: true }); // on the X, the space bar would close it instead of playing
  return sheet;
}

// One link and one button: the clip on this page, from its start.
function shareSheet() {
  video.pause();
  const link = shareUrl(cfg, current.id);
  openSheet("Share this clip", `<div class="url">${escapeHtml(link)}</div><div class="act"><button type="button" class="pill w press" id="copy">Copy link</button></div>`);
  $("copy").onclick = () => Promise.resolve(navigator.clipboard.writeText(link)).then(
    () => {
      closeSheet();
      toast("Link copied");
    },
    () => toast("Press and hold the link to copy it"),
  );
}

function fileSheet(file) {
  const { kind, preview } = fileKind(file);
  const source = escapeHtml(videoUrl(cfg, file.id));
  const picture = stillUrl(file, 1600);
  const body = preview === "image" && picture ? `<img class="picture" src="${escapeHtml(picture)}" alt="Preview" referrerpolicy="no-referrer">`
    : preview === "audio" ? `<div class="beat"><button type="button" class="round press" id="listen"></button><div class="wave" id="beat" role="slider" tabindex="0" aria-label="Position" aria-valuemin="0" aria-valuenow="0"></div></div>`
    : preview === "text" ? "<pre>Loading</pre>" : "";
  const day = dayName(new Date(file.createdTime));
  const sheet = openSheet(file.name, `${body}<p>${[kind, sizeText(file), day].filter(Boolean).map(escapeHtml).join(", ")}.${body ? "" : " No preview for this kind of file."}${Number(file.size) > 1e9 ? " It's a big one, so Wi-Fi is best." : ""}</p><div class="act"><a class="pill w press" href="${escapeHtml(downloadUrl(cfg, file.id))}">${icon("down")}Download</a>${owner.known() ? '<button type="button" class="pill press" id="drop">Delete</button>' : ""}</div>${owner.known() && isSound(file) ? '<div class="ends"><button type="button" class="out" id="totunes">Move to Tunes</button></div>' : ""}`);
  if ($("totunes")) $("totunes").onclick = () => withTunes(() => tunes.move(file));
  if ($("drop")) $("drop").onclick = () => sheets.deleteSheet(file);
  if (preview === "text") {
    const box = sheet.querySelector("pre");
    fetch(videoUrl(cfg, file.id)).then((answer) => (answer.ok ? answer.text() : Promise.reject())).then((text) => (box.textContent = text), () => (box.textContent = "This preview did not load."));
  }
  if (preview === "audio") {
    const sound = new Audio();
    sound.preload = "metadata";
    sound.src = videoUrl(cfg, file.id);
    let was = false;
    const at = () => (sound.duration ? sound.currentTime / sound.duration : 0);
    const tell = () => {
      if (!$("beat")) return; // the sheet is closed, and its sound still answers
      $("beat").ariaValueMax = Math.round(sound.duration) || 0;
      $("beat").ariaValueNow = Math.round(sound.currentTime);
      $("beat").ariaValueText = `${clockText(sound.currentTime)} of ${clockText(sound.duration)}`;
      line.draw(at());
    };
    const line = scrubber($("beat"), (part, step) => {
      if (step === "start") {
        was = !sound.paused;
        sound.pause();
      }
      if (part !== null && sound.duration) sound.currentTime = part * sound.duration;
      line.draw(at());
      if (step === "end" && was) sound.play();
    });
    const state = () => {
      const button = $("listen");
      if (!button) return;
      put(button, sound.paused ? "play" : "pause", sound.paused ? "Play" : "Pause");
      $("beat").classList.toggle("run", !sound.paused);
    };
    sound.onpause = state;
    sound.onplay = () => {
      state();
      tunes?.hush(); // one sound at a time
    };
    sound.ontimeupdate = sound.onloadedmetadata = tell;
    sound.onerror = () => sound.getAttribute("src") && toast("This sound did not load");
    $("listen").onclick = () => (sound.paused ? sound.play().catch(() => {}) : sound.pause());
    $("beat").onkeydown = (event) => {
      const by = { ArrowLeft: -5, ArrowRight: 5 }[event.key];
      if (!by) return;
      event.preventDefault();
      sound.currentTime = Math.max(0, sound.currentTime + by);
    };
    state();
    leaveSheet = () => {
      sound.pause();
      sound.removeAttribute("src");
    };
  }
}

/* ---- buttons and keys ---- */
put($("back"), "back");
put($("share"), "share");
put($("edit"), "edit");
put($("gear"), "gear");
put($("talk"), "talk");
put($("unsaid"), "x");
put($("land"), "send");
put($("loud"), "off");
$("tap").insertAdjacentHTML("beforebegin", icon("play"));
put($("cc"), "cc");
put($("prev"), "prev");
put($("next"), "next");
put($("save"), "down");
$("save").dataset.word = "Download";
buttons();
const setSpeed = choices($("speed"), [
  { value: 1, label: "Normal speed", html: "1×" },
  { value: 0.5, label: "Half speed", html: "½×" },
  { value: 0.25, label: "Quarter speed", html: "¼×" },
], 1, (value) => {
  setRate(value);
  wake();
}, true);
const away = (then) => (beside ? leave(then) : then()); // typed words are asked about first
$("back").onclick = () => (full ? fullscreen() : away(back));
$("share").onclick = () => away(shareSheet);
// As under Tunes: a clip that is past its first seconds begins again, and the next press goes to the one before.
$("prev").onclick = () => {
  if (video.currentTime <= 3) return void step(-1);
  wave.leap();
  seekTo(0);
  video.play().catch(() => {});
  wake();
};
$("next").onclick = () => step(1);
$("play").onclick = toggle;
$("mute").onclick = () => (video.muted = !video.muted);
/* ---- how loud, on a computer: this browser remembers it. A phone has its own buttons, and an iPhone lets no page do it ---- */
if (LEVELS) {
  const was = Number(kept("clip volume") ?? 100);
  for (const one of [video, spare, deck]) one.volume = (was > 0 && was <= 100 ? was / 100 : 1) ** 2; // the ear hears that evenly
}
function showLevel(on) {
  $("slide").hidden = !on;
  $("loud").ariaExpanded = on;
  if (on) $("level").focus({ preventScroll: true });
}
$("loud").onclick = () => {
  const silent = video.muted;
  if (silent) video.muted = false;
  if (LEVELS) showLevel(silent || $("slide").hidden);
};
$("level").oninput = () => {
  const to = Number($("level").value);
  if (to) for (const one of [video, spare, deck]) one.volume = (to / 100) ** 2;
  if (video.muted !== !to) video.muted = !to;
};
$("level").onchange = () => { // where it was let go. At 0, back from there it is as loud as before
  const to = Number($("level").value);
  if (to) keep("clip volume", to);
  else for (const one of [video, spare, deck]) one.volume = (Number(kept("clip volume") ?? 100) / 100) ** 2;
};
document.addEventListener("pointerdown", (event) => $("slide").hidden || event.target.closest?.(".vol") || showLevel(false));
$("gear").onclick = () => showGears(!geared());
$("save").addEventListener("click", () => showGears(false));
$("full").onclick = fullscreen;
$("early").onclick = () => engine?.playNow();

addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const sheet = $("sheet").firstChild;
  if (sheet) {
    if (event.key === "Escape") return beside && geared() ? showGears(false) : leave();
    if (event.key === "Tab" && !beside) {
      const stops = [...sheet.querySelectorAll("button, a, input, select, textarea, [tabindex='0']")].filter((one) => !one.disabled && one.offsetParent);
      const at = stops.indexOf(document.activeElement);
      if (event.shiftKey ? at <= 0 : at === stops.length - 1) {
        event.preventDefault();
        stops.at(event.shiftKey ? -1 : 0).focus();
      }
    }
    if (!beside || event.target.matches?.("input, textarea, select")) return;
  }
  if (!$("about").hidden) {
    if (event.key === "Escape") leaveAbout();
    return;
  }
  if (!current && tunes?.key(event)) return;
  if (!current) {
    if (event.key === "/" && !finding && files) {
      event.preventDefault();
      $("search").click();
    }
    return;
  }
  const key = event.key.toLowerCase();
  if (!$("slide").hidden && $("slide").parentNode.contains(event.target)) {
    if (/^(arrow|page|home|end)/.test(key)) return; // these move the slider
    if (key === "escape") {
      showLevel(false);
      return $("loud").focus({ preventScroll: true });
    }
  }
  if ((key === " " || key === "enter") && event.target.closest?.("button, a, summary")) return;
  if (beside && ["arrowup", "arrowdown"].includes(key)) return; // these scroll the panel
  const slower = () => {
    const next = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1;
    setRate(next);
    setSpeed(next);
    say(next === 1 ? "Normal speed" : next === 0.5 ? "Half speed" : "Quarter speed");
  };
  const frame = (by) => {
    video.pause();
    seekTo(video.currentTime + by / 60);
  };
  const act = {
    " ": toggle, k: toggle, arrowleft: () => skip(-5), arrowright: () => skip(5), j: () => skip(-5), l: () => skip(5),
    arrowdown: () => step(1), arrowup: () => step(-1), f: fullscreen, m: () => $("mute").click(), s: slower,
    c: () => $("talk").offsetWidth && $("talk").click(), ",": () => frame(-1), ".": () => frame(1), escape: () => (geared() ? showGears(false) : $("back").click()),
  }[key];
  if (!act) return;
  event.preventDefault();
  act();
  wake();
});
// YouTube's full screen on an iPhone may hide the page, and has to go on.
document.addEventListener("visibilitychange", () => document.hidden && !(video === deck && !canFill()) && video.pause());
addEventListener("resize", () => {
  if (!finding) setTab(tab);
  fit();
});

/* ---- begin ---- */
async function listing() {
  // A clip that is still loading can hold up everything else from the same address, so the second try uses Google's other one.
  const ways = [listUrl(cfg), listUrl(cfg).replace("//www.", "//content."), listUrl(cfg)];
  for (let attempt = 0; ; attempt++) {
    window.clipsStep = `asking Drive for the clips, try ${attempt + 1}`;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 7000);
    try {
      const response = await fetch(ways[attempt], { signal: stop.signal });
      if (!response.ok) throw new Error(`Drive answered ${response.status}`);
      return (await response.json()).files;
    } catch (error) {
      if (attempt === ways.length - 1) throw stop.signal.aborted ? new Error("Drive took too long to answer") : error;
    } finally {
      clearTimeout(timer);
    }
  }
}

// Subtitles are files in the folder too, but they belong to a clip and never show by themselves.
function take(all) {
  const list = catchUp(all);
  links = list.filter(isLink);
  covers = list.filter(isCover);
  const newer = (some) => some.filter((one) => lately(one.id) && !scribbled.has(one.id) && !list.some(({ id }) => id === one.id)); // not in the list yet
  noted = [...list.filter(isNotes), ...newer(noted)];
  texts = [...list.filter(isSubtitles), ...newer(texts)];
  beats = tunesOf(list, (id) => scribbled.has(id));
  if (tunes) beats = tunes.arranged(beats);
  const held = heldBy(beats);
  files = list.filter((file) => !isSubtitles(file) && !isNotes(file) && !isGlow(file) && !isLink(file) && !isCover(file) && !isTune(file) && !held.has(file.id) && !tunes?.holds(file.id)).map((file) => withCover(withLink(file, links), covers));
}
// Words that a new list has otherwise. What this page has just written is newer than any list, and what is the same
// isn't asked for again: Google may refuse it the second time.
function forgetWords(fresh) {
  const facts = ({ description, size, md5Checksum }) => JSON.stringify([description, size, md5Checksum]);
  const now = new Map(fresh.map((file) => [file.id, facts(file)]));
  for (const file of [...noted, ...texts]) if (!lately(file.id) && now.get(file.id) !== facts(file)) read.delete(file.id);
}
// After the owner changed something: the same page, with the folder as it is now.
async function reload() {
  const fresh = await listing();
  keep("list", JSON.stringify(fresh));
  forgetWords(fresh);
  for (const [id, text] of lights) if (!text) lights.delete(id); // another device may have made them since
  renew(fresh);
  again();
}
// The open clip as the new list has it.
function again() {
  const same = current;
  if (!same || !clips.includes(same)) return;
  const { title, name, time, day } = clipText(same);
  $("title").textContent = $("name").textContent = title;
  $("when").textContent = name ? `${day}, ${time}` : day;
  showPost(same);
  showNotes(same, false);
  document.title = `${title}, ${day} - cupid-drop`;
  showLines(same);
}

// A shared link needs the listing too: nothing plays unless the clip is in the folder.
async function begin() {
  if (wantsAbout()) showAbout();
  const asked = new URLSearchParams(location.search);
  const tune = tuneAsked(location.search);
  if (asked.has("files")) tab = "files";
  if (asked.has("tunes") || tune) tab = "tunes";
  // The list from the last visit shows at once, and Drive is asked for the new one meanwhile. A link to a clip that
  // the old list doesn't have waits for the new one.
  try {
    const old = JSON.parse(kept("list") ?? "null");
    const id = selectedId(location.search);
    if (old?.length && (!id || old.some((file) => file.id === id)) && (!tune || old.some((file) => file.name === tuneName(tune.id)))) open(old);
  } catch { /* the new one will do */ }
  let fresh;
  try {
    fresh = await listing();
    mark("list came");
  } catch (error) {
    console.error(error);
    if (files) return toast("Couldn't check for new clips");
    window.clipsReady = true; // this says it better than the page's general notice
    $("view").innerHTML = `${notice("Could not load the clips", "Google Drive didn't answer. Try again in a moment.")}<button type="button" class="pill w">Reload</button><p class="why">${escapeHtml(error.message)}</p>`;
    $("view").querySelector("button").onclick = () => reloadFresh();
    return;
  }
  keep("list", JSON.stringify(fresh));
  if (files) {
    forgetWords(fresh);
    renew(fresh);
    again(); // the old list may have had another title, other words or none
  } else open(fresh);
  forgetDeleted();
  begun();
  setTimeout(learnOld, 4000);
  bringTunes();
  showNews();
  fitter.wasCut((id) => clips.find((file) => file.id === id)).catch(console.error);
  fitter.sendLater();
  if (cfg.clientId && new URLSearchParams(location.search).has("owner")) sheets.signInSheet(); // the owner's way in: friends never see it
  if (cfg.clientId && desk.here && new URLSearchParams(location.search).has("new")) sheets.signedIn(show); // OBS opens this after a game. Google decides who gets further
  if (wantStats && !current) import("./stats.mjs").then(({ showPageStats }) => showPageStats($("home"), times, clips, probe));
}
function open(list) {
  window.clipsStep = "drawing the list";
  take(list);
  owner.settle().then((back) => back && changed());
  if (owner.by === "google" && owner.known()) owner.prepare().catch(() => {}); // Google's window has to be ready before the tap
  ownButtonsShow();
  clips = newestFirst(files.filter(isClip));
  loadStills();
  dock();
  home();
  window.clipsReady = true;
  mark("list drawn");
  tint(showing());
  show();
}
// The page already shows an older list. It is only drawn again when something in it differs.
function renew(fresh) {
  const facts = (list) => JSON.stringify(list.map((file) => [file.id, file.name, file.size, file.videoMediaMetadata?.durationMillis, Boolean(file.thumbnailLink), file.cover, postId(file)]));
  const [old, had] = [files, beats];
  take(fresh);
  const alike = sameTunes(had, beats);
  if (alike) { // the same objects stay, since one of them may be playing. Only the links to their covers are new
    beats.forEach(({ cover }, i) => cover && Object.assign(had[i].cover, cover));
    beats = had;
  }
  const shown = files;
  files = old;
  const same = facts(files) === facts(shown) && alike;
  const before = new Map(files.map((file) => [file.id, file]));
  files = shown.map((file) => Object.assign(before.get(file.id) ?? {}, { properties: undefined, thumbnailLink: undefined }, file)); // the open clip stays the same object
  clips = newestFirst(files.filter(isClip));
  loadStills();
  if (alike) tunes?.noted();
  else tunes?.renewed();
  if (same && !broken) return;
  broken = false;
  looks.clear();
  drawn = ""; // what a search has found can be gone, new or called otherwise
  home();
  if (current && !clips.includes(current)) go("./");
  else if (!current) tint(showing());
}
async function probe(file) {
  const ask = async (start, end) => {
    const began = performance.now();
    const answer = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}` }, cache: "no-store" });
    const first = performance.now() - began;
    const bytes = await answer.arrayBuffer();
    return { answer, bytes, first: Math.round(first), all: Math.round(performance.now() - began) };
  };
  const { title } = clipText(file);
  try {
    const size = Number(file.size) || 0;
    const small = await ask(0, 16);
    const again = await ask(0, 16);
    const large = await ask(0, 2097152);
    const began = performance.now();
    const index = await readIndex(async (start, end) => new Uint8Array((await ask(start, end)).bytes), size);
    const took = Math.round(performance.now() - began);
    return [
      "",
      `${title}, ${(size / 1e6).toFixed(1)} MB, ${Math.round(bitrate(file))} Mbps`,
      `  first answer ${small.first} ms, again ${again.first} ms`,
      `  2 MB in ${large.all} ms, first byte ${large.first} ms`,
      index ? `  index at ${((index.at / size) * 100).toFixed(1)}%, ${Math.round(index.bytes.length / 1024)} KB, found in ${took} ms` : "  no index found",
      `  shape ${busyness(index, BARS) ? "yes" : "none"}, cache rule ${small.answer.headers.get("cache-control")}`,
    ];
  } catch (error) {
    return ["", `${title}: ${error.message}`];
  }
}
beginVisit(); // first of all: it may have clips to clear
begin();
