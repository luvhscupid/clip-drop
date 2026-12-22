// The player's own controls. They sit under the picture, never on it.
const icon = (path) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;
const PLAY = icon("M7 4v16l13-8z");
const PAUSE = icon("M6 4h4v16H6zM14 4h4v16h-4z");
const AGAIN = icon("M12 5V1L6 6l6 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z");
const SPEAKER = "M3 9v6h4l5 5V4L7 9z";
const MUTED = icon(`${SPEAKER}M22 9.4 20.6 8 18 10.6 15.4 8 14 9.4l2.6 2.6L14 14.6l1.4 1.4 2.6-2.6 2.6 2.6 1.4-1.4-2.6-2.6z`);
const SOUND = icon(`${SPEAKER}M14 8v8a4.5 4.5 0 0 0 0-8zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z`);
const FULL = icon("M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z");

export const clockText = (seconds) => {
  const whole = Math.floor(seconds) || 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

// signal ends them when another clip takes over the bar.
export function addControls(bar, video, signal) {
  const [play, sound, full] = ["play", "sound", "full"].map((name) => bar.querySelector(`[data-do=${name}]`));
  const seek = bar.querySelector("input");
  const time = bar.querySelector("time");
  full.innerHTML = FULL;

  const set = (button, html, label) => {
    button.innerHTML = html;
    button.ariaLabel = label;
  };
  const draw = () => {
    const length = Number.isFinite(video.duration) ? video.duration : 0;
    const at = length ? video.currentTime / length : 0;
    seek.value = at;
    seek.style.setProperty("--at", `${at * 100}%`);
    seek.ariaValueText = `${clockText(video.currentTime)} of ${clockText(length)}`;
    time.textContent = `${clockText(video.currentTime)} / ${clockText(length)}`;
  };
  const state = () => {
    if (video.ended) set(play, AGAIN, "Play again");
    else if (video.paused) set(play, PLAY, "Play");
    else set(play, PAUSE, "Pause");
    if (video.muted) set(sound, `${MUTED} Unmute`, "Unmute");
    else set(sound, SOUND, "Mute");
    draw();
  };
  const toggle = () => {
    if (bar.hidden || bar.classList.contains("loading")) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };
  const mute = () => (video.muted = !video.muted);
  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (video.requestFullscreen) video.requestFullscreen().catch(() => {});
    else video.webkitEnterFullscreen?.(); // iPhone
  };

  play.onclick = video.onclick = toggle;
  sound.onclick = mute;
  full.onclick = video.ondblclick = fullscreen;
  seek.oninput = () => {
    if (!Number.isFinite(video.duration)) return;
    video.currentTime = seek.value * video.duration;
    draw();
  };
  for (const type of ["play", "pause", "ended", "volumechange", "loadedmetadata"]) video.addEventListener(type, state, { signal });
  // Four times a second is enough for the line, and leaves the phone to the video.
  for (const type of ["timeupdate", "seeked"]) video.addEventListener(type, draw, { signal });
  // In full screen there is nothing under the picture, so the browser's own controls take over.
  video.addEventListener("fullscreenchange", () => (video.controls = document.fullscreenElement === video), { signal });
  document.addEventListener("keydown", (event) => {
    if (event.target !== document.body || event.ctrlKey || event.metaKey || event.altKey) return;
    const act = { " ": toggle, k: toggle, m: mute, f: fullscreen }[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  }, { signal });
  state();
}
