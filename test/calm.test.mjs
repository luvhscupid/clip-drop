// The buttons that go while nobody does anything, without a browser. In one they are tested in whole-page.test.mjs.
import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

const windows = {};
globalThis.addEventListener = (type, act) => (windows[type] = act);
globalThis.document = { activeElement: null };
const { makeCalm } = await import("../docs/calm.mjs");

beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
afterEach(() => mock.timers.reset());

function make({ blind = false, theirs = false } = {}) {
  const acts = {};
  const names = new Set();
  const told = [];
  const now = { goes: true, busy: false, at: 0 };
  const classList = { add: (...some) => some.forEach((one) => names.add(one)), remove: (...some) => some.forEach((one) => names.delete(one)), contains: (one) => names.has(one) };
  const calm = makeCalm({ player: { classList, addEventListener: (type, act) => (acts[type] = act), contains: () => true }, goes: () => now.goes, busy: () => now.busy, at: () => now.at, blind: () => blind, theirs: () => theirs, tell: (gone) => told.push(gone) });
  const pass = (ms) => {
    for (let i = 0; i < ms; i += 100) {
      if (now.goes) now.at += 0.1;
      mock.timers.tick(100);
    }
  };
  const mouse = (x, y = 0) => acts.pointermove({ pointerType: "mouse", screenX: x, screenY: y });
  return { calm, now, names, told, acts, pass, mouse, idle: () => names.has("idle") };
}

test("they go after about two seconds of play, and a pause keeps them", () => {
  const { calm, now, pass, idle } = make();
  calm.wake();
  pass(1900);
  assert.equal(idle(), false);
  pass(400);
  assert.equal(idle(), true);
  now.goes = false;
  calm.wake(); // as the page does at every pause
  assert.equal(idle(), false);
  pass(9000);
  assert.equal(idle(), false);
});

test("the page is told once when they go and once when they come back", () => {
  const { calm, told, pass } = make();
  calm.wake();
  pass(9000);
  assert.deepEqual(told, [true]);
  calm.wake();
  calm.wake();
  assert.deepEqual(told, [true, false]);
  pass(2300);
  assert.deepEqual(told, [true, false, true]);
});

test("they stay while something is open, and while the picture stands still", () => {
  const { calm, now, names, pass, idle } = make({ blind: true });
  now.busy = true;
  calm.wake();
  pass(6000);
  assert.equal(idle(), false);
  now.busy = false;
  pass(2300);
  assert.equal(idle(), true);
  calm.wake();
  for (let i = 0; i < 60; i++) {
    mock.timers.tick(100); // it says it plays, but its second is the same: it loads, or an advertisement runs
    assert.equal(names.size, 0); // whose buttons can be pressed all the while
  }
});

test("a mouse that rests isn't a move, whatever the browser tells", () => {
  const { calm, pass, mouse, idle } = make({ blind: true });
  calm.wake();
  mouse(10);
  mouse(20);
  pass(1900); // from here on YouTube's picture lets the mouse through, so the browser tells where it is
  mouse(300);
  pass(400);
  assert.equal(idle(), true);
  mouse(300);
  assert.equal(idle(), true);
  mouse(301);
  assert.equal(idle(), false);
});

test("a mouse that goes on moving in YouTube's picture keeps them", () => {
  const { calm, names, pass, mouse, idle } = make({ blind: true });
  calm.wake();
  for (let i = 0; i < 100; i++) {
    pass(100);
    if (names.has("asks")) mouse(i), mouse(i + 1); // only then the page hears of it
    assert.equal(idle(), false);
  }
  calm.wake();
  assert.equal(names.has("asks"), false); // YouTube has its picture back
});

test("a tap that brings them back presses nothing, and one on what still shows does", () => {
  const { calm, acts, pass, idle } = make();
  const tap = (over) => {
    const event = { pointerType: "touch", target: { closest: () => over }, detail: 1, stopped: false, preventDefault() {}, stopPropagation() { this.stopped = true; } };
    acts.pointerdown(event);
    const woke = calm.woke();
    acts.pointerup(event);
    acts.click(event);
    return [woke, event.stopped, idle()];
  };
  calm.wake();
  pass(3000);
  assert.deepEqual(tap(null), [true, true, false]);
  pass(3000);
  assert.deepEqual(tap(null)[0], true);
});

test("Tab keeps them for who goes by keyboard, other keys only bring them back", () => {
  const { calm, pass, idle } = make();
  calm.wake();
  pass(3000);
  windows.keydown({ key: "Shift" });
  windows.keydown({ key: "e", ctrlKey: true }); // saves a clip in OBS
  assert.equal(idle(), true);
  windows.keydown({ key: "Tab" });
  pass(9000);
  assert.equal(idle(), false);
  windows.keydown({ key: "k" });
  assert.equal(idle(), false);
  pass(2400);
  assert.equal(idle(), true);
});

test("who has pressed in YouTube's own buttons can go on there, though ours go as ever", () => {
  const { calm, names, acts, pass, idle } = make({ blind: true, theirs: true });
  const shut = () => idle() && !names.has("theirs"); // as the styles say it
  calm.wake();
  pass(2300);
  assert.equal(shut(), true); // nobody was there: the next touch only brings our buttons back
  calm.wake();
  windows.blur(); // the press went into YouTube's picture
  pass(2300);
  assert.equal(idle(), true);
  assert.equal(shut(), false);
  pass(10000);
  assert.equal(shut(), true);
  windows.blur();
  pass(2300);
  acts.pointerdown({ pointerType: "touch", target: { closest: () => null } }); // beside the picture
  acts.pointerup({ pointerType: "touch" });
  pass(2300);
  assert.equal(shut(), true);
});

test("the same when the player itself still has the focus, as it does from the start, but not when the whole page has lost it", () => {
  const player = { classList: { add() {}, remove() {}, contains: () => false }, addEventListener() {}, contains: () => true };
  const seen = [];
  player.classList.add = (name) => seen.push(name);
  makeCalm({ player, goes: () => true, busy: () => false, at: () => 0, blind: () => true, theirs: () => true });
  const was = globalThis.document;
  globalThis.document = { activeElement: player, hasFocus: () => false };
  windows.blur(); // another app
  assert.deepEqual(seen, []);
  document.hasFocus = () => true;
  windows.blur(); // the frame in it
  assert.deepEqual(seen, ["theirs"]);
  globalThis.document = was;
});
