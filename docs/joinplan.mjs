// What it takes to put several recordings one after the other without opening them: whether they fit, which ones have to be
// compressed for that, where each one goes, and what its packets need. No side effects, so the tests can check it. join-worker.js does the work, desk.mjs shows it.
const NAMES = { avc: "H.264", hevc: "H.265", av1: "AV1", vp9: "VP9", vp8: "VP8" };
const SOUNDS = ["aac", "opus"]; // these can be cut between any two of their packets
export const LONGEST = 15 * 60; // seconds YouTube takes from an account without a checked phone number (its help page, read Dec 31, 2026)

const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
// The time from one picture to the next. A recording can miss some, and other files round every time to a thousandth.
export function step(times) {
  const steps = times.slice(1).map((time, i) => time - times[i]);
  const most = middle(steps) ?? 0;
  const usual = steps.filter((one) => Math.abs(one / most - 1) < 0.3);
  return usual.length ? usual.reduce((sum, one) => sum + one, 0) / usual.length : 0;
}

/* ---- whether they fit ----
   One picture stream has one size, one kind of picture and one kind of sound from its first second to its last.
   clip: what join-worker.js read, see look() there. */
const rate = (clip) => Math.round(clip.fps * 100) / 100;
const how = (clip) => `${clip.w} × ${clip.h}`;
const sound = (n) => (n ? `${n} sound ${n === 1 ? "track" : "tracks"}` : "no sound");
const heard = ({ codec, rate: hertz, channels }) => `${codec} ${hertz} ${channels}`;
const ALONE = [
  [(clip) => clip.unread, () => "This file can't be read as a video."],
  [(clip) => clip.early, () => "Another program cut this one and only hid what was before. That would show again."],
  [(clip) => !clip.whole, () => "It doesn't begin with a whole picture, so its start would come out broken."],
  [(clip) => clip.flipped, () => "It's turned or mirrored in a way that can't be kept."],
  [(clip) => clip.sounds.some(({ codec }) => !SOUNDS.includes(codec)), () => "Its sound is stored in a way that can't be joined. AAC works."],
];
const AGAINST = [
  [(a, b) => a.codec !== b.codec, (a, b, others) => `It's ${NAMES[a.codec] ?? a.codec}, ${others} ${NAMES[b.codec] ?? b.codec}.`],
  [(a, b) => how(a) !== how(b), (a, b, others) => `It's ${how(a)}, ${others} ${how(b)}.`],
  [(a, b) => Math.abs(a.fps / b.fps - 1) > 0.005, (a, b, others) => `It has ${rate(a)} pictures a second, ${others} ${rate(b)}.`],
  [(a, b) => a.hdr !== b.hdr, (a, b, others) => (a.hdr ? `It's HDR, ${others} not.` : `It isn't HDR, ${others}.`)],
  [(a, b) => a.colours && b.colours && a.colours !== b.colours, () => "Its colours are stored another way."],
  [(a, b) => a.turned !== b.turned || a.shape !== b.shape, () => "Its picture is turned or stretched another way."],
  // H.264 and H.265 can change their settings on the way (see withSets). A new kind of picture, like 10-bit, they can't.
  [(a, b) => a.kind !== b.kind || (!SETS[a.codec] && !same(a.about, b.about)), () => "It was recorded with other settings."],
  [(a, b) => a.sounds.length !== b.sounds.length, (a, b, others) => `It has ${sound(a.sounds.length)}, ${others} ${sound(b.sounds.length)}.`],
  [(a, b) => a.sounds.some((one, i) => heard(one) !== heard(b.sounds[i])), () => "Its sound is stored another way."],
];
const against = (a, b) => AGAINST.find(([bad]) => bad(a, b));
const votesOf = (list, good) => list.map((one) => list.filter((other) => good(other, one)).length);
const words = (clips) => (clips.length === 2 ? ["the other one is", "the other one has"] : ["the others are", "the others have"]);
// 59.9999 is 60, and 59.94 is what television has.
const steady = (fps) => [Math.round(fps), (Math.round(fps) * 1000) / 1001].find((one) => Math.abs(fps / one - 1) < 3e-4) ?? fps;
// Gives for each clip why it doesn't go with the others, or "". The ones that most of them agree with are right.
export function odd(clips) {
  const alone = clips.map((clip) => ALONE.find(([bad]) => bad(clip))?.[1]() ?? "");
  const fine = clips.filter((_, i) => !alone[i]);
  const votes = votesOf(fine, (a, b) => !against(a, b));
  const right = fine[votes.indexOf(Math.max(...votes))];
  const [others, have] = words(clips);
  return clips.map((clip, i) => {
    if (alone[i] || clip === right) return alone[i];
    const why = against(clip, right)?.[1];
    return why ? why(clip, right, /It has/.test(String(why)) ? have : others) : "";
  });
}

