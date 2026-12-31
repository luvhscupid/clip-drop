// Makes the copy, away from the page so the page stays smooth. The clip is read piece by piece and never written to.
// Decoding and encoding are the browser's own, on the graphics card where it can.
// Raise the numbers after the names here and in fitter.mjs with every change to these files.
import { ALL_FORMATS, AudioSampleSink, AudioSampleSource, BlobSource, BufferTarget, EncodedAudioPacketSource, EncodedPacket, EncodedPacketSink, EncodedVideoPacketSource, Input, Mp4OutputFormat, Output, Quality, StreamTarget, VideoSample, VideoSampleSink, VideoSampleSource, canEncodeAudio } from "./vendor/mediabunny-1.66.8.min.mjs";
import { APPS, PRINT, apart, asItIs, cutAt, echo, plan, strays, ticks } from "./fitplan.mjs?7";

const said = (text) => Object.assign(new Error(text), { plain: true });
const FIREFOX = navigator.userAgent.includes("Firefox");
const SHELF = "clip-drop-copies"; // a folder only this page can see, in the browser's own storage
// A copy that got stuck is made again another way (how.way): 0 is the quick one. From 1 on the clip is opened without the
// graphics card, and the pictures go to the encoder from memory, not in the browser's own few textures that it uses over and
// over. 2 also does without the card's encoder, which takes much longer. The page starts each in a new worker.
const stuck = () => Object.assign(said("The copy kept getting stuck on a few old pictures, so it was thrown away and nothing was uploaded. Close the game or other heavy programs, then try again."), { stuck: true });

/* ---- the picture ---- */
const VERTEX = `#version 300 es
out vec2 at;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); at = p; gl_Position = vec4(p * 2. - 1., 0, 1); }`;
// Lanczos in one direction. When it makes a picture smaller, it reads as many more pixels.
const RESIZE = `#version 300 es
precision highp float;
uniform sampler2D from; uniform vec4 part; uniform vec2 way; uniform float goal; uniform float flip;
in vec2 at; out vec4 colour;
float weigh(float x) { x = abs(x); if (x < 1e-4) return 1.; if (x >= 3.) return 0.; x *= 3.14159265; return 3. * sin(x) * sin(x / 3.) / (x * x); }
void main() {
  vec2 q = part.xy + vec2(at.x, mix(at.y, 1. - at.y, flip)) * part.zw;
  ivec2 size = textureSize(from, 0);
  float along = dot(vec2(size), way), across = dot(q, way) * along - .5;
  float wide = max(1., dot(part.zw, way) * along / goal), reach = 3. * wide;
  float low = dot(part.xy, way) * along, high = low + dot(part.zw, way) * along - 1.;
  int still = int(dot(q, 1. - way) * dot(vec2(size), 1. - way));
  vec3 sum = vec3(0); float all = 0.;
  for (float i = ceil(across - reach); i <= across + reach; i++) {
    float w = weigh((i - across) / wide);
    int n = int(clamp(i, ceil(low - .01), floor(high + .01)));
    sum += w * texelFetch(from, way.x > .5 ? ivec2(n, still) : ivec2(still, n), 0).rgb; all += w;
  }
  colour = vec4(sum / all, 1);
}`;
const SOFTEN = `#version 300 es
precision highp float;
uniform sampler2D from; uniform vec2 way; in vec2 at; out vec4 colour;
void main() {
  vec3 sum = vec3(0); float all = 0.; vec2 one = way / vec2(textureSize(from, 0));
  for (float i = -32.; i <= 32.; i++) { float w = exp(-i * i / 288.); sum += w * texture(from, at + i * one).rgb; all += w; }
  colour = vec4(sum / all, 1);
}`;
const SHOW = `#version 300 es
precision highp float;
uniform sampler2D from; uniform float darker; in vec2 at; out vec4 colour;
void main() { colour = vec4(texture(from, vec2(at.x, 1. - at.y)).rgb - darker, 1); }`;

// The finished picture as a video has it (NV12, BT.709): brightness first, then the colours of every four pixels. Four bytes
// go into each pixel here. The finished picture stands on its head, as on a canvas.
const PACK = `#version 300 es
precision highp float;
uniform sampler2D from; uniform ivec2 size; out vec4 colour;
const vec3 LIGHT = vec3(.2126, .7152, .0722);
vec3 pixel(int x, int y) { return clamp(texelFetch(from, ivec2(min(x, size.x - 1), size.y - 1 - min(y, size.y - 1)), 0).rgb, 0., 1.); }
vec2 pair(int x, int y) {
  vec3 c = (pixel(x, y) + pixel(x + 1, y) + pixel(x, y + 1) + pixel(x + 1, y + 1)) / 4.;
  float light = dot(c, LIGHT);
  return (128. + 224. * vec2((c.b - light) / 1.8556, (c.r - light) / 1.5748)) / 255.;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int x = p.x * 4, y = p.y - size.y;
  if (y < 0) colour = (16. + 219. * vec4(dot(pixel(x, p.y), LIGHT), dot(pixel(x + 1, p.y), LIGHT), dot(pixel(x + 2, p.y), LIGHT), dot(pixel(x + 3, p.y), LIGHT))) / 255.;
  else colour = vec4(pair(x, y * 2), pair(x + 2, y * 2));
}`;
// One field of a print: 256 points of it, as a whole number and what is left.
const SMALL = `#version 300 es
precision highp float;
uniform sampler2D from; uniform vec4 part; in vec2 at; out vec4 colour;
void main() {
  vec2 all = vec2(${PRINT.w}, ${PRINT.h}), field = floor(at * all);
  float sum = 0.;
  for (int i = 0; i < 256; i++) sum += dot(texture(from, part.xy + part.zw * (field + (vec2(i % 16, i / 16) + .5) / 16.) / all).rgb, vec3(.2126, .7152, .0722));
  colour = vec4(floor(sum * 255. / 256.) / 255., fract(sum * 255. / 256.), 0, 1);
}`;

function brushes(w, h) {
  const canvas = new OffscreenCanvas(w, h);
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, desynchronized: false, powerPreference: "high-performance" });
  if (!gl) throw said("This browser can't use the graphics card here. Try Chrome or Edge on a computer.");
  // Finer steps in between keep edges and dark gradients clean.
  const fine = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  const program = (fragment) => {
    const made = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    const places = {};
    return { use: () => gl.useProgram(made), at: (name) => (places[name] ??= gl.getUniformLocation(made, name)) };
  };
  const texture = (tw, th, kind = fine ? gl.RGBA16F : gl.RGBA8) => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    if (tw) gl.texStorage2D(gl.TEXTURE_2D, 1, kind, tw, th);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return made;
  };
  const board = (tw, th, kind) => {
    const made = { texture: texture(tw, th, kind), frame: gl.createFramebuffer(), w: tw, h: th };
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made.texture, 0);
    return made;
  };
  const draw = (to, x, y, dw, dh) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null);
    gl.viewport(x, y, dw, dh);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const load = (into, image) => {
    gl.bindTexture(gl.TEXTURE_2D, into);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  };
  const lost = () => {
    if (gl.isContextLost()) throw said("The graphics card stopped answering. Close the game or other heavy programs, then try again.");
  };
  return { canvas, gl, program, texture, board, draw, load, lost };
}

