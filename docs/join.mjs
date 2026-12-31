// Several clips from the owner's PC as one video: the sheet where they get their order. The joining itself is in join-worker.js.
// A clip that doesn't fit the others is compressed first, by fit-worker.js, and only that one.
import { escapeHtml, sizeText } from "./clips.mjs";
import { clockText, icon } from "./glass.mjs";
import { leftText } from "./fitter.mjs";
import { LONGEST, joinedName, mend, spread } from "./joinplan.mjs";

const start = () => new Worker(new URL("./join-worker.js?2", import.meta.url), { type: "module" });
const compressor = () => new Worker(new URL("./fit-worker.js?12", import.meta.url), { type: "module" }); // the number as in fitter.mjs
const SHELF = "clip-drop-copies"; // see fit-worker.js

// page: what app.mjs lends. desk: { titleOf(clip), coverOf(clip), folder(), names(), has(handle), saved(file), watch(clip) }.
export function makeJoiner({ openSheet, closeSheet, toast }, desk) {
  // clips: as they are under My PC, in the order they were made.
  return function open(clips) {
    const sheet = openSheet(`${clips.length} clips in one video`, `<p>They play in this order. Drag one to move it. Your clips stay as they are.</p><ol class="order"></ol><label for="jointitle">Title</label><input type="text" id="jointitle" maxlength="90" autocomplete="off" enterkeyhint="done"><p class="note" id="joinsum"></p><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="joinit" disabled>Save as one video</button></div><div class="sending" hidden><div class="line"><i></i></div><div class="tail"><span role="status"></span><button type="button" class="does" id="joinstop">Stop</button></div></div>`);
    const $ = (kind) => sheet.querySelector(kind);
    const [list, alert, press, way] = [$(".order"), $("[role=alert]"), $("#joinit"), $(".sending")];
    let order = [...clips];
    const seen = new Map(); // what each one is, once the worker has looked
    const worse = new Set(); // the ones that didn't look the same once they were compressed
    let worker = null; // the one that works right now
    let copies = []; // for each clip that has to fit, what was made of it
    let handle = null; // where it goes
    let over = false;
    sheet.unsaved = () => Boolean(worker);

    /* ---- the order ---- */
    const row = (clip, i) => {
      const title = escapeHtml(desk.titleOf(clip));
      const cover = desk.coverOf(clip);
      const about = seen.get(clip);
      return `<li draggable="${!worker}" data-i="${i}"><span class="mini">${cover ? `<img src="${cover.picture}" alt="" draggable="false">` : ""}</span><span class="what"><strong>${title}</strong><span class="under">${[about?.end && clockText(about.end - about.first), sizeText(clip.file)].filter(Boolean).join(", ")}</span><span class="fits"></span></span><button type="button" class="round press earlier" aria-label="Move ${title} up"${i && !worker ? "" : " disabled"}>${icon("back")}</button><button type="button" class="round press later" aria-label="Move ${title} down"${i < order.length - 1 && !worker ? "" : " disabled"}>${icon("back")}</button><button type="button" class="round press leave" aria-label="Leave ${title} out"${worker ? " disabled" : ""}>${icon("x")}</button></li>`;
    };
    function draw() {
      list.innerHTML = order.map(row).join("");
      const all = order.map((clip) => seen.get(clip));
      const known = all.every(Boolean);
      const { clips: way } = known ? mend(all) : { clips: [] };
      way.forEach(({ no, change }, i) => {
        const text = list.children[i].querySelector(".fits");
        const left = no || (change && worse.has(order[i]) && "Compressed it would look worse than now, so nothing was saved.");
        text.classList.toggle("bad", Boolean(left));
        text.textContent = left || (change ? `Gets compressed to fit. ${change}` : "");
      });
      const bad = list.querySelectorAll(".fits.bad").length;
      const some = way.filter(({ change }) => change).length;
      const long = known && !bad ? all.reduce((sum, one) => sum + one.end - one.first, 0) : 0;
      sheet.querySelector("h2").textContent = `${order.length} ${order.length === 1 ? "clip" : "clips"} in one video`;
      $("#jointitle").placeholder = `${order.length} clips in one`;
      const size = sizeText({ size: order.reduce((sum, { file }) => sum + file.size, 0) });
      const what = !some ? `${clockText(long)} long, ${size}. Nothing is compressed.` : `${clockText(long)} long. ${some === order.length ? "All of them are compressed so they fit together" : `${some === 1 ? "One clip is" : `${some} clips are`} compressed to fit, the ${order.length - some === 1 ? "other one goes in as it is" : "others go in as they are"}`}. If ${some === 1 ? "it" : "one"} would look worse, nothing is saved.`;
      $("#joinsum").textContent = !known ? "Looking at your clips" : long ? `${what}${long > LONGEST ? " YouTube takes more than 15 minutes only from an account with a verified phone number." : ""}` : "";
      alert.textContent = bad ? `${bad === 1 ? "One of these doesn't" : `${bad} of these don't`} fit with the others. Leave ${bad === 1 ? "it" : "them"} out to go on.` : known && order.length < 2 ? "One clip is a video already. Close this and pick another one with it." : "";
      press.disabled = !known || bad > 0 || order.length < 2 || Boolean(worker);
    }
    const move = (from, to, focus) => {
      if (to < 0 || to >= order.length || from === to) return;
      order.splice(to, 0, ...order.splice(from, 1));
      draw();
      const buttons = [...list.children[to].querySelectorAll("button")];
      if (focus) (buttons.find((one) => one.matches(focus) && !one.disabled) ?? buttons.find((one) => !one.disabled)).focus();
    };
    const at = (event) => Number(event.target.closest("li")?.dataset.i ?? -1);
    list.onclick = (event) => {
      const button = event.target.closest("button");
      const i = at(event);
      if (!button || i < 0) return;
      if (button.matches(".earlier")) move(i, i - 1, ".earlier");
      else if (button.matches(".later")) move(i, i + 1, ".later");
      else {
        order.splice(i, 1);
        draw();
        (list.children[Math.min(i, order.length - 1)]?.querySelector(".leave") ?? $(".x")).focus();
      }
    };
    let held = -1;
    list.ondragstart = (event) => {
      held = at(event);
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", "");
      requestAnimationFrame(() => list.children[held]?.classList.add("held")); // the picture under the mouse is taken before that
    };
    list.ondragover = (event) => {
      if (held < 0) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const to = at(event);
      if (to < 0 || to === held) return;
      const { top, height } = list.children[to].getBoundingClientRect();
      if (to > held ? event.clientY < top + height / 3 : event.clientY > top + (height * 2) / 3) return; // so two of them don't swap back and forth
      const [row] = [list.children[held]];
      to > held ? list.children[to].after(row) : list.children[to].before(row);
      order.splice(to, 0, ...order.splice(held, 1));
      [...list.children].forEach((one, i) => (one.dataset.i = i));
      held = to;
    };
    list.ondrop = (event) => event.preventDefault();
    list.ondragend = () => {
      held = -1;
      draw();
    };

    /* ---- what they are ---- */
    const looker = start();
    looker.onerror = () => { alert.textContent = "This browser can't join clips. Chrome or Edge can."; };
    const waiting = [...clips];
    const next = () => (waiting.length ? looker.postMessage({ look: waiting[0].file }) : looker.terminate());
    looker.onmessage = ({ data }) => {
      const clip = waiting.shift();
      if (data.clip) seen.set(clip, data.clip);
      if (held < 0) draw();
      if (data.failed) alert.textContent = data.failed;
      next();
    };
    next();

    /* ---- joining ---- */
    const clear = () => handle?.remove?.().catch(() => {}); // the empty file that saving begins with
    function put(part, took, text) {
      way.querySelector("i").style.transform = `scaleX(${part})`;
      const left = leftText(part, took);
      way.querySelector("span").textContent = `${text}${left ? `, ${left}` : ""}`;
    }
    function stop() {
      const old = worker;
      worker = null;
      if (!old) return;
      const end = () => {
        old.terminate();
        clear();
        tidy();
      };
      const late = setTimeout(end, 3000);
      old.onmessage = ({ data }) => {
        if (!data.stopped) return;
        clearTimeout(late);
        end();
      };
      old.postMessage({ stop: true });
      toast("Stopped. Your clips are as they were");
    }
    const working = (on) => {
      way.hidden = !on;
      press.hidden = on;
      $("#jointitle").disabled = on;
      draw();
    };
    press.onclick = async () => {
      const name = joinedName($("#jointitle").value, order, desk.names());
      const files = order.map(({ file }) => file);
      handle = null;
      if ("showSaveFilePicker" in globalThis) {
        try {
          const folder = desk.folder();
          handle = await showSaveFilePicker({ suggestedName: name, types: [{ description: "Video", accept: { "video/mp4": [".mp4"] } }], ...(folder ? { startIn: folder } : { id: "clips" }) });
        } catch (error) {
          if (error.name !== "AbortError") {
            console.error(error);
            alert.textContent = "The window to save in didn't open. Try again.";
          }
          return;
        }
        if (await desk.has(handle)) { // the window asked before it let that through, but none of them is ever written over
          handle = null;
          alert.textContent = "That's the name of one of your clips. Give the new video its own.";
          return;
        }
        if (!sheet.isConnected) return clear();
      }
      const all = order.map((clip) => seen.get(clip));
      const { want, clips: ways } = mend(all);
      const change = ways.flatMap((one, i) => (one.change ? [i] : []));
      const began = performance.now();
      const share = change.length ? 0.85 : 0; // of the whole time, for compressing
      const seconds = change.reduce((sum, i) => sum + all[i].end - all[i].first, 0);
      copies = [];
      let before = 0; // seconds that are compressed already
      let most = 0;
      const tell = (part, text) => put((most = Math.max(most, part)), performance.now() - began, text);
      worker = change.length ? compressor() : start();
      working(true);
      tell(0, change.length ? "Compressing" : "Saving");
      try {
        for (const [n, i] of change.entries()) {
          const title = desk.titleOf(order[i]);
          const long = all[i].end - all[i].first;
          copies[i] = await compress(files[i], { ...want, fps: spread(all[i], want) }, (part, held) => tell((share * (before + long * (held ? 0.85 + 0.15 * held : 0.85 * part))) / seconds, held ? `Holding ${title} against the original` : `Compressing ${title}${change.length > 1 ? `, ${n + 1} of ${change.length}` : ""}`)).catch((error) => {
            if (error.worse) worse.add(order[i]);
            throw error;
          });
          before += long;
        }
        const { done: made } = await ask(start(), { join: files, handle, copies }, ({ part }) => tell(share + (1 - share) * part, part < 0.5 ? "Saving" : "Checking that every picture is there"));
        worker.terminate();
        worker = null;
        over = true;
        const about = change.map((i) => ({ title: desk.titleOf(order[i]) }));
        tidy();
        done(made, handle ? made.file.name : name, about);
      } catch (error) {
        tidy();
        if (error.stopped) return;
        console.error(error.detail ?? error);
        worker?.terminate();
        worker = null;
        clear();
        working(false);
        if (!error.worse) alert.textContent = error.message; // that one is said at the clip
      }
    };
    // One question to a worker, which becomes the one that works. Once somebody pressed Stop the answer never counts.
    const ask = (one, question, onPart) => new Promise((resolve, reject) => {
      if (!sheet.isConnected) return reject(Object.assign(new Error("stopped"), { stopped: true }));
      if (worker && worker !== one) worker.terminate();
      worker = one;
      one.onerror = () => reject(Object.assign(new Error("The video could not be saved. Reload the page and try again."), { stopped: worker !== one }));
      one.onmessage = ({ data }) => {
        if (data.part !== undefined || data.held !== undefined) return worker === one && onPart(data);
        if (worker !== one) return reject(Object.assign(new Error("stopped"), { stopped: true }));
        if (data.failed) return reject(Object.assign(new Error(data.failed), { detail: data.detail, stuck: data.stuck, worse: data.worse }));
        resolve(data);
      };
      one.postMessage(question);
    });
    // A busy graphics card can hand back old pictures (see `stuck` in fit-worker.js). Then the copy is made again, another way.
    async function compress(file, match, onPart) {
      for (let way = 0; ; way++) {
        try {
          return (await ask(compressor(), { file, match, way }, ({ part, held }) => onPart(part, held))).done;
        } catch (error) {
          if (!error.stuck || way > 1) throw error;
        }
      }
    }
    // The copies are only needed until the video is there.
    async function tidy() {
      const all = copies;
      copies = [];
      const folder = await navigator.storage?.getDirectory?.().then((root) => root.getDirectoryHandle(SHELF)).catch(() => null);
      for (const one of all) if (one?.copy.name) folder?.removeEntry(one.copy.name).catch(() => {});
    }
    async function done({ file, seconds }, name, changed) {
      const clip = handle && (await desk.saved(file));
      if (!sheet.isConnected) return handle && toast("Your video is saved");
      const names = new Intl.ListFormat("en").format(changed.map(({ title }) => title));
      const checked = !changed.length ? "Every picture was checked against your clips." : `${changed.length === 1 ? `${names} was compressed. It was` : `${names} were compressed. They were`} held against the original picture by picture and came out very close.${changed.length < order.length ? " Every other picture is exactly the one from your clips." : ""}`;
      const facts = `${clockText(seconds)} long, ${sizeText(file)}. ${checked}`;
      sheet.querySelector("h2").textContent = handle ? "Your video is saved" : "Your video is ready";
      const body = sheet.querySelector("[role=dialog]");
      while (body.children.length > 1) body.lastChild.remove();
      body.insertAdjacentHTML("beforeend", `<p><b>${escapeHtml(name)}</b></p><p>${facts}${handle && !clip ? " It isn't in your clips folder, so it doesn't show under My PC." : ""}</p><div class="act">${clip ? '<button type="button" class="pill w press" id="joinwatch">Watch it</button>' : ""}${handle ? "" : `<a class="pill w press" download="${escapeHtml(name)}">Save it</a>`}<button type="button" class="pill press" id="joinfine">Done</button></div>`);
      if (clip) $("#joinwatch").onclick = () => {
        closeSheet();
        desk.watch(clip);
      };
      if (!handle) {
        const address = URL.createObjectURL(file);
        $("a.pill").href = address; // it stays for a download that is still going on, and goes with the page
      }
      $("#joinfine").onclick = closeSheet;
      ($("#joinwatch") ?? $("a.pill") ?? $("#joinfine")).focus();
    }
    $("#joinstop").onclick = closeSheet;
    new MutationObserver((_, watcher) => {
      if (sheet.isConnected) return;
      watcher.disconnect();
      looker.terminate();
      if (!over) stop();
    }).observe(document.getElementById("sheet"), { childList: true });
    draw();
  };
}
