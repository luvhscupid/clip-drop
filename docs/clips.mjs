// Pure helpers for the page. cfg = { apiKey, folderId, siteUrl }.
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ENTITIES[char]);

export function listUrl(cfg) {
  const query = new URLSearchParams({
    q: `'${cfg.folderId}' in parents and trashed=false and mimeType!='application/x-clip-drop-glow'`, // those come one at a time, see ambient.mjs
    orderBy: "createdTime desc",
    fields: "files(id,name,mimeType,createdTime,size,thumbnailLink,videoMediaMetadata(durationMillis),properties,description,md5Checksum)",
    pageSize: "1000", // shortcut: only the newest 1000 show, add paging when the folder gets there
    key: cfg.apiKey,
  });
  return `https://www.googleapis.com/drive/v3/files?${query}`;
}

export const videoUrl = (cfg, id) => `https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${cfg.apiKey}`;
export const factsUrl = (cfg, id) => `https://www.googleapis.com/drive/v3/files/${id}?fields=id&key=${cfg.apiKey}`;
// What a small text file says, when its description repeats it. Google can stop handing over the contents of any file
// to a browser for a while, and the comments were gone from the play bar then (seen Dec 24, 2026). It keeps answering for
// the list of files, so the words travel with that. null: read the file itself, as an older page may have written it.
export function wordsOf(file) {
  if (!file?.description) return null;
  const more = Number(file.size) - new TextEncoder().encode(file.description).length;
  return more >= 0 && more <= 2 ? file.description : null; // a line's end at the end can get lost
}
export const WORDS = 6000; // the longest text that is repeated
// Google answers this with a file to save, whatever its size, and shows no page of its own.
export const downloadUrl = videoUrl;
// at is the second to start at. cfg.cards is the small server that gives chat apps a clip's title and picture and sends
// people on to the clip here. Without one the link leads here straight away, and looks bare in a chat.
export const shareUrl = (cfg, id, at = 0) => (cfg.cards ? `${cfg.cards}/${id}${at > 0 ? `?t=${Math.floor(at)}` : ""}` : `${cfg.siteUrl}/?v=${id}${at > 0 ? `&t=${Math.floor(at)}` : ""}`);

// Where a link can start: a moment in the last two seconds would only show the end, so that is the start of the clip.
// long is its length, 0 when that isn't known.
export const startIn = (at, long) => (at > 0 && !(long && at > long - 2) ? at : 0);

export function selectedId(search) {
  const id = new URLSearchParams(search).get("v");
  return id && /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

export const startAt = (search) => Math.max(0, Number(new URLSearchParams(search).get("t")) || 0);

// The folder holds clips and any other file dropped into it. Folders and Google's own documents are left out.
export const isClip = (file) => String(file.mimeType ?? "video/").startsWith("video/");
export const isFile = (file) => !isClip(file) && !file.mimeType.startsWith("application/vnd.google-apps");

// OBS names a replay "Replay 2026-12-22 20-53-37.mp4". That is when it happened; createdTime is only when it was uploaded.
// A title can stand before or after that, or replace it.
const OBS_STAMP = /(?:\bReplay[ _]+)?(\d{4})-(\d\d)-(\d\d)[ _](\d\d)-(\d\d)-(\d\d)/i;

export function recordedAt(file) {
  const parts = OBS_STAMP.exec(file.name);
  if (!parts) return new Date(file.createdTime);
  const [year, month, ...rest] = parts.slice(1).map(Number);
  return new Date(year, month - 1, ...rest);
}

// Whether a file on the PC is the clip on the page: the same number of bytes, recorded at the same second. A new title
// leaves OBS's date in the name. Without that date the whole name has to be the same.
export function sameClip(file, clip) {
  const stamp = ({ name }) => OBS_STAMP.exec(name)?.slice(1).join() ?? name;
  return Number(file.size) > 0 && Number(file.size) === Number(clip.size) && stamp(file) === stamp(clip);
}

export const newestFirst = (files) => [...files].sort((a, b) => recordedAt(b) - recordedAt(a));

const clock = (date) => date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export function dayName(date, now = new Date()) {
  const ago = Math.round((midnight(now) - midnight(date)) / 864e5);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  const year = date.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year }).replace(",", "");
}

// The title is the file's name in Drive. A clip that still has only its OBS name is called by its time.
export function clipText(file, now) {
  const made = recordedAt(file);
  const time = clock(made);
  const day = dayName(made, now);
  const name = String(file.name).replace(/\.\w{2,4}$/, "").replace(OBS_STAMP, " ").replace(/\s+/g, " ").replace(/^[\s,_-]+|[\s,_-]+$/g, "");
  return { title: name || time, name, time, day };
}

