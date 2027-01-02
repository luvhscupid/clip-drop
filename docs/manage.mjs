// The owner's sheets: sign in, add, edit, delete. Loaded only in the owner's browser.
import { clipText, coverName, escapeHtml, postId, sizeText, videoUrl } from "./clips.mjs";
import { askFiles, clockText, icon } from "./glass.mjs";
import { nameFor } from "./owner.mjs";
import { addressOf, readIndex, settled } from "./player.mjs";
import { readSound, samples, soundTrack } from "./sound.mjs";
import { COMMENT, NOTE, changeNotes, joinNotes, notesName, readNotes, secondsOf, tidyNotes, withComment } from "./notes.mjs";
import { videoIn } from "./tube.mjs";
import { glowName } from "./ambient.mjs";
import { afterFitting, copying, whenQuiet } from "./turns.mjs";
import { badRows, fromDraft, fromVtt, phrases, short, subtitlesName, tidy, toDraft, toVtt } from "./subtitles.mjs";

const inWords = (error) => (error?.plain ? error.message : "That didn't work. Check your connection and try again.");
const KEYS = '<a class="out" href="keys/" target="_blank">Your devices</a>'; // where the iPhone and the PC are let in
const changed = (place) => place.dispatchEvent(new Event("input", { bubbles: true })); // not by typing, but closing would lose it too
const PHONE = matchMedia("(pointer: coarse)").matches;
const SMALL = "onnx-community/whisper-base_timestamped"; // light enough for a phone
const BETTER = "onnx-community/whisper-small_timestamped";

// What the owner reads before a clip or a file goes. The page may add videos to the channel, but not take one away.
export const deleteText = (file) => `<p>It leaves your page now, and links to it stop working here. It stays in your Google Drive trash for 30 days, so you can still get it back.</p>${postId(file) ? `<p id="onyoutube"><strong>The video on YouTube stays up.</strong> Anyone with its YouTube link can still watch it. To take that down too, <a href="https://studio.youtube.com/video/${escapeHtml(postId(file))}/edit" target="_blank" rel="noopener">open it in YouTube Studio</a> and delete it there.</p>` : ""}`;

// Files that wait for the owner's yes. can: whether they can still be left out.
export const waitingHtml = (files, can = true) => files.map((file, i) => `<div class="sending"><strong>${escapeHtml(file.name)}</strong><div class="tail"><span>${sizeText(file)}</span>${can ? `<button type="button" data-leave="${i}" aria-label="Leave out ${escapeHtml(file.name)}">Leave out</button>` : ""}</div></div>`).join("");
export const putText = (files) => (files.length > 1 ? `Put ${files.length} files on my page` : "Put it on my page");

