// Puts the rows of a list into another order by hand: a finger or the mouse on a row's grip, or the arrow keys on it.
// A row only leaves its place in the list when it is let go. Until then it and those that make room for it are just drawn
// elsewhere, by translate, which leaves transform to the rows that glide because one of them grows (fade.mjs).
import { slideRows } from "./fade.mjs";

const EDGE = 76; // pixels: this close to the end of what can be seen, the list rolls on
const FAST = 900; // pixels a second at most

// list(): the element whose children are the rows. floor(): how far down the page can be seen, above what floats over it.
// moved(row, to, far): a row was put at place number to. far: with a key, so it may be out of sight now. press(row): its grip was pressed and not dragged.
export function makeSorter(host, { list, floor, moved, press }) {
  let drag = null; // { row, grip, rows, from, to, y, start, going, last }
  let dragged = false; // the press that ends a drag isn't one on the grip

  // Where the row is now, and which place that would be. The heights are read anew each time: the one that plays may have changed.
  function place() {
    const { row, rows, from } = drag;
    const tall = row.offsetHeight;
    const [first, last] = [rows[0], rows.at(-1)];
    const by = Math.max(first.offsetTop - row.offsetTop, Math.min(last.offsetTop + last.offsetHeight - row.offsetTop - tall, drag.y + scrollY - drag.start));
    row.style.translate = `0 ${by}px`;
    const top = row.offsetTop + by;
    const middle = (one) => one.offsetTop + one.offsetHeight / 2;
    let to = from;
    while (to < rows.length - 1 && to >= from && top + tall > middle(rows[to + 1])) to++;
    while (to > 0 && to <= from && top < middle(rows[to - 1])) to--;
    if (to === drag.to && tall === drag.tall) return;
    Object.assign(drag, { to, tall });
    rows.forEach((one, i) => {
      if (one !== row) one.style.translate = i > from && i <= to ? `0 ${-tall}px` : i < from && i >= to ? `0 ${tall}px` : "";
    });
  }
  // At the upper and the lower end the list comes along, faster the closer the finger is.
  function roll(at) {
    if (!drag?.going || !drag.row.isConnected) return;
    const took = Math.min(50, at - (drag.last ?? at));
    drag.last = at;
    const [up, down] = [EDGE - drag.y, drag.y - (floor() - EDGE)];
    const part = up > 0 ? -Math.min(1, up / EDGE) : down > 0 ? Math.min(1, down / EDGE) : 0;
    if (part && took) {
      const was = scrollY;
      scrollBy({ top: Math.sign(part) * Math.ceil(Math.abs(part) * FAST * (took / 1000)), behavior: "instant" });
      if (scrollY !== was) place();
    }
    requestAnimationFrame(roll);
  }
  // Every row is where the list has it again. change: what else happens at that moment.
  function end(change = () => {}) {
    const { rows, row, going } = drag;
    drag = null;
    if (!going) return change();
    slideRows(rows, () => {
      list()?.classList.remove("sorting");
      row.classList.remove("lift");
      for (const one of rows) one.style.translate = "";
      change();
    });
  }

  host.addEventListener("pointerdown", (event) => {
    const grip = event.target.closest(".grip");
    if (!grip || event.button || drag?.row.isConnected) return;
    dragged = false;
    const row = grip.closest(".tunerow");
    const rows = [...list().children];
    const from = rows.indexOf(row);
    if (from < 0) return;
    drag = { row, grip, rows, from, to: from, y: event.clientY, start: event.clientY + scrollY, going: false, finger: event.pointerId };
    grip.setPointerCapture(event.pointerId);
  });
  host.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.finger) return;
    drag.y = event.clientY;
    if (!drag.going) {
      if (Math.abs(drag.y + scrollY - drag.start) < 5) return;
      drag.going = dragged = true;
      list().classList.add("sorting");
      drag.row.classList.add("lift");
      requestAnimationFrame(roll);
    }
    place();
  });
  host.addEventListener("pointerup", (event) => {
    if (event.pointerId !== drag?.finger) return;
    const { row, from, to } = drag;
    end(() => to !== from && moved(row, to));
  });
  // The browser took the finger away: nothing has moved.
  for (const name of ["pointercancel", "lostpointercapture"]) host.addEventListener(name, (event) => event.pointerId === drag?.finger && end());
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !drag?.going) return;
    event.stopPropagation();
    end();
  }, true);

  host.addEventListener("click", (event) => {
    const grip = event.target.closest(".grip");
    if (!grip) return;
    if (!(event.detail && dragged)) press(grip.closest(".tunerow"));
    dragged = false;
  });
  host.addEventListener("keydown", (event) => {
    const grip = event.target.closest(".grip");
    if (!grip || drag || event.altKey || event.ctrlKey || event.metaKey) return;
    const row = grip.closest(".tunerow");
    const rows = [...list().children];
    const at = rows.indexOf(row);
    const to = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: rows.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    event.stopPropagation(); // the page has other plans with some of these
    if (to !== at && rows[to]) slideRows(rows, () => moved(row, to, true));
  });

  return {
    busy: () => Boolean(drag?.going),
    // The rows are about to be drawn anew, or one of them has another height.
    stop: () => drag && end(),
    again: () => drag?.going && place(),
  };
}
