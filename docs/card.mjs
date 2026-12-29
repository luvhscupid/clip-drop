// The cover gives way under a finger or a mouse, right where it stands: the side that is touched goes down, the light and the
// shadow move against it, and let go it comes back. Only transforms move, and nothing runs once it is still.
import { still } from "./glass.mjs";

const MOST = 15; // degrees
const between = (low, value, high) => Math.max(low, Math.min(high, value));

// place stays where it is and hears the finger. What leans is the .leans in it, with a .shine and a .shade somewhere inside.
// not: a selector for what a finger may touch there without moving the cover.
export function makeLean(place, not) {
  const [card, shine, shade] = [".leans", ".shine", ".shade"].map((one) => place.querySelector(one));
  const at = { x: 0, y: 0 }; // from -1 to 1, how far it leans to each side
  const speed = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };
  let held = null; // the finger that is on it
  let running = 0;
  let last = 0;

  function draw() {
    const calm = !at.x && !at.y;
    card.style.transform = calm ? "" : `rotateX(${(-at.y * MOST).toFixed(2)}deg) rotateY(${(at.x * MOST).toFixed(2)}deg)`;
    shine.style.transform = `translate(${(-at.x * 24).toFixed(1)}%, ${(-at.y * 24).toFixed(1)}%)`;
    shine.style.opacity = between(0, Math.hypot(at.x, at.y) * 1.1, 1).toFixed(3);
    shade.style.transform = `translate(${(-at.x * 14).toFixed(1)}px, ${(10 - at.y * 12).toFixed(1)}px)`;
  }
  // A spring to where it should be. It stops for good when it's there.
  function run(now) {
    const past = Math.min(0.032, (now - last) / 1000 || 0.016);
    last = now;
    let busy = false;
    for (const axis of ["x", "y"]) {
      speed[axis] += ((goal[axis] - at[axis]) * (held === null ? 110 : 260) - speed[axis] * (held === null ? 13 : 26)) * past;
      at[axis] += speed[axis] * past;
      if (Math.abs(goal[axis] - at[axis]) > 0.002 || Math.abs(speed[axis]) > 0.02) busy = true;
    }
    if (!busy) Object.assign(at, goal);
    draw();
    running = busy ? requestAnimationFrame(run) : 0;
  }
  function to(x, y) {
    if (still.matches) return; // no moves for those who asked for none
    Object.assign(goal, { x, y });
    if (running) return;
    last = performance.now();
    running = requestAnimationFrame(run);
  }
  const follow = (event) => {
    const box = place.getBoundingClientRect(); // of the place, which doesn't lean itself
    to(between(-1, ((event.clientX - box.left) / box.width) * 2 - 1, 1), between(-1, ((event.clientY - box.top) / box.height) * 2 - 1, 1));
  };
  place.onpointerdown = (event) => {
    if (event.button || held !== null || event.target.closest(not)) return;
    held = event.pointerId;
    place.setPointerCapture(held);
    follow(event);
  };
  place.onpointermove = (event) => {
    if (held === null ? event.pointerType === "mouse" : event.pointerId === held) follow(event);
  };
  // A finger that scrolls the page is taken away from here, and that ends it too.
  place.onpointerup = place.onpointercancel = (event) => {
    if (event.pointerId !== held) return;
    held = null;
    if (event.pointerType !== "mouse" || event.type === "pointercancel") to(0, 0);
  };
  place.onpointerleave = () => held === null && to(0, 0);
}
