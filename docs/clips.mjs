// Pure helpers for the clip page. cfg = { apiKey, folderId, siteUrl }.
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ENTITIES[char]);

export function listUrl(cfg) {
  const query = new URLSearchParams({
    q: `'${cfg.folderId}' in parents and trashed=false`,
    orderBy: "createdTime desc",
    fields: "files(id,name,createdTime,size,thumbnailLink,videoMediaMetadata(durationMillis))",
    pageSize: "1000", // shortcut: only the newest 1000 show, add paging when the folder gets there
    key: cfg.apiKey,
  });
  return `https://www.googleapis.com/drive/v3/files?${query}`;
}

export const videoUrl = (cfg, id) => `https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${cfg.apiKey}`;
export const previewUrl = (id) => `https://drive.google.com/file/d/${id}/preview`;
export const openUrl = (id) => `https://drive.google.com/file/d/${id}/view`;
export const shareUrl = (cfg, id) => `${cfg.siteUrl}/?v=${id}`;

export function selectedId(search) {
  const id = new URLSearchParams(search).get("v");
  return id && /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

// OBS names a replay "Replay 2026-12-22 20-53-37.mp4". That is when it happened; createdTime is only when it was uploaded.
const OBS_NAME = /^(?:Replay[ _])?(\d{4})-(\d\d)-(\d\d)[ _](\d\d)-(\d\d)-(\d\d)(?:\.\w+)?$/i;

export function recordedAt(file) {
  const parts = OBS_NAME.exec(file.name);
  if (!parts) return new Date(file.createdTime);
  const [year, month, ...rest] = parts.slice(1).map(Number);
  return new Date(year, month - 1, ...rest);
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

// A clip renamed in Drive is called by that name. Any other clip is called by its time.
export function clipText(file, now) {
  const made = recordedAt(file);
  const time = clock(made);
  const day = dayName(made, now);
  const name = OBS_NAME.test(file.name) ? "" : String(file.name).replace(/\.\w{2,4}$/, "");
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

function stillHtml(file) {
  const small = stillUrl(file, 640);
  const img = small
    ? `<img src="${escapeHtml(small)}" srcset="${escapeHtml(small)} 640w, ${escapeHtml(stillUrl(file, 1000))} 1000w, ${escapeHtml(stillUrl(file, 1600))} 1600w" sizes="(max-width: 40rem) 100vw, var(--sizes, 24rem)" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : "";
  const length = clipLength(file);
  return `<span class="still">${img}${length ? `<span class="length">${length}</span>` : ""}</span>`;
}

export function cardHtml(cfg, file, withDay = false) {
  const { title, name, time, day } = clipText(file);
  const under = [withDay && day, name && time].filter(Boolean).join(", ");
  return `<li class="clip">
<a href="?v=${encodeURIComponent(file.id)}" title="${escapeHtml(file.name)}">${stillHtml(file)}
<strong>${escapeHtml(title)}</strong>${under ? ` <span class="under">${escapeHtml(under)}</span>` : ""}</a>
<button type="button" data-copy="${escapeHtml(shareUrl(cfg, file.id))}" aria-label="Copy link to ${escapeHtml(title)}">Copy link</button>
</li>`;
}

export function listHtml(cfg, files, now) {
  const days = new Map();
  for (const file of newestFirst(files)) {
    const day = dayName(recordedAt(file), now);
    days.set(day, [...(days.get(day) ?? []), file]);
  }
  return [...days]
    .map(([day, clips]) => `<section><h2>${escapeHtml(day)}</h2><ul class="clips">${clips.map((file) => cardHtml(cfg, file)).join("")}</ul></section>`)
    .join("");
}

export function moreHtml(cfg, files, id) {
  const others = newestFirst(files).filter((file) => file.id !== id).slice(0, 6);
  return others.length
    ? `<section><h2>More clips</h2><ul class="clips">${others.map((file) => cardHtml(cfg, file, true)).join("")}</ul></section>`
    : "";
}

export function playerHtml(cfg, id, failed) {
  const player = failed
    ? `<iframe src="${escapeHtml(previewUrl(id))}" title="Clip in the Google Drive player" allow="autoplay; fullscreen" allowfullscreen></iframe>`
    : `<video controls autoplay muted playsinline aria-label="Clip" src="${escapeHtml(videoUrl(cfg, id))}"></video>`;
  return `${player}
<a href="${escapeHtml(openUrl(id))}">Open in Drive</a>`;
}

// Drive's embedded player covers the picture with its own controls on a phone, so there the still links out instead.
export function driveHtml(file) {
  const still = stillUrl(file, 1600);
  return `<a class="drive" href="${escapeHtml(openUrl(file.id))}">${still ? `<img src="${escapeHtml(still)}" alt="" referrerpolicy="no-referrer">` : ""}<span>Play in Google Drive</span></a>`;
}

// files is the folder listing: an id that is not in it gets no player and is not echoed.
export const viewHtml = (cfg, files, id) =>
  files.some((file) => file.id === id)
    ? playerHtml(cfg, id, false)
    : `<div class="notice"><p>This clip isn't on this page.</p>
<p>It may have been deleted. <a href="./">All clips</a></p></div>`;