// memory: the pictures are handed over from memory, see `stuck`.
function painter(clip, { w, h, part, place, blur }, memory) {
  const { canvas, gl, program, texture, board, draw, load, lost } = brushes(w, h);
  const resize = program(RESIZE);
  const source = texture();
  const [left, top, pw, ph] = place;
  const narrow = board(pw, clip.h);
  const back = blur && { soften: program(SOFTEN), show: program(SHOW), thin: board(270, clip.h), small: board(270, 480), other: board(270, 480) };
  const whole = memory ? board(w, h) : null;
  const packed = memory && { ...board(Math.ceil(w / 4), h * 1.5, gl.RGBA8), pack: program(PACK) };
  const bytes = packed && new Uint8Array(packed.w * 4 * packed.h);

  // Across first, then down.
  const scale = (area, between, to, x, y, dw, dh, flip) => {
    resize.use();
    gl.bindTexture(gl.TEXTURE_2D, source);
    gl.uniform4f(resize.at("part"), area[0], 0, area[2], 1);
    gl.uniform2f(resize.at("way"), 1, 0);
    gl.uniform1f(resize.at("goal"), dw);
    gl.uniform1f(resize.at("flip"), 0);
    draw(between, 0, 0, dw, between.h);
    gl.bindTexture(gl.TEXTURE_2D, between.texture);
    gl.uniform4f(resize.at("part"), 0, area[1], 1, area[3]);
    gl.uniform2f(resize.at("way"), 0, 1);
    gl.uniform1f(resize.at("goal"), dh);
    gl.uniform1f(resize.at("flip"), flip ? 1 : 0);
    draw(to, x, y, dw, dh);
  };
  // The part of the clip that fills the whole tall picture, for the background.
  const k = Math.max(w / clip.w, h / clip.h);
  const cover = [(1 - w / k / clip.w) / 2, (1 - h / k / clip.h) / 2, w / k / clip.w, h / k / clip.h];

  const paint = (image, time, duration) => {
    load(source, image);
    if (back) {
      back.show.use();
      gl.uniform1f(back.show.at("darker"), 0.08);
      // The first row of the small picture is its top, and the screen counts from the bottom.
      gl.bindTexture(gl.TEXTURE_2D, back.small.texture);
      draw(whole, 0, 0, w, h);
    }
    scale(part, narrow, whole, left, h - top - ph, pw, ph, true);
    const when = { timestamp: Math.round(time * 1e6), duration: Math.round(duration * 1e6) };
    if (memory) {
      packed.pack.use();
      gl.bindTexture(gl.TEXTURE_2D, whole.texture);
      gl.uniform2i(packed.pack.at("size"), w, h);
      draw(packed, 0, 0, packed.w, packed.h);
      gl.readPixels(0, 0, packed.w, packed.h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    }
    lost();
    if (!memory) return new VideoFrame(canvas, { ...when, alpha: "discard" });
    const stride = packed.w * 4;
    return new VideoFrame(bytes, { ...when, format: "NV12", codedWidth: w, codedHeight: h, layout: [{ offset: 0, stride }, { offset: stride * h, stride }], colorSpace: { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false } });
  };
  // The blurred background is one still picture. A moving one takes so much of what an app gives a clip that the game
  // itself came out worse: 51 against 62 of 100 (VMAF, fast made-up game, H.265 at 1.5 Mbps, Dec 24, 2026).
  paint.behind = (image) => {
    load(source, image);
    scale(cover, back.thin, back.small, 0, 0, 270, 480, false);
    back.soften.use();
    for (const [from, to, x, y] of [[back.small, back.other, 1, 0], [back.other, back.small, 0, 1]]) {
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.uniform2f(back.soften.at("way"), x, y);
      draw(to, 0, 0, 270, 480);
    }
  };
  return paint;
}
// The painter, with its background ready: from a picture near the middle that stands on its own, so it is the same one
// for every piece and quick to get.
async function painterFor(video, clip, goal, turned, way = 0) {
  const paint = painter(clip, goal, way > 0);
  if (!goal.blur) return paint;
  const middle = (await video.getFirstTimestamp()) + clip.seconds / 2;
  const key = (await new EncodedPacketSink(video).getKeyPacket(middle)) ?? { timestamp: middle };
  const sample = await new VideoSampleSink(video, way ? await slowly(await video.getDecoderConfig()) : {}).getSample(key.timestamp + NEAR);
  if (!sample) throw new Error("no picture for the background");
  if (turned) sample.draw(turned, 0, 0, clip.w, clip.h);
  const image = turned ? null : sample.toVideoFrame();
  paint.behind(image ?? turned.canvas);
  image?.close();
  sample.close();
  return paint;
}

/* ---- does the copy follow the clip? ---- */
// Opens a video without the graphics card where the browser can: another way to the same pictures.
async function slowly(config) {
  const slow = { hardwareAcceleration: "prefer-software" };
  const { supported } = await VideoDecoder.isConfigSupported({ ...config, ...slow }).catch(() => ({}));
  return supported ? slow : {};
}
// Makes prints, some at a time, because asking the graphics card for every single one would hold it up. A picture can be
// closed as soon as it was handed in; its print comes later. flush: now.
function looker() {
  const { w, h } = PRINT;
  const AT_ONCE = 32;
  const { gl, program, texture, board, draw, load, lost } = brushes(1, 1);
  const small = program(SMALL);
  const sheet = board(w, h * AT_ONCE, gl.RGBA8);
  const sources = {}; // one for each kind, so none changes its size all the time
  const bytes = new Uint8Array(w * h * AT_ONCE * 4);
  let waiting = [];
  const flush = () => {
    if (!waiting.length) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.frame);
    gl.readPixels(0, 0, w, h * waiting.length, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    lost();
    const all = waiting;
    waiting = [];
    all.forEach((give, n) => give(Float32Array.from({ length: w * h }, (_, i) => bytes[(n * w * h + i) * 4] + bytes[(n * w * h + i) * 4 + 1] / 255)));
  };
  // part: what of the picture counts, as in a plan.
  const look = (kind, image, part, give) => {
    load((sources[kind] ??= texture()), image);
    small.use();
    gl.uniform4f(small.at("part"), ...part);
    draw(sheet, 0, waiting.length * h, w, h);
    if (waiting.push(give) === AT_ONCE) flush();
  };
  return { look, flush, end: () => gl.getExtension("WEBGL_lose_context")?.loseContext() };
}

// Goes along while a copy is made. The copy is opened again right behind the encoder, and each second of it is held against
// what went in. It says "stuck" as soon as one doesn't follow, so nothing more is made of a copy that is thrown away.
// way: as in `stuck`. Only the first way is looked at closely, so a copy can't be refused every time for one small thing.
function follow(goal, way = 0) {
  const { look, flush, end } = looker();
  const [left, top, pw, ph] = goal.place;
  const mine = [left / goal.w, top / goal.h, pw / goal.w, ph / goal.h];
  const theirs = []; // what the copy has to show: { time, print }
  const parts = []; // of the copy, each from a picture that stands on its own: { from, chunks, shown }
  const doubts = []; // moments of the clip to look at again: { at, print }
  const back = echo();
  let config;
  let decoder;
  let wrong;
  let judging = Promise.resolve();
  let judged = 0;
  const partOf = (time) => parts.findLast((one) => one.from <= time + NEAR);

  // A decoder that gives nothing for a long time counts as broken, so nobody waits for it for ever.
  const SILENT = 15000;
  const opened = (more, output) => {
    let failed;
    let heard = performance.now();
    const one = new VideoDecoder({
      output: (frame) => {
        heard = performance.now();
        try {
          output(frame, frame.timestamp / 1e6);
        } catch (error) {
          wrong ??= error;
        } finally {
          frame.close();
        }
      },
      error: (error) => (failed = error),
    });
    one.configure({ ...config, ...more });
    const ok = () => !failed && one.state === "configured";
    // Waits until `ready` says so. Gives whether the decoder is still fine.
    const until = async (ready) => {
      heard = performance.now();
      while (ok() && !ready() && !wrong) {
        await new Promise((resolve) => {
          one.addEventListener("dequeue", resolve, { once: true });
          setTimeout(resolve, 100);
        });
        if (ok() && performance.now() - heard > SILENT) one.close();
      }
      return ok();
    };
    const flush = async () => {
      let all = false;
      one.flush().then(() => (all = true), () => {});
      return until(() => all);
    };
    return { one, ok, until, flush };
  };
  async function judge(part, to) {
    const want = theirs.filter(({ time }) => time >= part.from - NEAR && time < to - NEAR);
    const bad = strays(part.shown, want, theirs, !way);
    if (bad) {
      // What was read of the copy can be wrong too, the copy being fine. So this second is opened once more, another way.
      const more = await slowly(config);
      if (!(await VideoDecoder.isConfigSupported({ ...config, ...more }).catch(() => ({}))).supported) return; // nobody can look here
      const shown = [];
      const again = opened(more, (frame, time) => look("again", frame, mine, (print) => shown.push({ time, print })));
      for (const chunk of part.chunks) if (again.ok()) again.one.decode(chunk);
      const all = again.ok() && (await again.flush());
      flush();
      if (again.one.state !== "closed") again.one.close();
      if (!all || strays(shown, want, theirs, !way)) throw stuck();
      console.warn("the check misread a second of the copy, which is fine");
    }
    part.chunks = part.shown = undefined;
    while (theirs[0]?.time < part.from - NEAR) theirs.shift(); // this second stays for the next one
  }
  const judgeUpTo = (end) => {
    for (; judged < end; judged++) {
      const [part, to] = [parts[judged], parts[judged + 1]?.from ?? Infinity];
      judging = judging.then(() => wrong || judge(part, to)).catch((error) => void (wrong ??= error));
    }
  };

  return {
    // A picture of the clip that goes into the copy at `time`. at: its own time in the clip. alone: it can be read by itself.
    clip: (image, time, at, alone) => look("clip", image, goal.part, (print) => {
      theirs.push({ time, print });
      if (back(print) || alone) doubts.push({ at, print });
    }),
    // What came out of the encoder.
    packet(packet, about) {
      config ??= about;
      const chunk = packet.toEncodedVideoChunk();
      if (packet.type === "key") parts.push({ from: packet.timestamp, chunks: [], shown: [] });
      parts.at(-1)?.chunks.push(chunk);
      decoder ??= opened({}, (frame, time) => look("copy", frame, mine, (print) => {
        const part = partOf(time);
        part?.shown?.push({ time, print });
        judgeUpTo(parts.indexOf(part)); // the ones before it are complete
      }));
      if (decoder.ok()) decoder.one.decode(chunk);
    },
    // Waits while the check is far behind, and stops everything once the copy is stuck.
    async room() {
      if (decoder?.ok() && decoder.one.decodeQueueSize > 8) await decoder.until(() => decoder.one.decodeQueueSize <= 8);
      if (wrong) throw wrong;
    },
    // Once all of it is there. The clip itself may have been read wrong: then the copy is a good copy of old pictures. So
    // where that can show, its pictures are looked at again, opened another way.
    async done(video, clip) {
      if (decoder?.ok()) await decoder.flush();
      flush();
      judgeUpTo(parts.length);
      await judging;
      if (wrong) throw wrong;
      if (decoder && decoder.one.state !== "closed") decoder.one.close();
      const turned = clip.turned ? new OffscreenCanvas(clip.w, clip.h).getContext("2d", { alpha: false }) : null;
      const sink = new VideoSampleSink(video, await slowly(await video.getDecoderConfig()));
      let off = 0;
      let n = 0;
      for await (const sample of sink.samplesAtTimestamps(doubts.map(({ at }) => at + NEAR))) {
        const { at, print } = doubts[n++];
        if (!sample || Math.abs(sample.timestamp - at) > 0.002) {
          sample?.close();
          continue;
        }
        if (turned) sample.draw(turned, 0, 0, clip.w, clip.h);
        const image = turned ? null : sample.toVideoFrame();
        look("clip", image ?? turned.canvas, goal.part, (real) => (off += apart(real, print) > 1.5));
        image?.close();
        sample.close();
      }
      flush();
      if (off) throw stuck();
    },
    end() {
      if (decoder && decoder.one.state !== "closed") decoder.one.close();
      end();
    },
  };
}
// The pictures of a clip that can be read by themselves, at least a second apart.
async function standAlone(video, from, to) {
  const packets = new EncodedPacketSink(video);
  const times = new Set();
  let last = -Infinity;
  let one = (await packets.getKeyPacket(Math.max(from, await video.getFirstTimestamp()))) ?? (await packets.getFirstPacket());
  for (; one && one.timestamp < to; one = await packets.getNextKeyPacket(one, { metadataOnly: true })) {
    if (one.timestamp - last < 1) continue;
    last = one.timestamp;
    times.add(Math.round(last * 1e4));
  }
  return (time) => times.has(Math.round(time * 1e4));
}

/* ---- the clip ---- */
// The most pictures in any second: a recording of a screen that stands still at first only starts slowly.
async function fastest(video) {
  const times = [];
  for await (const { timestamp } of new EncodedPacketSink(video).packets(undefined, undefined, { metadataOnly: true })) times.push(timestamp);
  times.sort((a, b) => a - b);
  let most = 0;
  for (let i = 0, j = 0; i < times.length; i++) {
    while (times[i] - times[j] > 1 - NEAR) j++;
    most = Math.max(most, i - j + 1);
  }
  return most;
}
async function read(file, part = false) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const unread = () => said(`"${file.name}" can't be read as a video.`);
  const video = await input.getPrimaryVideoTrack().catch(() => { throw unread(); });
  if (!video) throw unread();
  const audio = await input.getPrimaryAudioTrack();
  const [w, h, seconds, stats, hdr, can, codec] = await Promise.all([
    video.getDisplayWidth(), video.getDisplayHeight(), video.computeDuration(), video.computePacketStats(240), video.hasHighDynamicRange(), video.canDecode(), video.getCodec(),
  ]);
  const [full, rotation, flip, first] = await Promise.all([video.getCodecParameterString(), video.getRotation(), video.getFlip(), video.getFirstTimestamp()]);
  const names = { avc: "H.264", hevc: "H.265", av1: "AV1", vp9: "VP9", vp8: "VP8" };
  if (!can && FIREFOX) throw said(`Firefox can't open ${names[codec] ?? "this kind of"} video for a copy. Open this page in Chrome for that.`);
  if (!can) throw said(`This browser can't open ${names[codec] ?? "this kind of"} video. Chrome or Edge on a computer with a graphics card usually can. Recording in H.264 works everywhere.`);
  return { input, video, audio, clip: { w, h, seconds, fps: stats.averagePacketRate, top: stats.averagePacketRate < 23 && !part ? await fastest(video) : stats.averagePacketRate, hdr, bytes: file.size, codec: names[codec] ?? codec, sound: Boolean(audio), full, turned: rotation !== 0 || Boolean(flip), early: first < 0 } };
}

