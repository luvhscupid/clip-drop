// What the page sinks to while the lights are down (calm.mjs): the colour of the browser's own bars, so that the page has no
// edge against them. above: at the top. below: at the bottom. light: for who has their phone in the light theme; then the
// page gets as white as the bars, and the words on it dark.
// No browser tells a page its colours. Safari's bars take the page's own, and so do those of others that heed theme-color,
// so there any colour does. Chrome on an iPhone heeds nothing: gray #353739 in its open code (background_color.colorset, in
// Display P3) whatever the page does. The bar below is glass there, a little lighter than the page under it, and at about
// #191919 the two are the same.
const BLACK = { above: "#000", below: "#000", light: false };
const WHITE = { above: "#fff", below: "#fff", light: true };
const IPHONE_CHROME = { above: "#343739", below: "#191919", light: false };
const ANDROID_CHROME = { above: "#131314", below: "#131314", light: false }; // its dark surface. The phone's wallpaper gives it a trace of colour
const UNKNOWN = { above: "#262628", below: "#191919", light: false }; // between the darkest and the lightest dark bar there is: at most a faint edge

// agent: navigator.userAgent. light: whether the theme is light. alone: opened from the Home Screen, where there are no bars.
export function wallsOf(agent, light, alone = false) {
  if (!/iP(hone|od|ad)|Android|CriOS\//.test(agent)) return BLACK; // a computer: no bar lies along its picture, and a white page is a lamp in a dark room
  if (light) return WHITE;
  if (alone) return BLACK;
  if (/CriOS\//.test(agent)) return IPHONE_CHROME;
  if (/iP(hone|od|ad)/.test(agent)) return /FxiOS\//.test(agent) || (/Version\/[\d.]+ .*Safari\//.test(agent) && !/EdgiOS|OPiOS|OPT\/|DuckDuckGo|Ddg\//.test(agent)) ? BLACK : UNKNOWN; // Firefox there is glass over the page
  return /Chrome\//.test(agent) && !/SamsungBrowser|EdgA|OPR\/|; wv\)|DuckDuckGo|Ddg\//.test(agent) ? ANDROID_CHROME : UNKNOWN;
}

const numbers = (colour) => (colour.length === 4 ? colour.replace(/\w/g, "$&$&") : colour).match(/[\da-f]{2}/gi).map((two) => parseInt(two, 16));
// The colour at a place, from 0 at the top to 1 at the bottom. It leaves the upper one soon: most of the page is the lower one.
export function wallAt({ above, below }, part) {
  const [from, to] = [above, below].map(numbers);
  const much = (1 - Math.max(0, Math.min(1, part))) ** 2;
  return to.map((_, i) => to[i] + (from[i] - to[i]) * much);
}
// The same for the styles.
export const wallCss = (walls) => `linear-gradient(${[0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 1].map((part) => `rgb(${wallAt(walls, part).map((one) => one.toFixed(1)).join(" ")}) ${part * 100}%`).join(",")})`;
