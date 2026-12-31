// What visitors write at the clips and beats that the owner has opened for it. No name and no account. A small server of its
// own keeps it (cfg.comments). That one knows nothing of the owner's Drive, only an open clip ever asks it anything, and
// without it the page is as it was. What visitors write only ever gets onto the page as plain text.
import { escapeHtml } from "./clips.mjs";
import { clockText, icon } from "./glass.mjs";
import { COMMENT } from "./notes.mjs";

const SEEN = "clip-drop comments seen"; // when the newest comment was written that the owner has seen on this device
const OWED = "clip-drop comments owed"; // what the comments server still has to hear from this device
const FRESH = 60_000; // after a change this browser asks past what Vercel repeats for others, for so long
const STALE = 20 * 60 * 60_000; // a ticket is good for a day

const words = {
  link: "Links don't work in comments",
  again: "That's been said here already",
  empty: "Write a few words first",
  slow_down: "That's a lot at once. Wait a minute",
  busy: "A lot is coming in right now. Try again in a minute",
  full: "This one has all the comments it can take",
  closed: "Comments are closed here",
  offline: "No connection. Check your internet and try again",
  owner_only: "Only the owner can do that. Sign in again",
};
const said = (code) => Object.assign(new Error(words[code] ?? "That didn't go through. Try again in a minute"), { plain: true, code }); // fit for the screen
export const some = (count, one) => `${count.toLocaleString("en")} ${one}${count === 1 ? "" : "s"}`;
export const everybody = (own, theirs) => [...own, ...theirs].sort((a, b) => a.at - b.at);
// The round marks on a play bar: the owner's with a C, visitors' without a letter. No words go in here.
export const marksHtml = (all, length, landed) => all.map((one) => `<i class="${one.guest ? "guest" : ""}${one === landed ? " lands" : ""}" style="left:${Math.min(1, one.at / length) * 100}%">${one.guest ? "" : "C"}</i>`).join("");

export function agoText(then, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - then) / 60e3));
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) return `${some(Math.floor(minutes / 60), "hour")} ago`;
  return `${Math.floor(minutes / 1440)} days ago`;
}
// Whatever the server sent, what comes out is what the page expects.
export const tidyTheirs = (list) => (Array.isArray(list) ? list : [])
  .filter((one) => typeof one?.id === "string" && Number.isFinite(one.at) && one.at >= 0 && typeof one.text === "string" && one.text.trim())
  .map(({ id, item, at, text, made }) => ({ id, item, at, text: [...text].slice(0, COMMENT).join(""), made: Number(made) || 0, guest: true }));