/* ---- where the copy goes ---- */
async function shelf() {
  try {
    const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(SHELF, { create: true });
    const handle = await folder.getFileHandle(`${crypto.randomUUID()}.mp4`, { create: true });
    const drop = () => folder.removeEntry(handle.name).catch(() => {});
    return { handle, writable: handle.createWritable ? await handle.createWritable() : await straight(handle), drop };
  } catch {
    return null; // a private window or an older browser: the copy stays in memory
  }
}
// Safari before 26 can only write to such a file this way. Without it a whole copy would sit in memory.
async function straight(handle) {
  const file = await handle.createSyncAccessHandle();
  return new WritableStream({
    write: ({ data, position }) => void file.write(data, { at: position }),
    close: () => (file.flush(), file.close()),
    abort: () => file.close(),
  });
}

// Firefox can say yes to a setting and then fail, or mix up the colours, so there it has to show it first: one green
// picture, made and opened again. Gives "ok", "no", or "colours" when green has the wrong brightness (BT.601 instead of BT.709).
async function tryOut(config) {
  const board = new OffscreenCanvas(config.width, config.height);
  const pen = board.getContext("2d", { alpha: false });
  pen.fillStyle = "#0f0";
  pen.fillRect(0, 0, board.width, board.height);
  let encoder;
  let decoder;
  const work = (async () => {
    const chunks = [];
    let about;
    await new Promise((resolve, reject) => {
      encoder = new VideoEncoder({ output: (chunk, meta) => { chunks.push(chunk); about ??= meta?.decoderConfig; }, error: reject });
      encoder.configure(config);
      for (const n of [0, 1]) {
        const frame = new VideoFrame(board, { timestamp: n * 16667, duration: 16667, alpha: "discard" });
        encoder.encode(frame, { keyFrame: n === 0 });
        frame.close();
      }
      encoder.flush().then(resolve, reject);
    });
    if (chunks.length !== 2 || !about) return "no";
    // Only raw brightness settles it. Where the browser gives none, the copy goes ahead.
    const light = await new Promise((resolve) => {
      decoder = new VideoDecoder({
        output: async (frame) => {
          const raw = ["I420", "NV12"].includes(frame.format) && new Uint8Array(frame.allocationSize());
          const [plane] = raw ? await frame.copyTo(raw) : [];
          frame.close();
          resolve(plane && raw[plane.offset + plane.stride * 40 + 40]);
        },
        error: () => resolve(),
      });
      decoder.configure(about);
      decoder.decode(chunks[0]);
      decoder.flush().then(() => setTimeout(resolve, 500), () => resolve());
    });
    return light && Math.abs(light - 173) > 8 ? "colours" : "ok"; // 173 in BT.709, 145 in BT.601
  })().catch(() => "no");
  const answer = await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 10000, "no"))]);
  for (const one of [encoder, decoder]) if (one && one.state !== "closed") one.close();
  return answer;
}

