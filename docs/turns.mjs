// One heavy job at a time. A phone's browser closes the whole page when it runs out of memory, and making a copy
// and listening for subtitles together was enough for that. A copy goes first: the listening stops and starts over after it.
let copies = 0;
let over = Promise.resolve();
let end = () => {};
const quit = new Set();

export const copying = () => copies > 0;

// Called when a copy starts. Gives what to call when it has ended, however it ended.
export function copyStarts() {
  if (!copies++) over = new Promise((resolve) => (end = resolve));
  for (const stop of quit) stop();
  let open = true;
  return () => {
    if (open && ((open = false), !--copies)) end();
  };
}

// work gets a signal that says "stop, a copy needs the room", and is called again once that copy is made.
export async function whenQuiet(work) {
  for (;;) {
    while (copies) await over;
    const room = new AbortController();
    const stop = () => room.abort();
    quit.add(stop);
    try {
      return await work(room.signal);
    } catch (error) {
      if (!room.signal.aborted) throw error;
    } finally {
      quit.delete(stop);
    }
  }
}
