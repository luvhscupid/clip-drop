// Reads a clip's colours for the light around the player: a few small pictures of it, each as 5 by 3 cells.
// Nothing leaves the device from here. ambient.mjs says what becomes of them. It gets { step, count, from } first, then
// { cells } for each moment as it comes, and { done } or { failed } at the end.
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
    const from = data.before?.step === step ? Math.min(count, data.before.count) : 0; // where an earlier try got to
    postMessage({ step, count, from });
    let i = from;
    let seen = from;
    for await (const sample of new VideoSampleSink(video).samplesAtTimestamps(Array.from({ length: count - from }, (_, n) => first + (from + n) * step))) {
      if (sample) {
        try {
          sample.draw(pen, 0, 0, w, h);
        } finally {
          sample.close();
        }
        seen++;
      }
      const all = new Uint8Array(COLS * ROWS * 3);
      cells(pen.getImageData(0, 0, w, h).data, w, all, 0); // without a picture: the one before it
      i++;
      postMessage({ cells: all });
    }
    if (!seen || i !== count) return postMessage({ failed: `${seen} of ${count} pictures came` });
    postMessage({ done: true });
  } catch (error) {
    console.error(error);
    postMessage({ failed: String(error?.message ?? error) });
  } finally {
    input?.dispose?.();
  }
};

// The light starts where the picture ends, so a cell at an edge is its outermost row or column of points and not all of it.
function cells(points, w, all, to) {
  const h = ROWS * EACH;
  const sums = new Float64Array(COLS * ROWS * 3);
  const many = new Float64Array(COLS * ROWS);
  for (let p = 0; p < w * h; p++) {
    const x = p % w;
    const y = (p - x) / w;
    const col = Math.floor(x / EACH);
    const row = Math.floor(y / EACH);
    const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
    if (!edge && (row === 0 || row === ROWS - 1 || col === 0 || col === COLS - 1)) continue;
    const cell = row * COLS + col;
    many[cell]++;
    for (let c = 0; c < 3; c++) sums[cell * 3 + c] += points[p * 4 + c];
  }
  sums.forEach((sum, n) => (all[to + n] = Math.round(sum / many[Math.floor(n / 3)])));
}