let going; // the output being made, to stop it
// The picture this app gets, and an encoder here that can make it.
async function choose(clip, app, how) {
  // A clip that already is what the app wants goes over as it is.
  if (asItIs(clip, app, how)) return { goal: { ...plan(clip, app, how), w: clip.w, h: clip.h, fps: 0, rate: clip.fps, same: true } };
  const sizes = app === "youtube" ? [2160, 1440, 0] : [0];
  let encoding;
  let goal;
  let mixed = false;
  for (const size of sizes) {
    goal = plan(clip, app, { ...how, size });
    for (const hardwareAcceleration of how?.way > 1 ? ["prefer-software"] : ["prefer-hardware", "no-preference"]) {
      const config = { codec: level(goal), width: goal.w, height: goal.h, bitrate: goal.bitrate, framerate: goal.rate, hardwareAcceleration, latencyMode: "quality", bitrateMode: "variable" };
      if (!(await VideoEncoder.isConfigSupported(config).catch(() => ({}))).supported) continue;
      const shown = FIREFOX ? await tryOut(config) : "ok";
      if (shown === "colours") mixed = true;
      if (shown !== "ok") continue;
      encoding = { codec: "avc", fullCodecString: config.codec, bitrate: goal.bitrate, bitrateMode: "variable", latencyMode: "quality", hardwareAcceleration, keyFrameInterval: 1 };
      break;
    }
    if (encoding) break;
  }
  if (!encoding && how?.way > 1) throw stuck(); // no other way here
  if (!encoding && FIREFOX) throw said(mixed ? "Firefox would change the colours of your clip here. Open this page in Chrome to make the copy." : "Firefox can't make this video on your PC. Open this page in Chrome for that.");
  if (!encoding) throw said("This browser can't make H.264 video. Try Chrome or Edge on a computer.");
  return { goal, encoding };
}
const picturesFor = ({ goal, encoding }, onPacket = () => {}) => new VideoSampleSource({
  ...encoding,
  onEncoderConfig: (config) => (config.framerate = goal.rate), // taken for 30 otherwise, and the copy comes out twice as big
  onEncodedPacket: (packet, meta) => {
    if (meta?.decoderConfig) nameColours(meta.decoderConfig);
    onPacket(packet, meta?.decoderConfig);
  },
});
// Everything starts together at 0, however the clip counts its time.
const zeroOf = async (video, audio) => Math.max(0, Math.min(await video.getFirstTimestamp(), audio ? await audio.getFirstTimestamp() : Infinity));

// Draws the clip's pictures from one time to another and gives them to the encoder. Gives how many it made, and from how many.
// paint: how a picture gets drawn, where it isn't the usual way.
async function draw({ video, clip, goal, zero, picture, from = -Infinity, to = Infinity, onTime, way, check, paint }) {
  const turned = clip.turned ? new OffscreenCanvas(clip.w, clip.h).getContext("2d", { alpha: false }) : null;
  paint ??= await painterFor(video, clip, goal, turned, way);
  const alone = await standAlone(video, from, to);
  let frames = 0;
  let shown = 0;
  const add = async (image, time, duration, at) => {
    await check.room();
    check.clip(image, time, at, alone(at));
    const sample = new VideoSample(await paint(image, time, duration));
    try {
      await picture.add(sample);
    } finally {
      sample.close();
    }
    frames++;
    onTime(time);
  };
  for await (const sample of new VideoSampleSink(video, way ? await slowly(await video.getDecoderConfig()) : {}).samples(from)) {
    let image;
    try {
      if (sample.timestamp < from - NEAR) continue;
      if (sample.timestamp >= to - NEAR) break;
      shown++;
      const at = sample.timestamp - zero;
      const times = goal.fps ? ticks(Math.max(0, at), at + sample.duration, goal.fps) : at < 0 ? [] : [at];
      if (!times.length) continue;
      if (turned) sample.draw(turned, 0, 0, clip.w, clip.h);
      else image = sample.toVideoFrame();
      for (const time of times) await add(image ?? turned.canvas, time, goal.fps ? 1 / goal.fps : sample.duration, sample.timestamp);
    } finally {
      image?.close();
      sample.close();
    }
  }
  return { frames, shown };
}
const NEAR = 1e-4; // two times closer than this are the same

