// What the page knows of the owner's beats from the folder's list alone. Playing and changing them is in tunes.mjs, which is
// only loaded when somebody opens that tab.
// A beat is one small file beside its first sound, <id of that sound>.tune.json, and the sounds stay as they were uploaded:
//   { title, bpm, key, ink, plain, group, takes: [{ id, v, long, wave, made }], flp, gone }
// group: how far it is, one of GROUPS, and not there when the owner didn't say.
// key: 0 to 11 for C to B major, 12 to 23 for minor, -1 when nobody knows. ink: the plain cover's colour, -1 goes by the key.
// plain: the plain cover shows although there is a picture (<id>.cover.jpg, and <id>.cover.gif or .webp when it moves). long is in seconds, wave is a sign for each bar
// of the sound wave. made is only there when a sound took the place of an older one: since when that one was there. flp is the
// id of the FL Studio project, when the owner shares it. gone: sounds that are out of the beat but that this page can't delete.
import { WORDS, coverName } from "./clips.mjs";
import { byAge } from "./notes.mjs";

const TUNE = /^([\w-]+)\.tune\.json$/;
const ID = /^[\w-]+$/;
export const tuneName = (id) => `${id}.tune.json`;
export const isTune = (file) => TUNE.test(file.name);
export const isSound = (file) => String(file.mimeType ?? file.type ?? "").startsWith("audio/") || /\.(wav|mp3|flac|m4a|aac|ogg|opus|aiff?)$/i.test(file.name);

const NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
export const keyName = (key) => (key >= 0 ? `${NAMES[key % 12]} ${key < 12 ? "major" : "minor"}` : "");
export const factsOf = (beat) => [beat.bpm && `${beat.bpm} BPM`, keyName(beat.key)].filter(Boolean).join(", ");

// In the order the page shows them.
export const GROUPS = { finished: "Finished", snippet: "Snippet", incomplete: "Incomplete", scrapped: "Scrapped" };
export const groupName = (beat) => GROUPS[beat.group] ?? "";
// The beats of one group. Without a group it is all of them.
export const inGroup = (beats, group) => (group ? beats.filter((beat) => beat.group === group) : beats);
// The groups to choose from. The owner sees every one, because that is where beats will go. A visitor sees those that hold
// something, and none at all while they would all show the same list.
export function groupsFor(beats, owner) {
  const some = Object.keys(GROUPS).filter((group) => owner || beats.some((beat) => beat.group === group));
  return beats.length && (owner || some.some((group) => inGroup(beats, group).length < beats.length)) ? some : [];
}
// The beat that comes by (1 or -1) after this one in its group, and around at the end. It needn't be in that group itself: it
// may have been put into another one while it played. Alone it comes after itself.
export function besideIn(beats, id, by, group = "") {
  const at = beats.findIndex((beat) => beat.id === id);
  const from = at < 0 && by < 0 ? 0 : at;
  for (let i = 1; i <= beats.length; i++) {
    const beat = beats[(from + by * i + beats.length) % beats.length];
    if (!group || beat.group === group) return beat;
  }
  return beats[at];
}

/* ---- the owner's own order ----
   One small file for the whole tab, order.tune.json: { order: "a word for each beat, the first one first" }. A word is the
   beginning of the beat's id, so that as many as a folder's list can hold fit into the text that comes with it. The file is
   this page's own, so beats that came into Drive another way can be moved as well. A beat that isn't in it is new, and stands
   before all others. A page from before there was an order takes the file for a beat without a sound, and shows nothing. */
export const ORDER = "order";
export const wordOf = ({ id }) => id.slice(0, 10);
export function readOrder(text) {
  try {
    return [...new Set(String(JSON.parse(text).order ?? "").split(" "))].filter((word) => /^[\w-]{1,10}$/.test(word));
  } catch {
    return [];
  }
}
// Words of beats that this page doesn't know stay: they may be new from another device, or come back from Drive's trash. They
// are the first to go when there is no more room.
export function orderText(order, beats) {
  const known = new Set(beats.map(wordOf));
  const text = (words) => JSON.stringify({ order: words.join(" ") });
  return text(order).length <= WORDS ? text(order) : text(order.filter((word) => known.has(word)));
}
const byMade = (a, b) => Date.parse(b.made) - Date.parse(a.made);
// Every beat's word in the order they are shown, with those among them that nobody here knows.
export const wholeOrder = (order, beats) => [...beats.filter((beat) => !order.includes(wordOf(beat))).sort(byMade).map(wordOf), ...order];
export function inOrder(beats, order) {
  if (!order.length) return beats.sort(byMade);
  const at = new Map(wholeOrder(order, beats).map((word, i) => [word, i]));
  return beats.sort((a, b) => at.get(wordOf(a)) - at.get(wordOf(b)));
}
// move: { word, after } or { word, before }, the word of the beat it was put next to. So two devices can each move one, and
// what one of them sees of a group is enough.
export function moveIn(order, { word, after, before }) {
  const rest = order.filter((one) => one !== word);
  const at = rest.indexOf(after ?? before);
  return at < 0 ? order : [...rest.slice(0, at + (after ? 1 : 0)), word, ...rest.slice(at + (after ? 1 : 0))];
}

