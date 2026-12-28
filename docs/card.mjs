// The cover as a card to hold: it has a front, a back and an edge, a finger or a mouse turns it, and the light stays where it
// is while the card moves. Everything that moves is a transform or a light's place, and nothing runs once the card is still.
import { still } from "./glass.mjs";

const THICK = 10; // pixels
const LAYERS = 6; // between front and back, for the round corners. The straight sides are walls
const between = (low, value, high) => Math.max(low, Math.min(high, value));

// Gives { show, flip, turn, stop }. The card is empty until show({ front, back, edge }) says what is on it.
export function makeCard(host) {
  host.innerHTML = `<div class="solid">${Array.from({ length: LAYERS }, (_, i) => `<i class="slab" style="--z:${((i + 0.5) / LAYERS - 0.5) * THICK}px"></i>`).join("")}${["l", "r", "t", "b"].map((side) => `<i class="wall ${side}"></i>`).join("")}
<div class="face front"><img alt="" draggable="false" referrerpolicy="no-referrer"><i class="foil"></i><i class="shine"></i></div><div class="face back"><div class="says"></div><i class="foil"></i><i class="shine"></i></div></div><i class="floor"></i>`;
  host.style.setProperty("--thick", `${THICK}px`);
  const solid = host.firstChild;
  const floor = host.lastChild;
  const [front, back] = solid.querySelectorAll(".face");

  // Degrees. x tips it back and forth, y turns it around: 0 is the front, 180 the back, and it can go on from there.
  const at = { x: 0, y: 0 };
  const speed = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };
  let held = null; // the finger that has it: { id, x, y, time }
  let running = 0;
  let last = 0;

  function draw() {
    solid.style.transform = `rotateX(${at.x.toFixed(2)}deg) rotateY(${at.y.toFixed(2)}deg)`;
    const round = Math.cos((at.y * Math.PI) / 180);
    const tip = Math.cos((at.x * Math.PI) / 180);
    floor.style.transform = `translateY(${(Math.abs(at.x) * -0.5).toFixed(1)}px) scale(${(0.3 + 0.7 * Math.abs(round)).toFixed(3)}, 1)`;
    // How far each face is from looking straight at you, and so where the light falls on it.
    for (const [face, zero] of [[front, 0], [back, 180]]) {
      const off = ((((at.y - zero + 180) % 360) + 360) % 360) - 180;
      if (Math.abs(off) > 92) continue; // turned away
      const lean = Math.min(1, Math.hypot(off, at.x) / 38);
      face.style.setProperty("--lx", `${(38 + off * 1.7).toFixed(1)}%`);
      face.style.setProperty("--ly", `${(18 - at.x * (zero ? -1.7 : 1.7) + Math.abs(off) * 0.3).toFixed(1)}%`);
      face.style.setProperty("--lean", lean.toFixed(3));
      face.style.setProperty("--dark", between(0, (1 - Math.abs(round) * tip) * 0.62 + (off < 0 ? 0 : off / 400), 0.6).toFixed(3));
    }
  }
  // A spring to where it should be. It stops for good when it's there.
  function run(now) {
    const past = Math.min(0.032, (now - last) / 1000 || 0.016);
    last = now;
    let busy = false;
    for (const axis of ["x", "y"]) {
      const pull = (goal[axis] - at[axis]) * 95 - speed[axis] * 13;
      speed[axis] += pull * past;
      at[axis] += speed[axis] * past;
      if (Math.abs(goal[axis] - at[axis]) > 0.05 || Math.abs(speed[axis]) > 0.6) busy = true;
    }
    if (!busy) Object.assign(at, goal);
    draw();
    running = busy && !held ? requestAnimationFrame(run) : 0;
  }
  function go() {
    if (still.matches) { // no moves of its own
      Object.assign(at, goal);
      speed.x = speed.y = 0;
      return draw();
    }
    if (running || held) return;
    last = performance.now();
    running = requestAnimationFrame(run);
  }
  const rest = () => {
    goal.x = 0;
    goal.y = Math.round((at.y + (still.matches ? 0 : speed.y * 0.22)) / 180) * 180; // a push takes it over to the other side
    go();
  };

  let went = 0; // how far the finger went: a tap turns it over
  host.onpointerdown = (event) => {
    if (event.button || held) return;
    held = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    went = 0;
    cancelAnimationFrame(running);
    running = speed.x = speed.y = 0;
    host.setPointerCapture(event.pointerId);
    host.classList.add("held");
  };
  host.onpointermove = (event) => {
    if (!held) {
      if (event.pointerType !== "mouse" || still.matches) return;
      const box = host.getBoundingClientRect(); // a mouse over it tips it a little
      goal.x = -((event.clientY - box.top) / box.height - 0.5) * 22;
      goal.y = Math.round(at.y / 180) * 180 + ((event.clientX - box.left) / box.width - 0.5) * 26;
      return go();
    }
    if (event.pointerId !== held.id) return;
    const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
    const past = Math.max(1, event.timeStamp - held.time) / 1000;
    went += Math.abs(dx) + Math.abs(dy);
    const turn = 190 / Math.max(200, host.clientWidth); // from one side to the other is half way around
    speed.y = speed.y * 0.4 + ((dx * turn) / past) * 0.6;
    at.y += dx * turn;
    at.x = between(-62, at.x - dy * turn * 0.8, 62);
    held = { id: held.id, x: event.clientX, y: event.clientY, time: event.timeStamp };
    draw();
  };
  const drop = (event) => {
    if (!held || event.pointerId !== held.id) return;
    if (event.timeStamp - held.time > 90) speed.y = 0; // it was held still at the end
    held = null;
    host.classList.remove("held");
    if (event.type === "pointerup" && went < 6) flip();
    else rest();
  };
  host.onpointerup = host.onpointercancel = drop;
  host.onpointerleave = () => {
    if (held) return;
    goal.x = 0;
    goal.y = Math.round(goal.y / 180) * 180;
    go();
  };
  function flip() {
    goal.x = 0;
    goal.y = Math.round(goal.y / 180) * 180 + 180;
    go();
  }
  return {
    // front: an address. back: html. edge: a colour.
    show(what) {
      const image = front.querySelector("img");
      if (image.getAttribute("src") !== what.front) image.src = what.front;
      back.querySelector(".says").innerHTML = what.back;
      host.style.setProperty("--edge", what.edge);
      draw();
    },
    // For the keyboard. by: degrees around.
    turn(by, tip = 0) {
      goal.y += by;
      goal.x = between(-50, goal.x + tip, 50);
      go();
    },
    flip,
    // from: where it starts, turned away, and comes to its front from there.
    enter(from) {
      Object.assign(at, still.matches ? { x: 0, y: 0 } : from);
      goal.x = goal.y = speed.x = speed.y = 0;
      draw();
      go();
    },
    back: () => Math.round(goal.y / 180) % 2 !== 0,
    stop() {
      cancelAnimationFrame(running);
      running = 0;
      held = null;
    },
  };
}