// The best AAC this browser can make. Chrome on Windows stops at 192 kbps, others go higher.
async function bestSound() {
  for (const bitrate of [320000, 256000, 192000]) if (await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate })) return bitrate;
}

// Where the copy is put together. Sound the app takes goes over untouched, so it loses nothing and stays exactly in time.
// Anything else is made into AAC.
async function start({ clip, app, goal, audio, picture, zero }) {
  const place = await shelf();
  const target = place ? new StreamTarget(place.writable, { chunked: true, chunkSize: 4 * 1024 * 1024 }) : new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "reserve" }), target });
  going = { output, place };
  output.addVideoTrack(picture, { maximumPacketCount: Math.ceil(clip.seconds * Math.max(goal.rate, 60) * 1.33) + 100 });

  let sound;
  if (audio) {
    const codec = await audio.getCodec();
    const copy = APPS[app].sounds.includes(codec);
    const bitrate = !copy && (await audio.canDecode()) && (await bestSound());
    if (!copy && !bitrate) throw said("This browser can't make the sound for this clip. Try Chrome or Edge on Windows, or record with AAC sound.");
    sound = copy ? new EncodedAudioPacketSource(codec) : new AudioSampleSource({ codec: "aac", bitrate, transform: { numberOfChannels: 2, sampleRate: 48000 } });
    sound.copy = copy;
    const long = Math.max(clip.seconds, await audio.computeDuration()); // the sound can go on after the picture
    output.addAudioTrack(sound, { maximumPacketCount: Math.ceil(long * 100 * 1.33) + 100 });
  }
  await output.start();

  const sounds = async () => {
    if (!sound) return;
    if (sound.copy) {
      const meta = { decoderConfig: await audio.getDecoderConfig() };
      for await (const packet of new EncodedPacketSink(audio).packets()) if (packet.timestamp >= zero) await sound.add(packet.clone({ timestamp: packet.timestamp - zero }), meta);
    } else {
      for await (const sample of new AudioSampleSink(audio).samples()) {
        sample.setTimestamp(Math.max(0, sample.timestamp - zero));
        await sound.add(sample);
        sample.close();
      }
    }
    sound.close();
  };
  // pictures: what fills the picture. Gives how many there are.
  return async (pictures) => {
    try {
      const [frames] = await Promise.all([pictures().then((made) => (picture.close(), made)), sounds()]);
      await output.finalize();
      return { frames, copy: place ? await place.handle.getFile() : new Blob([target.buffer], { type: "video/mp4" }), drop: async () => place?.drop() };
    } catch (error) {
      await output.cancel().catch(() => {});
      await place?.drop();
      throw error;
    }
  };
}
// Read back before anyone is told it is ready.
async function checked({ copy, frames, drop, clip, goal, video, zero }) {
  const check = new Input({ source: new BlobSource(copy), formats: ALL_FORMATS });
  const made = await check.getPrimaryVideoTrack();
  const { packetCount } = await made.computePacketStats();
  const seconds = await made.computeDuration();
  // A decoder can also skip the opening of a clip without a word. Then the copy would start with nothing to see.
  const [first, inClip] = [await made.getFirstTimestamp(), goal.fps ? 0 : (await video.computePacketStats()).packetCount];
  if (first > Math.max(0, (await video.getFirstTimestamp()) - zero) + 0.3 || frames < inClip * 0.85) {
    await drop();
    throw said("This browser couldn't read all of the clip, so the copy was thrown away. Try Chrome on your PC.");
  }
  if (packetCount !== frames || Math.abs(seconds - (clip.seconds - zero)) > 0.5) {
    await drop();
    throw said("The copy came out with frames missing, so it was thrown away. Try again.");
  }
  return { copy, w: goal.w, h: goal.h, frames, seconds };
}
const teller = (seconds) => {
  const began = performance.now();
  let told = 0;
  return (time) => {
    if (performance.now() - told < 150) return;
    told = performance.now();
    postMessage({ part: Math.max(0, Math.min(1, time / seconds)), took: told - began });
  };
};
const onCard = ({ encoding }) => encoding?.hardwareAcceleration === "prefer-hardware";

// All of it in one go: the way on a computer.
async function fit(file, app, how) {
  const { input, video, audio, clip } = await read(file);
  const chosen = await choose(clip, app, how);
  const { goal } = chosen;
  const zero = await zeroOf(video, audio);
  const check = goal.same ? null : follow(goal, how?.way);
  const picture = goal.same ? new EncodedVideoPacketSource(await video.getCodec()) : picturesFor(chosen, check.packet);
  const began = performance.now();
  const onTime = teller(clip.seconds);
  const pictures = goal.same ? () => handOver({ video, zero, picture, onTime }) : async () => (await draw({ video, clip, goal, zero, picture, onTime, way: how?.way, check })).frames;
  const whole = await (await start({ clip, app, goal, audio, picture, zero }))(pictures);
  const done = await checked({ ...whole, clip, goal, video, zero });
  try {
    await check?.done(video, clip);
  } catch (error) {
    await whole.drop();
    throw error;
  } finally {
    check?.end();
  }
  const took = performance.now() - began;
  const close = goal.same || !how?.compare ? null : await compare({ video, clip, goal, zero, copy: done.copy }).catch((error) => (console.error(error), null));
  input.dispose?.();
  return { ...done, took, card: onCard(chosen), same: Boolean(goal.same), close };
}
// The clip's own packets, one after the other, without opening them.
async function handOver({ video, zero, picture, onTime }) {
  const meta = { decoderConfig: await video.getDecoderConfig() };
  let frames = 0;
  for await (const packet of new EncodedPacketSink(video).packets()) {
    await picture.add(packet.clone({ timestamp: packet.timestamp - zero }), meta);
    frames++;
    onTime(packet.timestamp - zero);
  }
  return frames;
}
// How close the copy's pictures are to the clip's own, scaled the same way but never compressed: a few moments, the middle
// of the picture, pixel by pixel. Gives decibels (PSNR), of the worst moment. From about 40 a difference is very hard to see.
async function compare({ video, clip, goal, zero, copy }) {
  const input = new Input({ source: new BlobSource(copy), formats: ALL_FORMATS });
  const mine = new VideoSampleSink(await input.getPrimaryVideoTrack());
  const theirs = new VideoSampleSink(video);
  const [w, h] = [Math.min(goal.w, 960), Math.min(goal.h, 960)];
  const pen = new OffscreenCanvas(w, h).getContext("2d", { alpha: false, willReadFrequently: true });
  const turned = clip.turned ? new OffscreenCanvas(clip.w, clip.h).getContext("2d", { alpha: false }) : null;
  const paint = await painterFor(video, clip, goal, turned);
  const look = (frame) => {
    pen.drawImage(frame, Math.round((w - goal.w) / 2), Math.round((h - goal.h) / 2), goal.w, goal.h);
    frame.close();
    return pen.getImageData(0, 0, w, h).data;
  };
  let worst = Infinity;
  for (const part of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const made = await mine.getSample(part * clip.seconds);
    if (!made) continue;
    const real = await theirs.getSample(made.timestamp + zero + NEAR);
    if (real && turned) real.draw(turned, 0, 0, clip.w, clip.h);
    const image = real && !turned ? real.toVideoFrame() : null;
    const a = real && look(paint(image ?? turned.canvas, 0, 0.01));
    const b = look(made.toVideoFrame());
    for (const one of [image, real, made]) one?.close();
    if (!a) continue;
    let off = 0;
    for (let i = 0; i < a.length; i += 4) off += (0.2126 * (a[i] - b[i]) + 0.7152 * (a[i + 1] - b[i + 1]) + 0.0722 * (a[i + 2] - b[i + 2])) ** 2;
    worst = Math.min(worst, 10 * Math.log10(65025 / Math.max(off / (a.length / 4), 1e-3)));
  }
  input.dispose?.();
  return Number.isFinite(worst) ? Math.round(worst * 10) / 10 : null;
}

