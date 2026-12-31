// The YouTube version of a clip, in YouTube's own player. Nothing of YouTube is loaded before somebody asks for it.
// Its rules: nothing over the player, no change to it that its documentation doesn't name. Hiding its buttons is named.
let library;
const load = () => (library ??= new Promise((resolve, reject) => {
  if (globalThis.YT?.Player) return resolve();
  // The player itself comes from another address of theirs: the way there is made ready meanwhile.
  document.head.append(Object.assign(document.createElement("link"), { rel: "preconnect", href: "https://www.youtube-nocookie.com" }));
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

// What YouTube calls the quality it plays. The page can't choose it: YouTube goes by the size of the player and the
// connection, and has ignored every wish of a page since 2019. It does tell what it picked.
export const sharpness = (name) => ({ tiny: "144p", small: "240p", medium: "360p", large: "480p", hd720: "720p", hd1080: "1080p", hd1440: "1440p", hd2160: "4K", hd2880: "5K", highres: "8K" })[name] ?? "";

// Whether its 4K version is there, from the list the player gives. null: it hasn't said yet.
export const hasSharp = (levels) => (levels?.length ? levels.some((name) => ["hd2160", "hd2880", "highres"].includes(name)) : null);

// YouTube's player behind the same names as a <video>, so the page's own buttons work it.
// They stay beside the player: nothing may lie over it.
export function tubeDeck(place) {
  const deck = new EventTarget();
  const tell = (...types) => types.forEach((type) => deck.dispatchEvent(new Event(type)));
  let player; // once it answers
  let run = 0; // which opening this is: a late answer for an earlier one is dropped
  let playing = false;
  let over = false;
  let quiet = false;
  let quietAt = 0;
  let loud = null; // 0 to 1, once the page has set it. Until then YouTube goes by its own, as on a phone
  const hush = () => (quiet || resting) && player.mute();
  let rate = 1;
  let from = 0;
  let asked = false; // to play, before it could
  let held = 0; // when it was ready but had been paused by then: YouTube may begin by itself all the same
  let aim = null; // where it was sent, until it gets there: it tells the old place for a moment
  let sent = 0;
  let later;
  let clock;
  let beat = 0;
  let resting = false; // it plays for a moment, unseen and unheard, only to have its picture there
  const seek = () => {
    clearTimeout(later);
    if (!player || !aim) return;
    const rest = sent + 150 - Date.now(); // a finger on the scrubber asks far more often than YouTube likes
    if (rest > 0) return void (later = setTimeout(seek, rest));
    sent = Date.now();
    player.seekTo(aim.to, true);
  };
  const rested = () => {
    if (!resting) return;
    resting = false;
    quietAt = Date.now();
    if (!quiet) player?.unMute();
    place.classList.add("here");
  };
  const turned = (state) => {
    if (state === 3) return; // it loads, and goes on as it was
    if (resting) {
      if (state !== 1) return;
      player.pauseVideo();
      player.seekTo(from, true);
      return rested();
    }
    if (state === 1 && Date.now() - held < 1500) {
      held = 0;
      return player.pauseVideo();
    }
    const was = [playing, over].join();
    playing = state === 1;
    over = state === 0;
    if (was !== [playing, over].join()) tell(...(playing ? ["play", "playing"] : over ? ["pause", "ended"] : ["pause"]));
  };
  const tick = () => {
    const state = player.getPlayerState();
    if (state === 0 || state === 2) turned(state); // in case its word about the end got lost
    if (!resting && Date.now() - quietAt > 1000 && player.isMuted() !== quiet) {
      quiet = !quiet; // with YouTube's own buttons
      tell("volumechange");
    }
    const theirs = player.getVolume?.() / 100;
    if (loud !== null && Date.now() - quietAt > 1000 && Math.abs(theirs - loud) > 0.011) {
      loud = theirs; // there as well
      tell("volumechange");
    }
    tell("tick");
    if (++beat % 2 === 0) tell("timeupdate");
  };
  return Object.assign(Object.defineProperties(deck, {
    currentTime: {
      get() {
        const now = (resting ? undefined : player?.getCurrentTime()) ?? from;
        if (aim && (Math.abs(now - aim.to) < 0.7 || Date.now() - aim.at > 2000)) aim = null;
        return aim?.to ?? now;
      },
      set(to) {
        aim = { to, at: Date.now() };
        over = false;
        seek();
      },
    },
    duration: { get: () => player?.getDuration() || NaN },
    paused: { get: () => !playing },
    asked: { get: () => asked }, // nobody has paused it since
    starting: { get: () => asked && !player && !resting }, // it will play once it answers
    ended: { get: () => over },
    readyState: { get: () => (player ? 4 : 0) },
    muted: {
      get: () => quiet,
      set(value) {
        quiet = value;
        quietAt = Date.now();
        value ? player?.mute() : resting || player?.unMute();
        tell("volumechange");
      },
    },
    volume: {
      get: () => loud ?? 1,
      set(value) {
        loud = value;
        quietAt = Date.now();
        player?.setVolume?.(Math.ceil(value * 100)); // it takes whole numbers, and the lowest that isn't silent is 1
        player && hush();
        tell("volumechange");
      },
    },
    // It only tells how far it has loaded, as a part of the whole.
    buffered: {
      get() {
        const to = (player?.getVideoLoadedFraction?.() || 0) * (deck.duration || 0);
        return { length: to ? 1 : 0, start: () => 0, end: () => to };
      },
    },
    playbackRate: {
      get: () => rate,
      set(value) {
        rate = value;
        player?.setPlaybackRate(value);
      },
    },
  }), {
    seeking: false,
    classList: { add() {}, remove() {}, contains: () => false },
    getAttribute: () => "youtube",
    async play() {
      rested();
      held = 0;
      asked = true;
      player?.playVideo();
    },
    pause() {
      asked = false;
      player?.pauseVideo();
    },
    sharpThere: () => hasSharp(player?.getAvailableQualityLevels?.()),
    // own: with YouTube's own buttons in the picture. wide: its full screen button is needed as well. rest: it only gets there, and waits. fail: it can't play. blocked: the browser wants a tap first.
    open(id, { at = 0, captions = false, own = false, wide = false, rest = false, fail, blocked, sharp }) {
      deck.stop();
      const mine = run;
      from = at;
      resting = rest;
      asked = !rest;
      deck.failed = fail;
      const spot = place.appendChild(document.createElement("div"));
      load().then(() => {
        if (mine !== run) return;
        const mineOnly = (act) => (event) => mine === run && act(event);
        const made = new YT.Player(spot, {
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          videoId: id,
          playerVars: { autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, ...(rest && { mute: 1 }), controls: own ? 1 : 0, disablekb: own ? 0 : 1, fs: wide ? 1 : 0, start: Math.floor(at), origin: location.origin, ...(captions && { cc_load_policy: 1 }) },
          events: {
            onReady: mineOnly(() => {
              player = made;
              if (!resting) place.classList.add("here"); // until now the clip's own still is there, not a black box
              if (loud !== null) player.setVolume?.(Math.ceil(loud * 100));
              quietAt = Date.now();
              hush();
              if (rate !== 1) player.setPlaybackRate(rate);
              clock = setInterval(tick, 125);
              tell("loadedmetadata");
              seek();
              if (asked || resting) return;
              held = Date.now(); // that was pressed before it answered
              player.pauseVideo();
            }),
            onStateChange: mineOnly(({ data }) => turned(data)),
            onPlaybackQualityChange: mineOnly(({ data }) => sharp(sharpness(data))),
            onAutoplayBlocked: mineOnly(() => (resting ? rested() : blocked())),
            onError: mineOnly(({ data }) => fail(data)),
          },
        });
        deck.made = made;
      }).catch(() => mine === run && fail());
    },
    stop() {
      run++;
      place.classList.remove("here");
      clearInterval(clock);
      clearTimeout(later);
      try {
        deck.made?.destroy();
      } catch { /* it never got ready */ }
      deck.made = player = undefined;
      playing = over = resting = asked = false;
      held = 0;
      aim = null;
      place.replaceChildren();
    },
  });
}
