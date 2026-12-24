// The owner's sheets: sign in, add, edit, delete. Loaded only in the owner's browser.
import { clipText, escapeHtml, postId, sizeText, videoUrl } from "./clips.mjs";
import { clockText, icon } from "./glass.mjs";
import { nameFor } from "./owner.mjs";
import { addressOf, readIndex, settled } from "./player.mjs";
import { readSound, samples, soundTrack } from "./sound.mjs";
import { COMMENT, NOTE, notesName, secondsOf, tidyNotes } from "./notes.mjs";
import { videoIn } from "./tube.mjs";
import { badRows, fromDraft, phrases, subtitlesName, tidy, toDraft, toVtt } from "./subtitles.mjs";

const inWords = (error) => (error?.plain ? error.message : "That didn't work. Check your connection and try again.");
const KEYS = '<a class="out" href="keys/" target="_blank">Your devices</a>'; // where the iPhone and the PC are let in
const PHONE = matchMedia("(pointer: coarse)").matches;
const SMALL = "onnx-community/whisper-base_timestamped"; // light enough for a phone
const BETTER = "onnx-community/whisper-small_timestamped";

// page: what app.mjs lends to these sheets.
export function makeTools(page) {
  const { cfg, owner, openSheet, closeSheet, toast, reload } = page;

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
      button.disabled = true;
      sheet.querySelector(".bad").textContent = "";
      try {
        await owner.signIn();
        page.changed();
        if (!sheet.isConnected) return;
        closeSheet();
        if (then) then();
        else toast(owner.by === "google" ? "Signed in" : "You're in");
      } catch (error) {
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
      one.state = "goes";
      one.stop = new AbortController();
      drawRows();
      try {
        one.id = await owner.upload(one.file, (part) => {
          one.part = part;
          drawRows();
        }, one.stop.signal);
        one.state = "done";
        toast(`${one.file.name} is on your page`);
        await reload().catch(() => {});
        if (one.file.type.startsWith("video/")) addWords(one);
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
  function send(file, changed) {
    const one = { file, part: 0, state: "waits", changed };
    sending.push(one);
    const twin = page.twin(file);
    if (twin) {
      Object.assign(one, { id: twin.id, part: 1, state: "done", words: "It was there already." });
      setTimeout(drawRows);
      if (!page.textOf(twin)) addWords(one);
      return one;
    }
    drawRows();
    sendNext();
    return one;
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
      await owner.saveSubtitles(subtitlesName(one.id), toVtt(lines));
      tell("Subtitles added.");
      await reload().catch(() => {});
    } catch (error) {
      console.error(error);
      tell("No subtitles could be made.");
    }
  }
  const addFiles = (files) => signedIn(() => {
    for (const file of files) sending.push({ file, part: 0, state: "waits" });
    addSheet();
    sendNext();
  });
  // Videos go on to the question of where they are going; anything else goes on the page.
  function addSheet() {
    const sheet = openSheet("Add clips or files", `<div class="drop"><button type="button" class="pill w press" id="choose">Choose files</button><p class="wide">or drop them anywhere on this page</p></div><p>Anyone with your page can see what you put on it. Keep the page open until it's done.</p>${owner.known() ? "<p>Clips you put in this page's Drive folder are on the page by themselves. Open one and press Compress and post to send it to YouTube, TikTok or Instagram.</p>" : ""}<div id="sending"></div><input type="file" id="pick" multiple tabindex="-1" aria-hidden="true">${owner.signedIn() ? `<div class="ends">${owner.by === "google" ? "" : KEYS}<button type="button" class="out" id="out">${owner.by === "google" ? "Sign out on this device" : "Hide my buttons here"}</button></div>` : ""}`);
    drawRows();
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
        signedIn(() => {
          addSheet();
          again(one);
        });
      } else if (one.state === "waits") {
        one.state = "failed";
        one.why = "Stopped";
      } else {
        one.stop?.abort();
      }
      drawRows();
    };
  }

  /* ---- deleting ---- */
  const byHand = (file, words = "so this page can't change it.") => (owner.can(file.id) ? "" : `<p class="note bad">This one was added in Drive by hand, ${words}</p>`);
  const deleteSheet = (file) => signedIn(() => {
    const clip = String(file.mimeType).startsWith("video/");
    const name = clip ? clipText(file).title : file.name;
    const sheet = openSheet(`Delete "${name}"?`, `<p>It leaves your page now, and links to it stop working here. It stays in your Google Drive trash for 30 days, so you can still get it back.</p>${byHand(file)}<p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="keep">Keep it</button><button type="button" class="pill press" id="gone">Delete</button></div>`);
    const gone = sheet.querySelector("#gone");
    gone.disabled = !owner.can(file.id);
    sheet.querySelector("#keep").onclick = closeSheet;
    gone.onclick = async () => {
      gone.disabled = true;
      try {
        const beside = [page.textOf(file), page.notesOf(file), page.linkOf(file)];
        await owner.trash(file.id);
        for (const one of beside) if (one && owner.can(one.id)) await owner.trash(one.id).catch(() => {}); // on its own it shows nowhere
        closeSheet();
        toast("Moved to your Drive trash");
        await reload();
      } catch (error) {
        console.error(error);
        if (!sheet.isConnected) return toast(inWords(error));
        sheet.querySelector("[role=alert]").textContent = inWords(error);
        gone.disabled = false;
      }
    };
  });

  /* ---- title and subtitles ---- */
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
  const listen = (...about) => (heardAll = heardAll.catch(() => {}).then(() => hear(...about)));
  // Gives lines { from, to, text } from what is said in the clip. Everything happens in this browser.
  async function hear({ size, read }, language, tell, signal) {
    if (signal.aborted) throw new Error("closed");
    tell("Getting the sound");
    const track = soundTrack(await readIndex(read, size));
    if (!track) throw Object.assign(new Error("This clip has no sound this page can read."), { plain: true });
    const sound = await samples(await readSound(read, track, (part) => tell(`Getting the sound, ${Math.round(part * 100)}%`)));
    const length = sound.length / 16000;
    tell("Getting the speech model");
    const worker = new Worker(new URL("./listen.js?10", import.meta.url), { type: "module" });
    try {
      return await new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("closed")), { once: true });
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

  /* ---- subtitles at one tap ---- */
  const nowMaking = new Set();
  // Gives lines, or null when it was stopped. from: { size, read } of the clip.
  async function makeLines(file, from) {
    if (nowMaking.has(file.id)) return toast("Still listening");
    if (!owner.signedIn()) return signInSheet(() => makeLines(file, from));
    nowMaking.add(file.id);
    page.busy(file);
    try {
      const { signal } = new AbortController();
      const lines = await listen(from ?? inDrive(file, signal), "", toast, signal);
      if (lines.length) {
        await owner.saveSubtitles(subtitlesName(file.id), toVtt(lines), page.textOf(file)?.id);
        await reload();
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
    const input = Object.assign(document.createElement("input"), { type: "file", accept: "video/*" });
    input.onchange = () => {
      const [one] = input.files;
      if (!one) return;
      if (one.size !== Number(file.size)) return wrong(`That's another video. This clip has ${sizeText(file)}, that file ${sizeText(one)}.`);
      then(one);
    };
    input.click();
  }

  const clipSheet = (file) => signedIn(async () => {
    const { name } = clipText(file);
    const at = page.time();
    const sheet = openSheet("Edit this clip", `${byHand(file, "so its title and deleting it are for Drive. Subtitles and the YouTube link work here.")}<label for="called">Title</label><input type="text" id="called"${owner.can(file.id) ? "" : " disabled"} value="${escapeHtml(name)}" placeholder="${escapeHtml(clipText(file).title)}" maxlength="90" autocomplete="off">
<label for="draft">Subtitles</label><textarea id="draft" spellcheck="false" placeholder="0:03.2 what was said"></textarea>
<div class="row"><select id="tongue" aria-label="Language spoken"><option value="">Find the language</option><option value="id">Indonesian</option><option value="en">English</option></select><button type="button" class="pill press" id="listen">Write from speech</button></div>
<button type="button" class="out" id="here" hidden>Use the file on this device</button>
<p class="note" id="step" role="status">One line each: when it starts, then the words. You're at ${Math.floor(at / 60)}:${(at % 60).toFixed(1).padStart(4, "0")}.</p><details class="extra"${postId(file) ? " open" : ""}><summary>${postId(file) ? "Its YouTube video" : "Posted it on YouTube yourself? Paste the link"}</summary><input aria-label="YouTube link" type="text" id="tied" inputmode="url" value="${postId(file) ? `https://youtu.be/${postId(file)}` : ""}" placeholder="https://youtu.be/" autocomplete="off"></details>
<p class="note bad" role="alert"></p>
<div class="act"><button type="button" class="pill w press" id="keep">Save</button><button type="button" class="pill press" id="gone">Delete clip</button></div><div class="ends"><button type="button" class="out" id="send">Compress it for YouTube, TikTok or Instagram</button></div>`);
    const $ = (id) => sheet.querySelector(`#${id}`);
    const alert = (text) => (sheet.querySelector("[role=alert]").textContent = text);
    const closed = new AbortController();
    new MutationObserver((_, watcher) => {
      if (sheet.isConnected) return;
      watcher.disconnect();
      closed.abort();
    }).observe(document.getElementById("sheet"), { childList: true });
    $("gone").onclick = () => deleteSheet(file);
    $("send").onclick = () => { page.pass(file); };
    $("keep").disabled = true;
    let before = [];
    try {
      before = await page.linesOf(file);
      $("draft").value = toDraft(before);
      $("keep").disabled = false;
    } catch (error) {
      console.error(error);
      return alert("The subtitles of this clip did not load, so nothing can be saved. Close this and try again.");
    }
    let heard = before;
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
      $("listen").disabled = $("keep").disabled = true;
      alert("");
      const tell = (text) => ($("step").textContent = text);
      try {
        const lines = await listen(from ?? inDrive(file, closed.signal), $("tongue").value, tell, closed.signal);
        heard = lines;
        if (lines.length) $("draft").value = toDraft(lines);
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
      $("listen").disabled = $("keep").disabled = false;
    };
    $("keep").onclick = async () => {
      const bad = badRows($("draft").value);
      if (bad.length) return alert(`Start each line with its time, as in 0:03.2. This one has none: "${bad[0].slice(0, 40)}"`);
      const lines = fromDraft($("draft").value, heard);
      const title = $("called").value.trim();
      const post = videoIn($("tied").value);
      if ($("tied").value.trim() && !post) return alert("That isn't the address of a YouTube video.");
      $("keep").disabled = true;
      alert("");
      try {
        const text = page.textOf(file);
        if (toVtt(lines) !== toVtt(before)) {
          if (lines.length) await owner.saveSubtitles(subtitlesName(file.id), toVtt(lines), text?.id);
          else if (text) await owner.trash(text.id);
          before = lines;
        }
        if (post !== postId(file)) await owner.tie(file.id, post, page.linkOf(file), page.barsText(file));
        if (title !== name) await owner.rename(file.id, nameFor(file, title));
        closeSheet();
        toast("Saved");
        await reload();
      } catch (error) {
        console.error(error);
        if (!sheet.isConnected) return toast(inWords(error));
        alert(inWords(error));
        $("keep").disabled = false;
      }
    };
  });

  // Only the title: its own small sheet, so it never waits for the subtitles. Links go by the clip's id and keep working.
  const titleSheet = (file) => signedIn(() => {
    const { name, title } = clipText(file);
    const sheet = openSheet("Title", `${byHand(file)}<form><input type="text" id="called" aria-label="Title" value="${escapeHtml(name)}" placeholder="${escapeHtml(title)}" maxlength="90" autocomplete="off" enterkeyhint="done"><p class="note">Links you shared keep working.</p><p class="note bad" role="alert"></p><div class="act"><button type="submit" class="pill w press" id="keep">Save</button></div></form>`);
    const field = sheet.querySelector("#called");
    const keep = sheet.querySelector("#keep");
    keep.disabled = !owner.can(file.id);
    field.focus();
    field.select();
    sheet.querySelector("form").onsubmit = (event) => {
      event.preventDefault();
      save();
    };
    async function save() {
      if (field.value.trim() === name) return closeSheet();
      keep.disabled = true;
      try {
        await owner.rename(file.id, nameFor(file, field.value.trim()));
        closeSheet();
        toast("Title changed");
        await reload();
      } catch (error) {
        console.error(error);
        if (!sheet.isConnected) return toast(inWords(error));
        sheet.querySelector("[role=alert]").textContent = inWords(error);
        keep.disabled = false;
      }
    }
  });

  /* ---- the note and the comments ---- */
  async function saveNotes(file, notes) {
    const old = page.notesOf(file);
    const { note, comments } = tidyNotes(notes);
    if (note || comments.length) await owner.saveSubtitles(notesName(file.id), JSON.stringify({ note, comments }), old?.id, "application/json");
    else if (old) await owner.trash(old.id);
    const bars = !file.properties?.bars && owner.can(file.id) && page.barsText(file);
    if (bars) await owner.note(file.id, { bars }).catch(() => {}); // the play bar's shape, for whoever only sees YouTube
    await reload();
  }
  // What is there is read before anything can be written over it.
  const withNotes = (act) => (file, at) => signedIn(async () => {
    try {
      act(file, await page.readNotes(file), at);
    } catch (error) {
      console.error(error);
      toast("Your notes did not load. Try again");
    }
  });
  // take() gives the notes to save, or a line that says what is wrong.
  function saver(sheet, file, done, take) {
    sheet.querySelector("form").onsubmit = async (event) => {
      event.preventDefault();
      const alert = (text) => (sheet.querySelector("[role=alert]").textContent = text);
      const notes = take();
      if (typeof notes === "string") return alert(notes);
      const keep = sheet.querySelector("#keep");
      keep.disabled = true;
      alert("");
      try {
        await saveNotes(file, notes);
        if (sheet.isConnected) closeSheet();
        toast(done);
      } catch (error) {
        console.error(error);
        if (!sheet.isConnected) return toast(inWords(error));
        alert(inWords(error));
        keep.disabled = false;
      }
    };
  }
  const noteSheet = withNotes((file, notes) => {
    const sheet = openSheet("Note", `<form><input type="text" id="said-note" aria-label="Note" value="${escapeHtml(notes.note)}" placeholder="A line under the title" maxlength="${NOTE}" autocomplete="off" enterkeyhint="done"><p class="note">Everyone who opens this clip can read it.</p><p class="note bad" role="alert"></p><div class="act"><button type="submit" class="pill w press" id="keep">Save</button></div></form>`);
    const field = sheet.querySelector("#said-note");
    field.focus();
    saver(sheet, file, "Note saved", () => ({ ...notes, note: field.value }));
  });
  const talkSheet = withNotes((file, notes, at) => {
    const row = ({ at: when, text }) => `<div><input type="text" inputmode="text" aria-label="Time" value="${clockText(when)}${when % 1 ? `.${Math.round((when % 1) * 10)}` : ""}"><input type="text" aria-label="Comment" value="${escapeHtml(text)}" maxlength="${COMMENT}"><button type="button" class="press" aria-label="Remove">${icon("x")}</button></div>`;
    const sheet = openSheet(`Comment at ${clockText(at)}`, `<form><div class="say-now"><input type="text" id="fresh" aria-label="Comment" placeholder="What happens here" maxlength="${COMMENT}" autocomplete="off" enterkeyhint="done"></div><div class="talks">${notes.comments.map(row).join("")}</div><p class="note">Everyone who opens this clip can read your comments.</p><p class="note bad" role="alert"></p><div class="act"><button type="submit" class="pill w press" id="keep">Save</button></div></form>`);
    sheet.querySelector("#fresh").focus();
    sheet.querySelector(".talks").onclick = (event) => event.target.closest("button")?.parentNode.remove();
    saver(sheet, file, "Comments saved", () => {
      const comments = [...sheet.querySelectorAll(".talks>div")].map((one) => ({ at: secondsOf(one.children[0].value), text: one.children[1].value }));
      if (comments.some((one) => !(one.at >= 0))) return "Write the time like 0:07.";
      return { ...notes, comments: [...comments, { at, text: sheet.querySelector("#fresh").value }] };
    });
  });

  const tie = async (id, post, video) => {
    if (video && !page.barsText({ id })) await page.learnShape({ id }, atHand(video));
    await owner.tie(id, post, page.linkOf({ id }), page.barsText({ id }));
  };
  return { signInSheet: () => signInSheet(), makeLines: (file) => makeLines(file), making: (file) => nowMaking.has(file.id), tie, inDrive, fileFor, noteSheet, talkSheet, titleSheet, send, again, addSheet, addFiles, deleteSheet, clipSheet };
}