/* ---- a clip that has to fit others, for a video joined from several ----
   Only its picture is made again: in the size and at the frame rate of the others, as H.264. Its sound goes over from the clip
   itself, see join-worker.js. want: { w, h, fps, kind }, fps 0 to keep its own, kind as in joinplan.mjs. The copy is then held against the clip, and one that
   looks worse is thrown away. */
const RUN_UP = 1; // seconds. An encoder can begin with rough pictures until it knows the scene, so it makes the first second twice and only the second one counts
async function match(file, want, way = 0) {
  const { input, video, clip } = await read(file);
  if (clip.hdr) throw said("This clip is HDR, and its colours would come out wrong.");
  const goal = { w: want.w, h: want.h, part: [0, 0, 1, 1], place: [0, 0, want.w, want.h], blur: false, fps: want.fps, rate: want.fps || clip.fps, kind: want.kind };
  const zero = Math.max(0, await video.getFirstTimestamp());
  const asIs = await sameKind(video, clip, goal);
  // From a canvas an encoder can make a picture whose brightness runs from 0 to 255. Next to the others in one file it would come out
  // too dark or too pale, so it goes over from memory, where it says what it is.
  const paint = asIs ? handed(way) : await painterFor(video, clip, goal, null, 1);
  const ways = await encoders(goal, way);
  if (!ways.length) throw way > 1 ? stuck() : said(FIREFOX ? "Firefox can't make this video here. Open this page in Chrome for that." : "This browser can't make H.264 video. Try Chrome or Edge on a computer.");
  for (const encoding of ways) {
    const check = follow(goal, way);
    const picture = new EncodedVideoPacketSource("avc");
    let config;
    let putting = Promise.resolve();
    const source = picturesFor({ goal, encoding }, (packet, about) => {
      if (about) config = about;
      if (about && wide(about.description)) putting = Promise.reject(new Error("the encoder stores brightness another way than the clips"));
      if (about && goal.kind && !about.codec.startsWith(`avc1.${goal.kind}`)) putting = Promise.reject(new Error(`the encoder made ${about.codec}`));
      if (packet.timestamp < RUN_UP - NEAR) return;
      const real = packet.clone({ timestamp: packet.timestamp - RUN_UP });
      check.packet(real, config);
      putting = putting.then(() => picture.add(real, { decoderConfig: config }));
      putting.catch(() => {}); // `put` below says it
    });
    const making = new Output({ format: new Mp4OutputFormat({ fastStart: "fragmented" }), target: new StreamTarget(new WritableStream({})) });
    making.addVideoTrack(source);
    const later = (by, good = () => true) => ({
      add: async (sample) => {
        if (!good(sample.timestamp)) return;
        sample.setTimestamp(sample.timestamp + by);
        await source.add(sample);
        await putting;
      },
    });
    const tell = teller(clip.seconds - zero);
    try {
      const whole = await (await start({ clip, goal, picture }))(async () => {
        await making.start();
        const some = { video, clip, goal, zero, way, paint };
        await draw({ ...some, to: zero + RUN_UP, picture: later(0, (time) => time < RUN_UP - NEAR), onTime: () => {}, check: { clip() {}, room() {} } });
        const { frames } = await draw({ ...some, picture: later(RUN_UP), onTime: tell, check });
        source.close();
        await making.finalize();
        await putting;
        return frames;
      });
      const done = await checked({ ...whole, clip, goal, video, zero });
      let close;
      try {
        await check.done(video, clip);
        close = await closeness({ video, clip, goal, zero, copy: done.copy, asIs });
        if (close.worst < BROKEN) throw stuck();
      } catch (error) {
        await whole.drop();
        throw error;
      }
      console.info("a copy that has to fit the others:", { ...close, encoding });
      if (Object.keys(LIKE).every((one) => close[one] >= LIKE[one])) {
        input.dispose?.();
        return { copy: done.copy, frames: done.frames, seconds: done.seconds, shift: zero, close, card: onCard({ encoding }) };
      }
      await whole.drop();
    } finally {
      check.end();
      if (making.state !== "finalized") await making.cancel().catch(() => {});
    }
  }
  throw Object.assign(said("It would look worse than your clip."), { worse: true });
}
// Whether the clip's own pictures can go to the encoder untouched, without turning them into red, green and blue and back.
async function sameKind(video, clip, { w, h }) {
  if (clip.turned || clip.w !== w || clip.h !== h || !/^(avc[13]\.(64|4d|42)|h(vc|ev)1\.1\.)/i.test(clip.full)) return false;
  const [cw, ch, colours] = await Promise.all([video.getCodedWidth(), video.getCodedHeight(), video.getColorSpace()]);
  return cw === w && ch === h && !colours.fullRange && [colours.matrix, colours.primaries, colours.transfer].every((one) => !one || one === "bt709");
}
// Hands a picture on as it is. From the first other way on it goes through memory, see `stuck`.
const handed = (way) => async (image, time, duration) => {
  const when = { timestamp: Math.round(time * 1e6), duration: Math.round(duration * 1e6) };
  if (!way || !image.format) return new VideoFrame(image, when);
  const bytes = new Uint8Array(image.allocationSize());
  const layout = await image.copyTo(bytes);
  return new VideoFrame(bytes, { ...when, layout, format: image.format, codedWidth: image.visibleRect.width, codedHeight: image.visibleRect.height, colorSpace: image.colorSpace });
};
// What can make it here, the best first. With a quantizer every picture gets the same care, however much it takes, which is how OBS
// records. Not every browser has that for H.264. Then it's as much as can safely be asked for (see fitplan.mjs).
async function encoders(goal, way) {
  const most = Math.round(Math.min(64, Math.max(24, (80 * goal.w * goal.h * goal.rate) / (2560 * 1440 * 60))) * 1e6);
  const all = [];
  for (const [codec, asked, given] of [
    [level({ ...goal, bitrate: 240e6 }), { bitrateMode: "quantizer" }, { quality: new Quality({ quantizer: 18 }) }],
    [level({ ...goal, bitrate: most }), { bitrateMode: "variable", bitrate: most }, { bitrateMode: "variable", bitrate: most }],
  ]) {
    for (const hardwareAcceleration of way > 1 ? ["prefer-software"] : ["prefer-hardware", "no-preference"]) {
      const config = { codec, width: goal.w, height: goal.h, framerate: goal.rate, hardwareAcceleration, latencyMode: "quality", ...asked };
      if (!(await VideoEncoder.isConfigSupported(config).catch(() => ({}))).supported) continue;
      if (FIREFOX && (await tryOut(config)) !== "ok") continue;
      all.push({ codec: "avc", fullCodecString: codec, latencyMode: "quality", hardwareAcceleration, keyFrameInterval: 1, ...given });
      break;
    }
  }
  return all;
}
// How close a copy has to be: decibels (PSNR) of the brightness, over the whole clip, in its worst quarter of a second and in its worst
// picture. In a dark picture a smaller difference shows, so there it has to be up to 5 closer. Set on Dec 31, 2026 with made-up fast game
// scenes, bright and dark, recorded at 80 to 160 Mbps: copies this close score about 95 of 100 or more (VMAF), and enlarged side by side nothing
// is missing. In a picture at 32, from a quick turn, the walls had lost their grain.
const LIKE = { usual: 39, stretch: 36, worst: 34 };
const BROKEN = 24; // that isn't the same picture
// For every 16 x 16 pixels how far two pictures are apart (squared, in two bytes) and how bright they are, all as a video has it: 16 to 235.
const HELD = `#version 300 es
precision highp float;
uniform sampler2D one; uniform sampler2D other; out vec4 colour;
void main() {
  ivec2 size = textureSize(one, 0), from = ivec2(gl_FragCoord.xy) * 16;
  float off = 0., light = 0., n = 0.;
  for (int i = 0; i < 256; i++) {
    ivec2 at = from + ivec2(i % 16, i / 16);
    if (at.x >= size.x || at.y >= size.y) continue;
    vec3 a = texelFetch(one, at, 0).rgb, d = (a - texelFetch(other, at, 0).rgb) * 219.;
    float bright = dot(d, vec3(.2126, .7152, .0722));
    off += bright * bright; light += dot(a, vec3(.2126, .7152, .0722)); n++;
  }
  off = min(off / n / 8., 255.);
  colour = vec4(floor(off) / 255., fract(off), light / n, 1);
}`;
async function closeness({ video, clip, goal, zero, copy, asIs }) {
  const input = new Input({ source: new BlobSource(copy), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  const times = [];
  for await (const { timestamp } of new EncodedPacketSink(track).packets(undefined, undefined, { metadataOnly: true })) times.push(timestamp);
  times.sort((a, b) => a - b);
  const mine = new VideoSampleSink(track).samples();
  const theirs = new VideoSampleSink(video).samplesAtTimestamps(times.map((time) => time + zero + NEAR));
  const turned = clip.turned ? new OffscreenCanvas(clip.w, clip.h).getContext("2d", { alpha: false }) : null;
  const paint = asIs ? null : await painterFor(video, clip, goal, turned);
  const { gl, program, texture, board, draw, load, lost } = brushes(1, 1);
  const held = program(HELD);
  const sheet = board(Math.ceil(goal.w / 16), Math.ceil(goal.h / 16), gl.RGBA8);
  const bytes = new Uint8Array(sheet.w * sheet.h * 4);
  const both = [texture(), texture()];
  held.use();
  gl.uniform1i(held.at("other"), 1);
  const all = [];
  let told = 0;
  try {
    for (const _ of times) {
      const [made, real] = [(await mine.next()).value, (await theirs.next()).value];
      if (!made || !real) throw new Error("a picture to compare is missing");
      if (turned) real.draw(turned, 0, 0, clip.w, clip.h);
      const image = turned ? null : real.toVideoFrame();
      const pair = [paint ? paint(image ?? turned.canvas, 0, 0.01) : image, made.toVideoFrame()];
      for (const n of [0, 1]) {
        gl.activeTexture(gl.TEXTURE0 + n);
        load(both[n], pair[n]);
      }
      for (const one of [...pair, image, real, made]) one?.close();
      draw(sheet, 0, 0, sheet.w, sheet.h);
      gl.readPixels(0, 0, sheet.w, sheet.h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      lost();
      let [off, light] = [0, 0];
      for (let i = 0; i < bytes.length; i += 4) {
        off += (bytes[i] + bytes[i + 1] / 255) * 8;
        light += bytes[i + 2];
      }
      const fields = bytes.length / 4;
      all.push(10 * Math.log10(65025 / Math.max(off / fields, 0.02)) - 5 * Math.min(1, Math.max(0, (84 - (light / fields) * (219 / 255)) / 50)));
      if (performance.now() - told > 150) {
        told = performance.now();
        postMessage({ held: all.length / times.length });
      }
    }
  } finally {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    input.dispose?.();
  }
  const round = (n) => Math.round(n * 10) / 10;
  const mean = (list) => list.reduce((sum, one) => sum + one, 0) / list.length;
  const long = Math.min(all.length, Math.max(1, Math.round(goal.rate / 4)));
  return { usual: round(mean(all)), stretch: round(Math.min(...all.slice(long - 1).map((_, i) => mean(all.slice(i, i + long))))), worst: round(Math.min(...all)), pictures: all.length };
}

/* ---- the way on a phone: in short pieces, each in a worker of its own ----
   Whatever a browser holds on to while it works is given back when that worker ends, so it can't pile up over a clip.
   Every piece is put away at once, so a page that gets closed halfway goes on from the last one. */
const LONG = 2; // seconds
const pieceName = (key, n) => `piece ${key} ${n}`;
const folderOf = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(SHELF, { create: true });
async function putAway(folder, name, fill) {
  const file = await (await folder.getFileHandle(name, { create: true })).createSyncAccessHandle();
  try {
    file.truncate(0);
    await fill(file);
    file.flush();
  } finally {
    file.close();
  }
}
async function piece(folder, key, n) {
  try {
    const about = JSON.parse(await (await (await folder.getFileHandle(pieceName(key, n))).getFile()).text());
    const bytes = await (await folder.getFileHandle(about.name)).getFile();
    return bytes.size === about.size ? { ...about, bytes } : null;
  } catch {
    return null; // not made yet, or cut off while it was written
  }
}

async function planPieces(file, app, how) {
  const { input, video, audio, clip } = await read(file);
  const chosen = await choose(clip, app, how);
  if (chosen.goal.same) return { same: true }; // nothing to make, so nothing to cut into pieces
  const folder = await folderOf();
  if (!("createSyncAccessHandle" in FileSystemFileHandle.prototype)) throw new Error("no way to put pieces away");
  const packets = [];
  for await (const packet of new EncodedPacketSink(video).packets(undefined, undefined, { metadataOnly: true })) packets.push({ at: packet.timestamp, key: packet.type === "key" });
  packets.sort((a, b) => a.at - b.at);
  const cuts = cutAt(packets, LONG).map((from, i, all) => ({ from, to: all[i + 1] ?? null, count: packets.filter(({ at }) => at >= from - NEAR && at < (all[i + 1] ?? Infinity) - NEAR).length }));
  // The same clip for the same place is the same work, whatever its file is called this time.
  const words = JSON.stringify([VERSION, file.size, clip, chosen]);
  const key = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(words)))].slice(0, 8).map((n) => n.toString(16).padStart(2, "0")).join("");
  const made = await Promise.all(cuts.map(async (_, n) => Boolean(await piece(folder, key, n))));
  const zero = await zeroOf(video, audio);
  input.dispose?.();
  return { clip, app, chosen, zero, key, cuts, made };
}
const VERSION = 3; // of what a piece holds and how it is drawn

