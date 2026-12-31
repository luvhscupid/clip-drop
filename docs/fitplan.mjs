// What a copy for each app has to be, worked out from what the clip is. No side effects, so the tests can check it.
// The limits are the apps' own (their pages for makers of tools, read Dec 23, 2026); the bitrates are our choice.
// Never ask an encoder for more than 65 Mbps: on an RX 6700 XT, Chrome's one counts to 65,535 kbps and starts again at 0,
// so 84 came out as 14 (measured Dec 23, 2026).
const MB = 1e6;
// What an app takes as it is, by the start of a codec's full name: 8 or 10 bit, ordinary (4:2:0) colour.
const H264 = ["avc1.64", "avc1.4d", "avc1.42", "avc3.64", "avc3.4d", "avc3.42"];
const H265 = ["hvc1.1.", "hvc1.2.", "hev1.1.", "hev1.2."];
// wide: a whole clip goes there as it is shaped, without a tall frame around it. TikTok names its versions by their short side
// ("540P" is 1024 × 576 of a wide clip), so in a tall frame the game had a third of the pixels, at 0.5 to 1 Mbps (read from
// TikTok's own page data on Dec 25, 2026). Below 1080P it plays at 30 fps, whatever it gets.
export const APPS = {
  youtube: { name: "YouTube", mbps: 64, maxSeconds: 12 * 3600, takes: [...H264, ...H265, "av01.0", "vp09.00"], sounds: ["aac", "opus"] },
  tiktok: { name: "TikTok", tall: true, wide: true, mbps: 40, maxBytes: 4000 * MB, maxSeconds: 600, takes: [...H264, ...H265], sounds: ["aac"] },
  instagram: { name: "Instagram", tall: true, mbps: 24, maxBytes: 290 * MB, minSeconds: 3, maxSeconds: 900, takes: [...H264, ...H265], sounds: ["aac"], maxWidth: 1920, maxMbps: 25 },
};

const even = (n) => Math.max(2, Math.round(n / 2) * 2);
const four = (n) => Math.max(4, Math.round(n / 4) * 4); // a width of anything else comes out squeezed by two pixels
const said = (text) => Object.assign(new Error(text), { plain: true });

// Whether a clip is wide enough that a tall screen can't show it whole.
export const tooWide = (clip) => clip.w > clip.h * (9 / 16) * 1.01;
// The part of the clip's width a crop keeps.
export const keptWidth = (clip) => Math.min(1, (clip.h * 9) / 16 / clip.w);

// clip: { w, h, fps, seconds, bytes, hdr }. how: { look: "crop" | "blur", x: 0 to 1, where the crop sits, size }.
// "blur" is the whole picture: over a blurred copy of itself, or just wide where the app takes that well.
// Gives the picture's size, the bitrate, the frame rate to hold (0: the clip's own), and where the clip goes in it.
export function plan(clip, app, { look = "crop", x = 0.5, size = 2160 } = {}) {
  const want = APPS[app];
  if (!want) throw new Error(`no app called ${app}`);
  if (clip.hdr) throw said("This clip is HDR, and its colours would come out wrong. Only normal (SDR) clips work here.");
  if (want.minSeconds && clip.seconds < want.minSeconds) throw said(`${want.name} needs at least ${want.minSeconds} seconds.`);
  if (clip.seconds > want.maxSeconds) throw said(`${want.name} takes at most ${want.maxSeconds / 60} minutes.`);

  let w, h;
  let part = [0, 0, 1, 1]; // of the clip: left, top, width, height
  let place; // in the copy, in its pixels: left, top, width, height
  let blur = false;
  if (want.tall) {
    [w, h] = [1080, 1920];
    if (tooWide(clip) && look === "crop") {
      // Whole pairs of pixels, so colours stay lined up with the picture.
      const kept = 2 * Math.floor((clip.h * 9) / 32);
      const left = 2 * Math.floor(((clip.w - kept) * Math.min(1, Math.max(0, x))) / 2);
      part = [left / clip.w, 0, kept / clip.w, 1];
      place = [0, 0, w, h];
    } else if (tooWide(clip) && want.wide) {
      const k = Math.min(1080 / clip.h, 4096 / clip.w);
      [w, h] = [four(clip.w * k), even(clip.h * k)];
      place = [0, 0, w, h];
    } else {
      const k = Math.min(w / clip.w, h / clip.h);
      const [pw, ph] = [even(clip.w * k), even(clip.h * k)];
      place = [(w - pw) / 2, (h - ph) / 2, pw, ph];
      blur = pw < w || ph < h;
    }
  } else {
    // Made larger, because YouTube gives a 4K upload more to work with than a smaller one. Encoders stop at 4096 across.
    const k = Math.min(Math.max(1, size / Math.min(clip.w, clip.h)), 3840 / Math.max(clip.w, clip.h));
    [w, h] = [four(clip.w * k), even(clip.h * k)];
    place = [0, 0, w, h];
  }

  let fps = 0;
  if (clip.fps > 60.5) fps = 60;
  else if (want.tall && clip.fps < 23) fps = clip.top > 31 ? 60 : 30; // top: at its fastest
  const rate = fps || clip.fps;

  // The most this app gets, less for a smaller or slower picture. A clip that was small to begin with has less to keep.
  let mbps = want.mbps * (want.tall ? 1 : (w * h) / (3840 * 2160)) * Math.max(0.6, Math.min(1, rate / 60));
  const had = (clip.bytes * 8) / clip.seconds / 1e6;
  mbps = Math.min(mbps, Math.max(want.tall ? 16 : 40, had * 3));
  if (want.maxBytes) mbps = Math.min(mbps, ((want.maxBytes * 8) / clip.seconds / 1e6) * 0.95 - 0.4);
  return { w, h, part, place, blur, fps, rate, bitrate: Math.round(mbps * 1e6), bytes: Math.round((mbps * 1e6 * clip.seconds) / 8) };
}

