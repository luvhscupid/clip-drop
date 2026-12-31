// Puts recordings one after the other in one file, away from the page. Nothing is opened or compressed here: every packet goes over
// as it is. For a clip that doesn't fit, fit-worker.js made a copy of its picture before, and that one goes in with the clip's sound. They are read and written a few megabytes at a time, so their size doesn't matter, and they are never written to.
// Raise the numbers after the names here and in desk.mjs with every change to these files.
import { ALL_FORMATS, BlobSource, EncodedAudioPacketSource, EncodedPacketSink, EncodedVideoPacketSource, Input, Mp4OutputFormat, Output, StreamTarget } from "./vendor/mediabunny-1.66.8.min.mjs";
import { alike, canChange, isWhole, odd, setsOf, sew, step, withSets } from "./joinplan.mjs?2";

const said = (text) => Object.assign(new Error(text), { plain: true });
const NEAR = 1e-4;
const SHELF = "clip-drop-copies"; // see fit-worker.js. The page clears it out by itself
const bytesOf = (about) => (about ? (ArrayBuffer.isView(about) ? new Uint8Array(about.buffer, about.byteOffset, about.byteLength) : new Uint8Array(about)) : new Uint8Array());

// What a clip is, without its pictures: the times of all its packets, and how they are stored.
async function look(file) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack();
  const config = await video?.getDecoderConfig();
  if (!config) throw new Error("no picture");
  const packets = new EncodedPacketSink(video);
  const times = [];
  let end = 0;
  for await (const { timestamp, duration } of packets.packets(undefined, undefined, { metadataOnly: true })) {
    times.push(timestamp);
    end = Math.max(end, timestamp + duration);
  }
  if (!times.length) throw new Error("no picture");
  const opens = await packets.getFirstPacket();
  const count = times.length;
  const leads = times.some((time) => time < times[0] - NEAR); // pictures that are shown before it and may need an older one
  times.sort((a, b) => a - b);
  const [codec, w, h, full, rotation, flip, colours, hdr] = await Promise.all([video.getCodec(), video.getDisplayWidth(), video.getDisplayHeight(), video.getCodecParameterString(), video.getRotation(), video.getFlip(), video.getColorSpace(), video.hasHighDynamicRange()]);
  const about = bytesOf(config.description);
  const sets = canChange(codec) && about.length ? setsOf(about, codec) : null; // without a head they are in the packets, which MP4 doesn't do
  const sounds = await Promise.all((await input.getAudioTracks()).map(async (track) => {
    const starts = [];
    const longs = [];
    for await (const { timestamp, duration } of new EncodedPacketSink(track).packets(undefined, undefined, { metadataOnly: true })) {
      starts.push(timestamp);
      longs.push(duration);
    }
    const [kind, rate, channels, name] = await Promise.all([track.getCodec(), track.getSampleRate(), track.getNumberOfChannels(), track.getName?.()]);
    return { track, times: starts, long: longs.sort((a, b) => a - b)[longs.length >> 1] ?? 0, codec: kind, rate, channels, name };
  }));
  const pause = step(times);
  return {
    input, video, config, count, sets, codec, w, h, about, sounds, hdr,
    kind: full?.split(".")[0].replace(/^(avc|hev|hvc)\d/, "") + full?.split(".")[1]?.slice(0, codec === "avc" ? 2 : 9),
    turned: rotation, flipped: Boolean(flip), shape: Math.round((config.displayAspectWidth ?? 0) * 1e3 / (config.displayAspectHeight ?? 1)),
    colours: colours?.transfer ? JSON.stringify([colours.primaries, colours.transfer, colours.matrix, Boolean(colours.fullRange)]) : "",
    fps: pause ? 1 / pause : 0, first: times[0], end: end > times.at(-1) + NEAR ? end : times.at(-1) + pause,
    early: times[0] < -0.002, whole: !leads && Boolean(opens) && (!canChange(codec) || Boolean(sets)) && isWhole(opens.data, codec, sets?.size),
  };
}
const lookAt = (file) => look(file).catch((error) => {
  if (error?.name === "NotReadableError" || error?.name === "NotFoundError") throw error; // the file is gone
  console.warn(error);
  return { unread: true, sounds: [] };
});
const plainly = ({ input, video, config, sounds, sets, ...rest }) => ({ ...rest, sounds: sounds.map(({ track, times, ...one }) => one) });

// Where it goes when the browser has no window to save in: the browser's own storage, and from there to the downloads.
async function shelf() {
  const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(SHELF, { create: true });
  return folder.getFileHandle(`${crypto.randomUUID()}.mp4`, { create: true });
}

let going; // the output being made, to stop it
let stopped = false;
const running = () => { if (stopped) throw new DOMException("stopped", "AbortError"); };

// The clip with the picture of its copy. The copy counts its time from the clip's first picture (shift), its sound stays on the clip's.
async function withCopy(clip, { copy, shift }) {
  const made = await look(copy);
  return { ...made, sounds: clip.sounds, shift, first: made.first + shift, end: made.end + shift };
}