// page: { cfg, owner, openSheet, closeSheet, toast, signedIn, about }. about(id) gives { title, address } of a clip or beat, or null.
export function makeVisitors(page, { fetch = globalThis.fetch.bind(globalThis), now = Date.now, wait = (ms) => new Promise((done) => setTimeout(done, ms)), store } = {}) {
  const { cfg, owner, openSheet, closeSheet, toast } = page;
  const on = Boolean(cfg.comments);
  const tickets = new Map(); // id of a clip: { ticket, at }. Whoever writes must have read first: it keeps out most robots
  let changedAt = -FRESH; // when this browser last changed something

  const answerOf = async (address, init) => {
    const answer = await fetch(address, init).catch(() => Promise.reject(said("offline")));
    const body = await answer.json().catch(() => null); // when the server is down, Vercel answers with a text of its own
    if (!answer.ok || !body) throw said(body?.error);
    return body;
  };
  // Sent as plain text: the browser doesn't ask beforehand then, which would be a second request each time.
  const send = (what, more) => answerOf(cfg.comments, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ do: what, ...more }) });
  const asOwner = async (what, more) => {
    const answer = await send(what, { ...more, owner: await owner.commentsNote() });
    changedAt = now();
    return answer;
  };
  const owed = () => {
    try {
      return JSON.parse((store ?? localStorage)[OWED] ?? "[]");
    } catch {
      return [];
    }
  };
  const owe = (list) => {
    try {
      (store ?? localStorage)[OWED] = JSON.stringify(list);
    } catch { /* no room: then the one try has to do */ }
  };
  const past = (hurry) => (hurry || owner.known() || now() - changedAt < FRESH ? `&now=${now()}` : "");

  const visitors = {
    on,
    inWords: (error) => (error?.plain ? error.message : "That didn't work. Try again"),
    // Of one clip or beat: its comments, or null while it is closed.
    async of(item, hurry = false) {
      const got = await answerOf(`${cfg.comments}?item=${encodeURIComponent(item)}${past(hurry)}`);
      if (!got.open) return null;
      tickets.set(item, { ticket: got.ticket, at: now() });
      return tidyTheirs(got.comments);
    },
    async say(item, { at, text, fax }) {
      const go = () => send("say", { item, at, text, fax, ticket: tickets.get(item)?.ticket });
      const again = async () => {
        if (!(await visitors.of(item, true))) throw said("closed");
        await wait(2000); // no person writes sooner than that, says the server
        return go();
      };
      const { ticket, at: since } = tickets.get(item) ?? {};
      const { comment } = await (!ticket || now() - since > STALE ? again() : go().catch((error) => (error.code === "stale" ? again() : Promise.reject(error))));
      changedAt = now();
      return tidyTheirs([comment])[0];
    },
    /* ---- the owner's. Their own sign-in is what counts at the server, each time ---- */
    async open(item, wanted) {
      await visitors.settle(); // in this order: what is still owed was meant before this
      return asOwner("open", { item, on: wanted });
    },
    // A clip or beat was deleted, so what visitors wrote goes when Drive empties its trash. Or, with `to`, a beat got another
    // sound and they go on there. The page forgets the old id with that, so it is noted here until the server has said yes.
    async settle(more = []) {
      const all = [...owed(), ...more];
      if (!all.length) return;
      owe(all);
      for (const { item, to } of all) {
        try {
          if (!to || !(await asOwner("move", { item, to })).moved) await asOwner("open", { item, on: false, gone: true });
        } catch (error) {
          if (error.code !== "bad_request") throw error; // that one would never be taken
        }
        owe(owed().filter((one) => one.item !== item));
      }
    },
    remove: (ids) => asOwner("remove", { ids }),
    // What came in since the owner last looked on this device: { all, fresh }
    async news() {
      const all = tidyTheirs((await answerOf(`${cfg.comments}?latest${past()}`)).comments);
      let since = 0;
      try {
        since = Number((store ?? localStorage)[SEEN]) || 0;
      } catch { /* a private window: then all are new */ }
      return { all, fresh: all.filter(({ made }) => made > since).length };
    },

    // The rows of a list. The owner can tick visitors' ones, several at once, and take them away. gone(ids): they are.
    list(title, all, { where, jump, gone, retitle, first = 0 }) {
      const boss = owner.known();
      const place = (one) => (where ? page.about(one.item) : null);
      const rows = all.map((one, i) => {
        const at = clockText(one.at);
        const spot = place(one);
        return `<div data-i="${i}"${i < first ? ' class="fresh"' : ""}>${where ? "" : `<button type="button" class="at press" aria-label="Go to ${at}">${at}</button>`}<p>${one.guest ? "" : "<b>Cupid</b>"}<span></span>${where ? `<small>${spot ? `<a href="${escapeHtml(`${spot.address}&t=${Math.floor(one.at)}`)}">${escapeHtml(spot.title)} at ${at}</a>, ` : ""}${agoText(one.made, now())}</small>` : ""}</p>${boss && one.guest ? `<button type="button" class="pick1 press" role="checkbox" aria-checked="false">${icon("tick")}</button>` : ""}</div>`;
      });
      const many = all.filter(({ guest }) => guest).length;
      const sheet = openSheet(title, `<div class="heard">${rows.join("")}</div><p class="note bad" role="alert"></p>${boss && many ? `<div class="act"><button type="button" class="pill w press" id="unhear" disabled></button>${many > 1 ? '<button type="button" class="pill press" id="allof">Choose all</button>' : ""}</div>` : ""}`);
      sheet.querySelectorAll(".heard>div").forEach((row, i) => {
        row.querySelector("span").textContent = all[i].text; // only ever as text: anybody may have written it
        row.querySelector(".pick1")?.setAttribute("aria-label", `Choose "${all[i].text}"`);
      });
      const picks = () => [...sheet.querySelectorAll(".pick1")];
      const picked = () => picks().filter((one) => one.ariaChecked === "true");
      const button = sheet.querySelector("#unhear");
      const allOf = sheet.querySelector("#allof");
      const draw = () => {
        if (!button) return;
        button.disabled = !picked().length;
        button.textContent = picked().length ? `Remove ${picked().length}` : "Remove";
        if (allOf) allOf.textContent = picked().length === picks().length ? "Choose none" : "Choose all";
      };
      draw();
      const idOf = (row) => all[row.closest("[data-i]").dataset.i].id;
      sheet.querySelector(".heard").onclick = (event) => {
        const row = event.target.closest("[data-i]");
        const link = event.target.closest("a");
        if (link && !(event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
          event.preventDefault();
          closeSheet();
          return page.go(link.getAttribute("href"));
        }
        if (event.target.closest(".at")) {
          closeSheet();
          return jump(all[row.dataset.i].at);
        }
        const pick = row?.querySelector(".pick1");
        if (!pick || link) return;
        pick.ariaChecked = String(pick.ariaChecked !== "true");
        draw();
      };
      if (allOf) allOf.onclick = () => {
        const wanted = String(picked().length !== picks().length);
        for (const one of picks()) one.ariaChecked = wanted;
        draw();
      };
      if (button) button.onclick = () => {
        const ids = picked().map(idOf);
        page.signedIn(async () => { // on the iPhone that can put Face ID in this sheet's place
          button.disabled = true;
          try {
            await visitors.remove(ids);
          } catch (error) {
            console.error(error);
            draw();
            if (!sheet.isConnected) return toast(visitors.inWords(error));
            return void (sheet.querySelector("[role=alert]").textContent = visitors.inWords(error));
          }
          gone(ids);
          toast(`Removed ${some(ids.length, "comment")}`);
          if (!sheet.isConnected) return;
          for (const row of sheet.querySelectorAll("[data-i]")) if (ids.includes(idOf(row))) row.remove();
          const left = sheet.querySelectorAll("[data-i]").length;
          if (!left) return closeSheet();
          sheet.querySelector("h2").textContent = retitle(left);
          if (!picks().length) sheet.querySelector(".act").remove();
          else draw();
        });
      };
    },
    // All that was said at one clip or beat. own: the owner's, theirs: visitors'. jump(at) goes there.
    talkSheet({ own, theirs, jump, gone }) {
      const all = everybody(own, theirs);
      visitors.list(some(all.length, "comment"), all, { jump, gone, retitle: (left) => some(left, "comment") });
    },
    // The newest at every open clip, for the owner.
    newsSheet({ all, fresh }, gone) {
      try {
        if (all.length) (store ?? localStorage)[SEEN] = String(all[0].made);
      } catch { /* they stay new, then */ }
      visitors.list("From visitors", all, { where: true, first: fresh, gone, retitle: () => "From visitors" });
    },
  };
  return visitors;
}
