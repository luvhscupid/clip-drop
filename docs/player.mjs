// Plays a clip straight from Drive. If the browser refuses it, tries once more through media-worker.js.
import { videoUrl } from "./clips.mjs";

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

async function workerUrl(cfg, file) {
  const sw = navigator.serviceWorker;
  if (!sw || !(Number(file.size) > 0)) throw new Error("no service worker or no file size");
  await sw.register("media-worker.js");
  if (!sw.controller) {
    await new Promise((resolve, reject) => {
      sw.addEventListener("controllerchange", resolve, { once: true });
      setTimeout(() => reject(new Error("the service worker did not start")), 5000);
    });
  }
  const read = async (start, end) => {
    const response = await fetch(videoUrl(cfg, file.id), { headers: { Range: `bytes=${start}-${end - 1}` } });
    if (response.status !== 206) throw new Error(`Drive answered ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
  const label = await hev1Offset(read, Number(file.size));
  return `media/${file.id}?${new URLSearchParams({ size: file.size, label, key: cfg.apiKey })}`;
}

export function watch(cfg, file, video, giveUp) {
  let tries = 0;
  const next = async () => {
    if (tries++) return giveUp();
    const time = video.currentTime;
    try {
      const url = await workerUrl(cfg, file);
      if (time) video.addEventListener("loadedmetadata", () => (video.currentTime = time), { once: true });
      video.src = url;
      video.play().catch(() => {}); // refused in Low Power Mode: the controls are there
    } catch (error) {
      console.error(error);
      giveUp();
    }
  };
  video.addEventListener("error", next);
  // Some browsers play only the sound of a video they can't decode, and report no error.
  video.addEventListener("loadedmetadata", () => video.videoWidth || next());
}