const KINDS = ["64", "4d", "42"]; // H.264 High, Main and Baseline: what a browser can make
/* ---- which ones have to be compressed ----
   As few as possible, and only so far that nobody loses anything: the joined video gets the most pixels and the most pictures a
   second that any of them has. It is H.264 then, which opens everywhere and which every browser here can make.
   Gives { want: { w, h, fps, kind }, clips: [{ no } | { change } | {}] }: no is why a clip can't come along, change why it has to be
   compressed. want is missing when all of them go in as they are. */
export function mend(clips) {
  const why = odd(clips);
  if (!why.some(Boolean)) return { clips: clips.map(() => ({})) };
  const no = clips.map((clip) => ALONE.find(([bad]) => bad(clip))?.[1]() ?? "");
  const left = () => clips.filter((_, i) => !no[i]);
  const most = (list, one) => list[votesOf(list, one).reduce((best, n, i, all) => (n > all[best] ? i : best), 0)];
  // What compressing the picture can't mend.
  for (const [bad, text] of [
    [(a, b) => a.hdr !== b.hdr, (a) => (a.hdr ? "It's HDR, and its colours would come out wrong." : "The others are HDR.")],
    [(a, b) => Math.abs(a.w / a.h / (b.w / b.h) - 1) > 0.01, (a, b) => `Its picture has another shape, ${how(a)}.`],
    ...AGAINST.slice(-2),
  ]) {
    const all = left();
    const right = most(all, (a, b) => !bad(a, b));
    clips.forEach((clip, i) => {
      if (!no[i] && bad(clip, right)) no[i] = text(clip, right, /It has/.test(String(text)) ? words(clips)[1] : words(clips)[0]);
    });
  }
  const all = left();
  if (all.some(({ hdr }) => hdr)) return { clips: clips.map((_, i) => (no[i] || why[i] ? { no: no[i] || why[i] } : {})) }; // HDR stays as it is or stays out
  if (!all.length || !odd(all).some(Boolean)) return { clips: no.map((text) => (text ? { no: text } : {})) }; // without those the others fit
  const big = all.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a));
  const fast = steady(Math.max(...all.map(({ fps }) => fps)));
  const fits = all.filter((clip) => clip.codec === "avc" && KINDS.includes(clip.kind) && !clip.turned && how(clip) === how(big) && Math.abs(clip.fps / fast - 1) <= 0.005);
  const right = fits.length ? most(fits, (a, b) => !against(a, b)) : null;
  const want = { w: big.w, h: big.h, fps: right ? steady(right.fps) : fast, kind: right?.kind ?? KINDS[0] };
  return {
    want,
    clips: clips.map((clip, i) => {
      if (no[i]) return { no: no[i] };
      const goal = right ?? { ...clip, codec: "avc", kind: want.kind, turned: 0, w: want.w, h: want.h, fps: want.fps };
      const other = clip !== right && against(clip, goal)?.[1];
      return other ? { change: other(clip, goal, /It has/.test(String(other)) ? "the video will have" : "the video will be") } : {};
    }),
  };
}
// Whether pictures at `fps` have to be spread anew to go with the others.
export const spread = (clip, { fps }) => (Math.abs(clip.fps / fps - 1) <= 0.005 ? 0 : fps);

/* ---- where each one goes ----
   clips: [{ first, end, sounds: [{ times, long }] }], in seconds of their own clock: first picture, end of the last one, and the
   start of every packet of sound, each `long`. Gives what is added to the times of each, and which of its packets of sound go in.
   Pictures follow each other without a gap. Packets of sound are about 21 ms and can't be cut, so the sound of a clip can't
   start exactly with its picture. It goes on from the sound before it, at the packet that is closest. That is never more than
   half a packet off, and every clip is measured from its own picture, so it doesn't add up. */
export function sew(clips) {
  let at = 0;
  const ends = [];
  return clips.map((clip, n) => {
    const add = at - clip.first;
    at += clip.end - clip.first;
    const sounds = clip.sounds.map(({ times, long }, t) => {
      const near = long / 2 + 1e-6;
      const all = times.length;
      const search = (from, good) => {
        while (from < all && !good(times[from])) from++;
        return from;
      };
      // The packet before the first picture comes along at the very start: the next one needs it to sound right.
      const from = n ? search(0, (time) => time + add >= ends[t] - near) : search(0, (time) => time > clip.first - long + 1e-6);
      let by = 0;
      if (n && from < all && times[from] + add - ends[t] <= near) by = ends[t] - times[from] - add; // later than that is silence in the clip itself
      const to = n === clips.length - 1 ? all : search(from, (time) => time + add + by >= at - near);
      ends[t] = to > from ? times[to - 1] + add + by + long : (ends[t] ?? 0);
      return { from, to, add: add + by, off: by };
    });
    return { add, sounds };
  });
}

