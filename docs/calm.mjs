// While something plays and nobody does anything, the buttons go and only what is worth looking at is left. The first
// touch, move of the mouse or key brings them back. All that happens to the page is the class "idle" on its player: the
// styles say what fades, and nothing changes its place or its size.
const PHONE = globalThis.matchMedia?.("(pointer: coarse)").matches;
const REST = PHONE ? 2800 : 2200; // milliseconds without anybody
const LAST = 400; // the end of that, in which YouTube's picture lets the mouse through
const DEAF = 250; // a phone's click comes a moment after its touch, and looks anew for what is under the finger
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
  let from = 0; // the second it was at when somebody last did something
  let spot = null; // where the mouse is, once that is sure
  let tabbing = false; // somebody goes from button to button with the keyboard, and has to see them
  let woke = false; // the finger that is down came while the buttons were gone,
  let through = false; // and not onto something that was still there
  let deaf = 0; // until then that click is still on its way
  let open; // until when the picture is theirs
  const ours = () => {
    clearTimeout(open);
    player.classList.remove("theirs");
  };
  const idle = () => player.classList.contains("idle");
  const alone = () => goes() && !busy() && !tabbing && Math.abs(at() - from) >= 0.2; // while its second stays the same it still loads, or shows an advertisement
  function wake() {
    clearTimeout(timer);
    if (idle()) {
      player.classList.remove("idle");
      tell(false);
    }
    if (performance.now() >= deaf) player.classList.remove("asks");
    if (!goes()) return;
    from = at();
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
    player.classList.add("idle");
    player.classList.remove("asks");
    tell(true);
  }
  const on = (type, act) => player.addEventListener(type, act, { capture: true, passive: type === "wheel" });
  on("pointermove", ({ pointerType, screenX: x, screenY: y }) => {
    if (pointerType === "touch") return;
    // Browsers tell of a mouse that rests, too, when something under it changes. Only another place than the last is a move.
    const moved = spot && (x !== spot.x || y !== spot.y);
    spot = { x, y };
    if (!moved) return;
    tabbing = false;
    wake();
  });
  on("pointerdown", (event) => {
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
  // A tap that brought the buttons back presses none of them. A press without a finger, as from a screen reader, counts.
  on("click", (event) => {
    if (event.detail && performance.now() < deaf) {
      event.preventDefault();
      event.stopPropagation();
    } else wake();
  });
  on("focusin", wake);
  on("wheel", wake);
  addEventListener("keydown", ({ key, ctrlKey, metaKey, altKey }) => {
    if (player.hidden || ctrlKey || metaKey || altKey || NOBODY.test(key)) return;
    tabbing = key === "Tab";
    wake();
  }, true);
  addEventListener("blur", () => { // a press in YouTube's picture: the first one, at least
    const has = document.activeElement; // the player itself has it from the start, and an iPhone may still say so now
    if (!blind() || !player.contains(has) || (has === player && !(theirs() && document.hasFocus()))) return;
    if (theirs()) {
      ours();
      player.classList.add("theirs");
      open = setTimeout(ours, 12000);
    }
    wake();
  });
  // rest(): the buttons go right away, as when somebody turns their phone to watch.
  // woke(): whether the touch that goes on now only brings the buttons back.
  return {
    wake,
    rest() {
      if (!goes() || busy()) return;
      clearTimeout(timer);
      ours();
      go();
    },
    woke: () => woke,
  };
}
