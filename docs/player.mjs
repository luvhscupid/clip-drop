// Plays the original clip. A connection that can't keep up with it gets the whole clip first, so it never stops halfway.
import { videoUrl } from "./clips.mjs";

const PIECE = 4 * 1024 * 1024;
const LANES = 4; // pieces fetched at the same time
const LARGEST = 600 * 1024 * 1024; // more than this is too much for a phone to hold

const ascii = (bytes, at) => String.fromCharCode(...bytes.subarray(at, at + 4));

// Apple devices refuse H.265 in an MP4 when it is labelled "hev1" and play the same video labelled "hvc1".
// Returns where that label sits in the file, or -1. read(start, end) gives the bytes from start up to end.
export async function hev1Offset(read, size) {
  let at = 0;
  while (at + 16 <= size) {
    const head = await read(at, at + 16);
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    let length = view.getUint32(0);
    if (length === 1) length = Number(view.getBigUint64(8));
    if (length === 0) length = size - at;
    if (length < 8) return -1;
    if (ascii(head, 4) === "moov") {
      const moov = await read(at, Math.min(at + length, size));
      // "stsd", version and count (8 bytes), then the first entry's size (4 bytes) and its label
      for (let i = 0; i + 20 <= moov.length; i++) {
        if (moov[i] === 0x73 && ascii(moov, i) === "stsd" && ascii(moov, i + 16) === "hev1") return at + i + 16;
      }
      return -1;
    }
    at += length;
  }
  return -1;
}

// Fetches the clip in pieces with get(start, end), which gives a Blob. Once the first pieces show how fast the
// connection is, it stops and returns null if the clip can simply be streamed: half as fast again as it plays.
export async function download(get, size, seconds, onProgress, now = () => performance.now()) {
  const pieces = new Array(Math.ceil(size / PIECE));
  const began = now();
  let next = 0;
  let done = 0;
  let fast = false;
  let judged = false;
  const lane = async () => {
    while (next < pieces.length && !fast) {
      const i = next++;
      pieces[i] = await get(i * PIECE, Math.min(size, (i + 1) * PIECE));
      done += pieces[i].size;
      if (!judged && done >= LANES * PIECE && done < size) {
        judged = true;
        const speed = done / (now() - began); // bytes per millisecond
        fast = speed >= (1.5 * size) / (seconds * 1000);
      }
      if (!fast) onProgress(done / size);
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  return fast ? null : new Blob(pieces);
}

async function workerUrl(cfg, file, label) {
  const sw = navigator.serviceWorker;
  if (!sw || !(Number(file.size) > 0)) throw new Error("no service worker or no file size");
  await sw.register("media-worker.js");
  if (!sw.controller) {
    await new Promise((resolve, reject) => {
      sw.addEventListener("controllerchange", resolve, { once: true });
      setTimeout(() => reject(new Error("the service worker did not start")), 5000);
    });
  }
  return `media/${file.id}?${new URLSearchParams({ size: file.size, label: await label, key: cfg.apiKey })}`;
}

// onProgress gets 0 to 1 while the clip is fetched, then null. Returns a function that plays without waiting.
export function watch(cfg, file, video, onProgress, giveUp) {
  const size = Number(file.size) || 0;
  const seconds = Number(file.videoMediaMetadata?.durationMillis) / 1000 || 30; // Drive doesn't know the length of a new clip yet
  const stop = new AbortController();
  const get = async (start, end) => {
    const response = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}` }, signal: stop.signal });
    if (response.status !== 206) throw new Error(`Drive answered ${response.status}`);
    return response.blob();
  };
  // Not stopped with the rest: the worker needs it too.
  const label = hev1Offset(async (start, end) => {
    const response = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}` } });
    if (response.status !== 206) throw new Error(`Drive answered ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }, size).catch(() => -1);

  const direct = async () => videoUrl(cfg, file.id);
  const worker = () => workerUrl(cfg, file, label);
  const ways = [direct, worker];
  let started = false;

  const play = (url) => {
    const time = video.currentTime;
    if (time) video.addEventListener("loadedmetadata", () => (video.currentTime = time), { once: true });
    video.src = url;
    video.play().catch(() => {}); // refused in Low Power Mode: the play button is there
  };
  const next = async () => {
    const way = ways.shift();
    if (!way) return giveUp();
    try {
      play(await way());
    } catch (error) {
      console.error(error);
      next();
    }
  };
  const stream = async () => {
    if (started) return;
    started = true;
    stop.abort();
    onProgress(null);
    if (navigator.vendor.startsWith("Apple") && (await label) > 0) ways.shift(); // the plain address is sure to fail
    next();
  };

  video.addEventListener("error", () => video.getAttribute("src") && next());
  // Some browsers play only the sound of a video they can't decode, and report no error.
  video.addEventListener("loadedmetadata", () => video.videoWidth || next());

  if (!size || size > LARGEST) {
    stream();
  } else {
    onProgress(0);
    download(get, size, seconds, (part) => started || onProgress(part))
      .then(async (clip) => {
        if (started) return;
        if (!clip) return stream();
        const at = await label;
        const parts = at > 0 ? [clip.slice(0, at), "hvc1", clip.slice(at + 4)] : [clip];
        started = true;
        onProgress(null);
        play(URL.createObjectURL(new Blob(parts, { type: "video/mp4" })));
      })
      .catch((error) => {
        if (!started) console.error(error);
        stream();
      });
  }
  return stream;
}