// copies: for each file a copy of its picture, { copy, shift }, or nothing.
async function join(files, handle, copies = []) {
  const clips = [];
  for (const [n, file] of files.entries()) {
    const clip = await lookAt(file);
    clips.push(copies[n] ? await withCopy(clip, copies[n]) : clip);
  }
  const why = odd(clips);
  const bad = why.findIndex(Boolean);
  if (bad >= 0) throw said(`"${files[bad].name}" doesn't fit. ${why[bad]}`);
  const places = sew(clips).map((place, n) => ({ ...place, add: place.add + (clips[n].shift ?? 0) })); // add is for the picture
  const [one] = clips;
  const mixed = clips.some((clip) => clip.sets && !alike(clip.sets, one.sets));
  if (mixed && clips.some((clip) => clip.sets.size !== one.sets.size)) throw said("One of these was put together by another program and can't be joined as it is.");
  // What goes into the file: the packet, and where settings change its own in front of every whole picture.
  const packed = (clip, packet) => (mixed && packet.type === "key" ? withSets(packet.data, clip.codec, clip.sets) : packet.data);

  handle ??= await shelf();
  // Until close() the new file is a hidden one beside it, so one that was cut off never looks like a video.
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "reserve" }), target: new StreamTarget(await handle.createWritable(), { chunked: true, chunkSize: 8 * 1024 * 1024 }) });
  going = output;
  running();
  const picture = new EncodedVideoPacketSource(one.codec);
  output.addVideoTrack(picture, { rotation: one.turned, maximumPacketCount: clips.reduce((sum, { count }) => sum + count, 0) });
  const sounds = one.sounds.map(({ codec, name }, t) => {
    const made = new EncodedAudioPacketSource(codec);
    output.addAudioTrack(made, { ...(name && { name }), maximumPacketCount: Math.max(1, places.reduce((sum, { sounds: all }) => sum + all[t].to - all[t].from, 0)) });
    return made;
  });
  const all = files.reduce((sum, { size }, n) => sum + (copies[n]?.copy.size ?? size), 0);
  let read = 0;
  let told = 0;
  const tell = (bytes) => { // reading it all twice: once to write it, once to check it
    read += bytes;
    if (performance.now() - told < 150) return;
    told = performance.now();
    postMessage({ part: Math.min(1, read / all / 2) });
  };

  try {
    await output.start();
    const pictures = async () => {
      const meta = { decoderConfig: one.config };
      for (const [n, clip] of clips.entries()) {
        for await (const packet of new EncodedPacketSink(clip.video).packets()) {
          running();
          await picture.add(packet.clone({ data: packed(clip, packet), timestamp: packet.timestamp + places[n].add }), meta);
          tell(packet.data.length);
        }
      }
      picture.close();
    };
    const heard = async (made, t) => {
      const meta = { decoderConfig: await one.sounds[t].track.getDecoderConfig() };
      for (const [n, clip] of clips.entries()) {
        const { from, to, add } = places[n].sounds[t];
        let i = 0;
        if (to > from) for await (const packet of new EncodedPacketSink(clip.sounds[t].track).packets()) {
          running();
          if (i >= from) await made.add(packet.clone({ timestamp: packet.timestamp + add }), meta);
          if (++i >= to) break;
        }
      }
      made.close();
    };
    await Promise.all([pictures(), ...sounds.map(heard)]);
    running();
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
  going = undefined;

  // Read back from the disk before anyone is told that it is there: every packet has to be the one from the clip.
  const file = await handle.getFile();
  const made = await look(file);
  const wrong = () => said("What was written isn't what it should be, so it was thrown away. Try again, or save it on another disk.");
  const total = clips.reduce((sum, { count }) => sum + count, 0);
  if (made.count !== total || made.sounds.length !== one.sounds.length) throw wrong();
  const alikeAll = async (track, sources) => {
    const mine = new EncodedPacketSink(track).packets();
    for (const { theirs, from = 0, to = Infinity, add, bytes = (packet) => packet.data } of sources) {
      let i = 0;
      for await (const packet of new EncodedPacketSink(theirs).packets()) {
        running();
        if (i >= to) break;
        if (i++ < from) continue;
        const { value } = await mine.next();
        const want = bytes(packet);
        if (!value || value.data.length !== want.length || Math.abs(value.timestamp - packet.timestamp - add) > NEAR || !equal(value.data, want)) throw wrong();
        if (from === 0 && to === Infinity) tell(packet.data.length);
      }
    }
    if (!(await mine.next()).done) throw wrong();
  };
  await Promise.all([
    alikeAll(made.video, clips.map((clip, n) => ({ theirs: clip.video, add: places[n].add, bytes: (packet) => packed(clip, packet) }))),
    ...made.sounds.map(({ track }, t) => alikeAll(track, clips.map((clip, n) => ({ theirs: clip.sounds[t].track, ...places[n].sounds[t] })).filter(({ from, to }) => to > from))),
  ]);
  return { file, seconds: made.end, pictures: total, mixed };
}
// Eight bytes at a time where they line up.
function equal(a, b) {
  const [x, y] = [a, b].map((one) => new DataView(one.buffer, one.byteOffset, one.length));
  let i = 0;
  for (; i + 8 <= a.length; i += 8) if (x.getUint32(i) !== y.getUint32(i) || x.getUint32(i + 4) !== y.getUint32(i + 4)) return false;
  for (; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

onmessage = async ({ data }) => {
  if (data.stop) {
    stopped = true;
    await going?.cancel().catch(() => {});
    return postMessage({ stopped: true });
  }
  try {
    if (data.look) {
      const clip = await lookAt(data.look);
      clip.input?.dispose?.();
      return postMessage({ clip: plainly(clip) });
    }
    postMessage({ done: await join(data.join, data.handle, data.copies) });
  } catch (error) {
    if (!error?.plain) console.error(error);
    const name = error?.name;
    postMessage({
      stopped,
      failed: error?.plain ? error.message
        : name === "QuotaExceededError" ? "There isn't enough free space there. Make room, or save it on another disk."
          : name === "NotReadableError" || name === "NotFoundError" ? "One of these clips was moved, changed or deleted meanwhile. Close this and pick them again."
            : "The video could not be saved. Try again, or save it somewhere else.",
      detail: String(error?.stack ?? error),
    });
  }
};