export function clipLength(file) {
  const seconds = Math.round(Number(file.videoMediaMetadata?.durationMillis) / 1000);
  return seconds > 0 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "";
}

// Drive has no still until it has processed a new clip. Anything but Google's own image host is ignored.
export function stillUrl(file, size) {
  const link = String(file.thumbnailLink ?? "");
  return /^https:\/\/lh\d+\.googleusercontent\.com\/[^\s"'<>]+$/.test(link) ? `${link.replace(/=s\d+$/, "")}=s${size}` : "";
}

// The id of the clip's own post on YouTube, when the owner made one. Anything but a video id is ignored.
export function postId(file) {
  const id = String(file.properties?.youtube ?? "");
  return /^[\w-]{11}$/.test(id) ? id : "";
}
// Whether YouTube can still be making the 4K version: it shows a new video in low quality first. properties.tubed says when a
// 4K copy got there. It took a few minutes the one time it was watched, and after an hour the page stops saying so.
export const maybeRough = (file, now = Date.now()) => Boolean(postId(file)) && now - Number(file.properties.tubed || NaN) < 3600e3;
// The page may not write on a clip that was put in the folder by hand. Its post is told by the name of a small file beside it.
const LINK = /^([\w-]+)\.youtube\.([\w-]{11})\.txt$/;
export const linkName = (id, post) => `${id}.youtube.${post}.txt`;
export const isLink = (file) => LINK.test(file.name);
export const linkOf = (links, id) => links.find((file) => LINK.exec(file.name)?.[1] === id);
export const withLink = (file, links) => {
  const link = linkOf(links, file.id);
  return link ? { ...file, properties: { ...file.properties, youtube: LINK.exec(link.name)[2], tubed: link.properties?.tubed } } : file;
};

// A clip that starts dark has its cover beside it: a brighter frame, which the owner's browser put there. Google's pictures of
// that one stand in for its picture of the clip.
export const coverName = (id) => `${id}.cover.jpg`;
export const isCover = (file) => /^[\w-]+\.cover\.(jpg|gif|webp)$/.test(file.name); // the last two are a beat's, and move
export const withCover = (file, covers) => {
  const one = covers.find(({ name }) => name === coverName(file.id));
  return one && stillUrl(one, 32) ? { ...file, cover: one.id, thumbnailLink: one.thumbnailLink } : { ...file, cover: undefined };
};

const MEGA = 1024 * 1024;
export function sizeText(file) {
  const bytes = Number(file.size) || 0;
  if (bytes >= 1024 * MEGA) return `${(bytes / 1024 / MEGA).toFixed(1)} GB`;
  if (bytes >= MEGA) return `${bytes >= 10 * MEGA ? Math.round(bytes / MEGA) : (bytes / MEGA).toFixed(1)} MB`;
  return bytes ? `${Math.max(1, Math.round(bytes / 1024))} KB` : "";
}

// Megabits a second the phone has to fetch and decode, or 0 while Drive hasn't measured the clip.
export function bitrate(file) {
  const seconds = Number(file.videoMediaMetadata?.durationMillis) / 1000;
  return seconds > 0 ? (Number(file.size) * 8) / seconds / 1e6 || 0 : 0;
}

export function fileKind(file) {
  const type = file.mimeType;
  if (type.startsWith("image/")) return { kind: "Picture", icon: "picture", preview: "image" };
  if (type.startsWith("audio/")) return { kind: "Audio", icon: "note", preview: "audio" };
  if (type.startsWith("text/") || type === "application/json") return { kind: "Text", icon: "text", preview: Number(file.size) < 200000 ? "text" : "" };
  if (/zip|compressed|7z|rar/.test(type)) return { kind: "Zip", icon: "zip", preview: "" };
  if (type === "application/pdf") return { kind: "PDF", icon: "page", preview: "" };
  return { kind: /\.(\w{1,5})$/.exec(file.name)?.[1].toUpperCase() ?? "File", icon: "page", preview: "" };
}

const image = (file, size, sizes) => {
  const at = (width) => escapeHtml(stillUrl(file, width));
  return at(size) ? `<img src="${at(size)}" srcset="${at(640)} 640w, ${at(1000)} 1000w, ${at(1600)} 1600w" sizes="${sizes}" alt="" loading="lazy" referrerpolicy="no-referrer">` : "";
};
const still = (file, sizes) => {
  const length = clipLength(file);
  return `<span class="still">${image(file, 640, sizes)}${length ? `<span class="len">${length}</span>` : ""}</span>`;
};
const link = (file) => `href="?v=${encodeURIComponent(file.id)}" data-id="${escapeHtml(file.id)}"`;
const under = (text, withDay) => [withDay && text.day, text.name && text.time].filter(Boolean).join(", ");

export function heroHtml(file, now) {
  const text = clipText(file, now);
  return `<a class="clip hero" ${link(file)}>${still(file, "(max-width: 80rem) 100vw, 56vw")}<span class="cap"><span><strong>${escapeHtml(text.title)}</strong><span class="under">${escapeHtml(under(text, true))}</span></span><span class="go" aria-hidden="true"></span></span></a>`;
}

// withDay: where no day stands above it.
export function cardHtml(file, now, withDay = false) {
  const text = clipText(file, now);
  const line = under(text, withDay);
  return `<a class="clip" ${link(file)}>${still(file, "(max-width: 50rem) 50vw, 25rem")}<strong>${escapeHtml(text.title)}</strong>${line ? `<span class="under">${escapeHtml(line)}</span>` : ""}</a>`;
}

// On the wall a clip that was given a name has a place to itself. Two of a day without one share a place, one above the other,
// so that what somebody took the trouble to name is what stands out. The second is the next without a name, if it isn't far:
// the order stays that of the evening.
const FAR = 4;
export function placesOf(files, now) {
  const left = files.map((file) => ({ file, ...clipText(file, now) }));
  const places = [];
  while (left.length) {
    const one = left.shift();
    const at = one.name ? -1 : left.findIndex((other, i) => i < FAR && !other.name && other.day === one.day);
    places.push(at < 0 ? [one] : [one, ...left.splice(at, 1)]);
  }
  return places;
}
const chip = (day) => `<span class="wall-day">${escapeHtml(day)}</span>`;
function placeHtml(place, day) {
  const [one, two] = place;
  const over = day ? `<h2 class="unseen">${escapeHtml(day)}</h2>` : ""; // the same words, for whoever goes from heading to heading
  const within = (html, more) => html.replace('<span class="still">', () => `<span class="still">${more}`);
  if (!two) {
    const line = under(one);
    return `${over}<a class="clip" ${link(one.file)}>${within(still(one.file, "(max-width: 50rem) 62vw, (max-width: 75rem) 45vw, 32vw"), day ? chip(day) : "")}<strong>${escapeHtml(one.title)}</strong>${line ? `<span class="under">${escapeHtml(line)}</span>` : ""}</a>`;
  }
  const small = ({ file, time }, more) => `<a class="clip" ${link(file)}>${within(still(file, "(max-width: 50rem) 46vw, (max-width: 75rem) 23vw, 17vw"), more)}<strong class="wall-at">${escapeHtml(time)}</strong></a>`;
  return `${over}<div class="wall-pair">${small(one, day ? chip(day) : "")}${small(two, "")}</div>`;
}

// The newest clip large, and the rest from wall to wall around it. Two rows stand beside the large one on a wide screen. How wide
// they have to be to end where it ends is a sum of how many clips are in each, which style.css does: see .wall there.
export function listHtml(files, now) {
  const [first, ...rest] = newestFirst(files);
  if (!first) return "";
  const places = placesOf(rest, now);
  let day = dayName(recordedAt(first), now); // the large one says it itself
  const html = places.map((place) => {
    const other = place[0].day !== day;
    day = place[0].day;
    return placeHtml(place, other && day);
  });
  const beside = places.length < 4 ? [] : [[0, 1], [2, 3]];
  const sums = { a: 0, b: 0, c: 0 };
  for (const row of beside) {
    const pairs = row.filter((n) => places[n][1]).length;
    const share = row.length - pairs / 2;
    sums.a += 1 / share;
    sums.b += (row.length - 1) / share;
    sums.c += pairs / share;
  }
  const side = beside.map((row) => `<div class="wall-line">${row.map((n) => html[n]).join("")}</div>`).join("");
  return `<div class="wall${side ? "" : " wall-few"}" style="${Object.entries(sums).map(([name, sum]) => `--${name}:${+sum.toFixed(4)}`).join(";")}">${heroHtml(first, now)}${side && `<div class="wall-flank">${side}</div>`}${html.slice(beside.flat().length).join("")}</div>`;
}

// icon(name) gives the drawing.
export function fileHtml(cfg, file, icon, now) {
  const { kind, icon: drawing } = fileKind(file);
  const small = drawing === "picture" && stillUrl(file, 160);
  return `<div class="file"><button type="button" class="open" data-file="${escapeHtml(file.id)}"><span class="kind">${small ? `<img src="${escapeHtml(small)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon(drawing)}</span><span><strong>${escapeHtml(file.name)}</strong><span class="under">${escapeHtml([kind, sizeText(file), dayName(new Date(file.createdTime), now)].filter(Boolean).join(", "))}</span></span></button><a class="round" href="${escapeHtml(downloadUrl(cfg, file.id))}" aria-label="Download ${escapeHtml(file.name)}">${icon("down")}</a></div>`;
}

export function find(files, words, now) {
  const wanted = words.trim().toLowerCase();
  const has = (text) => text.toLowerCase().includes(wanted);
  const clips = newestFirst(files.filter(isClip)).filter((file) => {
    const { title, time, day } = clipText(file, now);
    return has(`${title} ${time} ${day}`);
  });
  return { clips, others: files.filter(isFile).filter((file) => has(`${file.name} ${fileKind(file).kind}`)) };
}

const TO_TUBE = '<button type="button" class="pill w" data-tube>Back to YouTube</button>';
const AGAIN = '<button type="button" class="pill w" data-again>Try again</button>';
const onTube = (id) => `<a class="pill" href="https://youtu.be/${escapeHtml(id)}" target="_blank" rel="noopener">Open YouTube</a>`;
// When a browser can't play a clip. Some have no H.265, which OBS can record in. Nobody is sent to another site for it.
export const cantPlayHtml = (cfg, file, tube) => `<div class="heavy" role="alert"><b>This browser can't play this clip${tube ? " from Drive" : ""}</b><p>${tube ? "YouTube has it as well." : "Save it to watch it."}</p><div>${tube ? TO_TUBE : ""}<a class="pill${tube ? "" : " w"}" href="${escapeHtml(downloadUrl(cfg, file.id))}">Download</a></div></div>`;
// Nothing came, so nobody can say whether it plays. at: the moment it goes on from, as words, or "".
export const lostHtml = (at) => `<div class="heavy" role="alert"><b>The clip didn't get here</b><p>The connection dropped, or Google didn't answer.${at ? ` It goes on from ${escapeHtml(at)}.` : ""}</p><div>${AGAIN}</div></div>`;
// YouTube says no to a video that is private, gone, or still being made ready.
export const noTubeHtml = (id) => `<div class="heavy" role="alert"><b>YouTube won't play it here</b><p>A new upload can take a while. A private one plays only on YouTube, for its owner.</p><div><button type="button" class="pill w" data-back>Play from Drive</button>${onTube(id)}</div></div>`;
// Neither side has it. why: Google's reason, or null when Drive gave the clip but the browser can't play it.
export const neitherHtml = (id, why) => `<div class="heavy" role="alert"><b>This clip won't play right now</b><p>YouTube won't show it here, and ${why === null ? "this browser can't play the one in Drive" : "Google Drive is holding it back for a while"}.</p><div>${AGAIN}${onTube(id)}</div></div>`;
// What YouTube's number for a failure means, in a few words. undefined: its player didn't load.
export const tubeWhy = (code) => ({ 100: "YouTube doesn't have it, or it's private", 101: "YouTube won't show it here", 150: "YouTube won't show it here" })[code] ?? "YouTube didn't load";

// Drive stops giving out a file for a while when it was watched or downloaded too often.
// Too many loads is the clip's own limit. For anything else Google may only be turning this visitor away.
export const refusedHtml = (tube, why = "downloadQuotaExceeded") => `<div class="heavy" role="alert"><b>Google Drive is holding this clip back</b><p>${/quota|^$/i.test(why) ? "It was loaded too often, so nobody gets it for a while." : "This browser doesn't get it right now."} ${tube ? "The YouTube version works." : "Try again later."}</p><div>${tube ? TO_TUBE : ""}<button type="button" class="pill${tube ? "" : " w"}" data-again>Try again</button></div></div>`;

/* ---- pages from before December 23 ----
   A browser that closed the page to save memory can bring back a stored copy of it, days old. Such a page asks for this
   file and for names that are long gone, and stayed bare without them. Now it gets the names, and then a new page. */
export const driveHtml = () => "";
export const moreHtml = () => "";
export const playerHtml = () => "";
export const viewHtml = () => "";
if (globalThis.document && !globalThis.reloadFresh) {
  let times = 3;
  try {
    times = Number(sessionStorage.oldPage ?? 0) + 1;
    sessionStorage.oldPage = times;
  } catch { /* one try, at an address the browser has nothing stored for */ }
  const fresh = new URL(location.href);
  fresh.searchParams.set("fresh", Date.now());
  const go = () => (times < 3 ? location.reload() : location.replace(fresh));
  if (times < 5) fetch(location.href, { cache: "reload" }).then(go, go);
}
