// Plays the original clip with as little as possible between the file and the phone.
// 1. The browser streams it from Drive by itself. Nothing of ours runs while it plays.
// 2. H.265 on Apple devices, which they refuse as it is labelled: the whole clip is fetched, relabelled, then played.
// 3. "Play now", or a clip too big for 2: media-worker.js relabels it while it streams.
import { videoUrl } from "./clips.mjs";

const PIECE = 4 * 1024 * 1024;
const LANES = 4; // pieces fetched at the same time
const LARGEST = 600 * 1024 * 1024; // more than this is too much for a phone to hold
const APPLE = globalThis.navigator?.vendor?.startsWith("Apple") ?? false;

const ascii = (bytes, at) => String.fromCharCode(...bytes.subarray(at, at + 4));

// The index of an MP4 ("moov"), and where it starts. read(start, end) gives the bytes from start up to end.
// OBS writes the index last, and Drive can take a second over every request, so the end of the file is read first:
// one request in place of five.
const TAIL = 256 * 1024;
export async function readIndex(read, size) {
  const from = Math.max(0, size - TAIL);
  const tail = await read(from, size);
  const ends = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  for (let i = tail.length - 8; i >= 4; i--) {
    if (tail[i] !== 0x6d || ascii(tail, i) !== "moov") continue;
    const length = ends.getUint32(i - 4);
    // Its first box is always "mvhd": the same four letters inside the video don't have that
    if (length > 16 && i - 4 + length <= tail.length && ascii(tail, i + 8) === "mvhd") return { at: from + i - 4, bytes: tail.slice(i - 4, i - 4 + length) };
  }
  let at = 0;
  while (at + 16 <= size) {
    const head = await read(at, at + 16);
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    let length = view.getUint32(0);
    if (length === 1) length = Number(view.getBigUint64(8));
    if (length === 0) length = size - at;
    if (length < 8) return null;
    if (ascii(head, 4) === "moov") return { at, bytes: await read(at, Math.min(at + length, size)) };
    at += length;
  }
  return null;
}

// Apple devices refuse H.265 in an MP4 when it is labelled "hev1" and play the same video labelled "hvc1".
// Returns where that label sits in the file, or -1.
export function hev1Offset(index) {
  const moov = index?.bytes ?? [];
  // "stsd", version and count (8 bytes), then the first entry's size (4 bytes) and its label
  for (let i = 0; i + 20 <= moov.length; i++) {
    if (moov[i] === 0x73 && ascii(moov, i) === "stsd" && ascii(moov, i + 16) === "hev1") return index.at + i + 16;
  }
  return -1;
}

// How busy the picture is over the clip, as count numbers from 0 to 1. The index lists the size of every frame,
// and a fight takes more bytes than a loading screen. Null when the index doesn't say.
export function busyness(index, count) {
  const moov = index?.bytes;
  if (!moov) return null;
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
  const boxes = function* (from, to) {
    for (let at = from; at + 8 <= to; ) {
      const length = view.getUint32(at);
      if (length < 8 || at + length > to) return;
      yield { type: ascii(moov, at + 4), from: at + 8, to: at + length };
      at += length;
    }
  };
  const inside = (box, ...path) => path.reduce((found, type) => found && [...boxes(found.from, found.to)].find((one) => one.type === type), box);
  const root = { from: 8, to: moov.length };
  const track = [...boxes(root.from, root.to)].find((box) => {
    const handler = box.type === "trak" && inside(box, "mdia", "hdlr");
    return handler && handler.from + 12 <= handler.to && ascii(moov, handler.from + 8) === "vide";
  });
  const sizes = track && inside(track, "mdia", "minf", "stbl", "stsz");
  if (!sizes || sizes.from + 12 > sizes.to || view.getUint32(sizes.from + 4)) return null;
  const frames = Math.min(view.getUint32(sizes.from + 8), (sizes.to - sizes.from - 12) >> 2);
  if (frames < count) return null;
  const sums = Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * frames) / count);
    const to = Math.floor(((i + 1) * frames) / count);
    let sum = 0;
    for (let frame = from; frame < to; frame++) sum += view.getUint32(sizes.from + 12 + frame * 4);
    return sum / (to - from);
  });
  // A few whole pictures are far bigger than the rest: they must not flatten everything else.
  const sorted = [...sums].sort((a, b) => a - b);
  const low = sorted[Math.floor(count * 0.03)];
  const high = sorted[Math.floor(count * 0.97)];
  return high > low ? sums.map((sum) => Math.max(0, Math.min(1, (sum - low) / (high - low)))) : null;
}

