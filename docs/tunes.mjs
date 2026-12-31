// The Tunes tab: the owner's beats, the player that goes on while you look around, and adding and changing beats.
// Nobody loads this, or what it imports, before they open that tab: build.mjs makes tunes.js of these files and tunes.css.
import { coverName, dayName, downloadUrl, escapeHtml, sizeText, stillUrl, videoUrl } from "./clips.mjs";
import { askFiles, choices, scrubber, icon, clockText, still } from "./glass.mjs";
import { COMMENT, changeNotes, commentAt, secondsOf, tidyNotes } from "./notes.mjs";
import { everybody, marksHtml, some } from "./visitors.mjs";
import { makeCalm } from "./calm.mjs";
import { GROUPS, LARGE, ORDER, besideIn, factsOf, groupName, groupsFor, inGroup, inOrder, isLossless, isSound, joinTunes, keyName, leadOf, moveIn, orderText, readName, readOrder, readTune, soundType, tuneName, tuneText, tuneUrl, wholeOrder, wordOf } from "./beats.mjs";
import { makeLean } from "./card.mjs";
import { FADE, makeWash, makePicture, showText, crossWave, crossInside, crossPlate, slideRows } from "./fade.mjs";
import { makeHands } from "./hand.mjs";
import { COLOURS, drawCover, inkOfKey, inksOf, movesAs } from "./sleeve.mjs";
import { RATE, barsWide, coloursOf, drawMeters, loudAt, placesOf, study } from "./meters.mjs";
import { measure, waveFile } from "./hear.mjs";
import { makeSorter } from "./sorter.mjs";