async function makePiece(file, { clip, chosen, zero, key, cuts }, n, way) {
  const { video } = await read(file, true);
  const { from, to, count } = cuts[n];
  const folder = await folderOf();
  const name = `${pieceName(key, n)} ${crypto.randomUUID()}`; // an earlier try may still hold on to its file
  const packets = [];
  let config;
  let at = 0;
  let frames;
  const check = follow(chosen.goal, way);
  await putAway(folder, name, async (out) => {
    const picture = picturesFor(chosen, (packet, about) => {
      if (about) config ??= { ...about, description: about.description && [...new Uint8Array(about.description)] };
      at += out.write(packet.data, { at });
      packets.push([packet.data.byteLength, packet.type === "key" ? 1 : 0, packet.timestamp, packet.duration]);
    });
    // The encoder is used as it is for a whole clip. Only what comes out of it goes here instead of into a film.
    // A steady frame rate shows one picture many times.
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: "reserve" }), target: new StreamTarget(new WritableStream({})) });
    output.addVideoTrack(picture, { maximumPacketCount: count * 4 + Math.ceil(((to ?? clip.seconds + zero) - from) * chosen.goal.fps) + 100 });
    await output.start();
    const tell = teller((to ?? clip.seconds + zero) - from);
    const made = await draw({ video, clip, goal: chosen.goal, zero, picture, from, to: to ?? Infinity, onTime: (time) => tell(time + zero - from), way, check });
    if (made.shown !== count) throw new Error(`piece ${n} has ${made.shown} of ${count} pictures`);
    picture.close();
    await output.finalize();
    frames = made.frames;
  });
  if (packets.length !== frames || (frames && !packets[0][1])) throw new Error(`piece ${n} came out with ${packets.length} of ${frames}`);
  // Only now is the piece looked at, as it was put away: a phone has no room for a second decoder beside the encoder.
  const bytes = new Uint8Array(await (await (await folder.getFileHandle(name)).getFile()).arrayBuffer());
  let done = 0;
  for (const [size, whole, time, duration] of packets) {
    check.packet(new EncodedPacket(bytes.subarray(done, (done += size)), whole ? "key" : "delta", time, duration), { ...config, description: config.description && new Uint8Array(config.description) });
    await check.room();
  }
  await check.done(video, clip);
  check.end();
  await putAway(folder, pieceName(key, n), (out) => void out.write(new TextEncoder().encode(JSON.stringify({ name, size: at, frames, config, packets }))));
  return true;
}