// Fetches the whole clip in pieces with get(start, end), which gives a Blob.
export async function download(get, size, onProgress) {
  const pieces = new Array(Math.ceil(size / PIECE));
  let next = 0;
  let done = 0;
  const lane = async () => {
    while (next < pieces.length) {
      const i = next++;
      pieces[i] = await get(i * PIECE, Math.min(size, (i + 1) * PIECE));
      done += pieces[i].size;
      onProgress(done / size);
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  return new Blob(pieces);
}

// H.265 on an iPhone has to come whole before it plays, often over 200 MB. Once watched it is kept in the browser, so
// the next time starts at once and asks Drive for nothing. The oldest make room. The browser may clear all of it.
const SHELF = "clip-drop clips";
const ROOM = 600 * 1024 * 1024;
const shelfKey = (id) => `kept/${id}`;
export async function takeKept(id, store = globalThis.caches) {
  return (await (await store?.open(SHELF))?.match(shelfKey(id)))?.blob() ?? null;
}
export async function keepClip(id, clip, store = globalThis.caches, room = navigator.storage?.estimate?.()) {
  const { quota = 0, usage = 0 } = (await room) ?? {};
  if (!store || clip.size > ROOM || quota - usage < clip.size * 2) return false;
  const shelf = await store.open(SHELF);
  const held = [];
  for (const key of await shelf.keys()) held.push({ key, size: Number((await shelf.match(key)).headers.get("x-size")) || 0 });
  let total = held.reduce((sum, one) => sum + one.size, clip.size);
  for (const { key, size } of held) {
    if (total <= ROOM) break;
    await shelf.delete(key);
    total -= size;
  }
  await shelf.put(shelfKey(id), new Response(clip, { headers: { "Content-Type": "video/mp4", "x-size": String(clip.size) } }));
  return true;
}
// Lets go of clips that are no longer in the folder.
export async function tidyKept(ids, store = globalThis.caches) {
  if (!(await store?.has(SHELF))) return;
  const shelf = await store.open(SHELF);
  for (const key of await shelf.keys()) if (!ids.includes((key.url ?? key).split("/").pop())) await shelf.delete(key);
}

async function startWorker() {
  const sw = navigator.serviceWorker;
  if (!sw) throw new Error("no service worker");
  const file = "media-worker.js?3"; // raise the number with every change to it
  await sw.register(file);
  const late = AbortSignal.timeout(5000);
  while (!sw.controller?.scriptURL.endsWith(file)) {
    await new Promise((resolve, reject) => {
      sw.addEventListener("controllerchange", resolve, { once: true });
      late.addEventListener("abort", () => reject(new Error("the service worker did not start")));
    });
  }
}

// onProgress gets 0 to 1 while a clip has to be fetched first, and null when it can play.
// Returns { playNow, stop, facts, index }; facts is what stats.mjs shows.
// known, if this browser has read the clip's index before, is { label }.
export function watch(cfg, file, video, onProgress, giveUp, known) {
  const size = Number(file.size) || 0;
  const facts = { path: "native", size, seconds: Number(file.videoMediaMetadata?.durationMillis) / 1000 || 0, fetched: 0, fetchTime: 0 };
  const stopped = new AbortController();
  let attempt = new AbortController(); // the way being tried; aborted when the next one takes over
  let blobUrl;

  const range = async (start, end, signal) => {
    const response = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}` }, signal });
    if (response.status !== 206) throw Object.assign(new Error(`Drive answered ${response.status}`), { refused: response.status === 403 || response.status === 429 });
    return response;
  };
  const index = known ? Promise.resolve(null) : readIndex(async (start, end) => new Uint8Array(await (await range(start, end, stopped.signal)).arrayBuffer()), size).catch(() => null);
  const label = known ? Promise.resolve(known.label) : index.then(hev1Offset);

  const play = (url) => {
    onProgress(null);
    if (video.getAttribute("src") !== url) video.src = url; // it may be loading already
    // Sound needs a tap first, so a shared link starts without it. Low Power Mode refuses that too: the play button is there.
    video.play().catch((error) => {
      if (error.name !== "NotAllowedError" || video.muted) return;
      video.muted = true;
      video.play().catch(() => {});
    });
  };
  const native = () => play(videoUrl(cfg, file.id));
  const whole = async (signal) => {
    if (!size || size > LARGEST) throw new Error("too big to fetch first");
    const old = await takeKept(file.id).catch(() => null);
    if (signal.aborted) return;
    if (old?.size === size) {
      facts.path = "whole"; // from this browser
      blobUrl = URL.createObjectURL(old);
      return play(blobUrl);
    }
    onProgress(0);
    const began = performance.now();
    const clip = await download(
      async (start, end) => (await range(start, end, signal)).blob(),
      size,
      (part) => {
        if (signal.aborted) return;
        facts.fetched = part * size;
        facts.fetchTime = (performance.now() - began) / 1000;
        onProgress(part);
      },
    );
    const at = await label;
    if (signal.aborted) return;
    const parts = at > 0 ? [clip.slice(0, at), "hvc1", clip.slice(at + 4)] : [clip];
    const ready = new Blob(parts, { type: "video/mp4" });
    blobUrl = URL.createObjectURL(ready);
    play(blobUrl);
    // After it has played, not during: the phone needs all it has for the picture
    video.addEventListener("ended", () => keepClip(file.id, ready).catch(() => {}), { signal: stopped.signal, once: true });
  };
  const worker = async (signal) => {
    onProgress(null);
    await startWorker();
    const query = new URLSearchParams({ size, label: await label, key: cfg.apiKey });
    if (!signal.aborted) play(`media/${file.id}?${query}`);
  };

  const ways = { native, whole, worker };
  const take = async (name) => {
    attempt.abort();
    if (stopped.signal.aborted) return;
    const { signal } = (attempt = new AbortController());
    facts.path = name;
    if (name !== "native") {
      video.removeAttribute("src"); // or the browser keeps loading the one that failed
      video.load();
    }
    try {
      await ways[name](signal);
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      if (error.refused) giveUp(true);
      else failed(name);
    }
  };
  const failed = async (name) => {
    if (name !== facts.path) return;
    if (name === "worker") return giveUp();
    if (name === "whole") return take("worker");
    // H.265 that is no fault of the label: this browser can't play it, however it arrives.
    if ((await label) > 0 && !APPLE) return giveUp();
    if (facts.path === "native") take("whole");
  };

  const { signal } = stopped;
  video.addEventListener("error", () => video.getAttribute("src") && failed(facts.path), { signal });
  // Some browsers play only the sound of a video they can't decode, and report no error.
  const check = () => video.videoWidth || failed(facts.path);
  if (video.error) video.removeAttribute("src"); // it failed while it was getting ready: try once more
  video.addEventListener("loadedmetadata", check, { signal });
  if (APPLE) label.then((at) => at > 0 && failed("native")); // no need to wait for the refusal
  take(APPLE && known?.label > 0 ? "whole" : "native");
  if (video.readyState) check();

  return {
    facts,
    index,
    playNow: () => facts.path === "whole" && !blobUrl && take("worker"),
    stop() {
      stopped.abort();
      attempt.abort();
      video.removeAttribute("src");
      video.load();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    },
  };
}