const $ = (id) => document.getElementById(id);
const MORE = {
  sort: '<path d="M8 19.5v-15M4 8.5l4-4 4 4M16 4.5v15M12 15.5l4 4 4-4"/>',
  grip: '<path d="M5 8h14M5 12.5h14M5 17h14"/>',
  loop: '<path d="M17 2.5l3.5 3.5L17 9.5M20 6H8a4.5 4.5 0 00-4.5 4.5v1M7 21.5L3.5 18 7 14.5M4 18h12a4.5 4.5 0 004.5-4.5v-1"/>',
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
<section id="tune" class="player tunes" aria-label="Beat" hidden><div class="glows" aria-hidden="true"></div><i class="edge" aria-hidden="true"></i><i class="edge low" aria-hidden="true"></i>
<div class="bar rise">${round("tback", "Back to tunes")}${round("tshare", "Share")}</div>
<div class="tune"><div class="art" id="art"><div class="leans"><i class="shade" aria-hidden="true"></i><div class="sleeve" id="sleeve"><img alt="" draggable="false" referrerpolicy="no-referrer"><span class="bare" aria-hidden="true"></span><i class="shine" aria-hidden="true"></i></div><button type="button" class="round press" id="look" aria-label="Change the cover" title="Change the cover"></button></div></div>
<button type="button" class="meters" id="meters" aria-label="Meters: waveform, spectrum, stereo and loudness. Press to make them larger" aria-pressed="false"><canvas aria-hidden="true"></canvas><span class="loudness" aria-hidden="true"><b>–</b><i>LUFS</i><small></small></span><span class="offer" hidden></span></button>
<div class="foot rise"><div class="info"><div class="named"><h2 id="ttitle"></h2><button type="button" class="press" id="tedit" aria-label="Edit this beat"></button></div><p class="facts" id="tfacts"></p><div class="since"><p class="when" id="twhen"></p><button type="button" id="ttalks" hidden></button></div></div>
<div class="controls"><div class="clock"><span class="best" id="tbest" hidden>Lossless</span><span id="tnow">0:00</span><span id="tlength"></span></div><div class="wave" id="twave" role="slider" tabindex="0" aria-label="Position in the beat" aria-valuemin="0"></div>
<div class="time">${round("ttalk", "Comment")}<p id="tsaid" hidden></p>
<form id="twrite" hidden><input type="text" class="fax" name="fax" tabindex="-1" autocomplete="off" aria-hidden="true"><button type="button" class="press" id="tunsaid" aria-label="Don't comment"></button><input type="text" id="tsaying" aria-label="Comment" maxlength="${COMMENT}" autocomplete="off" enterkeyhint="send"><button type="submit" class="press" id="tland" aria-label="Put it on the bar"></button></form></div>
<div class="keys">${round("tprev", "Previous beat")}<button type="button" class="round big glass press" id="tplay" aria-label="Play"></button>${round("tnext", "Next beat")}</div>
<div class="more"><div id="takes"></div><span class="two"><a class="round glass press" id="tflp" aria-label="Download the FL Studio project" title="Download the FL Studio project" hidden></a><span class="vol" id="vol" hidden>${round("tvol", "Volume", ' aria-expanded="false" aria-controls="tslide"')}<span class="slide glass" id="tslide" hidden><input type="range" id="tloud" min="0" max="100" aria-label="Volume"></span></span>${round("tloop", "Repeat this beat", ' aria-pressed="false"')}<a class="round glass press" id="tsave" aria-label="Download" title="Download"></a></span></div>
</div></div></div></section>`;
// A sound wave that only stands there, as one shape: a long list has many of them.
const barsPath = (heights = Array(110).fill(0.12)) => `<svg viewBox="0 0 220 100" preserveAspectRatio="none" aria-hidden="true"><path fill="#fff" d="${heights.map((one, i) => { const tall = 10 + one * 90; return `M${(i * 2 + 0.35).toFixed(2)} ${(50 - tall / 2).toFixed(1)}h1.3v${tall.toFixed(1)}h-1.3z`; }).join("")}"/></svg>`;
const SOUNDS = "audio/*,.wav,.mp3,.flac,.m4a,.ogg,.aif,.aiff";
// Windows doesn't always say what a file is, and Drive tells every browser what it was told here.
const typed = (file) => (file.type ? file : new File([file], file.name, { type: soundType(file), lastModified: file.lastModified }));

// page: what app.mjs lends to this tab.
export function makeTunes(page) {
  const { cfg, owner, visitors, sheets, openSheet, closeSheet, toast, move } = page;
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
  // A cover that moves does so only where it is large, on the beat's own page. Everywhere else its still picture stands.
  const freshMoves = new Map(); // id of a beat: the address of one that was chosen here just now, "" when the new cover doesn't move
  const movingOf = (beat) => (beat.plain || still.matches || page.thrifty() ? "" : beat.moving ?? (beat.picture ? "" : freshMoves.get(beat.id) ?? (beat.moves ? videoUrl(cfg, beat.moves.id) : "")));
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
  const largeOf = (beat) => movingOf(beat) || coverOf(beat);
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
      setTimeout(resolve, 8000);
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
  // A press on the row plays it. A second one right after it opens it, as the arrow at its end and the small player do. The wave
  // is saved with the beat, so a list fetches no sound to draw itself.
  // named: with its group, where rows of several stand together.
  const saysAll = (beat) => [groupName(beat), factsOf(beat)].filter(Boolean).join(", ");
  const rowHtml = (beat, soon, named) => `<div class="file tunerow" data-beat="${beat.id}"><button type="button" class="open" data-hear="${beat.id}"><span class="kind"><img${soon ? ` src="${safe(smallOf(beat))}"` : ""} alt="" loading="lazy" referrerpolicy="no-referrer"><span class="dance" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="name"><strong>${safe(beat.title)}</strong><span class="under">${named && beat.group ? `<span>${groupName(beat)}</span>` : ""}${factsOf(beat) ? `<span class="last">${factsOf(beat)}</span>` : ""}</span>${isLossless(newest(beat)) ? '<span class="best">Lossless</span>' : ""}</span></button><span class="long">${newest(beat).long ? clockText(newest(beat).long) : ""}</span><div class="rowwave">${barsPath(heights(newest(beat)))}</div><a class="round into" href="?tune=${beat.id}" data-tune="${beat.id}" aria-label="Open ${safe(beat.title)}">${icon("back")}</a></div>`;
  // The covers of the first rows are drawn at once. A long list gets the others a few at a time, while it can be used already.
  const SOON = 12;
  const rowsHtml = (some, named = true) => `<div class="files playlist">${some.map((beat, i) => rowHtml(beat, i < SOON, named)).join("")}</div>`;
  let painting = 0;
  async function paintRest() {
    const mine = ++painting;
    for (let one, since = performance.now(); (one = document.querySelector(".tunerow img:not([src])")); ) {
      const beat = beatOf(one.closest("[data-beat]").dataset.beat);
      if (beat) one.src = smallOf(beat);
      else one.src = "data:,";
      if (performance.now() - since < 6) continue;
      await breathe();
      if (mine !== painting) return;
      since = performance.now();
    }
  }
  let group = ""; // the one that is looked at, or "" for all beats. It stays while beats are opened and closed
  let queue = ""; // the one the playing beat was started from: previous and next stay in it, whatever is looked at meanwhile
  function list(view) {
    const some = all();
    const groups = groupsFor(some, owner.known());
    if (!groups.includes(group)) group = "";
    sorter.stop();
    if (!$("beats") || !owner.known()) sorting = false; // it was somewhere else in between
    view.innerHTML = `${owner.known() ? '<button type="button" class="round glass press" id="sort"></button><p class="unseen" id="sorts" role="status"></p>' : ""}<div id="going"></div>${groups.length ? '<div id="groups"></div>' : ""}<div id="beats"></div>`;
    if ($("sort")) $("sort").onclick = () => (sorting ? sortRows(false) : sheets.signedIn(() => sortRows(true)));
    if (groups.length) {
      const items = [["", "All"], ...groups.map((one) => [one, GROUPS[one]])].map(([value, name]) => {
        const many = inGroup(some, value).length;
        return { value, label: `${name}, ${many} ${many === 1 ? "beat" : "beats"}`, html: many ? name : `<i>${name}</i>` };
      });
      choices($("groups"), items, group, (one) => {
        if (one === group) return;
        group = one;
        listBeats();
        // Only what is new here: Chrome lets presses fall through a list whose older frame was moved while it was drawn anew.
        move($("beats").firstChild, [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], 240, "ease-out");
      }, true);
    }
    drawGoing();
    listBeats();
    tint();
    lookAtShelves();
  }
  function listBeats() {
    sorter.stop();
    const some = inGroup(all(), group);
    const [head, text] = group ? [`Nothing in ${GROUPS[group]} yet`, "Open a beat, press the pencil beside its title, and choose it there."]
      : ["No beats yet", owner.known() ? "Press + and choose a sound you exported from FL Studio." : "They show up here once they're shared."];
    $("beats").innerHTML = some.length ? rowsHtml(some, !group) : `<div class="notice"><h2>${head}</h2><p>${text}</p></div>`;
    marks(true);
    paintRest();
    grips();
  }

  /* ---- the owner's own order ----
     The button over the list puts a grip on every row, in the place of its arrow. Everything else about a row stays as it is, so
     beats can be heard while they are sorted. */
  let sorting = false;
  function sortRows(on) {
    if (!$("sort")) return; // elsewhere by the time the owner was in
    sorter.stop();
    sorting = on;
    grips();
    if (on && !page.kept("sorted")) toast("Drag a beat by its lines to move it");
  }
  function grips() {
    const button = $("sort");
    if (!button) return;
    const rows = [...document.querySelectorAll("#beats .tunerow")];
    button.hidden = rows.length < 2; // nothing to sort
    put(button, sorting ? "tick" : "sort", sorting ? "Done" : "Change the order");
    $("beats").firstChild.classList.toggle("sorts", sorting);
    for (const row of rows) {
      if (!sorting) row.querySelector(".grip")?.remove();
      else if (!row.querySelector(".grip")) row.insertAdjacentHTML("beforeend", `<button type="button" class="round grip" aria-label="Move ${safe(beatOf(row.dataset.beat).title)}" title="Drag to move" aria-keyshortcuts="ArrowUp ArrowDown">${draw("grip")}</button>`);
    }
  }
  const sorter = makeSorter($("view"), {
    list: () => $("beats")?.firstChild,
    floor: () => ($("mini").hidden ? $("dock") : $("mini")).getBoundingClientRect().top,
    moved: (row, to, far = false) => putAt(row.dataset.beat, to, far),
    press: (row) => placeSheet(row.dataset.beat),
  });
  const placeOf = (id) => {
    const some = inGroup(all(), group);
    return [some.findIndex((beat) => beat.id === id), some.length];
  };
  // to: its new place among the beats that are listed, which can be one group. In the whole order it goes right beside its new
  // neighbour, so the other groups' beats keep their places. far: it may be out of sight there.
  function putAt(id, to, far = true) {
    const words = inGroup(all(), group).map(wordOf);
    const [at] = placeOf(id);
    if (at < 0 || to === at || !words[to]) return;
    const move = { word: words[at], ...(to > at ? { after: words[to] } : { before: words[to] }) };
    before ??= all().map(wordOf);
    page.arrange(moveIn(all().map(wordOf), move));
    page.keep("sorted", "1");
    moves.push(move);
    align();
    const grip = document.querySelector(`#beats [data-beat="${id}"] .grip`);
    if (!$("sheet").firstChild) grip?.focus({ preventScroll: true }); // a row that goes elsewhere loses it
    if (far) grip?.closest(".tunerow").scrollIntoView({ block: "nearest", behavior: "instant" });
    $("sorts").textContent = `${beatOf(id).title}, ${to + 1} of ${words.length}`;
    saveOrder();
  }
  // The rows as the order is now. They are the same elements, so a cover doesn't blink and the row that plays goes on.
  function align() {
    const place = $("beats")?.firstChild;
    const some = inGroup(all(), group);
    const rows = new Map([...(place?.querySelectorAll(":scope>.tunerow") ?? [])].map((row) => [row.dataset.beat, row]));
    if (!place || sorter.busy()) return;
    if (rows.size !== some.length || some.some(({ id }) => !rows.has(id))) return listBeats();
    some.forEach(({ id }, i) => place.children[i] !== rows.get(id) && place.insertBefore(rows.get(id), place.children[i]));
  }
  // The same without dragging: for whoever can't, and for a long way.
  function placeSheet(id) {
    const beat = beatOf(id);
    const sheet = openSheet(`Move ${beat.title}`, '<p role="status"></p><div class="pick" id="ways"><button type="button">Up</button><button type="button">Down</button><button type="button">To the top</button><button type="button">To the bottom</button></div>');
    const buttons = [...sheet.querySelectorAll("#ways button")];
    const says = () => {
      const [at, many] = placeOf(id);
      sheet.querySelector("p").textContent = `Number ${at + 1} of ${many}${group ? ` in ${GROUPS[group]}` : ""}`;
      buttons.forEach((button, i) => button.setAttribute("aria-disabled", i % 2 ? at === many - 1 : at === 0));
    };
    buttons.forEach((button, i) => (button.onclick = () => {
      const [at, many] = placeOf(id);
      if (at < 0) return closeSheet(); // deleted meanwhile
      slideRows([...document.querySelectorAll("#beats .tunerow")], () => putAt(id, [Math.max(0, at - 1), Math.min(many - 1, at + 1), 0, many - 1][i]));
      says();
    }));
    says();
  }
  // What was moved shows at once, and goes to Drive in the background. Several moves in a row go together.
  let moves = []; // not in Drive yet
  let before = null; // the order without them
  let keeps = false;
  const orders = new Set(); // ids of the order's file, as this page wrote it
  async function saveOrder() {
    if (keeps) return;
    keeps = true;
    try {
      while (moves.length) {
        const some = [...moves];
        const order = await changeOrder(some);
        moves = moves.slice(some.length);
        page.arrange(moves.reduce(moveIn, order), true);
        before = moves.length ? order : null;
      }
    } catch (error) {
      console.error(error);
      moves = [];
      page.arrange(before);
      before = null;
      toast(`The new order wasn't saved. ${sheets.inWords(error)}`);
    }
    keeps = false;
    slideRows([...document.querySelectorAll("#beats .tunerow")], align); // another device may have moved some too
  }
  function found(place, some) {
    place.innerHTML = rowsHtml(some);
    marks(true);
    paintRest();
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
    lightRows();
    sorter.again();
  }
  function lightRows() {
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
  // A row that is pressed twice opens too. The first press plays at once, so the second may come down on the wave that has just
  // come alive under it: it doesn't jump in the sound then. The beat plays on, also when the first press had paused it.
  let first = null; // the last press on a row: { id, at, x, y }
  let twice = ""; // the id of the beat whose row is being pressed for the second time
  $("view").addEventListener("pointerdown", (event) => {
    twice = first && !event.target.closest(".grip") && !event.button && event.timeStamp - first.at < 400 && Math.hypot(event.clientX - first.x, event.clientY - first.y) < 32 ? first.id : "";
    first = null;
    if (twice && event.target.closest(".rowwave")) event.stopPropagation();
  }, true);
  $("view").addEventListener("click", (event) => {
    if (event.target.closest(".grip")) return; // sorter.mjs
    if (twice && event.detail) {
      event.preventDefault();
      if (playing?.id === twice && sound.paused && !lost) start();
      return openTapped(twice);
    }
    const button = event.target.closest("[data-hear]");
    if (button) return hearHere(beatOf(button.dataset.hear), event);
    const card = event.target.closest("a[data-tune]");
    const row = !card && !event.target.closest(".wave") && event.target.closest(".tunerow");
    if (row) return hearHere(beatOf(row.dataset.beat), event);
    if (!card || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    queue = lineOf(card);
    openTapped(card.dataset.tune);
  });
  // The list that was pressed is the one that plays on: a group, or all beats, also from a search.
  const lineOf = (place) => (place.closest("#beats") ? group : "");
  function hearHere(beat, { target, detail, timeStamp: at, clientX: x, clientY: y }) {
    if (detail) first = { id: beat.id, at, x, y }; // the keyboard's presses don't count
    if (playing !== beat || sound.paused) queue = lineOf(target);
    hear(beat);
  }
  let fromList = false; // then the way back is the browser's own
  function openTapped(id) {
    tapped = fromList = true;
    page.go(`?tune=${id}`);
  }

  /* ---- the sound: it belongs to the whole page, so it never stops for a new screen ----
     It comes from Drive as it plays. The meters need all of it, so for an open beat it is also fetched whole, once: what
     has come stays in this browser as clips do (player.mjs lets go of it), and from then on nothing comes from Drive. */
  const hands = makeHands({ loadedmetadata: arrived, error: missing, play: () => state(), pause: () => state(), timeupdate: () => tick(), ended: () => over(), seeked: () => landedAt() });
  let sound = hands.now; // the element that plays, or will
  const HELD = (PHONE ? 120 : 500) * 1024 * 1024; // this many bytes of sound stay at hand
  const here = new Map(); // id of a version: { blob, url }, the last few
  const coming = new Map(); // the same, while it is on its way
  const spent = new Set(); // addresses of copies that gave way to others. Their bytes stay as long as the page if nobody lets go of them
  const letGoOf = (id) => here.has(id) && spent.add(here.get(id).url);
  // Safari goes by what a sound says it is, and one that came from Drive or the shelf says nothing.
  function hold(id, blob, type = all().flatMap((beat) => beat.takes).find((take) => take.id === id)?.mimeType || blob.type) {
    if (blob.type !== type) blob = new Blob([blob], { type });
    letGoOf(id);
    here.set(id, { blob, url: URL.createObjectURL(blob) });
    let heavy = [...here.values()].reduce((sum, one) => sum + one.blob.size, 0);
    for (const [old, { url, blob: { size } }] of here) {
      if (here.size <= 6 && heavy <= HELD) break;
      if (old === id || hands.uses(url)) continue;
      heavy -= size;
      URL.revokeObjectURL(url);
      here.delete(old);
      lookAtShelves();
    }
    return blob;
  }
  // Drive sometimes takes a request and then says nothing. Without a limit everything that needs the sound would wait forever.
  const SILENCE = 15000;
  async function pull(url, init = {}, take = (answer) => answer.blob()) {
    const stop = new AbortController();
    let late;
    const again = () => {
      clearTimeout(late);
      late = setTimeout(() => stop.abort(new Error("Drive went silent")), SILENCE);
    };
    again();
    try {
      const answer = await fetch(url, { ...init, signal: stop.signal });
      if (!answer.ok) return { status: answer.status };
      const heard = new TransformStream({ transform: (chunk, on) => (again(), on.enqueue(chunk)) });
      return { ok: true, status: answer.status, blob: await take(new Response(answer.body.pipeThrough(heard))) };
    } finally {
      clearTimeout(late);
    }
  }
  async function fetchWhole({ id, size, mimeType: type }) {
    const old = await page.whole({ id, size, mimeType: type });
    if (old) return old;
    let why;
    let answer = null;
    // By way of the worker what the player has fetched already is here, and what comes now is there for the player.
    if (oneWay({ id, size })) {
      const { ok: came } = await pull(page.address({ id, size, mimeType: type }), { priority: "low" }, (answer) => answer.body.pipeTo(new WritableStream())).catch(() => ({}));
      for (let i = 0; came && i < 20; i++) { // the last piece is put away just after it was given
        const there = await page.whole({ id, size, mimeType: type });
        if (there) return there;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      why = came ? undefined : said.get(id);
    }
    if (why === undefined) answer = await pull(videoUrl(cfg, id), { priority: "low" }).catch(() => null); // what plays right now goes first
    else if (why !== "network" && why !== "silent") answer = { status: 403 }; // the worker was told so, and nobody asks twice
    if (!answer?.ok) { // Google may be holding it back. As the owner there is more room
      const headers = await owner.pass(id).catch(() => ({}));
      if (headers.Authorization) answer = await pull(videoUrl(cfg, id), { headers }).catch(() => null);
    }
    if (!answer?.ok) {
      if (!answer && (await page.blocks(id))) heldAt = Date.now();
      throw new Error(`Drive answered ${answer?.status}`);
    }
    const { blob } = answer;
    const shelf = await globalThis.caches?.open(`clip-drop media ${id} ${size}`).catch(() => null);
    // From the shelf it is a file on disk. As it came, all of it would stay in memory, and a lossless beat is 30 MB.
    return (await shelf?.put("whole", new Response(blob)).then(() => shelf.match("whole")).then((one) => one.blob()).catch(() => null)) ?? blob;
  }
  // One load from Drive for both the player and the meters: media-worker.js gives the player its bytes and keeps them. An
  // iPhone gets its sound straight from Drive, because nobody knows how long it lets a worker run behind a locked screen.
  const straight = new Set(); // versions that didn't come that way
  const said = new Map(); // id of a version: why the worker didn't get it. Nothing here means that the worker itself failed
  navigator.serviceWorker?.addEventListener("message", ({ data }) => {
    const id = data?.refused?.split(" ")[2];
    if (id) said.set(id, data.why);
  });
  // When Google last held something back. It blocks a whole network for a while when much is asked for, and every request
  // counts. So for a moment only Play asks again, and for longer nothing is fetched ahead.
  let heldAt = 0;
  const held = (minutes) => Date.now() - heldAt < minutes * 60000;
  const HELD_BACK = "Google is holding downloads back for your network. Try again later";
  // A FLAC does go through the worker on an iPhone: from Drive itself it comes with a name that isn't the usual one.
  const flac = (take) => take.mimeType === "audio/flac";
  const oneWay = (take) => !straight.has(take.id) && (!page.apple || flac(take)) && page.address(take).startsWith("media/");
  // What a visit has kept is known before anybody presses, so it plays without asking anyone: also on an iPhone, and when Drive
  // gives nothing. These are files on disk, so they weigh nothing until they play.
  const shelved = new Map(); // id of a version: all of it
  let looked = false;
  async function lookAtShelves() {
    await page.settled();
    const names = new Set((await globalThis.caches?.keys().catch(() => null)) ?? []);
    for (const take of all().flatMap((beat) => beat.takes)) {
      if (here.has(take.id) || shelved.has(take.id) || !names.has(`clip-drop media ${take.id} ${take.size}`)) continue;
      const blob = await page.whole(take);
      if (blob) shelved.set(take.id, blob);
    }
    looked = true;
    if (playing && !lost && !sound.getAttribute("src")) load(playing, nowAt()); // the link's beat, which waited for this
  }
  const readyUrl = ({ id }) => {
    if (!here.has(id) && shelved.has(id)) hold(id, shelved.get(id));
    return here.get(id)?.url;
  };
  function wholeOf(take) {
    readyUrl(take);
    if (here.has(take.id)) return Promise.resolve(here.get(take.id).blob);
    if (!coming.has(take.id)) coming.set(take.id, fetchWhole(take).then((blob) => hold(take.id, blob)).finally(() => coming.delete(take.id)));
    return coming.get(take.id);
  }
  const long = () => (playing ? takeOf(playing).long || sound.duration || 0 : 0);
  let wantAt = null; // where to go as soon as the sound can
  let wants = false; // it should be playing
  let looping = false;
  let later = null; // where to go once the jump before it has landed
  const landedAt = () => {
    if (later !== null) [sound.currentTime, later] = [later, null];
  };
  let lost = null; // { id, why }: the version that didn't come. Play asks for it anew
  let along = null; // the version that plays until this one does: it goes on from where that one is by then
  // softly: it was asked for by hand, so what plays goes on until this one sounds.
  // asked: with Play itself, so it is asked for even while Google holds back.
  function load(beat, at = 0, softly = false, asked = false) {
    along = playing === beat && wantAt === null ? sound : null;
    if (along && later !== null) along.currentTime = later;
    later = null;
    playing = beat;
    sound = hands.next(softly, at);
    if (sound === along) along = null;
    const { id } = takeOf(beat);
    chosen.set(beat.id, id); // a newer version that comes in later doesn't take its place while it plays
    sound.dataset.take = id;
    const kept = readyUrl(takeOf(beat));
    said.delete(id);
    lost = kept || asked || !held(1) ? null : { id, why: HELD_BACK };
    if (lost || (!kept && !looked && !softly && !asked)) {
      sound.removeAttribute("src");
      sound.load();
    } else sound.src = kept ?? (oneWay(takeOf(beat)) ? page.address(takeOf(beat)) : videoUrl(cfg, id));
    for (const url of spent) if (!hands.uses(url)) spent.delete(url), URL.revokeObjectURL(url);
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
  // The player didn't get it, or can't play it.
  async function missing() {
    if (!playing || !sound.getAttribute("src") || lost) return;
    const [beat, take, at] = [playing, takeOf(playing), nowAt()];
    const again = () => {
      load(beat, at, false, true);
      if (wants) start();
    };
    if (sound.src.startsWith("blob:")) {
      const blob = here.get(take.id)?.blob;
      const dud = spoiled.has(take.id);
      spoiled.add(take.id);
      if (blob && flac(take) && blob.type === "audio/flac") { // the same samples as a WAV, which every browser plays
        const plain = await waveFile(blob).catch(() => null);
        if (playing !== beat || takeOf(beat) !== take) return;
        if (plain) return hold(take.id, plain, "audio/wav"), again();
      }
      if (dud) return giveUp("This browser can't play this sound");
      letGoOf(take.id);
      here.delete(take.id); // the copy may be gone from the disk
      shelved.delete(take.id);
      return again();
    }
    if (oneWay(take) && !said.has(take.id)) await new Promise((resolve) => setTimeout(resolve, 200)); // the worker's word can come after the error
    if (playing !== beat || takeOf(beat) !== take || lost) return;
    const why = said.get(take.id);
    if (oneWay(take) && (why === undefined || why === "silent")) { // not through the worker, then
      straight.add(take.id);
      if (!(page.apple && flac(take))) return again(); // that one would come from Drive with its other name
    }
    // As the owner there is more room. A FLAC gets here on an iPhone too, for anybody: all of it, with its right name.
    const may = (flac(take) && page.apple && why === undefined) || (await owner.pass(take.id).catch(() => ({}))).Authorization;
    if (may && (await wholeOf(take).catch(() => null))) return playing === beat && takeOf(beat) === take && again();
    const there = await page.blocks(take.id);
    if (playing !== beat || takeOf(beat) !== take || lost) return;
    if (!there) return giveUp("No connection to Google Drive. Press play to try again");
    if (!sound.canPlayType(take.mimeType ?? "audio/mpeg")) return giveUp("This browser can't play this sound");
    if (why === undefined && straight.delete(take.id)) return giveUp("This sound didn't load. Press play to try again"); // it did answer the worker, so this is no block
    const one = why !== undefined && why !== "network"; // this file only, because it was loaded too often
    if (!one) heldAt = Date.now();
    giveUp(one ? "Google is holding this sound back for a while. Try again later" : HELD_BACK);
  }
  const spoiled = new Set(); // versions whose copy here didn't play
  function giveUp(why) {
    lost = { id: takeOf(playing).id, why };
    stop(); // the button says Play again
    toast(why);
    state();
  }
  // A sound that should play and doesn't move. The page says that it waits. One that never began ends with a word, and Play
  // tries again. One that has begun goes on whenever more comes.
  const [TELL, OTHER, ENOUGH] = [3, 12, 30]; // seconds
  let stood = { since: 0 };
  let waiting = false; // the page says so
  let minding = 0;
  function mind() {
    const id = playing && takeOf(playing).id;
    const at = sound.currentTime;
    if (!wants || sound.paused || sound.readyState > 2 || stood.id !== id || (at !== stood.at && at)) stood = { id, at, since: 0, begun: at > 0 };
    else stood.since++;
    const { since, begun } = stood;
    if (since === OTHER && !begun && oneWay(takeOf(playing)) && !sound.src.startsWith("blob:")) { // the worker hangs
      straight.add(id);
      load(playing, nowAt(), false, true);
      start();
    }
    if (since === ENOUGH && !begun) giveUp("Google Drive didn't answer. Press play to try again");
    const says = wants && since >= TELL;
    if (says !== waiting) {
      waiting = says;
      offers();
    }
    if (!wants) minding = void clearInterval(minding);
  }
  // Whether the player has enough of the open beat for a while. A small one always does. Two large ones side by side, one to hear and
  // one for the meters, could make a slow line stop.
  function ahead() {
    const take = takeOf(playing);
    if (take.size <= LARGE || oneWay(take) || here.has(take.id) || nowAt() > 12) return true;
    for (let i = 0; i < sound.buffered.length; i++) if (sound.buffered.start(i) <= nowAt() + 0.5 && sound.buffered.end(i) >= Math.min(nowAt() + 15, long() - 1)) return true;
    return false;
  }
  const nowAt = () => wantAt ?? later ?? sound.currentTime;
  function start() {
    if (lost) return giveUp(lost.why);
    if (!sound.getAttribute("src")) load(playing, nowAt(), true);
    wants = true;
    page.hush(); // one sound at a time: the clip waits
    minding ||= setInterval(mind, 1000);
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
    if (!current) letGo(); // a clip needs the room
    if (told) tellPhone(null);
  }
  function hear(beat) {
    if (!beat) return;
    if (playing === beat && !sound.paused) return stop();
    if (playing !== beat) load(beat, 0, true);
    else if (lost) load(beat, nowAt(), false, true);
    start();
  }
  const beside = (by) => besideIn(all(), playing?.id, by, queue);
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
  // The next one is fetched when this one is nearly over, so that it's there at once, and from Drive only once. Not earlier: Google
  // counts what is loaded, and many are never heard that far. After that it comes from what this browser keeps.
  const absent = new Set(); // those that didn't come: nobody asks for them again before it's their turn
  const MOST = (page.thrifty() ? 16 : PHONE ? 64 : 160) * 1024 * 1024; // more than this comes only when it's asked for
  function ready() {
    const next = !looping && beside(1);
    const take = next && next !== playing && takeOf(next);
    if (!take || absent.has(take.id) || here.has(take.id) || coming.has(take.id) || !take.size || take.size > MOST || page.thrifty() || (held(10) && !shelved.has(take.id))) return;
    if (long() - nowAt() > leadOf(long(), take.size)) return;
    wholeOf(take).catch(() => absent.add(take.id));
  }
  const has = (at) => Array.from(sound.buffered, (_, i) => i).some((i) => sound.buffered.start(i) <= at && sound.buffered.end(i) > at + 0.2);
  function seek(at) {
    at = Math.max(0, Math.min(long() - 0.05, at));
    if (!sound.readyState) wantAt = at;
    else if (sound.seeking && !has(at)) later = at; // one jump at a time, or each would be a request of its own
    else [sound.currentTime, later] = [at, null];
    tick();
  }
  // Four bars at a time, and always onto the start of one. Without a tempo it is five seconds.
  function skipBars(by) {
    if (!playing.bpm) return seek(nowAt() + Math.sign(by) * 5);
    const bar = 240 / playing.bpm;
    const place = nowAt() / bar;
    seek((by > 0 ? Math.floor(place + 0.02) + by : Math.ceil(place - 0.3) + by) * bar);
  }
  // From the lock screen or a keyboard's own keys another beat can come while a sheet is open: typed words are asked about first.
  const asking = (then) => (current && current === playing && $("sheet").firstChild ? page.leave(then) : then());
  // The title and cover on a phone's lock screen. null: a clip plays now, and has the lock screen as it always did.
  let told = false;
  function tellPhone(beat) {
    if (!navigator.mediaSession || !window.MediaMetadata) return;
    told = Boolean(beat);
    navigator.mediaSession.metadata = beat && new MediaMetadata({ title: beat.title, artist: "Cupid", album: factsOf(beat), artwork: [{ src: coverOf(beat), sizes: "640x640" }] });
    for (const [name, act] of Object.entries({ play: () => sound.paused && hear(playing), pause: stop, nexttrack: () => asking(() => step(1)), previoustrack: () => (nowAt() > 3 ? again() : asking(previous)) })) {
      try {
        navigator.mediaSession.setActionHandler(name, beat ? act : null);
      } catch { /* not in this browser */ }
    }
  }

  /* ---- the meters: read from the sound itself, for the open beat only ----
     A studied sound is large (12 MB a minute), so just the last one stays, and none once a clip plays or
     nobody has looked at it for a while. A phone closes pages that hold much while its screen is locked. */
  const plate = $("meters").querySelector("canvas");
  const pen = plate.getContext("2d");
  const [loudNow, loudWhole] = $("meters").querySelectorAll("b, small");
  const offer = $("meters").querySelector(".offer");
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
    if (studied?.id === take.id || learning === take.id || document.hidden) return;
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
      const one = await study(...sides, async () => {
        await breathe();
        if (learning !== take.id) throw new Error("another beat is open by now");
      });
      studied = { id: take.id, one };
      if (reading()) crossPlate(plate);
    } catch (error) { // the strip stays empty, and the beat plays on
      if (learning !== take.id) return;
      console.error(error);
      failed = take.id;
    } finally {
      if (learning === take.id) learning = null;
      settle();
    }
  }
  const reading = () => current && current === playing && studied?.id === takeOf(playing).id;
  let resting;
  function letGo() {
    studied = null;
    memory.tape = null;
  }
  // Called when the open beat is closed or opened, and when the page is left or looked at again.
  function rest() {
    clearTimeout(resting);
    if (!current) learning = null;
    if (!current || document.hidden) resting = setTimeout(letGo, 20000);
    else if (current === playing && sound.readyState > 2 && sound.currentTime) learn(takeOf(playing));
  }
  // What the strip says while it has nothing to show.
  function offers() {
    const take = current && takeOf(current);
    const mine = current === playing && take;
    const text = !take || reading() ? "" : mine && lost ? lost.why : mine && waiting ? "Waiting for Google Drive" : learning === take.id ? "Reading the sound" : failed === take.id ? "The meters didn't load. Press to try again" : take.size > MOST ? `Press for the meters (${sizeText(take)})` : "";
    offer.hidden = !text;
    if (offer.textContent !== text) offer.textContent = text;
    $("meters").classList.toggle("bare", Boolean(text));
  }
  let dot = 1;
  // The size of the strip, and where its numbers stand.
  function settle() {
    if (!current) return;
    offers();
    $("art").style.touchAction = player.scrollHeight > player.clientHeight + 1 ? "pan-y" : "none"; // a finger on the cover scrolls first, where there is something to scroll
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
    loudWhole.innerHTML = reading() ? `<span class="far">whole beat</span><span class="near">all</span> ${Number.isFinite(studied.one.whole) ? studied.one.whole.toFixed(1).replace("-", "−") : "–"}` : "";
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
  document.addEventListener("visibilitychange", () => (watch(), rest()));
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
  // While an open beat plays and nobody does anything, its buttons go. From one beat to the next they stay as they are.
  const alone = makeCalm({
    player,
    goes: () => Boolean(current) && current === playing && (!sound.paused || (wants && sound.ended)),
    busy: () => writing !== null || Boolean($("sheet").firstChild) || !$("tslide").hidden || $("twave").classList.contains("grab"),
    at: nowAt,
    tell: page.lightsOut,
  });
  let went = false;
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
    const now = current === playing && (goes || (wants && sound.ended));
    if (now !== went) alone.wake();
    went = now;
  }
  let comments = []; // the owner's, of the version that is open
  let theirs = null; // visitors' of the same, or null where they can't
  let everyone = []; // both, in their order
  let opened = false; // whether the owner has opened it for them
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
    if (!sound.paused && sound.readyState > 2 && ahead()) learn(takeOf(playing)); // once it sounds: its start goes first on a slow line
    line.draw(part);
    const time = clockText(at);
    if ($("tnow").textContent !== time) $("tnow").textContent = time;
    $("twave").setAttribute("aria-valuenow", Math.round(at));
    $("twave").setAttribute("aria-valuetext", `${time} of ${clockText(long())}`);
    if (sound.paused) frame();
    // The comment it is at.
    const one = commentAt(everyone, at);
    if (one === spoke) return;
    spoke = one;
    const said = $("tsaid");
    said.hidden = !one;
    [...$("twave").querySelectorAll(".marks i")].forEach((mark, i) => mark.classList.toggle("on", everyone[i] === one));
    if (!one) return;
    said.textContent = one.text; // only ever as text: a visitor may have written it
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
    everyone = everybody(comments, theirs ?? []);
    $("ttalks").hidden = !theirs || !everyone.length;
    $("ttalks").textContent = some(everyone.length, "comment");
    $("ttalk").hidden = !owner.known() && !theirs;
    $("twave").querySelector(".marks").innerHTML = length ? marksHtml(everyone, length, landed) : "";
    spoke = undefined;
    $("tsaid").hidden = true;
    tick();
  }
  async function showNotes(anew = true) {
    const take = takeOf(current);
    if (anew) {
      comments = [];
      theirs = null;
      opened = false;
      landed = null;
      showMarks();
    }
    const notes = await page.notesFor(take).catch((error) => (console.error(error), null));
    if (!current || takeOf(current).id !== take.id || (sending && !anew)) return;
    if (!notes) return toast("The comments didn't load. Google is holding them back in this browser");
    opened = Boolean(notes.open);
    showTheirs(take);
    if (!anew && JSON.stringify(notes.comments) === JSON.stringify(comments)) return;
    comments = notes.comments;
    showMarks();
  }
  // Only an open beat asks the comments server. Without an answer everything stays as it was.
  async function showTheirs(take) {
    const got = opened && visitors.on ? await visitors.of(take.id).catch(console.error) : null;
    if (got === undefined || !current || takeOf(current).id !== take.id || (sent && theirs) || JSON.stringify(got) === JSON.stringify(theirs)) return;
    theirs = got;
    if (!got && !owner.known()) compose(false);
    showMarks();
  }
  let drawnTake = null; // the version whose wave the bar shows
  function showTake(atOnce = false) { // what differs between two versions
    const take = takeOf(current);
    $("tlength").textContent = take.long ? clockText(take.long) : "";
    showText($("twhen"), dayName(new Date(take.made)), atOnce);
    $("twave").setAttribute("aria-valuemax", Math.round(take.long));
    $("tsave").href = downloadUrl(cfg, take.id);
    $("tbest").hidden = !isLossless(take);
    const anew = !atOnce && drawnTake !== take.id;
    drawnTake = take.id;
    if (!anew) return line.bars(heights(take));
    line.leap(); // the glass glides to where the next one is
    crossWave($("twave"), () => line.bars(heights(take)));
    crossPlate(plate);
  }
  function fill(atOnce = false) { // everything about the open beat
    showText($("ttitle"), current.title, atOnce);
    showText($("tfacts"), saysAll(current), atOnce);
    document.title = `${current.title} - Cupid's tunes`;
    $("tedit").hidden = $("look").hidden = !owner.known();
    $("ttalk").hidden = !owner.known() && !theirs;
    $("tflp").hidden = !current.project;
    if (current.project) $("tflp").href = downloadUrl(cfg, current.project.id);
    sleeve.style.background = `var(--ink) url("${smallOf(current)}") center/cover`; // from the list, until the large one is here
    keepCover(coverOf(current));
    front(loadedMoves.has(movingOf(current)) ? movingOf(current) : coverOf(current), atOnce);
    startMoving(current);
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
  // The last covers stay unpacked, so that a beat that is opened again doesn't unpack its own anew each time.
  const covers = new Map();
  function keepCover(address) {
    const image = covers.get(address) ?? Object.assign(new Image(), { referrerPolicy: "no-referrer", src: address });
    covers.delete(address);
    covers.set(address, image);
    if (covers.size > 6) covers.delete(covers.keys().next().value);
  }
  const loadedMoves = new Set(); // addresses of moving covers that are here
  function startMoving(beat) {
    const address = movingOf(beat);
    if (!address || loadedMoves.has(address)) return;
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    image.onload = () => {
      loadedMoves.add(address);
      if (current?.id === beat.id && movingOf(current) === address) front(address);
    };
    image.src = address; // should it not come, the still picture stays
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
    const first = !current;
    const box = document.querySelector(`[data-beat="${beat.id}"] .kind`)?.getBoundingClientRect();
    compose(false);
    current = beat;
    if (asked.take && playing !== beat) chosen.set(beat.id, beat.takes.find(({ v }) => v === asked.take)?.id);
    if (playing !== beat) {
      if (beat.group !== queue) queue = ""; // it came by a link
      load(beat, at, tapped);
      if (tapped) start();
      lookAtShelves();
    }
    tapped = false;
    calmAt = performance.now() + FADE;
    rest();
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
    openVolume(false);
    current = null;
    rest();
    fromList = false;
    cancelAnimationFrame(looks);
    const box = sleeve.getBoundingClientRect();
    player.hidden = true; // it fades out by itself (tunes.css)
    state();
    if (stays) return;
    root.classList.remove("lock");
    $("home").inert = $("dock").inert = false;
    document.title = "cupid-drop";
    tint();
    const to = document.querySelector(`[data-beat="${from}"] .kind`)?.getBoundingClientRect();
    if (box.width && to?.width && to.bottom > 0 && to.top < innerHeight) move(sleeve, [{ transform: "none" }, { transform: `translate(${to.left + to.width / 2 - box.left - box.width / 2}px, ${to.top + to.height / 2 - box.top - box.height / 2}px) scale(${to.width / box.width})` }], 300, "cubic-bezier(.4,0,.2,1)");
    move($("home"), [{ opacity: 0.4 }, { opacity: 1 }], 300, "ease-out");
    document.querySelector(`[data-beat="${from}"] .into`)?.focus({ preventScroll: true });
  }
  const back = () => (fromList ? history.back() : page.go("?tunes"));

  makeLean($("art"), "#look");

  /* ---- how loud: this browser remembers it. An iPhone has only its own buttons for that, so nothing shows there ---- */
  function loudness(to) {
    hands.volume(to / 100);
    $("tloud").value = to;
    $("tloud").style.setProperty("--to", `${to}%`);
    $("tloud").setAttribute("aria-valuetext", `${to}%`);
    put($("tvol"), to ? "on" : "off");
  }
  hands.settled.then((can) => {
    if (!can) return;
    $("vol").hidden = false;
    const was = Number(page.kept("volume") ?? 100);
    loudness(was > 0 && was <= 100 ? Math.round(was) : 100);
  });
  function openVolume(on) {
    if ($("tslide").hidden === !on) return;
    $("tslide").hidden = !on;
    $("tvol").setAttribute("aria-expanded", on);
    if (on) $("tloud").focus({ preventScroll: true });
  }
  $("tvol").onclick = () => openVolume($("tslide").hidden);
  $("tloud").oninput = (event) => loudness(Number(event.target.value));
  $("tloud").onchange = ({ target }) => Number(target.value) && page.keep("volume", Number(target.value)); // where it was let go. Not 0: on another day nobody would find out why a beat is silent
  $("vol").onkeydown = (event) => {
    if (event.key !== "Escape" || $("tslide").hidden) return;
    event.stopPropagation();
    openVolume(false);
    $("tvol").focus({ preventScroll: true });
  };
  document.addEventListener("pointerdown", (event) => event.target.closest?.("#vol") || openVolume(false));

  /* ---- comments ---- */
  let writing = null; // the moment that one is being written for
  let sending = 0; // on their way to Drive
  let sent = 0; // visitors' ones, on their way to their server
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
    if (!owner.known()) return sendTheirs(text);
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

  // A visitor's goes to the comments server instead of the owner's Drive.
  function sendTheirs(text) {
    const take = takeOf(current);
    const mine = { at: writing, text, guest: true };
    const fax = $("twrite").elements.fax.value;
    compose(false, true);
    landed = mine;
    theirs = [...(theirs ?? []), mine]; // on the bar at once
    showMarks();
    sent++;
    const here = () => current && takeOf(current).id === take.id;
    visitors.say(take.id, { at: mine.at, text, fax }).finally(() => sent--).then((made) => {
      if (!here()) return;
      if (!theirs?.includes(mine)) return void showNotes(false); // they were elsewhere in between
      theirs = theirs.map((one) => (one === mine ? made : one)); // as everybody gets it
      if (landed === mine) landed = made;
      showMarks();
    }, (error) => {
      console.error(error);
      toast(visitors.inWords(error));
      if (!here() || !theirs?.includes(mine)) return void drafts.set(take.id, text); // the words aren't lost
      theirs = error.code === "closed" ? null : theirs.filter((one) => one !== mine);
      showMarks();
      if (!theirs) return;
      if (writing !== null) return void ($("tsaying").value ||= text);
      seek(mine.at);
      compose(true);
      $("tsaying").value = text;
    });
  }

  /* ---- sheets ---- */
  function shareSheet() {
    const take = takeOf(current);
    const url = tuneUrl(cfg, current.id, take === newest(current) ? 0 : take.v);
    openSheet("Share this beat", `<div class="url">${safe(url)}</div>${take === newest(current) ? "" : `<p>This opens v${take.v}.</p>`}<div class="act"><button type="button" class="pill w press" id="tcopy">Copy link</button></div>`);
    $("tcopy").onclick = () => Promise.resolve(navigator.clipboard.writeText(url)).then(() => {
      closeSheet();
      toast("Link copied");
    }, () => toast("Press and hold the link to copy it"));
  }

  const KEYS = Array.from({ length: 24 }, (_, i) => (i + 12) % 24); // minor ones first
  const groupField = (group) => `<label id="sorted">Category</label><div class="pick four" role="group" aria-labelledby="sorted">${Object.entries(GROUPS).map(([one, name]) => `<button type="button" data-group="${one}" aria-pressed="${one === group}">${name}</button>`).join("")}</div>`;
  const fields = ({ title, bpm, key, group }) => `<label for="tcalled">Title</label><input type="text" id="tcalled" maxlength="60" autocomplete="off" enterkeyhint="done" value="${safe(title)}">${groupField(group)}<div class="pair"><div><label for="bpm">Tempo</label><div class="count"><button type="button" data-by="0.5" aria-label="Half the tempo">½×</button><input type="number" id="bpm" min="20" max="400" step="any" inputmode="decimal" placeholder="Empty" value="${bpm || ""}"><button type="button" data-by="2" aria-label="Twice the tempo">2×</button></div></div><div><label for="key">Key</label><select id="key"><option value="-1">Empty</option>${KEYS.map((one) => `<option value="${one}"${one === key ? " selected" : ""}>${keyName(one)}</option>`).join("")}</select></div></div>`;
  const tempo = () => {
    const bpm = Number($("bpm").value);
    return bpm ? Math.round(Math.max(20, Math.min(400, bpm)) * 100) / 100 : 0;
  };
  // told: called with every change, so that the plain cover keeps up with it.
  function watchFields(told) {
    const tell = () => told({ title: $("tcalled").value.trim() || "New beat", bpm: tempo(), key: Number($("key").value), group: $("sheet").querySelector("[data-group][aria-pressed=true]")?.dataset.group });
    for (const button of $("sheet").querySelectorAll("[data-group]")) button.onclick = () => { // the chosen one again: none
      const on = button.getAttribute("aria-pressed") !== "true";
      for (const one of button.parentNode.children) one.setAttribute("aria-pressed", on && one === button);
      tell();
    };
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
  // Some never say that they failed.
  const inTime = (work, ms) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(new Error("took too long")), ms))]);
  const noPicture = (error, file) => (error.plain ? error.message : /hei[cf]/i.test(`${file.type} ${file.name}`) ? "This browser can't open an iPhone's HEIC photos. Pick it from Photos on the iPhone, or save it as a JPG first."
    : "This browser can't read that picture. Try a JPG or PNG, or a screenshot of it.");
  const MOVES = 12 * 1024 * 1024; // a phone unpacks every frame, and whoever opens the beat loads all of it
  // At most 1200 pixels, cut to a square: a phone's photo is far larger than a cover. Gives { picture: a data address,
  // moving: the file itself when it moves }.
  async function readPicture(file) {
    const kind = file.size < 200 * 1024 * 1024 ? await movesAs(file) : "";
    if (kind && file.size > MOVES) throw Object.assign(new Error(`That moving picture is over ${sizeText({ size: MOVES })}. Make it shorter or smaller.`), { plain: true });
    const image = new Image();
    const address = URL.createObjectURL(file);
    try {
      await inTime(new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("no picture"));
        image.src = address;
      }), 25000);
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = Math.min(1200, side);
      canvas.getContext("2d").drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.width);
      const data = canvas.toDataURL("image/jpeg", 0.9);
      if (!data.startsWith("data:image/")) throw new Error("nothing was drawn"); // what a phone gives when it is out of memory
      return { picture: data, moving: kind ? URL.createObjectURL(new Blob([file], { type: `image/${kind}` })) : "" };
    } finally {
      URL.revokeObjectURL(address);
    }
  }
  // A picture of one's own, or the plain cover in one of the colours. draft is changed right away, and changed() shows it.
  function picker(place, draft, changed) {
    const again = () => {
      if (!place.isConnected) return;
      average(draft); // for the page's colour, later
      picker(place, draft, changed);
      changed();
    };
    const own = Boolean(pictureOf(draft));
    const had = Boolean(pictureOf({ ...draft, plain: false }));
    const inks = Array.from({ length: COLOURS }, (_, i) => `<button type="button" data-ink="${i}" aria-label="Colour ${i + 1}" aria-pressed="${inkOf(draft) === i}" style="--a:${inksOf(i)[0]};--b:${inksOf(i)[1]}"></button>`).join("");
    place.innerHTML = `<div class="pick"><button type="button" data-own aria-pressed="${own}">My picture</button><button type="button" data-plain aria-pressed="${!own}">Plain</button></div>${own ? '<button type="button" class="same" data-other>Choose another picture</button>' : `<div class="inks">${inks}</div>${draft.ink >= 0 ? '<button type="button" class="same" data-key>Let the page pick the colour</button>' : ""}`}<p class="hint2" role="status"></p>`;
    const says = place.querySelector("[role=status]");
    const choose = () => askFiles({ accept: "image/*" }, async ([file]) => {
      says.textContent = "Reading the picture";
      try {
        Object.assign(draft, await readPicture(file), { plain: false });
      } catch (error) {
        console.error(error);
        return void (says.textContent = noPicture(error, file));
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
  const draftOf = (beat) => ({ id: beat.id, title: beat.title, bpm: beat.bpm, key: beat.key, ink: beat.ink, plain: beat.plain, group: beat.group, cover: beat.cover, moves: beat.moves });
  const factsIn = ({ title, bpm, key, ink, plain, group }) => ({ title, bpm, key, ink, plain, group });
  // What a sheet changed of a beat, and nothing else: another device may have changed the rest while the sheet was open.
  const changesIn = (draft, beat) => Object.fromEntries(Object.entries(factsIn(draft)).filter(([name, value]) => value !== beat[name]));

  /* ---- what is written to Drive ---- */
  // Every change to a small file, one after the other. change gets what Drive holds under that name now, the oldest first,
  // because another device may have written since this page last looked. A file that this page may not change stays as it is,
  // and a newer one beside it has the last word from then on. ids(): the files that the page knows of.
  let last = Promise.resolve();
  function changeFile(name, ids, change) {
    const mine = last.then(async () => {
      const there = await owner.beside(name, ids());
      const text = change(there.map((one) => one.text));
      const after = there.findLastIndex((one) => !owner.can(one.id)) + 1; // only one that is newer than those has the last word
      const [keeper] = there.slice(after);
      const put = (into) => owner.saveSubtitles(name, text, into, "application/json");
      const file = await put(keeper?.id).catch((error) => {
        if (!keeper || !error.status) throw error;
        return put(); // it can't be changed after all
      });
      page.wrote(name, file, text);
      for (const one of there) if (one.id !== file && owner.can(one.id)) await owner.trash(one.id).then(() => page.dropped([one.id]), console.error); // what it said is in the new one
      return file;
    });
    last = mine.catch(() => {});
    return mine;
  }
  // change gets the beat, or null.
  const changeTune = (id, change) => changeFile(tuneName(id), () => beatOf(id)?.files, (texts) => tuneText(change(joinTunes(texts.map(readTune)))));
  // Gives the order as it is in Drive from now on.
  async function changeOrder(some) {
    let order;
    orders.add(await changeFile(tuneName(ORDER), () => [...orders], (texts) => {
      order = some.reduce(moveIn, wholeOrder(readOrder(texts.at(-1)), all()));
      return orderText(order, all());
    }));
    return order;
  }
  // The still picture first, then the one that moves: tunesOf() takes a moving one that is older for a left-over.
  async function putCover(id, { picture, moving }) {
    const { cover, moves } = beatOf(id) ?? {};
    await owner.picture(coverName(id), await (await fetch(picture)).blob());
    if (moving) {
      const blob = await (await fetch(moving)).blob();
      await owner.upload(new File([blob], `${id}.cover.${blob.type.split("/")[1]}`, { type: blob.type }));
    }
    fresh.set(id, picture);
    freshMoves.set(id, moving || "");
    for (const old of [cover, moves]) if (old && owner.can(old.id)) await owner.trash(old.id).then(() => page.dropped([old.id]), console.error);
  }

  /* ---- beats on their way up ---- */
  const going = []; // { facts, take, file, row, project, projectRow, beat, picture, state, why }
  addEventListener("beforeunload", (event) => (keeps || sending || sent || (writing !== null && $("tsaying").value.trim()) || going.some((job) => job.state === "ends")) && event.preventDefault());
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
        return { ...now, ...(now && job.changes ? job.changes : job.facts), takes: takes.some((one) => one.id === sounds) ? takes : [...takes, { id: sounds, v: (takes.at(-1)?.v ?? 0) + 1, ...job.take }], ...(job.projectRow && { flp: job.projectRow.id }), gone: now?.gone?.filter((one) => one !== sounds) };
      });
      if (job.file) hold(sounds, job.file); // so that nothing comes back from Drive to be heard here
      if (job.picture) await putCover(id, job);
      // A new version takes visitors' comments when the one before it does.
      const older = visitors.on && beatOf(id)?.takes.filter((one) => one.id !== sounds).at(-1);
      if (older && (await page.notesFor(older).catch(() => ({}))).open) await sheets.setOpen({ id: sounds }, true).catch(console.error);
    } catch (error) {
      console.error(error);
      Object.assign(job, { state: "failed", why: sheets.inWords(error) });
      return drawGoing();
    }
    going.splice(going.indexOf(job), 1);
    if (playing?.id !== id || sound.paused) chosen.delete(id);
    await page.reload().catch(console.error);
    const beat = beatOf(id);
    if (beat && playing?.id === id && sound.paused && sound.dataset.take !== takeOf(beat).id) load(beat);
    state();
    toast(beat && beat.takes.length > 1 ? `v${newest(beat).v} of ${beat.title} is in Tunes` : beat && group && beat.group !== group ? `It's in Tunes, under ${groupName(beat) || "All"}` : "It's in Tunes");
    if (page.shown() && !current) {
      scrollTo(0, 0);
      move(document.querySelector(`[data-beat="${id}"] .kind`), [{ transform: "scale(.6) rotate(-4deg)", opacity: 0 }, { transform: "none", opacity: 1 }], 620);
    }
  }

  /* ---- adding a beat ---- */
  // How long a sound is, and its wave.
  async function hearFile(blob) {
    const [left, right] = await decode(blob);
    await breathe();
    return measure(left, right, RATE, breathe);
  }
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
    if (!there) $("tchoose").onclick = () => askFiles({ accept: `${SOUNDS},image/*,.flp`, multiple: true }, (some) => taking?.(some));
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
        heard = await hearFile(blob);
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
      const mine = { old: {}, new: {} }; // what the owner set, as a version and as a new beat
      const inside = () => {
        const draft = to ? { ...draftOf(to), ...(said.bpm && { bpm: said.bpm }), ...(said.key >= 0 && { key: said.key }) } : { title: said.title, bpm: said.bpm, key: said.key, ink: -1, plain: false, group: (page.shown() && group) || undefined };
        if (photo) Object.assign(draft, photo, { plain: false });
        Object.assign(draft, mine.old, !to && mine.new); // a new beat keeps both, and the old one isn't renamed to the new one
        const began = { ...draft };
        const bars = () => `${clockText(one.long)}${draft.bpm ? `, about ${Math.round((one.long * draft.bpm) / 240)} bars` : ""}`;
        box.innerHTML = `<div class="hearing"><img alt="Its cover"><div><b></b><p></p></div></div><details class="recover"><summary>Change the cover</summary><div id="picker"></div></details>${older ? `<div class="pick where"><button type="button" data-to="old">v${newest(older).v + 1} of ${safe(older.title)}</button><button type="button" data-to="new">A new beat</button></div>` : ""}${fields(draft)}<p class="hint2">Tempo and key can stay empty. The page only knows them when they're in the file's name.</p><div id="projects"></div><div class="act"><button type="button" class="pill w press" id="puts">Put it in Tunes</button></div>`;
        const cover = () => {
          box.querySelector(".hearing img").src = largeOf(draft);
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
          if (photo && draft.picture !== photo.picture) {
            Object.assign(draft, photo, { plain: false });
            average(draft).then(() => $("picker") && picker($("picker"), draft, cover));
            cover();
          }
        };
        for (const button of box.querySelectorAll("[data-to]")) {
          button.setAttribute("aria-pressed", (button.dataset.to === "old") === Boolean(to));
          button.onclick = () => {
            for (const [name, value] of Object.entries(draft)) if (value !== began[name]) mine[to ? "old" : "new"][name] = value;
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
          const job = { beat: to?.id, facts: factsIn(draft), changes: to && changesIn(draft, to), take: { long: one.long, wave: one.wave }, file, id: there?.id, project: $("shares")?.checked ? project : null, picture: draft.picture, moving: draft.moving, shown: { ...draft } };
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
      if (image) await readPicture(image).then((data) => (photo = data), (error) => (console.error(error), toast(noPicture(error, image))));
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
    const show = () => (sheet.querySelector(".shown img").src = largeOf(draft));
    picker($("picker"), draft, show);
    show();
    $("tdone").onclick = () => (same() ? closeSheet() : save(sheet, $("tdone"), beat, draft));
  }
  // Saves what a sheet holds. steps: more to do for it, after the beat itself. then: once the page shows it.
  async function save(sheet, button, beat, draft, steps = [], then = () => {}) {
    const { id } = beat;
    button.disabled = sheet.saving = true;
    sheet.failed = false;
    button.textContent = "Saving";
    sheet.querySelector("[role=alert]").textContent = "";
    try {
      const changes = changesIn(draft, beat);
      if (Object.keys(changes).length) await changeTune(id, (now) => ({ ...now, ...(now ? changes : factsIn(draft)) }));
      if (draft.picture) await putCover(id, draft);
      for (const step of steps) await step();
      sheet.saving = false;
      await page.reload().catch(console.error); // it is saved, also when the list doesn't come
      then();
      if (sheet.isConnected) closeSheet();
      toast("Saved");
    } catch (error) {
      console.error(error);
      sheet.saving = false;
      sheet.failed = true;
      if (!sheet.isConnected) return toast(sheets.inWords(error));
      sheet.querySelector("[role=alert]").textContent = sheets.inWords(error);
      button.textContent = "Save";
      button.disabled = false;
    }
  }
  /* ---- another sound in the place of one ----
     The version keeps its number, its day and its comments, and the beat its link. The old sound goes last. */
  // swap: { file, long, wave, id once it is in Drive, tried, done }. says: told how far it is.
  async function putSwap(beat, take, swap, says) {
    const awake = await navigator.wakeLock?.request("screen").catch(() => undefined);
    let old;
    try {
      swap.id ??= await owner.upload(typed(swap.file), (part) => says(`${Math.floor(part * 100)}% of ${sizeText(swap.file)}`));
      says("Nearly there");
      old = await sheets.saveNotes(take, (now) => now);
      if (old.note || old.comments.length || old.open) await sheets.saveNotes({ id: swap.id }, (now) => changeNotes(now, { comments: [] }, old));
      swap.tried = true; // from here on the beat may have it, also when the answer never comes
      await changeTune(beat.id, (now) => {
        if (now.takes.some(({ id }) => id === swap.id)) return now; // it did get there before
        if (!now.takes.some(({ id }) => id === take.id)) throw Object.assign(new Error("This version was deleted on another device."), { plain: true });
        return {
          ...now,
          takes: now.takes.map((one) => (one.id === take.id ? { id: swap.id, v: one.v, long: swap.long, wave: swap.wave, made: take.made } : one)),
          ...(!owner.can(take.id) && { gone: [...(now.gone ?? []), take.id] }), // or it would turn up under Files
        };
      });
    } finally {
      awake?.release().catch(() => {});
    }
    swap.done = true;
    // Visitors' comments, hidden ones too. A page that was open before this file came has no settle.
    const told = visitors.on && visitors.settle?.([{ item: take.id, to: swap.id }]).catch(console.error);
    hold(swap.id, swap.file);
    const mine = [take.id, ...page.notesOf(take).map(({ id }) => id)].filter(owner.can);
    for (const id of mine) await owner.trash(id).then(() => page.dropped([id]), console.error); // the new one is in, so this can't spoil it
    if (old.open) await told; // or the page asks for them before they are there. Any other sound doesn't wait for that server
  }
  // The player goes on with the new sound from where the old one was.
  function goOn(beat, take, swap) {
    if (!beatOf(beat.id)?.takes.some(({ id }) => id === swap.id)) return; // the list didn't come. With the next one, renewed does this
    if (chosen.get(beat.id) === take.id) chosen.set(beat.id, swap.id);
    if (playing?.id === beat.id && sound.dataset.take === take.id) {
      const goes = !sound.paused;
      load(playing, Math.min(nowAt(), Math.max(0, swap.long - 0.2)));
      if (goes) start();
    }
    if (current?.id !== beat.id) return;
    fill();
    showNotes();
    state();
  }
  let mending = Promise.resolve(); // what a save that broke off still has to put right
  function editSheet() {
    const beat = current;
    const take = takeOf(beat);
    const draft = draftOf(beat);
    const before = tidyNotes({ comments });
    const wasOpen = opened;
    let project = null; // one that was chosen here
    const up = new Map(); // and its id once it is in Drive: Save can be pressed again after something else failed
    const row = ({ at, text }) => `<div><input type="text" aria-label="Time" value="${clockText(at)}${at % 1 ? `.${Math.round((at % 1) * 10)}` : ""}"><input type="text" aria-label="Comment" value="${safe(text)}" maxlength="${COMMENT}"><button type="button" class="press" aria-label="Remove">${icon("x")}</button></div>`;
    const sheet = openSheet("Edit this beat", `<div class="hearing"><img alt="Cover"><div><b>Cover</b><p></p></div></div><details class="recover"><summary>Change the cover</summary><div id="picker"></div></details>${fields(beat)}${comments.length ? `<label>Comments${beat.takes.length > 1 ? ` on v${take.v}` : ""}</label><div class="talks">${comments.map(row).join("")}</div>` : ""}${sheets.openHtml(opened, true)}<div class="stays" id="swaps"><b></b><p role="status"></p><button type="button" class="out" id="swap">Swap the audio</button></div><div class="stays" id="flps"><b id="flpname"></b><p></p>${beat.project ? '<label class="tick"><input type="checkbox" id="shares" checked> Let friends download the project</label>' : '<button type="button" class="out" id="flpadd">Choose a project to share</button>'}</div><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="keeps">Save</button><button type="button" class="pill press" id="tgone">Delete</button></div>`);
    const cover = () => {
      sheet.querySelector(".hearing img").src = largeOf(draft);
      sheet.querySelector(".hearing p").textContent = pictureOf(draft) ? "Your own picture." : "Plain, with the title on it.";
    };
    const says = () => {
      $("flpname").textContent = project?.name ?? beat.project?.name ?? "FL Studio project";
      sheet.querySelector("#flps p").textContent = project ? "It goes up when you save, and anyone can download it." : beat.project ? "It's on your page, and anyone can download it." : "It isn't on your page. Everything here is open to anyone, so it only goes up if you say so.";
    };
    cover();
    says();
    picker($("picker"), draft, cover);
    // The sound itself. What is chosen is only heard here, and goes up when it is saved.
    let swap = null;
    let hearing = 0;
    const soundSays = (text) => {
      const [name, about] = $("swaps").children;
      name.textContent = swap?.file.name ?? (take.name || "The sound");
      about.textContent = text ?? (swap ? `${clockText(swap.long)}, ${sizeText(swap.file)}${isLossless(swap.file) ? ", lossless" : ""}. It takes the place of ${beat.takes.length > 1 ? `v${take.v}` : "the sound"} when you save, and the comments stay.` : [take.long && clockText(take.long), sizeText(take), isLossless(take) && "lossless"].filter(Boolean).join(", "));
      $("swap").textContent = swap ? "Choose another sound" : "Swap the audio";
    };
    soundSays();
    page.onLeave(() => {
      hearing = -1;
      if (sheet.failed) mending = after(swap ?? {}).catch(console.error);
    });
    // Saving broke off, and the sheet is closed. A sound that went up goes again, unless the beat has it: then the rest is done too.
    const after = async ({ id, tried, done }) => {
      if (tried && !done) await new Promise((resolve) => setTimeout(resolve, 5000)); // Drive's list can be a moment behind
      if (id && !done) {
        const has = tried && (await owner.beside(tuneName(beat.id), beatOf(beat.id)?.files)).some(({ text }) => text.includes(id));
        await (has ? putSwap(beat, take, swap, () => {}) : owner.trash(id).then(() => page.dropped([id]))).catch(console.error);
      }
      await page.reload(); // what did get to Drive shows
    };
    $("swap").onclick = () => askFiles({ accept: SOUNDS }, async ([file]) => {
      if (!isSound(file)) return soundSays("That isn't a sound this page knows. WAV, MP3 or FLAC will do.");
      if (file.name === take.name && file.size === take.size) return soundSays("That is the sound it has already.");
      const mine = ++hearing;
      $("keeps").disabled = true;
      soundSays(`Reading ${file.name}`);
      const heard = await hearFile(file).catch((error) => (console.error(error), null));
      if (mine !== hearing) return;
      $("keeps").disabled = false;
      if (!heard) return soundSays("This browser can't read that sound.");
      swap = { file, ...heard };
      soundSays();
    });
    let changed = false;
    sheet.addEventListener("input", () => (changed = true));
    sheet.unsaved = () => changed || Boolean(swap || project || draft.picture) || draft.ink !== beat.ink || draft.plain !== beat.plain || draft.bpm !== beat.bpm || draft.group !== beat.group;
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
    if ($("flpadd")) $("flpadd").onclick = () => askFiles({ accept: ".flp" }, ([file]) => {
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
        up.set(project, up.get(project) ?? (await owner.upload(project)));
        await changeTune(beat.id, (there) => ({ ...there, flp: up.get(project) }));
      });
      if (beat.project && !$("shares").checked) steps.push(async () => {
        await changeTune(beat.id, (there) => ({ ...there, flp: undefined }));
        if (owner.can(beat.project.id)) await owner.trash(beat.project.id);
        page.dropped([beat.project.id]);
      });
      if (swap) steps.push(() => {
        if (swap.done) return;
        $("swap").hidden = true;
        return putSwap(beat, take, swap, soundSays).catch((error) => {
          if ($("swap")) $("swap").hidden = false;
          if (sheet.isConnected) soundSays();
          throw error;
        });
      });
      const wanted = $("public")?.checked ?? wasOpen; // for all versions of the beat
      if (wanted !== wasOpen) steps.push(async () => {
        for (const { id } of beat.takes) await sheets.setOpen({ id: swap && id === take.id ? swap.id : id }, wanted);
      });
      save(sheet, $("keeps"), beat, draft, steps, () => swap && goOn(beat, take, swap));
    };
  }
  function deleteSheet(beat, take) {
    const many = beat.takes.length > 1;
    const byHand = beat.takes.some(({ id }) => !owner.can(id));
    const sheet = openSheet(`Delete "${beat.title}"?`, `<p>${many ? `That is ${beat.takes.length} versions. ` : ""}It leaves your page now, and links to it stop working. It stays in your Google Drive trash for 30 days, so you can still get it back.</p>${byHand ? '<p class="note bad">A sound that came into your Drive another way can\'t be deleted from here. It leaves this beat, and stays in your Drive until you delete it there.</p>' : ""}<p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="tkeep">Keep it</button>${many ? `<button type="button" class="pill press" id="tone">Delete only v${take.v}</button>` : ""}<button type="button" class="pill press" id="tall">${many ? "Delete all" : "Delete"}</button></div>`);
    $("tkeep").onclick = closeSheet;
    const go = (work) => async () => {
      for (const button of sheet.querySelectorAll(".act button")) button.disabled = true;
      sheet.saving = true;
      try {
        await mending; // a new sound may have got into the beat after all: then that is what goes
        const { takes = [] } = beatOf(beat.id) ?? {};
        take = takes.find(({ v }) => v === take.v) ?? take;
        beat = { ...beat, takes: [...beat.takes, ...takes.filter(({ id }) => !beat.takes.some((one) => one.id === id))] };
        await work();
        sheet.saving = false;
        if (sheet.isConnected) closeSheet();
        toast(byHand ? "It's out of Tunes" : "Moved to your Drive trash");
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
    const closing = (takes) => void (visitors.on && visitors.settle?.(takes.map(({ id }) => ({ item: id }))).catch(console.error));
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
      tellPhone(null); // or the lock screen would keep it, with a Play that does nothing
    };
    // Sounds that this page can't delete are out of the beat all the same.
    const leave = (some) => (now) => ({ ...now, takes: now.takes.filter((one) => !some.includes(one.id)), gone: [...(now.gone ?? []), ...some.filter((id) => !owner.can(id))] });
    if (many) $("tone").onclick = go(async () => {
      await changeTune(beat.id, leave([take.id]));
      closing([take]);
      await trash([take.id, ...page.notesOf(take).map(({ id }) => id)]);
      const played = playing?.id === beat.id && takeOf(playing).id === take.id;
      if (played) silence();
      chosen.delete(beat.id);
      if (current) page.go("?tunes");
    });
    $("tall").onclick = go(async () => {
      // The beat's own file goes last: if this is cut off, what is left still shows as a beat and can be deleted again.
      // Visitors' comments end with their sound, whatever goes wrong after that. One that can't be deleted goes with the beat.
      const mine = beat.takes.filter(({ id }) => owner.can(id));
      for (const one of mine) {
        await trash([one.id]);
        closing([one]);
      }
      await trash([...beat.takes.flatMap((one) => page.notesOf(one).map(({ id }) => id)), beat.cover?.id, beat.moves?.id, beat.project?.id]);
      if (beat.files.every(owner.can)) await trash(beat.files);
      else await changeTune(beat.id, leave(beat.takes.map(({ id }) => id))); // its own file stays too, so a newer one says that it's over
      if (mine.length < beat.takes.length) closing(beat.takes.filter((one) => !mine.includes(one)));
      silence();
      chosen.delete(beat.id);
      if (current) page.go("?tunes");
    });
  }

  /* ---- buttons and keys ---- */
  for (const [id, name] of Object.entries({ tback: "back", tshare: "share", tedit: "edit", ttalk: "talk", tunsaid: "x", tland: "send", tloop: "loop", tsave: "down", tflp: "project", tprev: "prev", tnext: "next", mnext: "next", look: "picture", tplay: "play", tvol: "on" })) put($(id), name);
  $("tback").onclick = back;
  $("tshare").onclick = shareSheet;
  $("tedit").onclick = () => sheets.signedIn(editSheet);
  $("look").onclick = () => sheets.signedIn(coverSheet);
  $("tplay").onclick = () => hear(current);
  $("tprev").onclick = previous;
  $("tnext").onclick = () => step(1);
  const repeat = () => {
    looping = sound.loop = !looping;
    $("tloop").setAttribute("aria-pressed", looping);
  };
  $("tloop").onclick = repeat;
  $("ttalk").onclick = () => compose(true);
  $("ttalks").onclick = () => visitors.talkSheet({
    own: comments, theirs: theirs ?? [], jump: seek,
    gone(ids) {
      theirs = theirs?.filter(({ id }) => !ids.includes(id)) ?? null;
      showMarks();
    },
  });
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
    if (!current && event.target.closest?.(".rowwave .wave") && /^arrow(left|right)$/.test(name)) {
      event.preventDefault();
      skipBars(name === "arrowright" ? 4 : -4);
      return true;
    }
    const act = (current ? { " ": () => hear(current), k: () => hear(current), arrowleft: () => skipBars(-4), arrowright: () => skipBars(4), arrowdown: () => step(1), arrowup: () => step(-1), l: repeat, c: () => !$("ttalk").hidden && compose(true), escape: back }
      : { " ": playing && page.shown() && (() => hear(playing)), escape: sorting && page.shown() && !$("sheet").firstChild && (() => sortRows(false)) })[name];
    if (!act) return Boolean(current);
    event.preventDefault();
    if (event.repeat && !/^arrow(left|right)$/.test(name)) return true; // held down it's still one press
    act();
    return true;
  }
  // The folder's list is new, so every beat in it is a new object.
  function renewed() {
    if (playing) {
      const had = playing.takes.find(({ id }) => id === sound.dataset.take);
      playing = beatOf(playing.id) ?? playing;
      const other = had && !playing.takes.some(({ id }) => id === had.id) && playing.takes.find(({ v }) => v === had.v);
      if (other) { // the same version has another sound now: it goes on with that
        const goes = !sound.paused;
        chosen.set(playing.id, other.id);
        load(playing, nowAt());
        if (goes) start();
      }
    }
    if (current) {
      const beat = beatOf(current.id);
      if (!beat) return page.go("?tunes");
      current = beat;
      fill();
      if (writing === null) showNotes(false);
    }
    state();
  }
  // The folder's list may have come before what was moved here went to Drive.
  const arranged = (beats) => (moves.length ? inOrder(beats, moves.reduce(moveIn, beats.map(wordOf))) : beats);
  return { list, found, arranged, open, close, tint, key, renewed, noted: () => current && writing === null && showNotes(false), add: () => sheets.signedIn(() => addSheet()), move: (file) => sheets.signedIn(() => addSheet([], file)), takes, holds: (id) => going.some((job) => rowsOf(job).some((row) => row.id === id)), hush, changed: () => current && fill() };
}