/* ---- settings in the picture stream ----
   H.264 and H.265 keep the settings a decoder needs (their "parameter sets") once, in the head of the file. Recordings made
   with another quality can have others, and with the wrong ones a picture is garbage. Then every whole picture brings its own
   along, right in front of it. The picture itself isn't touched. */
const SETS = {
  avc: { kind: (head) => head & 31, sets: [7, 8, 13], first: 9, whole: [5] },
  hevc: { kind: (head) => (head >> 1) & 63, sets: [32, 33, 34], first: 35, whole: [19, 20, 21] },
};
// The parts of a packet: [{ kind, from, to }], with the bytes that say how long each one is.
export function parts(bytes, codec, size = 4) {
  const all = [];
  for (let from = 0; from + size < bytes.length; ) {
    let long = 0;
    for (let i = 0; i < size; i++) long = long * 256 + bytes[from + i];
    const to = from + size + long;
    if (!long || to > bytes.length) return null; // not what it says it is
    all.push({ kind: SETS[codec].kind(bytes[from + size]), from, to });
    from = to;
  }
  return all;
}
// Reads a file's head for them (avcC and hvcC boxes). Gives { size, sets: [bytes] }.
export function setsOf(about, codec) {
  const sets = [];
  let at;
  const take = () => {
    const long = about[at] * 256 + about[at + 1];
    sets.push(about.subarray(at + 2, (at += 2 + long)));
  };
  if (codec === "avc") {
    at = 6;
    for (let n = about[5] & 31; n > 0; n--) take();
    for (let n = about[at++]; n > 0; n--) take();
    return { size: (about[4] & 3) + 1, sets };
  }
  at = 23;
  for (let kinds = about[22]; kinds > 0; kinds--) {
    let n = about[at + 1] * 256 + about[at + 2];
    for (at += 3; n > 0; n--) take();
  }
  return { size: (about[21] & 3) + 1, sets: sets.filter((one) => SETS.hevc.sets.includes(SETS.hevc.kind(one[0]))) }; // some also keep the encoder's name there
}
export const canChange = (codec) => Boolean(SETS[codec]);
export const alike = (a, b) => a.size === b.size && a.sets.length === b.sets.length && a.sets.every((one, i) => same(one, b.sets[i]));
// Whether a decoder can begin at this packet and needs nothing from before it.
export function isWhole(bytes, codec, size) {
  if (!SETS[codec]) return true; // the file's word for it
  return Boolean(parts(bytes, codec, size)?.some(({ kind }) => SETS[codec].whole.includes(kind)));
}
// The packet with its settings in front, unless it has some already.
export function withSets(bytes, codec, { size, sets }) {
  const all = parts(bytes, codec, size);
  if (!all || all.some(({ kind }) => SETS[codec].sets.includes(kind))) return bytes;
  const from = all[0].kind === SETS[codec].first ? all[0].to : 0; // the mark for "a new picture" stays first
  const made = new Uint8Array(bytes.length + sets.reduce((sum, one) => sum + size + one.length, 0));
  made.set(bytes.subarray(0, from));
  let at = from;
  for (const one of sets) {
    for (let i = 0; i < size; i++) made[at + i] = (one.length / 256 ** (size - 1 - i)) & 255;
    made.set(one, at + size);
    at += size + one.length;
  }
  made.set(bytes.subarray(from), at);
  return made;
}

/* ---- its name ----
   The date is that of the newest clip in it, so it stands with that game under My PC. taken: names that are there already. */
export function joinedName(title, clips, taken = []) {
  const newest = clips.reduce((a, b) => (b.at > a.at ? b : a));
  const two = (n) => String(n).padStart(2, "0");
  const day = new Date(newest.at);
  const stamp = `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())} ${two(day.getHours())}-${two(day.getMinutes())}-${two(day.getSeconds())}`;
  const words = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim() || `${clips.length} clips in one`; // what Windows takes in a name
  const there = new Set(taken.map((name) => name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = `${words}${n > 1 ? ` ${n}` : ""} ${stamp}.mp4`;
    if (!there.has(name.toLowerCase())) return name;
  }
}
