// The Tunes tab: the owner's beats, the player that goes on while you look around, and adding and changing beats.
// Nobody loads this, or what it imports, before they open that tab: build.mjs makes tunes.js of these files and tunes.css.
import { coverName, dayName, downloadUrl, escapeHtml, sizeText, stillUrl, videoUrl } from "./clips.mjs";
import { choices, scrubber, icon, clockText, still } from "./glass.mjs";
import { COMMENT, changeNotes, commentAt, secondsOf, tidyNotes } from "./notes.mjs";
import { factsOf, isSound, joinTunes, keyName, readName, readTune, tuneName, tuneText, tuneUrl } from "./beats.mjs";
import { makeCard } from "./card.mjs";
import { FADE, makeWash, makePicture, showText, crossWave, crossInside, crossPlate, slideRows } from "./fade.mjs";
import { makeHands } from "./hand.mjs";
import { COLOURS, drawCover, inkOfKey, inksOf } from "./sleeve.mjs";
import { RATE, barsWide, coloursOf, drawMeters, loudAt, placesOf, study } from "./meters.mjs";
import { measure } from "./hear.mjs";

const $ = (id) => document.getElementById(id);
const MORE = {
  prev: '<path class="f" d="M20 5.2v13.6a.8.8 0 01-1.2.7L9 12.7a.8.8 0 010-1.4l9.8-6.8a.8.8 0 011.2.7z"/><path d="M5 5v14"/>',
  loop: '<path d="M17 2.5l3.5 3.5L17 9.5M20 6H8a4.5 4.5 0 00-4.5 4.5v1M7 21.5L3.5 18 7 14.5M4 18h12a4.5 4.5 0 004.5-4.5v-1"/>',
  next: '<path class="f" d="M4 5.2v13.6a.8.8 0 001.2.7L15 12.7a.8.8 0 000-1.4L5.2 4.5A.8.8 0 004 5.2z"/><path d="M19 5v14"/>',
  project: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle class="f" cx="15" cy="6" r="2.2"/><circle class="f" cx="9" cy="12" r="2.2"/><circle class="f" cx="17" cy="18" r="2.2"/>',
};
const draw = (name) => (MORE[name] ? `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${MORE[name]}</svg>` : icon(name));
const put = (button, name, label) => {
  if (button.dataset.icon !== name) button.innerHTML = draw(name);
  button.dataset.icon = name;
  if (label && button.ariaLabel !== label) button.ariaLabel = button.title = label;
};
const breathe = () => new Promise((resolve) => setTimeout(resolve));
const round = (id, label, more = "") => `<button type="button" class="round glass press" id="${id}" aria-label="${label}" title="${label}"${more}></button>`;
const BODY = `<div id="mini" class="glass" role="group" aria-label="Playing now" hidden>
<button type="button" id="tothe"><span class="mug"><img alt="" referrerpolicy="no-referrer"></span><span class="says2"><strong></strong><span class="under"></span></span></button>
<button type="button" class="round press" id="mplay" aria-label="Pause"></button><button type="button" class="round press" id="mnext" aria-label="Next beat"></button>
<i class="line" aria-hidden="true"><i></i></i></div>
<section id="tune" class="player tunes" aria-label="Beat" hidden><div class="glows" aria-hidden="true"></div>
<div class="bar rise">${round("tback", "Back to tunes")}${round("tshare", "Share")}</div>
<div class="tune"><div class="art"><button type="button" class="sleeve" id="sleeve" aria-label="Look at the cover" title="Look at the cover"><img alt="" draggable="false" referrerpolicy="no-referrer"><span class="bare" aria-hidden="true"></span></button><button type="button" class="round press" id="look" aria-label="Change the cover" title="Change the cover"></button></div>
<button type="button" class="meters" id="meters" aria-label="Meters: waveform, spectrum, stereo and loudness. Press to make them larger" aria-pressed="false"><canvas aria-hidden="true"></canvas><span class="loudness" aria-hidden="true"><b>–</b><i>LUFS</i><small></small></span><span class="offer" hidden></span></button>
<div class="foot rise"><div class="info"><div class="named"><h2 id="ttitle"></h2><button type="button" class="press" id="tedit" aria-label="Edit this beat"></button></div><p class="facts" id="tfacts"></p><p class="when" id="twhen"></p></div>
<div class="controls"><div class="wave" id="twave" role="slider" tabindex="0" aria-label="Position in the beat" aria-valuemin="0"></div>
<div class="time">${round("ttalk", "Comment")}<span id="tnow">0:00</span><span id="tlength"></span><p id="tsaid" hidden></p>
<form id="twrite" hidden><button type="button" class="press" id="tunsaid" aria-label="Don't comment"></button><input type="text" id="tsaying" aria-label="Comment" maxlength="${COMMENT}" autocomplete="off" enterkeyhint="send"><button type="submit" class="press" id="tland" aria-label="Put it on the bar"></button></form></div>
<div class="keys">${round("tprev", "Previous beat")}<button type="button" class="round big glass press" id="tplay" aria-label="Play"></button>${round("tnext", "Next beat")}</div>
<div class="more"><div id="takes"></div><span class="two"><a class="round glass press" id="tflp" aria-label="Download the FL Studio project" title="Download the FL Studio project" hidden></a>${round("tloop", "Repeat this beat", ' aria-pressed="false"')}<a class="round glass press" id="tsave" aria-label="Download" title="Download"></a></span></div>
</div></div></div></section>
<div id="inspect" class="inspect" role="dialog" aria-modal="true" aria-label="The cover" hidden><button type="button" class="round glass press" id="shut" aria-label="Close"></button><div class="card3" id="card" role="img" tabindex="0"></div><div class="foot2"><p>Drag it to turn it</p><div class="act"><button type="button" class="pill press" id="over">Turn it over</button></div></div></div>`;
// A sound wave that only stands there, as one shape: a long list has many of them.
const barsPath = (heights = Array(110).fill(0.12)) => `<svg viewBox="0 0 220 100" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" d="${heights.map((one, i) => { const tall = 10 + one * 90; return `M${(i * 2 + 0.35).toFixed(2)} ${(50 - tall / 2).toFixed(1)}h1.3v${tall.toFixed(1)}h-1.3z`; }).join("")}"/></svg>`;
const TYPES = { wav: "audio/wav", mp3: "audio/mpeg", flac: "audio/flac", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", opus: "audio/ogg", aif: "audio/aiff", aiff: "audio/aiff" };
// Windows doesn't always say what a file is, and Drive tells every browser what it was told here.
const typed = (file) => (file.type ? file : new File([file], file.name, { type: TYPES[/\.(\w+)$/.exec(file.name)?.[1].toLowerCase()] ?? "", lastModified: file.lastModified }));

// page: what app.mjs lends to this tab.
export function makeTunes(page) {
  const { cfg, owner, sheets, openSheet, closeSheet, toast, move } = page;
  const root = document.documentElement;
  $("sheet").insertAdjacentHTML("beforebegin", BODY);
  const player = $("tune");
  const sleeve = $("sleeve");
  const PHONE = matchMedia("(pointer: coarse)").matches;
  const all = () => page.beats();
  const beatOf = (id) => all().find((beat) => beat.id === id);
  const chosen = new Map(); // id of a beat: the id of the version that was picked, when it isn't the newest
  const takeOf = (beat) => beat.takes.find(({ id }) => id === chosen.get(beat.id)) ?? beat.takes.at(-1);
  const newest = (beat) => beat.takes.at(-1);
  let current = null; // the open beat
  let playing = null; // the beat in the sound element: it plays on when its page is closed

  /* ---- covers and colours ---- */
  // A cover is a picture of the owner's own, or the plain one with the title on a colour.
  const fresh = new Map(); // id of a beat: a picture that was chosen here just now. Google needs a while to have it ready
  const pictureOf = (beat, size = 800) => (beat.plain ? "" : beat.picture ?? fresh.get(beat.id) ?? (beat.cover ? stillUrl(beat.cover, size) || videoUrl(cfg, beat.cover.id) : ""));
  const inkOf = (beat) => (beat.ink >= 0 ? beat.ink : inkOfKey(beat.key, beat.title));
  const drawn = new Map(); // plain covers, each drawn once
  function plainOf(beat, size) {
    const line = [beat.bpm || "", keyName(beat.key).replace("♯", " sharp").replace("♭", " flat")].filter(Boolean).join("  ");
    const name = [size, beat.title, line, inkOf(beat)].join("|");
    if (!drawn.has(name)) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      drawCover(canvas.getContext("2d"), size, { title: beat.title, ink: inkOf(beat), line });
      if (drawn.size > 200) drawn.clear(); // every letter of a title that is being typed makes one
      drawn.set(name, canvas.toDataURL("image/png"));
    }
    return drawn.get(name);
  }
  const coverOf = (beat) => pictureOf(beat) || plainOf(beat, 640);
  // For the list and the small player, where it is 72 pixels at most: drawing the large one for every row held up the tab.
  const smallOf = (beat) => pictureOf(beat, 216) || plainOf(beat, 216);
  // The colour the page takes from a cover: what a picture is on average, as it does with a clip.
  const averages = new Map();
  const nameOf = (beat) => (beat.picture || fresh.has(beat.id) || !beat.cover ? pictureOf(beat) : beat.cover.id);
  const plainColour = (beat) => inksOf(inkOf(beat))[0].match(/\w\w/g).map((one) => parseInt(one, 16));
  function colourOf(beat) {
    if (!pictureOf(beat)) return plainColour(beat);
    const name = nameOf(beat);
    if (!averages.has(name)) {
      const [which, colour] = (page.kept(`look ${beat.id}`) ?? "").split("|");
      if (which === name && /^\d+,\d+,\d+$/.test(colour)) averages.set(name, colour.split(",").map(Number));
    }
    return averages.get(name) ?? plainColour(beat);
  }
  async function average(beat) {
    const picture = pictureOf(beat);
    const name = nameOf(beat);
    if (!picture || (colourOf(beat), averages.has(name))) return;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    await new Promise((resolve) => {
      image.onload = image.onerror = resolve;
      image.src = name === beat.cover?.id ? stillUrl(beat.cover, 32) || picture : picture;
    });
    if (!image.naturalWidth) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const pen = canvas.getContext("2d");
      pen.imageSmoothingQuality = "high";
      pen.drawImage(image, 0, 0, 1, 1);
      averages.set(name, [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3));
      if (name === beat.cover?.id) page.keep(`look ${beat.id}`, `${name}|${averages.get(name).join(",")}`);
    } catch { /* the colour of its plain cover will do */ }
  }
  const groundOf = (rgb) => `rgb(${rgb.map((one) => Math.round(Math.max(8, 44 * (one / Math.max(...rgb, 1)) ** 1.6))).join(" ")})`;
  const strongOf = (rgb) => `#${rgb.map((one) => Math.round((one / Math.max(...rgb, 1)) * 190).toString(16).padStart(2, "0")).join("")}`; // the same, at full strength
  function tint() {
    const beat = current ?? playing ?? all()[0];
    page.ground(beat && groundOf(colourOf(beat)));
    if (beat && pictureOf(beat) && !averages.has(nameOf(beat))) average(beat).then(() => {
      if (!averages.has(nameOf(beat)) || beat !== (current ?? playing ?? all()[0]) || !page.shown()) return;
      page.ground(groundOf(colourOf(beat)));
      if (beat === current) ink();
    });
  }
  const wash = makeWash(player.querySelector(".glows"));
  function ink(atOnce = false) {
    const colour = colourOf(current);
    player.style.setProperty("--ink", strongOf(colour));
    wash(groundOf(colour), strongOf(colour), atOnce);
  }

  /* ---- the list ---- */
  const heights = (take) => (take.wave ? [...take.wave].map((sign) => parseInt(sign, 36) / 35) : undefined);
  const safe = escapeHtml;
  // A press on the row plays it. The arrow at its end opens it, and so does the small player. The wave is saved with the beat,
  // so a list fetches no sound to draw itself.
  const rowHtml = (beat) => `<div class="file tunerow" data-beat="${beat.id}"><button type="button" class="open" data-hear="${beat.id}"><span class="kind"><img src="${safe(smallOf(beat))}" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="dance" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="name"><strong>${safe(beat.title)}</strong><span class="under">${factsOf(beat)}</span></span></button><span class="long">${newest(beat).long ? clockText(newest(beat).long) : ""}</span><div class="rowwave">${barsPath(heights(newest(beat)))}</div><a class="round into" href="?tune=${beat.id}" data-tune="${beat.id}" aria-label="Open ${safe(beat.title)}">${icon("back")}</a></div>`;
  const rowsHtml = (some) => `<div class="files playlist">${some.map(rowHtml).join("")}</div>`;
  function list(view) {
    const some = all();
    view.innerHTML = `<div id="going"></div>${some.length ? rowsHtml(some) : `<div class="notice"><h2>No beats yet</h2><p>${owner.known() ? "Press + and choose a sound you exported from FL Studio." : "They show up here once they're shared."}</p></div>`}`;
    drawGoing();
    marks(true);
    tint();
  }
  function found(place, some) {
    place.innerHTML = rowsHtml(some);
    marks(true);
  }
  // Which of them plays.
  let lit = null; // the beat whose row is marked as the one that plays
  function marks(atOnce = false) {
    const rows = [...document.querySelectorAll(".tunerow")];
    if (atOnce || current || lit === playing?.id) light();
    else slideRows(rows, light); // on a phone the row that plays is taller
    lit = playing?.id;
  }
  function light() {
    for (const button of document.querySelectorAll("[data-hear]")) {
      const goes = playing?.id === button.dataset.hear && !sound.paused;
      button.ariaLabel = `${goes ? "Pause" : "Play"} ${beatOf(button.dataset.hear)?.title ?? "this beat"}`;
      const row = button.closest("[data-beat]");
      row.classList.toggle("on", playing?.id === button.dataset.hear);
      row.classList.toggle("goes", goes);
    }
    liveRow();
  }
  // The row that plays has the player's own bar in place of its wave. Its sound only jumps when the finger is lifted: on a
  // phone the same finger may be about to scroll the list, and then the browser takes it away.
  let rowLine = null; // { id, take, place, line, held }
  function liveRow() {
    if (current) return; // the list is out of sight
    const place = playing && document.querySelector(`.tunerow[data-beat="${playing.id}"] .rowwave`);
    const mine = rowLine;
    if (place && mine?.place === place && mine.take === takeOf(playing).id) return void mine.bar.classList.toggle("run", !sound.paused);
    const old = mine?.place.isConnected && beatOf(mine.id);
    if (old) crossInside(mine.place, barsPath(heights(newest(old))));
    rowLine = null;
    if (!place) return;
    const bar = crossInside(place, `<div class="wave" role="slider" tabindex="0" aria-label="Position in ${safe(playing.title)}" aria-valuemin="0" aria-valuemax="${Math.round(long())}"></div>`);
    const one = (rowLine = { id: playing.id, take: takeOf(playing).id, place, bar, held: false });
    one.line = scrubber(one.bar, (part, step) => {
      if (step === "start") one.line.leap();
      one.held = step !== "end";
      if (part === null) return tick();
      one.line.tell(clockText(part * long()));
      one.line.draw(part);
      if (step === "end") seek(part * long());
    });
    one.line.bars(heights(takeOf(playing)));
    one.bar.classList.toggle("run", !sound.paused);
    tick();
  }
  let tapped = false; // a beat that is opened with a tap starts. One that came with a link waits for the first press
  $("view").addEventListener("click", (event) => {
    const button = event.target.closest("[data-hear]");
    if (button) return hear(beatOf(button.dataset.hear));
    const card = event.target.closest("a[data-tune]");
    const row = !card && !event.target.closest(".wave") && event.target.closest(".tunerow");
    if (row) return hear(beatOf(row.dataset.beat));
    if (!card || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openTapped(card.dataset.tune);
  });
  let fromList = false; // then the way back is the browser's own
  function openTapped(id) {
    tapped = fromList = true;
    page.go(`?tune=${id}`);
  }

  /* ---- the sound: it belongs to the whole page, so it never stops for a new screen ----
     It comes from Drive as it plays. The meters need all of it, so for an open beat it is also fetched whole, once: what
     has come stays in this browser as clips do (player.mjs lets go of it), and from then on nothing comes from Drive. */
  const hands = makeHands({ loadedmetadata: arrived, error: missing, play: () => state(), pause: () => state(), timeupdate: () => tick(), ended: () => over() });
  let sound = hands.now; // the element that plays, or will
  const here = new Map(); // id of a version: { blob, url }, the last few
  const coming = new Map(); // the same, while it is on its way
  function hold(id, blob) {
    here.set(id, { blob, url: URL.createObjectURL(blob) });
    for (const [old, { url }] of here) {
      if (here.size <= 6) break;
      if (hands.uses(url)) continue;
      URL.revokeObjectURL(url);
      here.delete(old);
    }
    return blob;
  }
  async function fetchWhole({ id, size }) {
    const shelf = await globalThis.caches?.open(`clip-drop media ${id} ${size}`).catch(() => null);
    const old = await shelf?.match("whole").catch(() => null);
    if (old) return old.blob();
    let answer = await fetch(videoUrl(cfg, id)).catch(() => null);
    if (!answer?.ok) { // Google may be holding it back. As the owner there is more room
      const headers = await owner.pass(id).catch(() => ({}));
      if (headers.Authorization) answer = await fetch(videoUrl(cfg, id), { headers }).catch(() => null);
    }
    if (!answer?.ok) throw new Error(`Drive answered ${answer?.status}`);
    const blob = await answer.blob();
    shelf?.put("whole", new Response(blob)).catch(() => {});
    return blob;
  }
  function wholeOf(take) {
    if (here.has(take.id)) return Promise.resolve(here.get(take.id).blob);
    if (!coming.has(take.id)) coming.set(take.id, fetchWhole(take).then((blob) => hold(take.id, blob)).finally(() => coming.delete(take.id)));
    return coming.get(take.id);
  }
  const long = () => (playing ? takeOf(playing).long || sound.duration || 0 : 0);
  let wantAt = null; // where to go as soon as the sound can
  let wants = false; // it should be playing
  let looping = false;
  let along = null; // the version that plays until this one does: it goes on from where that one is by then
  // softly: it was asked for by hand, so what plays goes on until this one sounds.
  function load(beat, at = 0, softly = false) {
    along = playing === beat ? sound : null;
    playing = beat;
    sound = hands.next(softly, at);
    if (sound === along) along = null;
    const { id } = takeOf(beat);
    chosen.set(beat.id, id); // a newer version that comes in later doesn't take its place while it plays
    sound.src = here.get(id)?.url ?? videoUrl(cfg, id);
    wantAt = at > 0.05 ? at : null;
    sound.loop = looping;
    tellPhone(beat);
    if (page.shown()) tint();
  }
  function arrived() {
    if (wantAt !== null && along && !along.paused) wantAt = along.currentTime + 0.03;
    along = null;
    if (wantAt !== null) sound.currentTime = Math.max(0, Math.min(wantAt, long() - 0.1));
    wantAt = null;
    if (current && current === playing) $("tlength").textContent = clockText(long());
  }
  // Drive didn't give it to the player. The whole of it may be here, or come another way.
  async function missing() {
    if (!playing || !sound.getAttribute("src")) return;
    const [beat, take, at, tried] = [playing, takeOf(playing), nowAt(), sound.src.startsWith("blob:")];
    const blob = tried ? null : await wholeOf(take).catch(() => null);
    if (playing !== beat || takeOf(beat) !== take) return;
    if (blob) {
      load(beat, at);
      if (wants) start();
      return;
    }
    wants = false;
    state();
    toast(tried ? "This browser can't play this sound" : "The sound didn't come. Google may be holding it back for a while");
  }
  const nowAt = () => wantAt ?? sound.currentTime;
  function start() {
    wants = true;
    page.hush(); // one sound at a time: the clip waits
    if (!told) tellPhone(playing);
    sound.play().catch((error) => {
      if (error.name === "NotAllowedError") toast("Press play once more");
    });
  }
  function stop() {
    wants = false;
    hands.alone();
    sound.pause();
  }
  function hush() {
    if (!sound.paused) stop();
    if (!current) studied = null; // a clip needs the room
    if (told) tellPhone(null);
  }
  function hear(beat) {
    if (!beat) return;
    if (playing === beat && !sound.paused) return stop();
    if (playing !== beat) load(beat, 0, true);
    start();
  }
  function beside(by) {
    const some = all();
    return some[(some.findIndex(({ id }) => id === playing?.id) + by + some.length) % some.length];
  }
  // byHand: not because the one before came to its end.
  function step(by, byHand = true) {
    const next = beside(by);
    if (!next) return;
    if (next === playing) return void (again(), start());
    const open = current && current === playing;
    load(next, 0, byHand);
    start();
    if (open) page.swap(`?tune=${next.id}`); // the way back still leads to the list
    else state();
  }
  // It came to its end by itself, and the next one follows. Not when it's the only one: that is what repeat is for. And not
  // while something is written about the open one, because the next one would take its page and the words with it.
  function over() {
    const busy = current && current === playing && (writing !== null || $("sheet").firstChild);
    if (!busy && beside(1) !== playing) return step(1, false);
    wants = false;
    state();
  }
  function again() {
    if (current && current === playing) line.leap();
    seek(0);
  }
  // As in any music player: a beat that has only just begun gives way to the one before it, any other starts again.
  const previous = () => (nowAt() > 3 ? again() : step(-1));
  // The next one is fetched while this one plays, so that it's there at once. Only a small one, and from Drive only once:
  // Google counts what is loaded. After that it comes from what this browser keeps, also the next time around a long list.
  const absent = new Set(); // those that didn't come: nobody asks for them again before it's their turn
  function ready() {
    const next = !looping && beside(1);
    const take = next && next !== playing && newest(next);
    if (!take || absent.has(take.id) || here.has(take.id) || coming.has(take.id) || !take.size || take.size > 16 * 1024 * 1024 || page.thrifty()) return;
    wholeOf(take).catch(() => absent.add(take.id));
  }
  function seek(at) {
    at = Math.max(0, Math.min(long() - 0.05, at));
    if (sound.readyState) sound.currentTime = at;
    else wantAt = at;
    tick();
  }
  // Four bars at a time, and always onto the start of one. Without a tempo it is five seconds.
  function skipBars(by) {
    if (!playing.bpm) return seek(nowAt() + Math.sign(by) * 5);
    const bar = 240 / playing.bpm;
    const place = nowAt() / bar;
    seek((by > 0 ? Math.floor(place + 0.02) + by : Math.ceil(place - 0.3) + by) * bar);
  }
  // The title and cover on a phone's lock screen. null: a clip plays now, and has the lock screen as it always did.
  let told = false;
  function tellPhone(beat) {
    if (!navigator.mediaSession || !window.MediaMetadata) return;
    told = Boolean(beat);
    navigator.mediaSession.metadata = beat && new MediaMetadata({ title: beat.title, artist: "Cupid", album: factsOf(beat), artwork: [{ src: coverOf(beat), sizes: "640x640" }] });
    for (const [name, act] of Object.entries({ play: start, pause: stop, nexttrack: () => step(1), previoustrack: previous })) {
      try {
        navigator.mediaSession.setActionHandler(name, beat ? act : null);
      } catch { /* not in this browser */ }
    }
  }

  /* ---- the meters: read from the sound itself, for the open beat only ----
     A studied sound is large (12 MB a minute), so just the last one stays, and none once a clip plays. */
  const plate = $("meters").querySelector("canvas");
  const pen = plate.getContext("2d");
  const [loudNow, loudWhole] = $("meters").querySelectorAll("b, small");
  const offer = $("meters").querySelector(".offer");
  const MOST = (PHONE || page.thrifty() ? 16 : 90) * 1024 * 1024; // more than this comes only when it's asked for
  let studied = null; // { id, one }
  let learning = null;
  let failed = null; // the version whose sound didn't come
  const memory = {};
  let calmAt = 0; // until then colours fade or a beat opens, and heavier work waits
  const calm = () => new Promise((resolve) => setTimeout(resolve, document.hidden || still.matches ? 0 : Math.max(0, calmAt - performance.now())));
  let big = false;
  async function decode(blob) {
    const both = await new (window.OfflineAudioContext ?? window.webkitOfflineAudioContext)(2, 1, RATE).decodeAudioData(await blob.arrayBuffer());
    return [both.getChannelData(0), both.getChannelData(both.numberOfChannels > 1 ? 1 : 0)];
  }
  async function learn(take, asked = false) {
    if (studied?.id === take.id || learning === take.id) return;
    if (!asked && (failed === take.id || (take.size > MOST && !here.has(take.id)))) return;
    learning = take.id;
    failed = null;
    offers();
    try {
      const blob = await wholeOf(take);
      await calm();
      if (learning !== take.id) return;
      const sides = await decode(blob);
      if (learning !== take.id) return;
      const one = await study(...sides, breathe);
      if (learning !== take.id) return;
      studied = { id: take.id, one };
      if (reading()) crossPlate(plate);
    } catch (error) { // the strip stays empty, and the beat plays on
      console.error(error);
      if (learning === take.id) failed = take.id;
    } finally {
      if (learning === take.id) learning = null;
      settle();
    }
  }
  const reading = () => current && current === playing && studied?.id === takeOf(playing).id;
  // What the strip says while it has nothing to show.
  function offers() {
    const take = current && takeOf(current);
    const text = !take || reading() ? "" : learning === take.id ? "Reading the sound" : failed === take.id ? "The meters didn't load. Press to try again" : take.size > MOST ? `Press for the meters (${sizeText(take)})` : "";
    offer.hidden = !text;
    if (offer.textContent !== text) offer.textContent = text;
    $("meters").classList.toggle("bare", Boolean(text));
  }
  let dot = 1;
  // The size of the strip, and where its numbers stand.
  function settle() {
    if (!current) return;
    offers();
    dot = Math.min(2, window.devicePixelRatio || 1);
    const [wide, tall] = [Math.round(plate.clientWidth * dot), Math.round(plate.clientHeight * dot)];
    if (wide && tall && (plate.width !== wide || plate.height !== tall)) {
      plate.width = wide;
      plate.height = tall;
    }
    const [x, y, w, h] = placesOf(plate.width, plate.height, 14 * dot).loud;
    const numbers = $("meters").querySelector(".loudness");
    numbers.style.left = `${plate.offsetLeft + (x + barsWide(h, dot) + 7 * dot) / dot}px`;
    numbers.style.top = `${plate.offsetTop + y / dot}px`;
    numbers.style.width = `${(w - barsWide(h, dot) - 7 * dot) / dot}px`;
    numbers.style.height = `${h / dot}px`;
    loudWhole.innerHTML = reading() ? `<span class="far">whole beat</span><span class="near">all</span> ${studied.one.whole.toFixed(1).replace("-", "−")}` : "";
    frame(true);
    watch();
  }
  let drawnAt = 0; // the moment in the beat that shows
  function frame(anew = false) {
    const time = current === playing ? nowAt() : 0;
    if (Math.abs(time - drawnAt) > 0.3) anew = true;
    drawnAt = time;
    const mine = reading();
    drawMeters(pen, plate.width, plate.height, mine ? studied.one : null, time, coloursOf(strongOf(colourOf(current))), memory, anew, dot);
    const loud = mine ? loudAt(studied.one, time) : null;
    const text = loud === null || loud < -70 ? "–" : loud.toFixed(1).replace("-", "−");
    if (loudNow.textContent !== text) loudNow.textContent = text;
  }
  let looks = 0;
  let lastLook = 0;
  const every = still.matches ? 250 : PHONE ? 32 : 15; // a phone gets 30 a second
  function watch() {
    cancelAnimationFrame(looks);
    if (!reading() || sound.paused || document.hidden) return;
    looks = requestAnimationFrame(watch);
    const at = performance.now();
    if (at - lastLook < every) return;
    lastLook = at;
    frame();
  }
  document.addEventListener("visibilitychange", watch);
  addEventListener("resize", settle);
  $("meters").onclick = () => {
    const take = takeOf(current);
    if (current === playing && !reading() && (failed === take.id || take.size > MOST)) return void learn(take, true);
    big = !big;
    player.classList.toggle("big", big);
    $("meters").setAttribute("aria-pressed", big);
    settle();
  };

  /* ---- the open beat, and the small player for when none is ---- */
  const line = scrubber($("twave"), (part, step) => {
    if (part === null) return;
    if (step === "start") line.leap();
    line.tell(clockText(part * long()));
    seek(part * long());
  });
  $("twave").addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const box = $("twave").getBoundingClientRect();
    const part = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
    line.aim(part, clockText(part * long()));
  });
  $("twave").addEventListener("pointerleave", () => line.aim(null));
  const mug = makePicture($("mini").querySelector(".mug"));
  const front = makePicture(sleeve);
  function state() {
    const goes = Boolean(playing) && !sound.paused;
    root.classList.toggle("plays", Boolean(playing) && !current);
    const unseen = $("mini").hidden;
    $("mini").hidden = !playing || Boolean(current);
    if (playing) {
      mug(smallOf(playing), unseen);
      showText($("mini").querySelector("strong"), playing.title, unseen);
      showText($("mini").querySelector(".under"), factsOf(playing), unseen);
      put($("mplay"), goes ? "pause" : "play", goes ? "Pause" : "Play");
    }
    put($("tplay"), goes && current === playing ? "pause" : "play", goes && current === playing ? "Pause" : "Play");
    $("twave").classList.toggle("run", goes && current === playing);
    marks();
    tick();
    settle();
  }
  let comments = []; // of the version that is open
  let spoke;
  let landed = null; // the comment that has just come down on the bar
  function tick() {
    if (!playing) return;
    const at = nowAt();
    if (at > 4 && !sound.paused) ready();
    const part = Math.min(1, at / (long() || 1));
    if (current !== playing) {
      $("mini").querySelector(".line i").style.transform = `scaleX(${part})`;
      if (rowLine?.id !== playing.id || rowLine.held) return;
      rowLine.line?.draw(part);
      rowLine.bar.setAttribute("aria-valuenow", Math.round(at));
      return void rowLine.bar.setAttribute("aria-valuetext", `${clockText(at)} of ${clockText(long())}`);
    }
    if (!sound.paused && sound.readyState > 2) learn(takeOf(playing)); // once it sounds: its start goes first on a slow line
    line.draw(part);
    const time = clockText(at);
    if ($("tnow").textContent !== time) $("tnow").textContent = time;
    $("twave").setAttribute("aria-valuenow", Math.round(at));
    $("twave").setAttribute("aria-valuetext", `${time} of ${clockText(long())}`);
    if (sound.paused) frame();
    // The comment it is at.
    const one = commentAt(comments, at);
    if (one === spoke) return;
    spoke = one;
    const said = $("tsaid");
    said.hidden = !one;
    [...$("twave").querySelectorAll(".marks i")].forEach((mark, i) => mark.classList.toggle("on", comments[i] === one));
    if (!one) return;
    said.textContent = one.text;
    const wide = $("twave").clientWidth;
    const x = (one.at / (long() || 1)) * wide;
    const first = $("ttalk").offsetWidth && $("ttalk").offsetWidth + 8; // beside the owner's button
    const left = Math.max(first, Math.min(x - 18, wide - said.offsetWidth));
    said.style.left = `${left}px`;
    said.style.setProperty("--tip", `${Math.max(14, Math.min(said.offsetWidth - 14, x - left))}px`);
    move(said, [{ transform: "scale(.7)", opacity: 0 }, { transform: "none", opacity: 1 }], 260);
  }
  function showMarks() {
    const length = takeOf(current).long || long();
    $("twave").querySelector(".marks").innerHTML = length ? comments.map((one) => `<i${one === landed ? ' class="lands"' : ""} style="left:${Math.min(1, one.at / length) * 100}%">C</i>`).join("") : "";
    spoke = undefined;
    $("tsaid").hidden = true;
    tick();
  }
  async function showNotes(anew = true) {
    const take = takeOf(current);
    if (anew) {
      comments = [];
      landed = null;
      showMarks();
    }
    const notes = await page.notesFor(take).catch((error) => (console.error(error), null));
    if (!current || takeOf(current).id !== take.id || sending) return;
    if (!notes) return toast("The comments didn't load. Google is holding them back in this browser");
    if (!anew && JSON.stringify(notes.comments) === JSON.stringify(comments)) return;
    comments = notes.comments;
    showMarks();
  }
  let drawnTake = null; // the version whose wave the bar shows
  function showTake(atOnce = false) { // what differs between two versions
    const take = takeOf(current);
    $("tlength").textContent = take.long ? clockText(take.long) : "";
    showText($("twhen"), dayName(new Date(take.made)), atOnce);
    $("twave").setAttribute("aria-valuemax", Math.round(take.long));
    $("tsave").href = downloadUrl(cfg, take.id);
    const anew = !atOnce && drawnTake !== take.id;
    drawnTake = take.id;
    if (!anew) return line.bars(heights(take));
    line.leap(); // the glass glides to where the next one is
    crossWave($("twave"), () => line.bars(heights(take)));
    crossPlate(plate);
  }
  function fill(atOnce = false) { // everything about the open beat
    showText($("ttitle"), current.title, atOnce);
    showText($("tfacts"), factsOf(current), atOnce);
    document.title = `${current.title} - Cupid's tunes`;
    $("tedit").hidden = $("ttalk").hidden = $("look").hidden = !owner.known();
    $("tflp").hidden = !current.project;
    if (current.project) $("tflp").href = downloadUrl(cfg, current.project.id);
    sleeve.style.background = `var(--ink) url("${smallOf(current)}") center/cover`; // from the list, until the large one is here
    front(coverOf(current), atOnce);
    $("ttitle").style.setProperty("--signs", current.title.length);
    bare();
    ink(atOnce);
    const { takes } = current;
    if (takes.length > MANY) {
      $("takes").innerHTML = `<select class="pill glass" aria-label="Version">${[...takes].reverse().map((one) => `<option value="${one.id}">v${one.v}</option>`).join("")}</select>`;
      $("takes").firstChild.value = takeOf(current).id;
      $("takes").firstChild.onchange = (event) => change(event.target.value);
    } else if (takes.length > 1) choices($("takes"), takes.map((one) => ({ value: one.id, label: `Version ${one.v}`, html: `v${one.v}` })), takeOf(current).id, change, true);
    else $("takes").innerHTML = "";
    showTake(atOnce);
  }
  // The plain cover without its title, for where that stands right beside it.
  let bared = "";
  function bare() {
    const [ground, ink] = inksOf(inkOf(current));
    const wave = heights(takeOf(current));
    const name = [ground, wave].join();
    sleeve.classList.toggle("plain", !pictureOf(current));
    if (name === bared) return;
    bared = name;
    crossInside(sleeve.querySelector(".bare"), `<span style="background:${ground}">${barsPath(wave).replace("#fff", ink)}</span>`);
  }
  const MANY = innerWidth < 800 ? 3 : 6; // versions that fit side by side
  // Another version goes on from the same moment, so the two can be told apart by ear.
  function change(id) {
    if (id === takeOf(current).id) return;
    const [at, goes] = [nowAt(), !sound.paused];
    calmAt = performance.now() + FADE;
    compose(false);
    chosen.set(current.id, id);
    if (playing === current) {
      load(current, Math.min(at, (takeOf(current).long || Infinity) - 0.2), goes);
      if (goes) start();
    }
    showTake();
    showNotes();
    move(sleeve, [{ transform: "scale(.965)" }, { transform: "none" }], 420);
    state();
  }
  let from = null; // the card it was opened from
  // asked: { id, take }, as the address has it. at: the second to start at. Gives whether there is such a beat.
  function open(asked, at = 0) {
    const beat = beatOf(asked.id);
    if (!beat) return false;
    if (current === beat) return true;
    shut();
    const first = !current;
    const box = document.querySelector(`[data-beat="${beat.id}"] .kind`)?.getBoundingClientRect();
    compose(false);
    current = beat;
    if (asked.take) chosen.set(beat.id, beat.takes.find(({ v }) => v === asked.take)?.id);
    if (playing !== beat) {
      load(beat, at, tapped);
      if (tapped) start();
    }
    tapped = false;
    calmAt = performance.now() + FADE;
    player.hidden = false;
    root.classList.add("lock");
    $("home").inert = $("dock").inert = true;
    fill(first);
    showNotes();
    tint();
    state();
    if (!first) return true;
    from = beat.id;
    move(player, [{ backgroundColor: "transparent" }, {}], 320, "ease-out");
    move(player.querySelector(".glows"), [{ opacity: 0 }, { opacity: 1 }], 320, "ease-out");
    if (box?.width && box.bottom > 0 && box.top < innerHeight) {
      const to = sleeve.getBoundingClientRect();
      move(sleeve, [{ transform: `translate(${box.left + box.width / 2 - to.left - to.width / 2}px, ${box.top + box.height / 2 - to.top - to.height / 2}px) scale(${box.width / to.width})` }, { transform: "none" }], 520, "cubic-bezier(.22,1,.36,1)");
    }
    $("tback").focus({ preventScroll: true });
    return true;
  }
  // stays: something else covers the page now, so it stays as it is.
  function close(stays = false) {
    if (!current) return;
    compose(false);
    shut();
    current = null;
    fromList = false;
    cancelAnimationFrame(looks);
    const box = sleeve.getBoundingClientRect();
    player.hidden = true; // it fades out by itself (tunes.css)
    state();
    if (stays) return;
    root.classList.remove("lock");
    $("home").inert = $("dock").inert = false;
    document.title = "Cupid's clips";
    tint();
    const to = document.querySelector(`[data-beat="${from}"] .kind`)?.getBoundingClientRect();
    if (box.width && to?.width && to.bottom > 0 && to.top < innerHeight) move(sleeve, [{ transform: "none" }, { transform: `translate(${to.left + to.width / 2 - box.left - box.width / 2}px, ${to.top + to.height / 2 - box.top - box.height / 2}px) scale(${to.width / box.width})` }], 300, "cubic-bezier(.4,0,.2,1)");
    move($("home"), [{ opacity: 0.4 }, { opacity: 1 }], 300, "ease-out");
    document.querySelector(`[data-beat="${from}"] .into`)?.focus({ preventScroll: true });
  }
  const back = () => (fromList ? history.back() : page.go("?tunes"));

  /* ---- the cover as a card, to turn and look at ---- */
  let card = null;
  function backHtml(beat) {
    const take = takeOf(beat);
    const loud = studied?.id === take.id && studied.one.whole > -70 ? `${studied.one.whole.toFixed(1).replace("-", "−")} LUFS` : "";
    const rows = [["Length", take.long && clockText(take.long)], ["Tempo", beat.bpm && `${beat.bpm} BPM`], ["Key", keyName(beat.key)], ["Loudness", loud], ["Version", beat.takes.length > 1 && `v${take.v} of ${beat.takes.length}`], ["Added", dayName(new Date(take.made))]];
    return `<h2>${safe(beat.title)}</h2>${barsPath(heights(take))}<dl>${rows.filter(([, what]) => what).map(([name, what]) => `<dt>${name}</dt><dd>${safe(what)}</dd>`).join("")}</dl><small>Made by Cupid</small>`;
  }
  function inspect() {
    const place = $("inspect");
    card ??= makeCard($("card"));
    const colour = strongOf(colourOf(current));
    place.style.setProperty("--ink", colour);
    $("card").ariaLabel = `The cover of ${current.title}. Arrow keys turn it`;
    card.show({ front: coverOf(current), back: backHtml(current), edge: colour });
    place.hidden = false;
    player.inert = true;
    move(place, [{ opacity: 0 }, { opacity: 1 }], 220, "linear");
    card.enter({ x: 16, y: -140 });
    $("shut").focus({ preventScroll: true });
  }
  function shut() {
    if ($("inspect").hidden) return;
    card.stop();
    $("inspect").hidden = true;
    player.inert = false;
    if (current) sleeve.focus({ preventScroll: true });
  }
  // With a mouse the cover already gives way a little.
  sleeve.onpointermove = (event) => {
    if (event.pointerType !== "mouse" || still.matches) return;
    const box = sleeve.parentNode.getBoundingClientRect();
    const [x, y] = [(event.clientX - box.left) / box.width - 0.5, (event.clientY - box.top) / box.height - 0.5];
    sleeve.style.rotate = `${(-y).toFixed(3)} ${x.toFixed(3)} 0 ${(Math.hypot(x, y) * 20).toFixed(1)}deg`;
  };
  sleeve.onpointerleave = () => (sleeve.style.rotate = "");

  /* ---- comments ---- */
  let writing = null; // the moment that one is being written for
  let sending = 0; // on their way to Drive
  const drafts = new Map(); // id of a version: a comment that was written there and not sent
  // done: the words were sent, or crossed out. Otherwise they are there again the next time.
  function compose(on, done = false) {
    if (!on && writing === null) return;
    const { id } = takeOf(current);
    $("twrite").hidden = !on;
    player.classList.toggle("writes", on);
    $("twave").querySelector(".ghost")?.remove();
    if (!on) {
      const text = $("tsaying").value;
      if (done || !text.trim()) drafts.delete(id);
      else drafts.set(id, text);
      writing = null;
      $("tsaying").value = "";
      return void $("tsaying").blur();
    }
    writing = Math.round(nowAt() * 10) / 10;
    $("tsaying").value = drafts.get(id) ?? "";
    $("tsaying").placeholder = `Comment at ${clockText(writing)}`;
    $("twave").insertAdjacentHTML("beforeend", `<i class="ghost" style="left:${(writing / (long() || 1)) * 100}%">C</i>`);
    $("tsaying").focus({ preventScroll: true }); // inside the tap, or an iPhone keeps its keyboard down
  }
  function sendComment() {
    const text = $("tsaying").value.replace(/\s+/g, " ").trim();
    if (!text) return compose(false);
    sheets.signedIn(() => {
      if (writing === null) return;
      const take = takeOf(current);
      const one = { at: writing, text };
      compose(false, true);
      landed = one;
      comments = [...comments, one].sort((a, b) => a.at - b.at); // on the bar at once, in Drive a moment later
      showMarks();
      sending++;
      sheets.addComment(take, one).finally(() => sending--).then(() => current && takeOf(current).id === take.id && !sending && showNotes(false), (error) => {
        console.error(error);
        toast(sheets.inWords(error));
        if (!current || takeOf(current).id !== take.id) return void drafts.set(take.id, text); // the words aren't lost
        comments = comments.filter((other) => other !== one);
        showMarks();
        if (writing !== null) return void ($("tsaying").value = [text, $("tsaying").value].filter((some) => some.trim()).join(" "));
        seek(one.at);
        compose(true);
        $("tsaying").value = text;
      });
    });
  }

  /* ---- sheets ---- */
  function shareSheet() {
    const beat = current;
    const take = takeOf(beat);
    const at = Math.floor(nowAt());
    let now = false;
    const sheet = openSheet("Share this beat", `${at > 1 && at < long() - 2 ? `<div class="pick"><button type="button" data-from="0">From the start</button><button type="button" data-from="1">From ${clockText(at)}</button></div>` : ""}<div class="url"></div><p>${take === newest(beat) ? "" : `This opens v${take.v}. `}Anyone with the link can play and download it.</p><div class="act"><button type="button" class="pill w press" id="tcopy">Copy link</button></div>`);
    const url = () => tuneUrl(cfg, beat.id, take === newest(beat) ? 0 : take.v, now ? at : 0);
    const mark = () => {
      for (const button of sheet.querySelectorAll("[data-from]")) button.setAttribute("aria-pressed", (button.dataset.from === "1") === now);
      sheet.querySelector(".url").textContent = url();
    };
    for (const button of sheet.querySelectorAll("[data-from]")) button.onclick = () => {
      now = button.dataset.from === "1";
      mark();
    };
    mark();
    $("tcopy").onclick = () => Promise.resolve(navigator.clipboard.writeText(url())).then(() => {
      closeSheet();
      toast("Link copied");
    }, () => toast("Press and hold the link to copy it"));
  }

  const KEYS = Array.from({ length: 24 }, (_, i) => (i + 12) % 24); // minor ones first
  const fields = ({ title, bpm, key }) => `<label for="tcalled">Title</label><input type="text" id="tcalled" maxlength="60" autocomplete="off" enterkeyhint="done" value="${safe(title)}"><div class="pair"><div><label for="bpm">Tempo</label><div class="count"><button type="button" data-by="0.5" aria-label="Half the tempo">½×</button><input type="number" id="bpm" min="20" max="400" step="any" inputmode="decimal" placeholder="Empty" value="${bpm || ""}"><button type="button" data-by="2" aria-label="Twice the tempo">2×</button></div></div><div><label for="key">Key</label><select id="key"><option value="-1">Empty</option>${KEYS.map((one) => `<option value="${one}"${one === key ? " selected" : ""}>${keyName(one)}</option>`).join("")}</select></div></div>`;
  const tempo = () => {
    const bpm = Number($("bpm").value);
    return bpm ? Math.round(Math.max(20, Math.min(400, bpm)) * 100) / 100 : 0;
  };
  // told: called with every change, so that the plain cover keeps up with it.
  function watchFields(told) {
    const tell = () => told({ title: $("tcalled").value.trim() || "New beat", bpm: tempo(), key: Number($("key").value) });
    for (const button of $("sheet").querySelectorAll("[data-by]")) button.onclick = () => {
      const next = tempo() * Number(button.dataset.by);
      if (next < 20 || next > 400) return;
      $("bpm").value = Math.round(next * 100) / 100;
      tell();
    };
    $("bpm").onchange = () => {
      $("bpm").value = tempo() || "";
      tell();
    };
    $("tcalled").oninput = $("key").onchange = tell;
  }
  // At most 1200 pixels, cut to a square: a phone's photo is far larger than a cover. Gives a data address.
  async function readPicture(file) {
    const image = new Image();
    const address = URL.createObjectURL(file);
    try {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = address;
      });
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = Math.min(1200, side);
      canvas.getContext("2d").drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.width);
      return canvas.toDataURL("image/jpeg", 0.9);
    } finally {
      URL.revokeObjectURL(address);
    }
  }
  const ask = (accept, then, multiple = false) => {
    const input = Object.assign(document.createElement("input"), { type: "file", accept, multiple });
    input.onchange = () => input.files.length && then([...input.files]);
    input.click();
  };
  // A picture of one's own, or the plain cover in one of the colours. draft is changed right away, and changed() shows it.
  function picker(place, draft, changed) {
    const again = () => average(draft).then(() => {
      if (!place.isConnected) return;
      picker(place, draft, changed);
      changed();
    });
    const own = Boolean(pictureOf(draft));
    const had = Boolean(pictureOf({ ...draft, plain: false }));
    const inks = Array.from({ length: COLOURS }, (_, i) => `<button type="button" data-ink="${i}" aria-label="Colour ${i + 1}" aria-pressed="${inkOf(draft) === i}" style="--a:${inksOf(i)[0]};--b:${inksOf(i)[1]}"></button>`).join("");
    place.innerHTML = `<div class="pick"><button type="button" data-own aria-pressed="${own}">My picture</button><button type="button" data-plain aria-pressed="${!own}">Plain</button></div>${own ? '<button type="button" class="same" data-other>Choose another picture</button>' : `<div class="inks">${inks}</div>${draft.ink >= 0 ? '<button type="button" class="same" data-key>Let the page pick the colour</button>' : ""}`}`;
    const choose = () => ask("image/*", async ([file]) => {
      try {
        draft.picture = await readPicture(file);
        draft.plain = false;
      } catch {
        return toast("This browser can't read that picture");
      }
      again();
    });
    place.querySelector("[data-own]").onclick = () => {
      if (!had) return choose();
      draft.plain = false;
      again();
    };
    place.querySelector("[data-plain]").onclick = () => {
      draft.plain = true;
      again();
    };
    for (const button of place.querySelectorAll("[data-ink]")) button.onclick = () => {
      draft.ink = Number(button.dataset.ink);
      again();
    };
    const other = place.querySelector("[data-other]");
    if (other) other.onclick = choose;
    const byKey = place.querySelector("[data-key]");
    if (byKey) byKey.onclick = () => {
      draft.ink = -1;
      again();
    };
  }
  const draftOf = (beat) => ({ id: beat.id, title: beat.title, bpm: beat.bpm, key: beat.key, ink: beat.ink, plain: beat.plain, cover: beat.cover });
  const factsIn = ({ title, bpm, key, ink, plain }) => ({ title, bpm, key, ink, plain });

  /* ---- what is written to Drive ---- */
  // Every change to a beat, one after the other. change gets it as Drive holds it now, or null, because another device may
  // have written since this page last looked.
  let last = Promise.resolve();
  function changeTune(id, change) {
    const mine = last.then(async () => {
      const [keeper, ...spare] = await owner.beside(tuneName(id), beatOf(id)?.files);
      const now = joinTunes([keeper, ...spare].filter(Boolean).map((one) => readTune(one.text)));
      const text = tuneText(change(now));
      const file = await owner.saveSubtitles(tuneName(id), text, keeper?.id, "application/json");
      page.wrote(tuneName(id), file, text);
      for (const one of spare) await owner.trash(one.id).then(() => page.dropped([one.id]), console.error); // what it said is in the first one now
    });
    last = mine.catch(() => {});
    return mine;
  }
  async function putCover(id, picture) {
    const before = beatOf(id)?.cover;
    await owner.picture(coverName(id), await (await fetch(picture)).blob());
    fresh.set(id, picture);
    if (before && owner.can(before.id)) await owner.trash(before.id).then(() => page.dropped([before.id]), console.error);
  }

  /* ---- beats on their way up ---- */
  const going = []; // { facts, take, file, row, project, projectRow, beat, picture, state, why }
  addEventListener("beforeunload", (event) => going.some((job) => job.state === "ends") && event.preventDefault());
  const rowsOf = (job) => [job.row, job.projectRow].filter(Boolean);
  const saysOf = (job) => {
    const stuck = rowsOf(job).find((row) => row.state === "failed");
    if (stuck || job.state === "failed") return stuck?.why ?? job.why;
    if (job.state === "ends" || !job.row) return "Nearly there";
    const row = rowsOf(job).find((one) => one.state !== "done") ?? job.row;
    return row.state === "waits" ? "Waiting for its turn" : row.part < 1 ? `${Math.floor(row.part * 100)}% of ${sizeText(row.file)}` : "Nearly there";
  };
  function drawGoing() {
    const place = $("going");
    if (!place) return;
    if (place.children.length !== going.length) place.innerHTML = going.map((job, i) => `<div class="sending up1"><img src="${safe(smallOf(job.shown))}" alt=""><div><strong>${safe(job.facts.title)}</strong><div class="line"><i></i></div><div class="tail"><span role="status"></span><button type="button" data-again="${i}">Try again</button><button type="button" data-drop="${i}">Leave it</button></div></div></div>`).join("");
    [...place.children].forEach((one, i) => {
      const job = going[i];
      const stuck = job.state === "failed" || rowsOf(job).some((row) => row.state === "failed");
      one.querySelector(".line i").style.transform = `scaleX(${job.row ? job.row.part : 1})`;
      one.querySelector("span").textContent = saysOf(job);
      for (const button of one.querySelectorAll("button")) button.hidden = !stuck;
      one.querySelector("[data-again]").onclick = () => sheets.signedIn(() => {
        const rows = rowsOf(job).filter((row) => row.state === "failed");
        if (rows.length) return rows.forEach(sheets.again);
        finish(job);
      });
      one.querySelector("[data-drop]").onclick = () => {
        going.splice(going.indexOf(job), 1);
        drawGoing();
      };
    });
  }
  function send(job) {
    going.unshift(job);
    if (job.id) return finish(job); // the sound is in Drive already
    const files = [typed(job.file), job.project].filter(Boolean);
    [job.row, job.projectRow] = sheets.putFiles(files, () => moved(job));
    moved(job);
  }
  function moved(job) {
    if (!going.includes(job)) return;
    drawGoing();
    if (!job.state && job.row && rowsOf(job).every((row) => row.state === "done")) finish(job);
  }
  async function finish(job) {
    job.state = "ends";
    drawGoing();
    const sounds = job.id ?? job.row.id;
    const id = job.beat ?? sounds;
    try {
      await changeTune(id, (now) => {
        const takes = now?.takes ?? [];
        return { ...now, ...job.facts, takes: takes.some((one) => one.id === sounds) ? takes : [...takes, { id: sounds, v: (takes.at(-1)?.v ?? 0) + 1, ...job.take }], ...(job.projectRow && { flp: job.projectRow.id }) };
      });
      if (job.file) hold(sounds, job.file); // so that nothing comes back from Drive to be heard here
      if (job.picture) await putCover(id, job.picture);
    } catch (error) {
      console.error(error);
      Object.assign(job, { state: "failed", why: sheets.inWords(error) });
      return drawGoing();
    }
    going.splice(going.indexOf(job), 1);
    if (playing?.id !== id || sound.paused) chosen.delete(id);
    await page.reload().catch(console.error);
    const beat = beatOf(id);
    if (beat && playing?.id === id && sound.paused && takeOf(playing).id !== takeOf(beat).id) load(beat);
    state();
    toast(beat && beat.takes.length > 1 ? `v${newest(beat).v} of ${beat.title} is in Tunes` : "It's in Tunes");
    if (page.shown() && !current) {
      scrollTo(0, 0);
      move(document.querySelector(`[data-beat="${id}"] .kind`), [{ transform: "scale(.6) rotate(-4deg)", opacity: 0 }, { transform: "none", opacity: 1 }], 620);
    }
  }

  /* ---- adding a beat ---- */
  let taking = null; // the open sheet: what to do with files that come in
  const flpHtml = (name, on = false) => `<div class="stays"><b>${name ? safe(name) : "FL Studio project"}</b><p>${name ? "Stays on your PC. Everything on this page is open to anyone, so it only goes up if you say so." : "Drop the .flp in with the sound if friends should be able to open the project."}</p>${name ? `<label class="tick"><input type="checkbox" id="shares"${on ? " checked" : ""}> Let friends download the project</label>` : ""}</div>`;
  // files: what was dropped. there: a sound that is under Files already.
  function addSheet(files = [], there = null) {
    let one = null; // { wave, long }
    let file = null;
    let photo; // a picture that came in with the sound
    let project = null;
    let over = false; // closed meanwhile
    let redraw = () => {};
    const sheet = openSheet(there ? "Move to Tunes" : "Add a beat", there ? '<div id="in"></div>' : '<div id="in"><div class="drop"><p class="wide"><strong>Drop your export here</strong></p><button type="button" class="pill w press" id="tchoose">Choose a sound</button><p>WAV, MP3 or FLAC. It keeps the quality you give it.</p></div><p>Anyone with your page can play and download what you put here.</p></div>');
    const box = sheet.querySelector("#in");
    page.onLeave(() => {
      over = true;
      taking = null;
    });
    sheet.unsaved = () => Boolean(one);
    if (!there) $("tchoose").onclick = () => ask("audio/*,image/*,.wav,.mp3,.flac,.m4a,.ogg,.aif,.aiff,.flp", (some) => taking?.(some), true);
    const waits = (name, text) => (box.innerHTML = `<div class="hearing"><div class="blank"><i></i><i></i><i></i></div><div><b>${safe(name)}</b><p role="status">${text}</p></div></div>`);
    async function hearIt(name, get) {
      one = null;
      waits(name, there ? `Getting the sound from Drive${sizeText(there) ? `, ${sizeText(there)}` : ""}` : "Reading the sound");
      let blob;
      try {
        blob = await get();
      } catch (error) {
        console.error(error);
        if (over) return;
        closeSheet();
        return toast("The sound didn't come. Google may be holding it back for a while");
      }
      if (over) return;
      if (there) waits(name, "Reading the sound");
      let heard;
      try {
        const [left, right] = await decode(blob);
        await breathe();
        heard = await measure(left, right, RATE, breathe);
      } catch (error) {
        console.error(error);
        if (over) return;
        closeSheet();
        return toast("This browser can't read that sound");
      }
      if (over) return;
      one = heard;
      ready(readName(name));
    }
    function ready(said) {
      const older = all().find((beat) => beat.title.toLowerCase() === said.title.toLowerCase());
      let to = older ?? null;
      const inside = () => {
        const draft = to ? { ...draftOf(to), ...(said.bpm && { bpm: said.bpm }), ...(said.key >= 0 && { key: said.key }) } : { title: said.title, bpm: said.bpm, key: said.key, ink: -1, plain: false };
        if (photo) Object.assign(draft, { picture: photo, plain: false });
        const bars = () => `${clockText(one.long)}${draft.bpm ? `, about ${Math.round((one.long * draft.bpm) / 240)} bars` : ""}`;
        box.innerHTML = `<div class="hearing"><img alt="Its cover"><div><b></b><p></p></div></div><details class="cover"><summary>Change the cover</summary><div id="picker"></div></details>${older ? `<div class="pick where"><button type="button" data-to="old">v${newest(older).v + 1} of ${safe(older.title)}</button><button type="button" data-to="new">A new beat</button></div>` : ""}${fields(draft)}<p class="hint2">Tempo and key can stay empty. The page only knows them when they're in the file's name.</p><div id="projects"></div><div class="act"><button type="button" class="pill w press" id="puts">Put it in Tunes</button></div>`;
        const cover = () => {
          box.querySelector(".hearing img").src = coverOf(draft);
          box.querySelector(".hearing b").textContent = pictureOf(draft) ? "Your picture" : "A plain cover, until you pick a picture";
          box.querySelector(".hearing p").textContent = bars();
        };
        const projects = () => {
          if (!there) $("projects").innerHTML = flpHtml(project?.name, $("shares")?.checked);
        };
        cover();
        projects();
        picker($("picker"), draft, cover);
        redraw = () => {
          projects();
          if (photo && draft.picture !== photo) {
            Object.assign(draft, { picture: photo, plain: false });
            average(draft).then(() => $("picker") && picker($("picker"), draft, cover));
            cover();
          }
        };
        for (const button of box.querySelectorAll("[data-to]")) {
          button.setAttribute("aria-pressed", (button.dataset.to === "old") === Boolean(to));
          button.onclick = () => {
            to = button.dataset.to === "old" ? older : null;
            inside();
          };
        }
        watchFields((now) => {
          const other = now.key !== draft.key;
          Object.assign(draft, now);
          if (other) picker($("picker"), draft, cover);
          cover();
        });
        $("puts").onclick = () => {
          const twin = file && all().find((beat) => beat.takes.some((take) => take.name === file.name && take.size === file.size));
          if (twin) return toast(`That sound is in ${twin.title} already`);
          const job = { beat: to?.id, facts: factsIn(draft), take: { long: one.long, wave: one.wave }, file, id: there?.id, project: $("shares")?.checked ? project : null, picture: draft.picture, shown: { ...draft } };
          one = null;
          sheets.signedIn(() => {
            closeSheet();
            if (!page.shown() || current) page.go("?tunes");
            send(job);
          });
        };
      };
      inside();
    }
    taking = async (some) => {
      const flp = some.find((each) => /\.flp$/i.test(each.name));
      const image = some.find((each) => each.type.startsWith("image/"));
      const sounds = some.filter(isSound);
      if (sounds.length > 1) toast("One at a time. This is the first one");
      if (flp) project = flp;
      if (image) await readPicture(image).then((data) => (photo = data), () => toast("This browser can't read that picture"));
      if (over) return;
      if (sounds.length && !there) {
        file = sounds[0];
        return hearIt(file.name, async () => file);
      }
      redraw();
      if (!file && !there && (flp || image)) toast("Now the sound that goes with it");
      else if (!flp && !image) toast("That isn't a sound this page knows");
    };
    if (there) hearIt(there.name, () => wholeOf({ id: there.id, size: Number(there.size) }));
    else if (files.length) taking(files);
  }
  // Files that were dropped or picked. Gives whether they are for this tab.
  function takes(files) {
    if (!owner.known() || files.some((file) => file.type.startsWith("video/"))) return false;
    if (taking && $("in")) {
      taking(files);
      return true;
    }
    if (!page.shown() || !files.some((file) => isSound(file) || /\.flp$/i.test(file.name))) return false;
    page.leave(() => sheets.signedIn(() => addSheet(files))); // what was typed in another sheet is asked about first
    return true;
  }

  /* ---- changing one ---- */
  function coverSheet() {
    const beat = current;
    const draft = draftOf(beat);
    const sheet = openSheet("Cover", '<div class="shown"><img alt="The cover"></div><div id="picker"></div><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="tdone">Save</button></div>');
    const same = () => !draft.picture && draft.ink === beat.ink && draft.plain === beat.plain;
    sheet.unsaved = () => !same();
    const show = () => (sheet.querySelector(".shown img").src = coverOf(draft));
    picker($("picker"), draft, show);
    show();
    $("tdone").onclick = () => (same() ? closeSheet() : save(sheet, $("tdone"), beat.id, draft));
  }
  // Saves what a sheet holds. steps: more to do for it, after the beat itself.
  async function save(sheet, button, id, draft, steps = []) {
    button.disabled = sheet.saving = true;
    sheet.querySelector("[role=alert]").textContent = "";
    try {
      const facts = factsIn(draft);
      const old = beatOf(id);
      if (!old || JSON.stringify(facts) !== JSON.stringify(factsIn(old))) await changeTune(id, (now) => ({ ...now, ...facts }));
      if (draft.picture) await putCover(id, draft.picture);
      for (const step of steps) await step();
      sheet.saving = false;
      await page.reload();
      if (sheet.isConnected) closeSheet();
      toast("Saved");
    } catch (error) {
      console.error(error);
      sheet.saving = false;
      if (!sheet.isConnected) return toast(sheets.inWords(error));
      sheet.querySelector("[role=alert]").textContent = sheets.inWords(error);
      button.disabled = false;
    }
  }
  function editSheet() {
    const beat = current;
    const take = takeOf(beat);
    const draft = draftOf(beat);
    const before = tidyNotes({ comments });
    let project = null; // one that was chosen here
    const row = ({ at, text }) => `<div><input type="text" aria-label="Time" value="${clockText(at)}${at % 1 ? `.${Math.round((at % 1) * 10)}` : ""}"><input type="text" aria-label="Comment" value="${safe(text)}" maxlength="${COMMENT}"><button type="button" class="press" aria-label="Remove">${icon("x")}</button></div>`;
    const sheet = openSheet("Edit this beat", `<div class="hearing"><img alt="Cover"><div><b>Cover</b><p></p></div></div><details class="cover"><summary>Change the cover</summary><div id="picker"></div></details>${fields(beat)}${comments.length ? `<label>Comments${beat.takes.length > 1 ? ` on v${take.v}` : ""}</label><div class="talks">${comments.map(row).join("")}</div>` : ""}<div class="stays"><b id="flpname"></b><p></p>${beat.project ? '<label class="tick"><input type="checkbox" id="shares" checked> Let friends download the project</label>' : '<button type="button" class="out" id="flpadd">Choose a project to share</button>'}</div><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="keeps">Save</button><button type="button" class="pill press" id="tgone">Delete</button></div>`);
    const cover = () => {
      sheet.querySelector(".hearing img").src = coverOf(draft);
      sheet.querySelector(".hearing p").textContent = pictureOf(draft) ? "Your own picture." : "Plain, with the title on it.";
    };
    const says = () => {
      $("flpname").textContent = project?.name ?? beat.project?.name ?? "FL Studio project";
      sheet.querySelector(".stays p").textContent = project ? "It goes up when you save, and anyone can download it." : beat.project ? "It's on your page, and anyone can download it." : "It isn't on your page. Everything here is open to anyone, so it only goes up if you say so.";
    };
    cover();
    says();
    picker($("picker"), draft, cover);
    let changed = false;
    sheet.addEventListener("input", () => (changed = true));
    sheet.unsaved = () => changed || Boolean(project || draft.picture) || draft.ink !== beat.ink || draft.plain !== beat.plain || draft.bpm !== beat.bpm;
    watchFields((now) => {
      const other = now.key !== draft.key;
      Object.assign(draft, now);
      if (other) picker($("picker"), draft, cover);
      cover();
    });
    const talks = sheet.querySelector(".talks");
    if (talks) talks.onclick = (event) => {
      if (!event.target.closest("button")) return;
      event.target.closest(".talks>div").remove();
      changed = true;
    };
    if ($("flpadd")) $("flpadd").onclick = () => ask(".flp", ([file]) => {
      if (!/\.flp$/i.test(file.name)) return toast("That isn't an FL Studio project");
      project = file;
      says();
    });
    $("tgone").onclick = () => page.leave(() => deleteSheet(beat, take));
    $("keeps").onclick = () => {
      const now = [...sheet.querySelectorAll(".talks>div")].map((one) => ({ at: secondsOf(one.children[0].value), text: one.children[1].value }));
      if (now.some((one) => !(one.at >= 0))) return void (sheet.querySelector("[role=alert]").textContent = "Write the time of a comment like 0:07.");
      const next = tidyNotes({ comments: now });
      const steps = [];
      if (JSON.stringify(next) !== JSON.stringify(before)) steps.push(() => sheets.saveNotes(take, (there) => changeNotes(there, { ...before, note: there.note }, { ...next, note: there.note })));
      if (project) steps.push(async () => {
        const id = await owner.upload(project);
        await changeTune(beat.id, (there) => ({ ...there, flp: id }));
      });
      if (beat.project && !$("shares").checked) steps.push(async () => {
        await changeTune(beat.id, (there) => ({ ...there, flp: undefined }));
        if (owner.can(beat.project.id)) await owner.trash(beat.project.id);
        page.dropped([beat.project.id]);
      });
      save(sheet, $("keeps"), beat.id, draft, steps);
    };
  }
  function deleteSheet(beat, take) {
    const many = beat.takes.length > 1;
    const byHand = beat.takes.some(({ id }) => !owner.can(id));
    const sheet = openSheet(`Delete "${beat.title}"?`, `<p>${many ? `That is ${beat.takes.length} versions. ` : ""}It leaves your page now, and links to it stop working. It stays in your Google Drive trash for 30 days, so you can still get it back.</p>${byHand ? '<p class="note bad">A sound that was added in Drive by hand can\'t be deleted here. It goes back to Files.</p>' : ""}<p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="tkeep">Keep it</button>${many ? `<button type="button" class="pill press" id="tone">Delete only v${take.v}</button>` : ""}<button type="button" class="pill press" id="tall">${many ? "Delete all" : "Delete"}</button></div>`);
    $("tkeep").onclick = closeSheet;
    const go = (work) => async () => {
      for (const button of sheet.querySelectorAll(".act button")) button.disabled = true;
      sheet.saving = true;
      try {
        await work();
        sheet.saving = false;
        if (sheet.isConnected) closeSheet();
        toast("Moved to your Drive trash");
      } catch (error) {
        console.error(error);
        sheet.saving = false;
        if (!sheet.isConnected) return toast(sheets.inWords(error));
        sheet.querySelector("[role=alert]").textContent = sheets.inWords(error);
        for (const button of sheet.querySelectorAll(".act button")) button.disabled = false;
      }
      await page.reload().catch(console.error);
    };
    // ids: files that go. Those the page may not touch stay where they are.
    const trash = async (ids) => {
      const mine = ids.filter((id) => id && owner.can(id));
      for (const id of mine) await owner.trash(id);
      page.dropped(mine);
    };
    const silence = () => {
      if (playing?.id !== beat.id) return;
      stop();
      sound.removeAttribute("src");
      playing = null;
    };
    if (many) $("tone").onclick = go(async () => {
      await changeTune(beat.id, (now) => ({ ...now, takes: now.takes.filter(({ id }) => id !== take.id) }));
      await trash([take.id, ...page.notesOf(take).map(({ id }) => id)]);
      const played = playing?.id === beat.id && takeOf(playing).id === take.id;
      if (played) silence();
      chosen.delete(beat.id);
      if (current) page.go("?tunes");
    });
    $("tall").onclick = go(async () => {
      // The beat's own file goes last: if this is cut off, what is left still shows as a beat and can be deleted again.
      await trash([...beat.takes.flatMap((one) => [one.id, ...page.notesOf(one).map(({ id }) => id)]), beat.cover?.id, beat.project?.id]);
      await trash(beat.files);
      silence();
      chosen.delete(beat.id);
      if (current) page.go("?tunes");
    });
  }

  /* ---- buttons and keys ---- */
  for (const [id, name] of Object.entries({ tback: "back", tshare: "share", tedit: "edit", ttalk: "talk", tunsaid: "x", tland: "send", tloop: "loop", tsave: "down", tflp: "project", tprev: "prev", tnext: "next", mnext: "next", look: "picture", tplay: "play", shut: "x" })) put($(id), name);
  $("tback").onclick = back;
  $("tshare").onclick = shareSheet;
  $("tedit").onclick = () => sheets.signedIn(editSheet);
  $("look").onclick = () => sheets.signedIn(coverSheet);
  $("tplay").onclick = () => hear(current);
  sleeve.onclick = inspect;
  $("shut").onclick = shut;
  $("over").onclick = () => card.flip();
  $("tprev").onclick = previous;
  $("tnext").onclick = () => step(1);
  const repeat = () => {
    looping = sound.loop = !looping;
    $("tloop").setAttribute("aria-pressed", looping);
  };
  $("tloop").onclick = repeat;
  $("ttalk").onclick = () => compose(true);
  $("tunsaid").onclick = () => compose(false, true);
  $("twrite").onsubmit = (event) => {
    event.preventDefault();
    sendComment();
  };
  $("twrite").onkeydown = (event) => {
    event.stopPropagation(); // letters are words here, not the player's keys
    if (event.key === "Escape") compose(false);
  };
  $("mplay").onclick = () => hear(playing);
  $("mnext").onclick = () => step(1);
  $("tothe").onclick = () => {
    fromList = true;
    page.go(`?tune=${playing.id}`);
  };
  // Gives whether the key was for a beat.
  function key(event) {
    const name = event.key.toLowerCase();
    if (event.target.matches?.("input, textarea, select")) return false;
    if ((name === " " || name === "enter") && event.target.closest?.("button, a, summary")) return Boolean(current);
    if (!$("inspect").hidden) {
      const by = { arrowleft: [-30, 0], arrowright: [30, 0], arrowup: [0, 15], arrowdown: [0, -15] }[name];
      if (by) card.turn(...by);
      else if (name === "escape") shut();
      else if (name === " " || name === "enter") card.flip();
      else if (name === "tab") {
        event.preventDefault();
        const stops = [$("shut"), $("card"), $("over")];
        return stops[(stops.indexOf(document.activeElement) + (event.shiftKey ? 2 : 1)) % 3].focus() ?? true;
      }
      if (by || name === " ") event.preventDefault();
      return true;
    }
    if (!current && event.target.closest?.(".rowwave .wave") && /^arrow(left|right)$/.test(name)) {
      event.preventDefault();
      skipBars(name === "arrowright" ? 4 : -4);
      return true;
    }
    const act = (current ? { " ": () => hear(current), k: () => hear(current), arrowleft: () => skipBars(-4), arrowright: () => skipBars(4), arrowdown: () => step(1), arrowup: () => step(-1), l: repeat, c: () => owner.known() && compose(true), escape: back }
      : { " ": playing && page.shown() && (() => hear(playing)) })[name];
    if (!act) return Boolean(current);
    event.preventDefault();
    if (event.repeat && !/^arrow(left|right)$/.test(name)) return true; // held down it's still one press
    act();
    return true;
  }
  // The folder's list is new, so every beat in it is a new object.
  function renewed() {
    if (playing) playing = beatOf(playing.id) ?? playing;
    if (current) {
      const beat = beatOf(current.id);
      if (!beat) return page.go("?tunes");
      current = beat;
      fill();
      if (writing === null) showNotes(false);
    }
    state();
  }
  return { list, found, open, close, tint, key, renewed, add: () => sheets.signedIn(() => addSheet()), move: (file) => sheets.signedIn(() => addSheet([], file)), takes, holds: (id) => going.some((job) => rowsOf(job).some((row) => row.id === id)), hush, changed: () => current && fill() };
}