const whole = (value, low, high, other) => (Number.isInteger(value) && value >= low && value <= high ? value : other);
// Whatever is in the file, what comes out is safe to use.
export function tidyTune(tune) {
  const takes = [];
  for (const one of Array.isArray(tune?.takes) ? tune.takes : []) {
    if (!ID.test(one?.id ?? "") || takes.some(({ id }) => id === one.id)) continue;
    const v = whole(one.v, 1, 999, 1);
    const last = Math.max(0, ...takes.map((other) => other.v));
    takes.push({ id: one.id, v: v > last ? v : last + 1, long: Number(one.long) > 0 ? Math.round(one.long * 100) / 100 : 0, wave: /^[0-9a-z]{110}$/.test(one.wave ?? "") ? one.wave : "", ...(Date.parse(one.made) > 0 && { made: new Date(one.made).toISOString() }) });
  }
  const gone = [...new Set(Array.isArray(tune?.gone) ? tune.gone : [])].filter((id) => ID.test(id) && !takes.some((take) => take.id === id)).slice(-50);
  const bpm = Number(tune?.bpm);
  return {
    title: String(tune?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || "New beat",
    bpm: bpm >= 20 && bpm <= 400 ? Math.round(bpm * 100) / 100 : 0,
    key: whole(tune?.key, 0, 23, -1),
    ink: whole(tune?.ink, 0, 11, -1),
    plain: tune?.plain === true,
    ...(Object.hasOwn(GROUPS, tune?.group ?? "") && { group: tune.group }),
    takes,
    ...(ID.test(tune?.flp ?? "") && { flp: tune.flp }),
    ...(gone.length && { gone }),
  };
}
// What kind of sound it is, in the word every browser knows. Drive calls a FLAC audio/x-flac, and a player goes by that word when
// it can't tell from the address: Chrome says it can't play such a thing, although it can.
const KINDS = { wav: "audio/wav", mp3: "audio/mpeg", flac: "audio/flac", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", opus: "audio/ogg", aif: "audio/aiff", aiff: "audio/aiff" };
export const soundType = ({ name = "", mimeType, type }) => KINDS[/\.(\w+)$/.exec(name)?.[1].toLowerCase()] ?? String(mimeType || type || "").replace("/x-", "/");
// How many seconds before its end a beat may have the next one fetched. A large one takes longer to come. Never before the middle:
// a short beat would otherwise bring all of the next one as soon as it starts, heard or not.
export const LARGE = 16 * 1024 * 1024;
export const leadOf = (long, size) => Math.min(size > LARGE ? 60 : 20, long / 2);
// Nothing was taken out of these when they were made, as far as their kind says.
export const isLossless = (file) => /\b(x-)?(wav|wave|flac|aiff)$/.test(String(file.mimeType || file.type || "")) || /\.(wav|flac|aiff?)$/i.test(file.name ?? "");
export const readTune = (text) => tidyTune(JSON.parse(text));
// As short as the file's description takes, because the list brings that along. The oldest versions lose their wave first.
export function tuneText(tune) {
  const one = tidyTune(tune);
  let text = JSON.stringify(one);
  for (const take of one.takes) {
    if (text.length <= WORDS) break;
    take.wave = "";
    text = JSON.stringify(one);
  }
  return text;
}
// Two devices can each make the file. The newer one says what the beat is, and no version is lost.
export function joinTunes(all) {
  if (!all.length) return null;
  const takes = [];
  const gone = all.at(-1).gone ?? [];
  for (const { takes: some } of all) for (const one of some) if (!gone.includes(one.id) && !takes.some(({ id }) => id === one.id)) takes.push(one);
  return tidyTune({ ...all.at(-1), takes: takes.sort((a, b) => a.v - b.v) });
}

// The folder's beats, in the owner's order or newest first. sure(id): whether a beat's file was written here a moment ago. Then
// its sounds are there, also when the list doesn't know them yet.
export function tunesOf(list, sure = () => false) {
  const files = new Map(list.map((file) => [file.id, file]));
  const parts = new Map();
  const written = new Set();
  let order = [];
  for (const file of list.filter(isTune).sort(byAge)) {
    const id = TUNE.exec(file.name)[1];
    if (id === ORDER) {
      order = readOrder(file.description);
      continue;
    }
    if (sure(file.id)) written.add(id);
    try {
      parts.set(id, [...(parts.get(id) ?? []), readTune(file.description)]);
    } catch { /* not one of this page's */ }
  }
  const beats = [];
  for (const [id, some] of parts) {
    const beat = { id, ...joinTunes(some) };
    beat.takes = beat.takes.filter((take) => files.has(take.id) || written.has(id)).map((take) => {
      const { name = "", size = 0, mimeType = "", createdTime } = files.get(take.id) ?? {};
      return { ...take, name, size: Number(size), mimeType: soundType({ name, mimeType }), made: take.made ?? createdTime ?? new Date().toISOString() };
    });
    if (!beat.takes.length) continue; // its sounds are gone, in Drive itself
    beat.files = list.filter((file) => file.name === tuneName(id)).map((file) => file.id);
    beat.made = beat.takes.at(-1).made;
    beat.cover = list.find((file) => file.name === coverName(id)); // the list is newest first
    // The one that moves came after its still picture. An older one belongs to a cover that isn't there any more.
    const moves = beat.cover && list.find((file) => /\.cover\.(gif|webp)$/.test(file.name) && file.name.startsWith(`${id}.cover.`));
    if (moves && Date.parse(moves.createdTime) >= Date.parse(beat.cover.createdTime)) beat.moves = moves;
    beat.project = files.get(beat.flp);
    beats.push(beat);
  }
  return inOrder(beats, order);
}
// Whether two lists say the same. Google gives new links to the same pictures all the time, and those don't count.
const plain = (beats) => JSON.stringify(beats, (name, value) => (name === "thumbnailLink" ? Boolean(value) : value));
export const sameTunes = (some, others) => plain(some) === plain(others);
// The files that show as a beat, so not under Files.
export const heldBy = (beats) => new Set(beats.flatMap((beat) => [...beat.takes.map(({ id }) => id), beat.flp, ...(beat.gone ?? [])]));

export function tuneAsked(search) {
  const asked = new URLSearchParams(search);
  const id = asked.get("tune");
  return id && ID.test(id) ? { id, take: Number(asked.get("take")) || 0 } : null;
}
// v: a version that isn't the newest. at: the second to start at. cfg.cards: as in shareUrl of clips.mjs, whose links have no
// tune/ in them. So that server knows where to send people even when Drive doesn't answer.
export function tuneUrl(cfg, id, v = 0, at = 0) {
  const more = [v && `take=${v}`, at >= 1 && `t=${Math.floor(at)}`].filter(Boolean);
  return cfg.cards ? `${cfg.cards}/tune/${id}${more.length ? `?${more.join("&")}` : ""}` : `${cfg.siteUrl}/?${[`tune=${id}`, ...more].join("&")}`;
}

const plainly = (text) => text.toLowerCase().replaceAll("♯", "#").replaceAll("♭", "b");
export const findTunes = (beats, words) => beats.filter((beat) => plainly(`${beat.title} ${factsOf(beat)} ${groupName(beat)}`).includes(plainly(words.trim())));

const bare = (name) => name.replace(/\.\w{2,4}$/, "").replace(/[_-]+/g, " ");
const LAST = /^(\s+(\d[\d.]*(\s*bpm)?|v(er(sion)?)?\.?\s?\d{1,2}|final|master(ed)?|mix(down)?|export))*\s*$/i; // nothing but these follows
// What a file's own name says: "moth lamp v4 142bpm Fmin.wav".
export function readName(name) {
  let left = ` ${bare(name)} `;
  const grab = (pattern) => {
    const found = pattern.exec(left);
    if (found) left = left.replace(found[0], " ");
    return found;
  };
  // Before the rest goes, because where it stands tells it from a word: "I Am Legend" and "call me a major" name no key.
  const key = [...left.matchAll(/\s([A-G])\s?([#♯b♭]|sharp|flat)?\s?(major|maj|minor|min|m)(?=\s)/gi)].find((one) => {
    const after = left.slice(one.index + one[0].length);
    if (/^\s([A-G]M|a\s.*)$/.test(one[0]) || /\sI\s+am$/i.test(left.slice(0, one.index) + one[0])) return false; // "3 AM", "wait a min" and "Here I Am"
    return (/[A-G]/.test(one[1]) || /^(maj|min)$/i.test(one[3])) && (LAST.test(after) || /^\s+[\d.]+\s*bpm\s/i.test(after) || /\d\s*bpm$/i.test(left.slice(0, one.index)));
  });
  if (key) left = left.replace(key[0], " ");
  const bpm = grab(/\s(\d{2,3}(?:\.\d+)?)\s*bpm(?=\s)/i);
  const v = grab(/\sv(?:er(?:sion)?)?\.?\s?(\d{1,2})(?=\s)/i);
  grab(/\s(final|master(ed)?|mix(down)?|export)(?=\s)/i);
  const root = key ? ({ c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[key[1].toLowerCase()] + (/#|♯|sharp/i.test(key[2] ?? "") ? 1 : key[2] ? 11 : 0)) % 12 : -1;
  const title = left.replace(/\s+/g, " ").trim();
  return { title: title || "New beat", bpm: bpm ? Number(bpm[1]) : 0, key: key ? root + (/^maj/i.test(key[3]) ? 0 : 12) : -1, v: v ? Number(v[1]) : 0 };
}
