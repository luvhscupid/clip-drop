// While something plays and nobody does anything, the buttons go and only what is worth looking at is left. The first
// touch, move of the mouse or key brings them back. A tap or a click beside everything that can be pressed sends them away
// at once. All that happens to the page is the class "idle" on its player: the styles say what fades, and nothing changes its
// place or its size.
const PHONE = globalThis.matchMedia?.("(pointer: coarse)").matches;
const REST = PHONE ? 2800 : 2200; // milliseconds without anybody
const LAST = 400; // the end of that, in which YouTube's picture lets the mouse through
const DEAF = 250; // a phone's click comes a moment after its touch, and looks anew for what is under the finger
const TAP = 500; // a longer press isn't a tap
const SLIP = 10; // nor is a finger or a mouse that has gone further than this
const NEAR = 12; // a finger that misses a button by less than this wanted the button
const HAND = 16; // a hand that has just clicked moves its mouse a little as it lets go
const KEYS = "button, a, input, .wave";
const OWN = `${KEYS}, form, .player:not(.tubed) .stage`; // what does something else when it's pressed. A clip from Drive stops and plays; in YouTube's picture the page doesn't hear a press
const NOBODY = /^(Shift|Control|Alt|Meta|CapsLock|Audio|Media|F\d|PrintScreen|Unidentified)/; // keys that aren't for the page: a louder sound, a screenshot