async function joinPieces(file, { clip, app, chosen, zero, key, cuts }) {
  const { input, video, audio } = await read(file);
  const folder = await folderOf();
  const { goal } = chosen;
  const picture = new EncodedVideoPacketSource("avc");
  let config;
  const whole = await (await start({ clip, app, goal, audio, picture, zero }))(async () => {
    let frames = 0;
    for (let n = 0; n < cuts.length; n++) {
      const one = await piece(folder, key, n);
      if (!one) throw new Error(`piece ${n} is gone`);
      if (!one.frames) continue;
      if (config && JSON.stringify(config) !== JSON.stringify(one.config)) throw Object.assign(new Error("the pieces don't fit together"), { apart: true });
      config ??= one.config;
      const meta = { decoderConfig: { ...config, description: config.description && new Uint8Array(config.description) } };
      const bytes = new Uint8Array(await one.bytes.arrayBuffer());
      let at = 0;
      for (const [size, first, timestamp, duration] of one.packets) {
        await picture.add(new EncodedPacket(bytes.subarray(at, (at += size)), first ? "key" : "delta", timestamp, duration), meta);
        frames++;
      }
    }
    return frames;
  });
  const done = await checked({ ...whole, clip, goal, video, zero });
  input.dispose?.();
  await dropPieces(folder, key);
  return { ...done, card: onCard(chosen) };
}
async function dropPieces(folder, key) {
  const names = [];
  for await (const name of folder.keys()) if (name.startsWith(`piece ${key} `)) names.push(name);
  for (const name of names) await folder.removeEntry(name).catch(() => {});
}

// The page's canvas calls its colours sRGB, but the numbers in it are the clip's own (BT.709), and an app that goes by
// the name would change the dark parts. So the name is put right, in the file's index and in the encoder's own header:
// there it is three bytes in a row (1, 13, 1), not lined up with the bytes of the file.
function nameColours(config) {
  config.colorSpace = { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false };
  if (!config.description) return;
  const bytes = new Uint8Array(config.description.buffer?.slice(config.description.byteOffset, config.description.byteOffset + config.description.byteLength) ?? config.description.slice(0));
  const bit = (at) => (bytes[at >> 3] >> (7 - (at & 7))) & 1;
  const NAMES = "000000010000110100000001";
  let last = "";
  for (let at = 0; at < bytes.length * 8; at++) {
    last = (last + bit(at)).slice(-24);
    if (last !== NAMES) continue;
    for (const back of [11, 10]) bytes[(at - back) >> 3] &= ~(1 << (7 - ((at - back) & 7))); // 00001101 to 00000001
    break;
  }
  config.description = bytes;
}

// Whether an encoder's own header says that brightness runs from 0 to 255: the bit before the names of the colours and the one that says
// they are there.
function wide(description) {
  const bytes = description ? new Uint8Array(description.buffer ?? description, description.byteOffset ?? 0, description.byteLength) : [];
  const bits = Array.from(bytes, (one) => one.toString(2).padStart(8, "0")).join("");
  return bits.includes("11" + "00000001".repeat(3));
}

// H.264, High unless another kind is asked for, at the lowest level that allows the size, the frame rate and the bitrate.
function level({ w, h, rate, bitrate, kind = "64" }) {
  const blocks = Math.ceil(w / 16) * Math.ceil(h / 16);
  const [number] = [[42, 8704, 522240, 62.5], [50, 22080, 589824, 168.75], [51, 36864, 983040, 300], [52, 36864, 2073600, 300]]
    .find(([, frame, second, mbps]) => blocks <= frame && blocks * rate <= second * 1.001 && bitrate <= mbps * 1e6) ?? [52];
  return `avc1.${kind}00${number.toString(16)}`;
}

onmessage = async ({ data }) => {
  try {
    if (data.look) return postMessage({ clip: (await read(data.file)).clip });
    if (data.stop) {
      await going?.output.cancel().catch(() => {});
      await going?.place?.drop();
      return postMessage({ stopped: true });
    }
    if (data.plan) return postMessage({ plan: await planPieces(data.file, data.app, data.how) });
    if (data.piece !== undefined) return postMessage({ made: await makePiece(data.file, data.work, data.piece, data.way) });
    if (data.join) return postMessage({ done: await joinPieces(data.file, data.work) });
    if (data.match) return postMessage({ done: await match(data.file, data.match, data.way) });
    postMessage({ done: await fit(data.file, data.app, data.how) });
  } catch (error) {
    if (!error?.plain) console.error(error);
    postMessage({ stuck: Boolean(error?.stuck), worse: Boolean(error?.worse), plain: Boolean(error?.plain || error?.name === "QuotaExceededError"), failed: error?.plain ? error.message : error?.name === "QuotaExceededError" ? "There isn't enough free space on this device for the copy." : `The copy could not be made. ${FIREFOX ? "Open this page in Chrome and try there." : "Close other heavy programs and try again."}`, detail: String(error?.stack ?? error) });
  }
};