// Whether a clip is already what the app wants, so its picture can go over as it is: nothing decoded, nothing lost.
// For YouTube that means 4K, because a smaller clip looks better there once it is made 4K.
export function asItIs(clip, app, { look = "crop" } = {}) {
  const want = APPS[app];
  const [short, long] = [Math.min(clip.w, clip.h), Math.max(clip.w, clip.h)];
  if (clip.hdr || clip.turned || clip.early || !want.takes.some((name) => String(clip.full).toLowerCase().startsWith(name))) return false;
  if (clip.fps > 60.5 || clip.fps < 23) return false;
  if (!want.tall) return short >= 2160 && long <= 4096;
  const whole = want.wide && look === "blur" && tooWide(clip) && clip.h === 1080 && clip.w <= 4096;
  if (!whole && (Math.abs(clip.w / clip.h / (9 / 16) - 1) > 0.01 || clip.w < 1080 || clip.w > (want.maxWidth ?? Infinity) || clip.h > 4096)) return false;
  return clip.bytes <= want.maxBytes && (clip.bytes * 8) / clip.seconds / 1e6 <= (want.maxMbps ?? Infinity);
}

// The moments of a steady frame rate that a frame shown from `from` to `to` covers.
export function ticks(from, to, fps) {
  const first = Math.ceil(from * fps - 1e-3) + 0; // never "-0"
  const list = [];
  for (let n = first; n < to * fps - 1e-3; n++) list.push(n / fps);
  return list;
}

// "Replay 2026-12-23 20-53-10.mp4" becomes "Replay 2026-12-23 20-53-10 TikTok.mp4".
export const copyName = (name, app) => `${String(name).replace(/\.\w{2,4}$/, "")} ${APPS[app].name}.mp4`;

// Where a clip is cut into pieces of about `long` seconds. packets: { at, key } in order of time. A cut goes to a picture
// that stands on its own where one is near, because a piece has to be read from there.
export function cutAt(packets, long) {
  const cuts = [];
  for (let i = 0; i < packets.length; ) {
    const from = packets[i].at;
    cuts.push(from);
    const near = (low, high, key) => packets.findIndex((one, n) => n > i && one.at >= from + low && one.at <= from + high && (!key || one.key));
    let next = near(long * 0.75, long * 1.5, true);
    if (next < 0) next = near(long, Infinity, false);
    // No crumbs at the end.
    if (next < 0 || packets.at(-1).at - packets[next].at < long * 0.4) break;
    i = next;
  }
  return cuts;
}

/* ---- whether a copy follows its clip ----
   A print is a picture made very small: the brightness of each of its fields, 0 to 255. On Dec 30, 2026 a graphics card
   handed back ten old pictures over and over. Nothing was missing in that copy, so only its pictures could tell. */
export const PRINT = { w: 48, h: 27 };
// How far two prints are apart: the average difference of a field. A picture that is only a little brighter or has a little
// more contrast as a whole is the same picture: two decoders can differ in that.
export function apart(a, b, most) {
  const n = a.length;
  let [ma, mb, bb, ab, sum] = [0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) ma += a[i] / n, mb += b[i] / n;
  for (let i = 0; i < n; i++) bb += (b[i] - mb) ** 2, ab += (a[i] - ma) * (b[i] - mb);
  const more = bb ? Math.min(1.25, Math.max(0.8, ab / bb)) : 1;
  let top = 0;
  for (let i = 0; i < n; i++) {
    const off = Math.abs(a[i] - ma - more * (b[i] - mb));
    sum += off;
    if (off > top) top = off;
  }
  return most ? top : sum / n;
}
// Whether some of a copy's pictures show something else than they should. want: what they should show, mine: what they
// do show, both { time, print }. around: more of the clip, where a wrong picture may have come from. closely: one small thing
// in a still picture counts as well.
export function strays(mine, want, around = want, closely = false) {
  let wrong = 0;
  let at = 0;
  for (const { time, print } of want) {
    while (at < mine.length && mine[at].time < time - 0.002) at++;
    const one = mine[at]?.time < time + 0.002 ? mine[at].print : null;
    const off = one ? apart(one, print) : Infinity;
    // Clearly another picture, or one that fits another moment far better. In a slow scene that is all there is to see.
    // Such a thing hardly shows in the average, so there the field that is furthest off counts too.
    const top = closely && one ? apart(one, print, true) : 0;
    if (off > FAR || (off > 0.3 && around.some((other) => apart(one, other.print) < off / 2)) || (top > SMALL && around.some((other) => apart(one, other.print, true) < top / 2))) wrong++;
  }
  return wrong > 0 && wrong >= Math.min(3, want.length);
}
const FAR = 2.5;
const SMALL = 8;
// Notices pictures that come back, one print after the other: true once in every stretch in which they do. That can be a menu
// as well as a decoder that is stuck, so the clip has to be looked at again there.
export function echo() {
  const past = [];
  const runs = new Array(41).fill(0);
  let before = false;
  return (print) => {
    let back = false;
    for (let k = 1; k <= past.length; k++) {
      runs[k] = apart(past[past.length - k], print) < 0.05 ? runs[k] + 1 : 0;
      if (runs[k] >= (k === 1 ? 15 : 8)) back = true;
    }
    past.push(print);
    if (past.length > 40) past.shift();
    const fresh = back && !before;
    before = back;
    return fresh;
  };
}
