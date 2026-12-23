// The owner's sheets: sign in, add, edit, delete. Loaded only in the owner's browser.
import { clipText, escapeHtml, sizeText, videoUrl } from "./clips.mjs";
import { nameFor } from "./owner.mjs";
import { readIndex } from "./player.mjs";
import { readSound, samples, soundTrack } from "./sound.mjs";
import { badRows, fromDraft, phrases, subtitlesName, tidy, toDraft, toVtt } from "./subtitles.mjs";

const inWords = (error) => (error?.plain ? error.message : "That didn't work. Check your connection and try again.");
const PHONE = matchMedia("(pointer: coarse)").matches;
const SMALL = "onnx-community/whisper-base_timestamped"; // light enough for a phone
const BETTER = "onnx-community/whisper-small_timestamped";

// page: what app.mjs lends to these sheets.
export function makeTools(page) {
  const { cfg, owner, openSheet, closeSheet, toast, reload } = page;

  // then: what the owner wanted to do before being asked to sign in.
  function signInSheet(then) {
    const sheet = openSheet("Sign in", `<p>Sign in with the Google account your clips are in. This page can only touch files it added, or your OBS uploader did. <a href="privacy.html">Privacy</a></p><p class="note bad" role="alert"></p><div class="act"><button type="button" class="pill w press" id="google" disabled>Continue with Google</button></div>`);
    const button = sheet.querySelector("#google");
    const problem = (error) => {
      console.error(error);
      sheet.querySelector(".bad").textContent = inWords(error);
      button.disabled = false;
    };
    owner.prepare().then(() => (button.disabled = false), problem);
    button.onclick = async () => {
      button.disabled = true;
      sheet.querySelector(".bad").textContent = "";
      try {
        await owner.prepare(); // done already, unless it failed the first time
        await owner.signIn();
        page.changed();
        if (!sheet.isConnected) return;
        closeSheet();
        if (then) then();
        else toast("Signed in");
      } catch (error) {
        problem(error);
      }
    };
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
    done: "On your page",
    failed: one.why,
  })[one.state];
  function drawRows() {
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
  const addSheet = () => signedIn(() => {
    const sheet = openSheet("Add clips or files", `<p>Anyone with your page can see what you add. Keep the page open until it's done.</p><div id="sending"></div><div class="act"><button type="button" class="pill w press" id="choose">Choose files</button></div><input type="file" id="pick" multiple tabindex="-1" aria-hidden="true"><button type="button" class="out" id="out">Sign out on this device</button>`);
    drawRows();
    sheet.querySelector("#out").onclick = () => {
      if (working()) return toast("Wait until your files are up");
      owner.signOut();
      closeSheet();
      page.changed();
      toast("Signed out");
    };
    const pick = sheet.querySelector("#pick");
    sheet.querySelector("#choose").onclick = () => pick.click();
    pick.onchange = (event) => {
      for (const file of event.target.files) sending.push({ file, part: 0, state: "waits" });
      event.target.value = "";
      drawRows();
      sendNext();
    };
    sheet.querySelector("#sending").onclick = (event) => {
      const one = sending[event.target.dataset.row];
      if (!one) return;
      if (one.state === "failed") {
        one.state = "waits";
        signedIn(() => {
          addSheet();
          sendNext();
        });
      } else if (one.state === "waits") {
        one.state = "failed";
        one.why = "Stopped";
      } else {
        one.stop?.abort();
      }
      drawRows();
    };
  });

  /* ---- deleting ---- */
  const byHand = (file) => (owner.can(file.id) ? "" : `<p class="note bad">This one was added in Drive by hand, so only Drive can change it. <a href="https://drive.google.com/file/d/${escapeHtml(file.id)}/view">Open it there</a>.</p>`);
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
        const text = page.textOf(file);
        await owner.trash(file.id);
        if (text && owner.can(text.id)) await owner.trash(text.id).catch(() => {}); // on its own it shows nowhere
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
  let worker;
  // Gives lines { from, to, text } from what is said in the clip. Everything happens in this browser.
  async function listen(file, language, tell, signal) {
    tell("Getting the sound");
    const read = async (start, end) => {
      const answer = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}`, ...owner.pass(file.id) }, signal });
      if (answer.status !== 206) throw new Error(`Drive answered ${answer.status}`);
      return new Uint8Array(await answer.arrayBuffer());
    };
    const track = soundTrack(await readIndex(read, Number(file.size)));
    if (!track) throw Object.assign(new Error("This clip has no sound this page can read."), { plain: true });
    const sound = await samples(await readSound(read, track, (part) => tell(`Getting the sound, ${Math.round(part * 100)}%`)));
    const length = sound.length / 16000;
    tell("Getting the speech model");
    worker?.terminate();
    worker = new Worker(new URL("./listen.js?10", import.meta.url), { type: "module" });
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
      worker = undefined;
    }
  }

  const clipSheet = (file) => signedIn(async () => {
    const { name } = clipText(file);
    const at = page.time();
    const sheet = openSheet("Edit this clip", `${byHand(file)}<label for="called">Title</label><input type="text" id="called" value="${escapeHtml(name)}" placeholder="${escapeHtml(clipText(file).title)}" maxlength="90" autocomplete="off">
<label for="draft">Subtitles</label><textarea id="draft" spellcheck="false" placeholder="0:03.2 what was said"></textarea>
<div class="row"><select id="tongue" aria-label="Language spoken"><option value="">Find the language</option><option value="id">Indonesian</option><option value="en">English</option></select><button type="button" class="pill press" id="listen">Write from speech</button></div>
<p class="note" id="step" role="status">One line each: when it starts, then the words. You're at ${Math.floor(at / 60)}:${(at % 60).toFixed(1).padStart(4, "0")}.</p><p class="note bad" role="alert"></p>
<div class="act"><button type="button" class="pill w press" id="keep">Save</button><button type="button" class="pill press" id="gone">Delete clip</button></div>`);
    const $ = (id) => sheet.querySelector(`#${id}`);
    const alert = (text) => (sheet.querySelector("[role=alert]").textContent = text);
    const closed = new AbortController();
    new MutationObserver((_, watcher) => {
      if (sheet.isConnected) return;
      watcher.disconnect();
      closed.abort();
    }).observe(document.getElementById("sheet"), { childList: true });
    $("gone").onclick = () => deleteSheet(file);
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
        const lines = await listen(file, $("tongue").value, tell, closed.signal);
        heard = lines;
        if (lines.length) $("draft").value = toDraft(lines);
        tell(lines.length ? "Check the words: game noise and slang can come out wrong. Then save." : "No speech found in this clip.");
      } catch (error) {
        if (closed.signal.aborted) return;
        console.error(error);
        tell("");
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
      $("keep").disabled = true;
      alert("");
      try {
        const text = page.textOf(file);
        if (toVtt(lines) !== toVtt(before)) {
          if (lines.length) await owner.saveSubtitles(subtitlesName(file.id), toVtt(lines), text?.id);
          else if (text) await owner.trash(text.id);
          before = lines;
        }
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

  return { signInSheet: () => signInSheet(), addSheet, deleteSheet, clipSheet };
}
