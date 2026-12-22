// Plays the original clip. It is fetched in pieces and starts once the rest will arrive in time, so it never stops halfway.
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

// Fetches the clip in pieces with get(start, end), which gives a Blob. The last piece comes first: OBS puts the
// file's index there. onReady is called once, when the rest will arrive before playback needs it.
export function download(get, size, seconds, { onProgress, onReady }, now = () => performance.now()) {
  const pieces = Array.from({ length: Math.ceil(size / PIECE) }, () => {
    const piece = {};
    piece.promise = new Promise((resolve, reject) => Object.assign(piece, { resolve, reject }));
    return piece;
  });
  const queue = [pieces.length - 1, ...pieces.keys()].slice(0, pieces.length);
  const began = now();
  let done = 0;
  let ready = false;
  const lane = async () => {
    while (queue.length) {
      const i = queue.shift();
      const piece = await get(i * PIECE, Math.min(size, (i + 1) * PIECE));
      pieces[i].resolve(piece);
      done += piece.size;
      onProgress(done / size);
      const left = ((size - done) * (now() - began)) / done; // milliseconds, at the speed so far
      if (!ready && done >= Math.min(size, LANES * PIECE) && left <= seconds * 1000 * 0.75) {
        ready = true;
        onReady();
      }
    }
  };
  const whole = Promise.all(Array.from({ length: LANES }, lane)).then(async () => new Blob(await Promise.all(pieces.map((piece) => piece.promise))));
  whole.catch((error) => pieces.forEach((piece) => piece.reject(error)));
  for (const piece of pieces) piece.promise.catch(() => {}); // whoever reads it hears about it
  // The bytes from start, at most a megabyte and only from one piece. Waits for them, and fetches them next.
  const read = async (start, end) => {
    const i = Math.floor(start / PIECE);
    const waiting = queue.indexOf(i);
    if (waiting > 0) queue.unshift(...queue.splice(waiting, 1));
    const from = start - i * PIECE;
    const piece = await pieces[i].promise;
    return new Uint8Array(await piece.slice(from, Math.min(from + 1048576, from + end - start)).arrayBuffer());
  };
  return { whole, read };
}

const WORKER = "media-worker.js?2"; // raise the number with every change to the file

async function startWorker() {
  const sw = navigator.serviceWorker;
  if (!sw) throw new Error("no service worker");
  await sw.register(WORKER);
  const late = AbortSignal.timeout(5000);
  while (!sw.controller?.scriptURL.endsWith(WORKER)) {
    await new Promise((resolve, reject) => {
      sw.addEventListener("controllerchange", resolve, { once: true });
      late.addEventListener("abort", () => reject(new Error("the service worker did not start")));
    });
  }
  return sw.controller;
}

// Lets the worker ask this page for the clip's bytes. Resolves once the worker has the line open.
function connect(worker, id, read) {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    setTimeout(() => reject(new Error("the service worker did not answer")), 2000);
    port1.onmessage = async ({ data }) => {
      if (data === "open") return resolve();
      try {
        const bytes = await read(data.start, data.end);
        port1.postMessage({ n: data.n, bytes }, [bytes.buffer]);
      } catch {
        port1.postMessage({ n: data.n });
      }
    };
    worker.postMessage({ id }, [port2]);
  });
}

// onProgress gets 0 to 1 while the clip loads, then null once it plays. Returns a function that plays without waiting.
export function watch(cfg, file, video, onProgress, giveUp) {
  const size = Number(file.size) || 0;
  const seconds = Number(file.videoMediaMetadata?.durationMillis) / 1000 || 30; // Drive doesn't know the length of a new clip yet
  const stop = new AbortController();
  const range = async (start, end, signal) => {
    const response = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}` }, signal });
    if (response.status !== 206) throw new Error(`Drive answered ${response.status}`);
    return response;
  };
  const label = hev1Offset(async (start, end) => new Uint8Array(await (await range(start, end)).arrayBuffer()), size).catch(() => -1);
  const worker = startWorker();
  worker.catch(() => {});

  let clip;
  let started = false;
  const relabelled = async (start, end) => {
    const bytes = await clip.read(start, end);
    const at = await label;
    if (at > 0) [..."hvc1"].forEach((char, i) => {
      if (at + i >= start && at + i < start + bytes.length) bytes[at + i - start] = char.charCodeAt(0);
    });
    return bytes;
  };

  // Each way gives an address for the video, or throws. The next one is tried when the browser refuses it.
  const ways = [
    async () => videoUrl(cfg, file.id),
    async () => {
      await worker;
      return `media/${file.id}?${new URLSearchParams({ size, label: await label, key: cfg.apiKey })}`;
    },
  ];
  const play = (url) => {
    started = true;
    onProgress(null);
    const time = video.currentTime;
    if (time) video.addEventListener("loadedmetadata", () => (video.currentTime = time), { once: true });
    video.src = url;
    video.play().catch(() => {}); // refused in Low Power Mode: the play button is there
  };
  const next = async () => {
    stop.abort();
    const way = ways.shift();
    if (!way) return giveUp();
    try {
      play(await way());
    } catch (error) {
      console.error(error);
      next();
    }
  };
  const fromPieces = async () => {
    await connect(await worker, file.id, relabelled);
    if (!started) play(`media/${file.id}?${new URLSearchParams({ size, page: 1 })}`);
  };

  video.addEventListener("error", () => video.getAttribute("src") && next());
  // Some browsers play only the sound of a video they can't decode, and report no error.
  video.addEventListener("loadedmetadata", () => video.videoWidth || next());

  if (!size || size > LARGEST) {
    next();
    return () => {};
  }
  onProgress(0);
  clip = download((start, end) => range(start, end, stop.signal).then((response) => response.blob()), size, seconds, {
    onProgress: (part) => started || onProgress(part),
    onReady: () => fromPieces().catch((error) => console.error(error)), // then the whole clip is waited for
  });
  clip.whole
    .then(async (blob) => {
      await new Promise((resolve) => setTimeout(resolve, 2500)); // gives fromPieces its turn
      if (started) return;
      const at = await label;
      const parts = at > 0 ? [blob.slice(0, at), "hvc1", blob.slice(at + 4)] : [blob];
      play(URL.createObjectURL(new Blob(parts, { type: "video/mp4" })));
    })
    .catch((error) => started || (console.error(error), next()));
  return () => started || fromPieces().catch(() => started || next());
}
