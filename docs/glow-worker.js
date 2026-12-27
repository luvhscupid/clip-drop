// Reads a clip's colours for the light around the player: a few small pictures of it, each as 5 by 3 cells.
// Nothing leaves the device from here. ambient.mjs says what becomes of them.
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from "./vendor/mediabunny-1.66.8.min.mjs";
import { COLS, ROWS, momentsOf } from "./ambient.mjs";

const EACH = 8; // points of a cell, each way: the browser's own shrinking takes only a few points of a big picture

onmessage = async ({ data }) => {
  let input;
  try {
    input = new Input({ source: new BlobSource(data.file), formats: ALL_FORMATS });
    const video = await input.getPrimaryVideoTrack().catch(() => null);
    if (!video || !(await video.canDecode())) return postMessage({ failed: "this browser can't read the clip" });
    const first = Math.max(0, await video.getFirstTimestamp());
    const { step, count } = momentsOf((await video.computeDuration()) - first);
    if (!count) return postMessage({ failed: "the clip has no length" });
    const w = COLS * EACH;
    const h = ROWS * EACH;
    const pen = new OffscreenCanvas(w, h).getContext("2d", { alpha: false, willReadFrequently: true });
    pen.imageSmoothingQuality = "high";
    const all = new Uint8Array(count * COLS * ROWS * 3);
    let i = 0;
    let seen = 0;
    for await (const sample of new VideoSampleSink(video).samplesAtTimestamps(Array.from({ length: count }, (_, n) => first + n * step))) {
      if (sample) {
        try {
          sample.draw(pen, 0, 0, w, h);
        } finally {
          sample.close();
        }
        seen++;
      }
      cells(pen.getImageData(0, 0, w, h).data, w, all, i++ * COLS * ROWS * 3); // without a picture: the one before it
    }
    if (!seen || i !== count) return postMessage({ failed: `${seen} of ${count} pictures came` });
    postMessage({ step, all });
  } catch (error) {
    console.error(error);
    postMessage({ failed: String(error?.message ?? error) });
  } finally {
    input?.dispose?.();
  }
};

function cells(points, w, all, to) {
  const sums = new Float64Array(COLS * ROWS * 3);
  for (let p = 0; p < points.length / 4; p++) {
    const cell = Math.floor(Math.floor(p / w) / EACH) * COLS + Math.floor((p % w) / EACH);
    for (let c = 0; c < 3; c++) sums[cell * 3 + c] += points[p * 4 + c];
  }
  sums.forEach((sum, n) => (all[to + n] = Math.round(sum / EACH ** 2)));
}
