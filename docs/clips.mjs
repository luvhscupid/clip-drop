// Pure helpers for the clip page. cfg = { apiKey, folderId, siteUrl }.
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (char) => ENTITIES[char]);

export function listUrl(cfg) {
  const query = new URLSearchParams({
    q: `'${cfg.folderId}' in parents and trashed=false`,
    orderBy: "createdTime desc",
    fields: "files(id,name,createdTime)",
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

export function cardHtml(cfg, file) {
  const made = new Date(file.createdTime);
  const time = made.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const date = made.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const name = escapeHtml(file.name);
  return `<li class="clip">
<time datetime="${escapeHtml(file.createdTime)}"><strong>${escapeHtml(time)}</strong> ${escapeHtml(date)}</time>
<a href="?v=${encodeURIComponent(file.id)}">${name}</a>
<button type="button" data-copy="${escapeHtml(shareUrl(cfg, file.id))}" aria-label="Copy link to ${name}">Copy link</button>
</li>`;
}

export function playerHtml(cfg, id, failed) {
  const player = failed
    ? `<iframe src="${escapeHtml(previewUrl(id))}" title="Clip in the Google Drive player" allow="autoplay; fullscreen" allowfullscreen></iframe>`
    : `<video controls autoplay muted playsinline aria-label="Clip" src="${escapeHtml(videoUrl(cfg, id))}"></video>`;
  return `${player}
<a href="${escapeHtml(openUrl(id))}">Open in Drive</a>`;
}

// files is the folder listing: an id that is not in it gets no player and is not echoed.
export const viewHtml = (cfg, files, id) =>
  files.some((file) => file.id === id)
    ? playerHtml(cfg, id, false)
    : `<p>This clip isn't on this page.</p>
<a href="./">All clips</a>`;