// player: the page. goes(): whether it plays. busy(): whether something is open that needs the buttons. at(): its second.
// blind(): whether YouTube's picture is there. It keeps the mouse to itself, so the page can't tell somebody who moves in it
// from nobody. For the last moment before the buttons go, and while they are gone, it lets the mouse through. Nothing lies
// over it, and it has its own touches and presses back before a mouse can press.
// theirs(): whether YouTube's own buttons are in it, as on an iPhone. Who has just pressed there may be in its menu, and of the
// next presses the page hears nothing: ours go as ever, but the picture stays open to touches for a while ("theirs").
// tell(): gets true when the buttons go, and false when they come back.
export function makeCalm({ player, goes, busy, at, blind = () => false, theirs = () => false, tell = () => {} }) {
  let timer;
  let from = 0; // the second it was at when somebody last did something,
  let since = -Infinity; // and since when it has been at that one
  let spot = null; // where the mouse is, once that is sure
  let tabbing = false; // somebody goes from button to button with the keyboard, and has to see them
  let woke = false; // the finger that is down came while the buttons were gone,
  let through = false; // and not onto something that was still there
  let deaf = 0; // until then that click is still on its way
  let open; // until when the picture is theirs
  let tap = null; // the press that goes on now, when it may send the buttons away
  let hand = null; // where the mouse was when it did
  const ours = () => {
    clearTimeout(open);
    player.classList.remove("theirs");
  };
  const idle = () => player.classList.contains("idle");
  const can = () => goes() && !busy();
  const stands = () => at() === from && performance.now() - since > 700;
  const alone = () => can() && !tabbing && Math.abs(at() - from) >= 0.2; // while its second stays the same it still loads, or shows an advertisement
  function wake() {
    clearTimeout(timer);
    if (idle()) {
      player.classList.remove("idle");
      tell(false);
      hand = null;
    }
    if (performance.now() >= deaf) player.classList.remove("asks");
    if (!goes()) return;
    if (at() !== from) {
      from = at();
      since = performance.now();
    }
    timer = setTimeout(ask, REST - LAST);
  }
  function ask() {
    if (!PHONE && blind() && alone()) {
      player.classList.add("asks");
      spot = null;
    }
    timer = setTimeout(rest, LAST);
  }
  function rest() {
    if (!alone()) return wake();
    go();
  }
  function go() {
    clearTimeout(timer);
    player.classList.add("idle");
    player.classList.remove("asks");
    tell(true);
  }
  // Whether a press belongs to something, or only just missed it.
  function taken({ target, clientX: x, clientY: y }, finger) {
    if (target.closest(OWN)) return true;
    return finger && [...player.querySelectorAll(KEYS)].some((one) => {
      const { left, top, right, bottom, width } = one.getBoundingClientRect();
      return width && getComputedStyle(one).visibility !== "hidden" && x > left - NEAR && x < right + NEAR && y > top - NEAR && y < bottom + NEAR;
    });
  }
  const on = (type, act) => player.addEventListener(type, act, { capture: true, passive: type === "wheel" });
  on("pointermove", ({ pointerType, screenX: x, screenY: y }) => {
    if (pointerType === "touch") return;
    // Browsers tell of a mouse that rests, too, when something under it changes. Only another place than the last is a move.
    const moved = spot && (x !== spot.x || y !== spot.y);
    spot = { x, y };
    if (!moved || (hand && Math.hypot(x - hand.x, y - hand.y) < HAND)) return;
    tabbing = false;
    wake();
  });
  on("pointerdown", (event) => {
    const { clientX: x, clientY: y, pointerType } = event;
    tap = event.isPrimary && !event.button && !idle() && can() && !stands() ? { x, y, at: performance.now(), finger: pointerType !== "mouse" } : null; // before anything that is open is put away by it
    ours();
    tabbing = false;
    woke = idle() && event.pointerType !== "mouse"; // a mouse that hasn't moved knows what it is on
    through = woke && !event.target.closest("button, a, input, select, .wave");
    if (!through) wake();
  });
  for (const type of ["pointerup", "pointercancel"]) on(type, (event) => {
    if (event.pointerType === "mouse" && !idle()) return;
    if (through) {
      deaf = performance.now() + DEAF;
      player.classList.add("asks"); // or YouTube's picture would get it, and stop
      setTimeout(() => performance.now() >= deaf && !idle() && player.classList.remove("asks"), DEAF + 10);
    }
    woke = through = false;
    wake();
  });
  // Whether a tap sends the buttons away. One that the page has used for something, as to put away the gear, is prevented by then.
  const sends = (event, one) => one && event.detail && !event.defaultPrevented && performance.now() - one.at < TAP && Math.hypot(event.clientX - one.x, event.clientY - one.y) < SLIP && can() && !taken(event, one.finger);
  // A tap that brought the buttons back presses none of them. A press without a finger, as from a screen reader, counts.
  on("click", (event) => {
    const one = tap;
    tap = null;
    if (event.detail && performance.now() < deaf) {
      event.preventDefault();
      event.stopPropagation();
    } else if (sends(event, one)) {
      go();
      if (!one.finger) hand = spot = { x: event.screenX, y: event.screenY };
    } else wake();
  });
  on("focusin", ({ target }) => target.tagName === "IFRAME" || wake()); // that is a press in YouTube's picture, if the browser tells at all: see blur
  on("wheel", wake);
  addEventListener("keydown", ({ key, ctrlKey, metaKey, altKey }) => {
    if (player.hidden || ctrlKey || metaKey || altKey || NOBODY.test(key)) return;
    tabbing = key === "Tab";
    wake();
  }, true);
  addEventListener("blur", () => { // a press in YouTube's picture: the first one, at least
    const has = document.activeElement; // the player itself has it from the start, and an iPhone may still say so now
    if (!blind() || !player.contains(has) || (has === player && !(theirs() && document.hasFocus()))) return;
    if (theirs()) { // YouTube's own buttons come up and go by themselves: ours are gone meanwhile
      const away = !idle() && can() && !stands();
      ours();
      player.classList.add("theirs");
      open = setTimeout(ours, 12000);
      if (away) return go();
    }
    wake();
  });
  // rest(): the buttons go right away, as when somebody turns their phone to watch.
  // woke(): whether the touch that goes on now only brings the buttons back.
  return {
    wake,
    rest() {
      if (!can()) return;
      ours();
      go();
    },
    woke: () => woke,
  };
}