// page: what app.mjs lends to these sheets.
export function makeTools(page) {
  const { cfg, owner, visitors, openSheet, closeSheet, leave, toast, reload } = page;

  // then: what the owner wanted to do before being asked to sign in.
  function signInSheet(then) {
    const { title, text, press } = {
      pc: { title: "One moment", text: "Checking this browser.", press: "Try again" },
      phone: { title: "Is it you?", text: "Face ID opens the buttons only you have.", press: "Use Face ID" },
      google: { title: "Sign in", text: "Sign in with the Google account your clips are in. This page can only touch files it added, or your OBS uploader did.", press: "Continue with Google" },
    }[owner.by];
    const sheet = openSheet(title, `<p>${text} <a href="privacy.html">Privacy</a></p><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="enter" disabled>${press}</button></div>${owner.by === "google" ? "" : `<div class="ends">${KEYS}</div>`}`);
    const button = sheet.querySelector("#enter");
    button.hidden = owner.by === "pc"; // there is nothing to press unless it fails
    const problem = (error) => {
      console.error(error);
      const keys = owner.wantsKeys(error);
      sheet.querySelector("h2").textContent = keys ? "Check your devices" : "That didn't work";
      sheet.querySelector("p").hidden = true;
      sheet.querySelector(".bad").textContent = inWords(error);
      sheet.querySelector(".act").innerHTML = keys ? '<a class="pill w press" href="keys/" target="_blank">Your devices</a>' : "";
      if (keys) sheet.querySelector(".act + .ends").replaceChildren(button);
      else sheet.querySelector(".act").append(button);
      button.textContent = keys ? "Try again" : press;
      button.className = keys ? "out" : "pill w press";
      button.hidden = button.disabled = false;
    };
    const enter = async (asked) => {
      button.disabled = sheet.saving = true; // Google is asked after Face ID, and a tap beside the sheet doesn't cut that off
      button.textContent = "One moment";
      sheet.querySelector(".bad").textContent = "";
      try {
        await owner.signIn();
        page.changed();
        if (!sheet.isConnected) return;
        closeSheet();
        if (then) then();
        else toast(owner.by === "google" ? "Signed in" : "You're in");
      } catch (error) {
        sheet.saving = false;
        button.textContent = press;
        // Phones may refuse Face ID without a tap, so the first try fails quietly and leaves the button.
        if (asked || error.code !== "cancelled") return problem(error);
        button.disabled = false;
        owner.prepare().catch(() => {});
      }
    };
    button.onclick = () => enter(true);
    if (owner.by === "google") owner.prepare().then(() => (button.disabled = false), problem);
    else enter(false);
  }
  const signedIn = (then) => (owner.signedIn() ? then() : signInSheet(then));

  /* ---- adding ---- */
  const sending = []; // { file, part, state, why, id, stop }
  let awake;
  const working = () => sending.some((one) => one.state === "waits" || one.state === "goes");
  // A phone that locks its screen stops the upload.
  const stayAwake = async () => {
    if (working()) awake ??= await navigator.wakeLock?.request("screen").catch(() => undefined);
    else {
      awake?.release();
      awake = undefined;
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    awake = undefined; // the phone lets go of it when the page is out of sight
    stayAwake();
  });
  addEventListener("beforeunload", (event) => working() && event.preventDefault());

  const rowText = (one) => ({
    waits: "Waiting",
    goes: one.part < 1 ? `${Math.floor(one.part * 100)}% of ${sizeText(one.file)}` : "Finishing",
    done: one.words ? `On your page. ${one.words}` : "On your page",
    failed: one.why,
  })[one.state];
  function drawRows() {
    for (const one of sending) one.changed?.();
    const place = document.getElementById("sending");
    if (!place) return;
    if (place.children.length !== sending.length) {
      place.innerHTML = sending.map((one, i) => `<div class="sending"><strong>${escapeHtml(one.file.name)}</strong><div class="line"><i></i></div><div class="tail"><span></span><button type="button" data-row="${i}"></button></div></div>`).join("");
    }
    [...place.children].forEach((row, i) => {
      const one = sending[i];
      row.querySelector("i").style.transform = `scaleX(${one.state === "done" ? 1 : one.part})`;
      row.querySelector("span").textContent = rowText(one);
      const button = row.querySelector("button");
      button.textContent = { waits: "Stop", goes: "Stop", failed: "Try again" }[one.state] ?? "";
      button.hidden = one.state === "done";
    });
  }
  let busy = false;
  async function sendNext() {
    if (busy) return;
    busy = true;
    stayAwake();
    for (let one; (one = sending.find((some) => some.state === "waits")); ) {
      if (PHONE) {
        await afterFitting();
        if (one.state !== "waits") continue;
      }
      one.state = "goes";
      one.stop = new AbortController();
      drawRows();
      try {
        one.id = await owner.upload(one.file, (part) => {
          one.part = part;
          drawRows();
        }, one.stop.signal, one.into);
        one.state = "done";
        toast(`${one.file.name} is on your page`);
        await reload().catch(() => {});
        if (one.file.type.startsWith("video/")) page.learnGlow(one.id, one.file).finally(() => addWords(one)); // one after the other: both need memory
      } catch (error) {
        console.error(error);
        one.state = "failed";
        one.why = one.stop.signal.aborted ? "Stopped" : inWords(error);
      }
      drawRows();
    }
    busy = false;
    stayAwake();
  }
  // The same line-up for the clip fitter. Gives what a row holds: { file, part, state, why, id, words }.
  // A clip that is on the page already isn't sent twice. It gets its subtitles, if it has none.
  // into: the empty entry that is on the page for it.
  function send(file, changed, into) {
    const one = { file, part: 0, state: "waits", changed, into };
    sending.push(one);
    const twin = page.twin(file);
    if (twin) {
      Object.assign(one, { id: twin.id, part: 1, state: "done", words: "It was there already." });
      setTimeout(drawRows);
      page.learnGlow(twin.id, file).finally(() => page.textOf(twin) || addWords(one));
      return one;
    }
    drawRows();
    sendNext();
    return one;
  }
  // A clip that is on the page already can lack its light still. This file of it is at hand.
  const relight = (file) => page.learnGlow(page.twin(file).id, file);
  // Gives the id of the new entry, or nothing when the clip itself is on the page already.
  const begin = (file, post, tubed) => (page.twin(file) ? undefined : owner.begin(file, post, tubed));
  function halt(one) {
    if (one.state === "waits") Object.assign(one, { state: "failed", why: "Stopped" });
    else one.stop?.abort();
    drawRows();
  }
  function again(one) {
    one.state = "waits";
    drawRows();
    sendNext();
  }
  // A new clip gets its subtitles by itself, from the file that is still at hand. Nobody speaks: no subtitles.
  async function addWords(one) {
    const tell = (words) => {
      one.words = words;
      drawRows();
    };
    try {
      const lines = await listen(atHand(one.file), "", (text) => tell(`${text}${text.endsWith(".") ? "" : "."}`), new AbortController().signal);
      if (!lines.length) return tell("No speech, so no subtitles.");
      if (page.textOf({ id: one.id }) || (await wordsNow({ id: one.id }))) return tell("Subtitles added."); // the owner wrote some meanwhile
      await wroteHeard({ id: one.id }, lines);
      tell("Subtitles added.");
      await reload().catch(() => {});
    } catch (error) {
      console.error(error);
      tell("No subtitles could be made.");
    }
  }
  // Everybody can see what is on the page, so a file only goes there after a press. Gives the rows.
  function putFiles(files, changed) {
    const rows = files.map((file) => ({ file, part: 0, state: "waits", changed }));
    sending.push(...rows);
    drawRows();
    sendNext();
    return rows;
  }
  let asking = null; // { sheet, files } while files wait for that press. A sheet that is closed forgets them.
  const waiting = () => (asking?.sheet.isConnected ? asking.files : []);
  // Signs in first where that is needed. The files stay known meanwhile: another one can be dropped on the sign-in too.
  function keeping(files, then) {
    let went = false;
    signedIn(() => {
      went = true;
      then();
    });
    if (went) return;
    asking = { sheet: document.getElementById("sheet").firstChild, files };
    asking.sheet.unsaved = () => files.length > 0;
  }
  const addFiles = (files) => addSheet([...waiting(), ...files]);
  // Videos go on to the question of where they are going; anything else waits here for a yes.
  function addSheet(files = []) {
    const sheet = openSheet("Add clips or files", `<div class="drop"><p class="wide"><strong>Drop your videos here</strong></p><button type="button" class="pill w press" id="choose">Choose files</button></div><p>${owner.known() ? "Each video is compressed on this device and goes to your YouTube. The original is kept in your Drive. " : ""}Anyone with your page can see what you put on it.</p><div id="waiting"></div><div id="sending"></div><div id="later"></div><input type="file" id="pick" multiple tabindex="-1" aria-hidden="true">${owner.signedIn() ? `<div class="ends">${owner.by === "google" ? "" : KEYS}<button type="button" class="out" id="out">${owner.by === "google" ? "Sign out on this device" : "Hide my buttons here"}</button></div>` : ""}`);
    drawRows();
    page.showLater(sheet.querySelector("#later"));
    asking = { sheet, files };
    sheet.unsaved = () => files.length > 0;
    const ask = () => {
      const place = sheet.querySelector("#waiting");
      place.innerHTML = files.length ? `<h3>Not on your page yet</h3>${waitingHtml(files)}<div class="act"><button type="button" class="pill w press" id="put">${putText(files)}</button></div>` : "";
      sheet.querySelector("#choose").classList.toggle("w", !files.length);
      if (!files.length) return;
      place.querySelector("#put").onclick = () => keeping(files, () => {
        addSheet();
        putFiles(files);
      });
      for (const button of place.querySelectorAll("[data-leave]")) button.onclick = () => {
        files.splice(button.dataset.leave, 1);
        ask();
        (place.querySelector("[data-leave]") ?? sheet.querySelector("#choose")).focus();
      };
    };
    ask();
    const out = sheet.querySelector("#out");
    if (out) out.onclick = () => {
      if (working()) return toast("Wait until your files are up");
      owner.signOut();
      closeSheet();
      page.changed();
      toast(owner.by === "google" ? "Signed out" : "Hidden. Open ?owner to get them back");
    };
    const pick = sheet.querySelector("#pick");
    sheet.querySelector("#choose").onclick = () => pick.click();
    pick.onchange = (event) => {
      const files = [...event.target.files];
      event.target.value = "";
      page.take(files);
    };
    sheet.querySelector("#sending").onclick = (event) => {
      const one = sending[event.target.dataset.row];
      if (!one) return;
      if (one.state === "failed") {
        const files = waiting();
        keeping(files, () => {
          addSheet(files);
          again(one);
        });
      } else halt(one);
    };
  }

  /* ---- deleting ---- */
  const byHand = (file, words = "so this page can't change it.") => (owner.can(file.id) ? "" : `<p class="note bad">This one was added in Drive by hand, ${words}</p>`);
  const deleteSheet = (file) => signedIn(() => {
    const clip = String(file.mimeType).startsWith("video/");
    const name = clip ? clipText(file).title : file.name;
    const sheet = openSheet(`Delete "${name}"?`, `${owner.can(file.id) ? deleteText(file) : byHand(file)}<p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="keep">Keep it</button><button type="button" class="pill press" id="gone">Delete</button></div>`);
    const gone = sheet.querySelector("#gone");
    gone.disabled = !owner.can(file.id);
    sheet.querySelector("#keep").onclick = closeSheet;
    gone.onclick = async () => {
      gone.disabled = true;
      try {
        // As Drive has them now: another device may have made one. On its own such a file shows nowhere.
        const named = (name, ...known) => owner.beside(name, known.filter(Boolean).map((one) => one.id)).catch(() => known);
        const beside = [...(await named(subtitlesName(file.id), page.textOf(file))), ...(await named(notesName(file.id), ...page.notesOf(file))), ...(await named(glowName(file.id))), ...(await named(coverName(file.id))), page.linkOf(file)];
        await owner.trash(file.id);
        if (visitors.on) visitors.settle([{ item: file.id }]).catch(console.error); // closed ones too: their comments were only hidden
        page.gone(file.id);
        for (const one of beside) if (one) await owner.trash(one.id).catch(() => {});
        closeSheet();
        toast("Moved to your Drive trash");
        await reload().catch(console.error);
      } catch (error) {
        console.error(error);
        if (!sheet.isConnected) return toast(inWords(error));
        sheet.querySelector("[role=alert]").textContent = inWords(error);
        gone.disabled = false;
      }
    };
  });

  /* ---- subtitles ---- */
  // Where a clip's bytes come from: Drive, or a file on this device.
  const inDrive = (file, signal) => ({
    size: Number(file.size),
    // First the way the player goes: what this browser has kept of the clip doesn't come from Drive again. Then as the owner.
    async read(start, end) {
      await settled();
      const Range = `bytes=${start}-${end - 1}`;
      let answer = await fetch(addressOf(cfg, file), { headers: { Range }, signal });
      if (answer.status !== 206) answer = await fetch(videoUrl(cfg, file.id), { headers: { Range, ...(await owner.pass(file.id)) }, signal });
      if (answer.status !== 206) throw Object.assign(new Error("Google Drive won't hand over this clip right now, so nobody can listen to it. Use the file on this device, or try again tomorrow."), { plain: true, held: true });
      return new Uint8Array(await answer.arrayBuffer());
    },
  });
  const atHand = (file) => ({ size: file.size, read: async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer()) });

  // One clip at a time: the speech model needs a lot of memory.
  let heardAll = Promise.resolve();
  // Not while a copy is being made either.
  const listen = (from, language, tell, signal) => {
    if (copying()) tell("Subtitles come after the copy");
    return (heardAll = heardAll.catch(() => {}).then(() => whenQuiet((room) => hear(from, language, tell, signal, room))));
  };
  // Gives lines { from, to, text } from what is said in the clip. Everything happens in this browser.
  async function hear({ size, read: get }, language, tell, signal, room) {
    const go = () => {
      if (signal.aborted || room.aborted) throw new Error("closed");
    };
    const read = (start, end) => (go(), get(start, end));
    go();
    tell("Getting the sound");
    const track = soundTrack(await readIndex(read, size));
    if (!track) throw Object.assign(new Error("This clip has no sound this page can read."), { plain: true });
    const sound = await samples(await readSound(read, track, (part) => tell(`Getting the sound, ${Math.round(part * 100)}%`)));
    const length = sound.length / 16000;
    go();
    tell("Getting the speech model");
    const worker = new Worker(new URL("./listen.js?10", import.meta.url), { type: "module" });
    try {
      return await new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("closed")), { once: true });
        room.addEventListener("abort", () => {
          tell("Subtitles come after the copy");
          reject(new Error("a copy goes first"));
        }, { once: true });
        worker.onerror = () => reject(new Error("the speech model did not start"));
        worker.onmessage = ({ data }) => {
          if (data.step === "model") tell(`Getting the speech model, ${Math.round(data.got / 1e6)} of ${Math.round(data.of / 1e6)} MB. Only the first time.`);
          if (data.step === "listen") tell("Listening");
          if (data.step === "failed") reject(new Error(data.why));
          if (data.step === "done") resolve(tidy(phrases(data.words), length));
        };
        worker.postMessage({ sound, language, model: PHONE ? SMALL : BETTER }, [sound.buffer]);
      });
    } finally {
      worker.terminate(); // gives the memory back
    }
  }

  const heardHere = new Map(); // id of a subtitles file: what the machine wrote there on this visit
  async function wroteHeard(file, lines, had) {
    const id = await owner.saveSubtitles(subtitlesName(file.id), toVtt(lines), had);
    heardHere.set(id, toVtt(lines));
    page.wroteWords(file, id, lines);
  }

  /* ---- subtitles at one tap ---- */
  const nowMaking = new Set();
  // Gives lines, or null when it was stopped. from: { size, read } of the clip.
  async function makeLines(file, from) {
    if (nowMaking.has(file.id)) return toast("Still listening");
    if (!owner.signedIn()) return signInSheet(() => makeLines(file, from));
    nowMaking.add(file.id);
    page.busy(file);
    const had = page.textOf(file)?.id;
    try {
      const { signal } = new AbortController();
      const lines = await listen(from ?? inDrive(file, signal), "", toast, signal);
      if (lines.length) {
        // The owner may have written some meanwhile, here or on another device.
        if ((await wordsNow(file))?.id === had) await wroteHeard(file, lines, had);
        await reload().catch(console.error); // they are safe, also when the list doesn't come
      }
      toast(lines.length ? "Subtitles added" : "Nobody speaks in this clip");
    } catch (error) {
      console.error(error);
      if (error.held) heldSheet(file);
      else toast(error.plain ? error.message : "No subtitles could be made");
    } finally {
      nowMaking.delete(file.id);
      page.busy(file);
    }
  }
  // Drive says no for a day when a clip was loaded too often. The file it came from does as well.
  function heldSheet(file) {
    const sheet = openSheet("Drive holds this clip back", `<p>It was loaded too often, so Google doesn't hand it over for a while, and there is nothing to listen to. If you still have the clip on this device, choose it. It isn't uploaded again.</p><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="here">Choose the file</button></div>`);
    sheet.querySelector("#here").onclick = () => fileFor(file, (text) => (sheet.querySelector("[role=alert]").textContent = text), (one) => {
      closeSheet();
      makeLines(file, atHand(one));
    });
  }
  function fileFor(file, wrong, then) {
    askFiles({ accept: "video/*" }, ([one]) => {
      if (one.size !== Number(file.size)) return wrong(`That's another video. This clip has ${sizeText(file)}, that file ${sizeText(one)}.`);
      then(one);
    });
  }

  /* ---- everything about one clip that only the owner changes ---- */
  // Beside the clip, which can play meanwhile. Links go by the clip's id, so a new title breaks none.
  // ready: called when it is there.
  const clipSheet = (file, ready) => signedIn(async () => {
    const moment = () => Math.round(page.time() * 10) / 10;
    let at = moment(); // where a new comment goes: with the clip, until its first letter is typed
    const { name, title: shown } = clipText(file);
    const own = owner.can(file.id);
    let post = postId(file); // as this sheet shows it: one that comes from YouTube while it is open isn't in its field
    const row = ({ at: when, text }) => `<div><input type="text" aria-label="Time" value="${clockText(when)}${when % 1 ? `.${Math.round((when % 1) * 10)}` : ""}"><input type="text" aria-label="Comment" value="${escapeHtml(text)}" maxlength="${COMMENT}"><button type="button" class="press" aria-label="Remove">${icon("x")}</button></div>`;
    const sheet = openSheet("Edit this clip", `<form>${byHand(file, "so its title and deleting it are for Drive. The rest works here.")}<label for="called">Title</label><input type="text" id="called"${own ? "" : " disabled"} value="${escapeHtml(name)}" placeholder="${escapeHtml(shown)}" maxlength="90" autocomplete="off" enterkeyhint="done">
<label for="said-note">Note under the title</label><input type="text" id="said-note" maxlength="${NOTE}" autocomplete="off" enterkeyhint="done" disabled>
<label for="fresh">Comment at <span id="when-fresh">${clockText(at)}</span></label><input type="text" id="fresh" placeholder="What happens here" maxlength="${COMMENT}" autocomplete="off" enterkeyhint="done" disabled>
<div class="talks"></div>
${openHtml()}
<details class="extra" id="words"><summary>Subtitles</summary><textarea id="draft" aria-label="Subtitles" spellcheck="false" placeholder="0:03.2 what was said" disabled></textarea>
<div class="row"><select id="tongue" aria-label="Language spoken"><option value="">Find the language</option><option value="id">Indonesian</option><option value="en">English</option></select><button type="button" class="pill press" id="listen" disabled>Write from speech</button></div>
<button type="button" class="out" id="here" hidden>Use the file on this device</button>
<p class="note" id="step" role="status">One line each: when it starts, then the words.</p><p class="note">The clip is at <b id="spot">${short(at)}</b>.</p></details>
<details class="extra"><summary>YouTube link</summary><input aria-label="YouTube link" type="text" id="tied" inputmode="url" value="${post ? `https://youtu.be/${post}` : ""}" placeholder="https://youtu.be/" autocomplete="off"></details>
<p class="note bad" role="alert"></p>
<div class="act"><button type="submit" class="pill w press" id="keep">Save</button><button type="button" class="pill press" id="send">${post ? "Copy for another app" : `${icon("up")}Compress and post`}</button></div><div class="ends"><button type="button" class="out" id="gone">Delete clip</button></div></form>`, true);
    ready();
    const $ = (id) => sheet.querySelector(`#${id}`);
    const alert = (text) => (sheet.querySelector("[role=alert]").textContent = text);
    const closed = new AbortController();
    new MutationObserver((_, watcher) => {
      if (sheet.isConnected) return;
      watcher.disconnect();
      clearInterval(clock);
      closed.abort();
    }).observe(document.getElementById("sheet"), { childList: true });
    const put = (place, text) => place.textContent !== text && (place.textContent = text);
    const clock = setInterval(() => {
      const now = moment();
      put($("spot"), short(now));
      if (!$("fresh").value) put($("when-fresh"), clockText((at = now)));
    }, 200);
    $("words").ontoggle = () => $("words").open && (sheet.firstChild.scrollTop += $("words").getBoundingClientRect().top - sheet.firstChild.getBoundingClientRect().top - 14);
    $("draft").oninput = () => page.preview(file, fromDraft($("draft").value, heard));
    if ($("public")) $("public").onchange = () => changed(sheet.querySelector("form"));
    $("gone").onclick = () => leave(() => deleteSheet(file));
    sheet.querySelector(".talks").onclick = (event) => {
      const row = event.target.closest("button")?.parentNode;
      if (!row) return;
      changed(row.parentNode);
      row.remove();
    };

    // What is there is read before anything can be written over it. What didn't load stays shut, and as it is.
    let notes = null;
    let before = null;
    let heard = [];
    const failed = (what) => (error) => {
      if (closed.signal.aborted) return;
      console.error(error);
      alert(`The ${what} did not load, so you can't change them now. The rest can be saved.`);
    };
    const loading = Promise.all([
      notesNow(file).then((got) => {
        notes = got.notes;
        $("said-note").value = notes.note;
        sheet.querySelector(".talks").innerHTML = notes.comments.map(row).join("");
        $("said-note").disabled = $("fresh").disabled = false;
        if ($("public")) Object.assign($("public"), { checked: Boolean(notes.open), disabled: false });
      }).catch(failed("note and comments")),
      page.linesOf(file).then((got) => {
        before = heard = got;
        $("draft").value = toDraft(before);
        $("draft").disabled = $("listen").disabled = false;
      }).catch(failed("subtitles")),
    ]);

    let from; // the clip's own file, where Drive holds it back
    $("here").onclick = () => fileFor(file, alert, (one) => {
      from = atHand(one);
      $("listen").click();
    });
    $("listen").onclick = async () => {
      if ($("draft").value.trim() && $("listen").dataset.sure !== "yes") {
        $("listen").dataset.sure = "yes";
        $("listen").textContent = "Replace these?";
        return;
      }
      $("listen").disabled = $("keep").disabled = $("send").disabled = true;
      alert("");
      const tell = (text) => ($("step").textContent = text);
      try {
        const lines = await listen(from ?? inDrive(file, closed.signal), $("tongue").value, tell, closed.signal);
        heard = lines;
        if (lines.length) {
          $("draft").value = toDraft(lines);
          changed($("draft"));
        }
        tell(lines.length ? "Check the words: game noise and slang can come out wrong. Then save." : "No speech found in this clip.");
      } catch (error) {
        if (closed.signal.aborted) return;
        console.error(error);
        tell("");
        $("here").hidden = !error.held;
        alert(error.plain ? error.message : "The words could not be read from this clip. Try again, or type them.");
      }
      $("listen").dataset.sure = "";
      $("listen").textContent = "Write from speech";
      $("listen").disabled = $("keep").disabled = $("send").disabled = false;
    };

    // The steps that saving takes: one for each thing that was changed. A text says what is wrong instead.
    function changes() {
      const steps = [];
      const title = $("called").value.trim();
      const link = $("tied").value.trim();
      const tied = videoIn(link);
      if (link && !tied) return "That isn't the address of a YouTube video.";
      if (notes) {
        const comments = [...sheet.querySelectorAll(".talks>div")].map((one) => ({ at: secondsOf(one.children[0].value), text: one.children[1].value }));
        if (comments.some((one) => !(one.at >= 0))) return "Write the time of a comment like 0:07.";
        const next = tidyNotes({ note: $("said-note").value, comments: [...comments, { at, text: $("fresh").value }], open: notes.open });
        if (JSON.stringify(next) !== JSON.stringify(tidyNotes(notes))) steps.push(async () => {
          await saveNotes(file, (now) => changeNotes(now, notes, next));
          notes = next; // as this sheet has it: what another device added isn't in its rows
        });
      }
      if (tied !== post) steps.push(async () => {
        await owner.tie(file.id, tied, page.linkOf(file), page.barsText(file));
        post = tied;
      });
      if (own && title !== name) steps.push(() => owner.rename(file.id, nameFor(file, title)));
      if (before) {
        const bad = badRows($("draft").value);
        if (bad.length) {
          $("words").open = true;
          return `Start each line with its time, as in 0:03.2. This one has none: "${bad[0].slice(0, 40)}"`;
        }
        const lines = fromDraft($("draft").value, heard);
        if ($("draft").value !== toDraft(before) && toVtt(lines) !== toVtt(before)) steps.push(async () => { // after the others: these can be refused
          const text = await wordsNow(file);
          const there = text ? fromVtt(text.text) : [];
          if (toVtt(there) !== toVtt(before) && toVtt(there) !== heardHere.get(text?.id)) { // the owner's go over the machine's, which came while this was open
            page.wroteWords(file, text?.id, there); // or the panel would open with the old ones again
            reload().catch(console.error); // Drive can take its time for that, and the answer here is known
            throw Object.assign(new Error("The subtitles weren't saved, because they were changed on another device. Copy what you wrote, close this, open it again and paste it."), { plain: true });
          }
          if (!lines.length && text) await owner.trash(text.id);
          page.wroteWords(file, lines.length ? await owner.saveSubtitles(subtitlesName(file.id), toVtt(lines), text?.id) : undefined, lines);
          before = lines;
        });
      }
      const wanted = $("public")?.checked;
      if (notes && $("public") && wanted !== Boolean(notes.open)) steps.push(async () => { // last: it needs the other server, and the rest is safe by then
        await setOpen(file, wanted);
        notes = tidyNotes({ ...notes, open: wanted });
      });
      return steps;
    }
    // Gives whether everything is safe.
    let busy = false; // a second press while it still loads would save everything twice
    async function save() {
      if (busy) return;
      busy = true;
      return saved().finally(() => (busy = false));
    }
    async function saved() {
      await loading;
      const steps = changes();
      if (typeof steps === "string") return alert(steps);
      if (!steps.length) return true;
      $("keep").disabled = $("send").disabled = sheet.saving = true;
      alert("");
      try {
        for (const step of steps) await step();
        toast("Saved");
        await reload().catch(console.error); // it is safe, also when the list doesn't come
        return true;
      } catch (error) {
        console.error(error);
        if (!sheet.isConnected) return void toast(inWords(error));
        alert(inWords(error));
        $("keep").disabled = $("send").disabled = false;
      } finally {
        sheet.saving = false;
      }
    }
    sheet.querySelector("form").onsubmit = async (event) => {
      event.preventDefault();
      if ((await save()) && sheet.isConnected) closeSheet();
    };
    $("send").onclick = async () => {
      if ((await save()) && sheet.isConnected) page.pass(file);
    };
  });
  // A clip's subtitles as Drive holds them now: { id, text }, the ones the page shows when there are two.
  async function wordsNow(file) {
    const known = page.textOf(file)?.id;
    const there = await owner.beside(subtitlesName(file.id), known ? [known] : []);
    return there.find(({ id }) => id === known) ?? there.at(-1);
  }
  // A clip's note and comments as Drive holds them now, and the files they are in.
  async function notesNow(file) {
    const there = await owner.beside(notesName(file.id), page.notesOf(file).map((one) => one.id));
    return { there, notes: joinNotes(there.map((one) => readNotes(one.text))) };
  }
  // Every change to a clip's note and comments, one after the other. change gets them as Drive holds them now and gives
  // what they should be, because another device may have written since this page last looked.
  let writing = Promise.resolve();
  function saveNotes(file, change) {
    const mine = writing.then(async () => {
      const { there: [keeper, ...spare], notes: now } = await notesNow(file);
      const next = tidyNotes(change(now));
      const some = next.note || next.comments.length || next.open;
      if (!spare.length && JSON.stringify(next) === JSON.stringify(now)) {
        page.wrote(file, keeper?.id, now);
        return now;
      }
      const id = some ? await owner.saveSubtitles(notesName(file.id), JSON.stringify(next), keeper?.id, "application/json") : undefined;
      if (!some && keeper) await owner.trash(keeper.id);
      page.wrote(file, id, next);
      // Their words are in the first one now. What was taken out would come back with one that stays, so that isn't saved yet.
      const less = next.note !== now.note || next.open !== now.open || JSON.stringify(changeNotes(next, { comments: [] }, { comments: now.comments })) !== JSON.stringify(next);
      for (const one of spare) await owner.trash(one.id).catch((error) => {
        console.error(error);
        if (less) throw error;
      });
      const bars = !file.properties?.bars && owner.can(file.id) && page.barsText(file);
      if (bars) await owner.note(file.id, { bars }).catch(() => {}); // the play bar's shape, for whoever only sees YouTube
      return next;
    });
    writing = mine.catch(() => {});
    return mine;
  }
  // A comment from the player itself.
  const addComment = (file, comment) => saveNotes(file, (now) => withComment(now, comment));

  /* ---- comments by visitors: whether a clip or beat takes them ---- */
  // The comments server has the last word, so it goes first. The small file beside the clip only tells the page to ask it.
  async function setOpen(file, wanted) {
    await visitors.open(file.id, wanted);
    await saveNotes(file, (now) => ({ ...now, open: wanted }));
  }
  const openHtml = (on = false, ready = false) => (visitors.on ? `<label class="tick switch"><input type="checkbox" role="switch" id="public"${on ? " checked" : ""}${ready ? "" : " disabled"}><span>Make comments public<small>Anyone can write here, without a name. Remove any you like.</small></span></label>` : "");

  const tie = async (id, post, video, tubed) => {
    if (video && !page.barsText({ id })) await page.learnShape({ id }, atHand(video));
    await owner.tie(id, post, page.linkOf({ id }), page.barsText({ id }), tubed);
  };
  return { signedIn, addComment, setOpen, openHtml, saveNotes, inWords, signInSheet: () => signInSheet(), makeLines: (file) => makeLines(file), making: (file) => nowMaking.has(file.id), tie, inDrive, fileFor, send, relight, begin, again, halt, addSheet, addFiles, putFiles, waiting, deleteSheet, clipSheet };
}
