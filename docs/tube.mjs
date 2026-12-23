// The YouTube version of a clip, in YouTube's own player. Nothing of YouTube is loaded before somebody asks for it.
// Its rules want the player left alone: nothing over it, its own buttons, its own captions.
let library;
const load = () => (library ??= new Promise((resolve, reject) => {
  if (globalThis.YT?.Player) return resolve();
  const script = document.createElement("script");
  script.src = "https://www.youtube.com/iframe_api";
  globalThis.onYouTubeIframeAPIReady = () => resolve();
  script.onerror = () => {
    library = undefined;
    reject(new Error("YouTube's player did not load"));
  };
  document.head.append(script);
}));

// The id in an address of a YouTube video, or in an id by itself. "" when there is none.
export const videoIn = (text) => /^(?:(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/)))?([\w-]{11})(?:[?&#/].*)?$/.exec(text.trim())?.[1] ?? "";

// Puts the player in place. fail is called when it can't play. Returns { time, stop }.
export function tube(place, id, { at = 0, captions = true, fail }) {
  let player;
  let over = false;
  const spot = place.appendChild(document.createElement("div"));
  load().then(() => {
    if (over) return;
    player = new YT.Player(spot, {
      host: "https://www.youtube-nocookie.com",
      width: "100%",
      height: "100%",
      videoId: id,
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, start: Math.floor(at), origin: location.origin, ...(captions && { cc_load_policy: 1 }) },
      events: { onError: ({ data }) => over || fail(data) },
    });
  }).catch(() => over || fail());
  return {
    time: () => player?.getCurrentTime?.() || at,
    stop() {
      over = true;
      try {
        player?.destroy?.();
      } catch { /* it never got ready */ }
      place.replaceChildren();
    },
  };
}
