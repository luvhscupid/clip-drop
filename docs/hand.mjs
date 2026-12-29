// The sound goes from hand to hand: when a beat is changed while it plays, the old one plays until the next one really
// sounds, and then they fade into each other for a moment. So there is no gap and no click.
// An iPhone lets no page set how loud a sound is, and stops what a page mixes itself when the screen locks. There it stays
// one element that just goes on to the next sound, as a locked phone needs it.
const OUT = 260; // milliseconds
const IN = 45; // short, or the first beat of a bar would lose its kick
const LATEST = 1500; // the next one may be a while coming: no longer than this does the old one play on

// ears: what listens to the one that plays now, by event name.
export function makeHands(ears) {
  const make = () => {
    const one = new Audio();
    one.preload = "metadata";
    for (const [name, hear] of Object.entries(ears)) one[`on${name}`] = () => one === hands.now && hear();
    return one;
  };
  const idle = [];
  const leaving = new Set();
  const ramps = new Map();
  let loud = 1; // as the owner of these ears wants it
  const parts = new WeakMap(); // how much of that each one has: less than all of it only while they fade
  const partOf = (one) => parts.get(one) ?? 1;
  const give = (one, part) => {
    parts.set(one, part);
    one.volume = Math.max(0, Math.min(1, part * loud));
  };
  // Loudness from here to there, evenly to the ear.
  function ramp(one, to, time, then) {
    clearInterval(ramps.get(one));
    const [from, since] = [partOf(one), performance.now()];
    const go = () => {
      const part = Math.min(1, (performance.now() - since) / time);
      give(one, to > from ? from + (to - from) * Math.sin((part * Math.PI) / 2) : to + (from - to) * Math.cos((part * Math.PI) / 2));
      if (part < 1) return;
      clearInterval(ramps.get(one));
      ramps.delete(one);
      then?.();
    };
    ramps.set(one, setInterval(go, 15));
    go();
  }
  const still = (one) => {
    clearInterval(ramps.get(one));
    ramps.delete(one);
  };
  let waits = null; // calls off the hand-over that waits for its next sound
  const end = (one) => {
    leaving.delete(one);
    still(one);
    one.pause();
    one.removeAttribute("src");
    one.load();
    idle.push(one);
  };
  const hands = {
    now: null,
    fades: false, // whether this browser lets a page set the loudness
    // Gives the element for the next sound. softly: what plays now goes on until that one sounds. at: where it will start.
    next(softly, at) {
      const old = hands.now;
      if (!softly || !hands.fades || old.paused || document.hidden) {
        hands.alone();
        return old;
      }
      const silent = Boolean(waits); // it was only on its way itself
      waits?.();
      if (silent) end(old);
      else {
        still(old);
        leaving.add(old);
      }
      const one = idle.pop() ?? make();
      hands.now = one;
      give(one, 0);
      const pass = () => {
        waits();
        ramp(one, 1, at > 0.05 ? OUT / 2 : IN);
        for (const each of leaving) ramp(each, 0, OUT, () => end(each));
      };
      const late = setTimeout(pass, LATEST);
      one.addEventListener("playing", pass);
      waits = () => {
        waits = null;
        clearTimeout(late);
        one.removeEventListener("playing", pass);
      };
      return one;
    },
    // Everything but the one that plays now is over at once.
    alone() {
      waits?.();
      for (const one of leaving) end(one);
      still(hands.now);
      give(hands.now, 1);
    },
    // to: from 0 to 1, as a slider has it. The ear hears that evenly when it is squared.
    volume(to) {
      loud = to * to;
      for (const one of [hands.now, ...leaving]) give(one, partOf(one));
    },
    uses: (url) => [hands.now, ...leaving].some((one) => one.src === url),
  };
  hands.now = make();
  // An iPhone may say yes at first and take it back a moment later.
  const probe = new Audio();
  probe.volume = 0.4;
  const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // an iPad says it is a Mac
  hands.settled = new Promise((resolve) => setTimeout(() => resolve((hands.fades = Math.abs(probe.volume - 0.4) < 0.01 && !apple)), 60));
  return hands;
}
