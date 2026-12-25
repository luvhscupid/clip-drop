// On clip-drop's page: says that the helper is there, takes the finished copy from the page, and gives it out in pieces
// to the TikTok tab that was opened for it.
const say = (word, id) => window.postMessage({ helper: word, id }, location.origin);
const waiting = new Map(); // the TikTok tab: { file, name, id }

addEventListener("message", ({ source, origin, data }) => {
  if (source !== window || origin !== location.origin || !chrome.runtime?.id) return; // no id: the helper was removed or changed
  if (data?.clipdrop === "hello") say("here");
  if (data?.clipdrop === "tiktok" && data.file instanceof Blob) {
    const { file, name, id } = data;
    chrome.runtime.sendMessage({ to: "open" }).then(({ studio }) => (studio === undefined ? say("failed", id) : waiting.set(studio, { file, name: String(name), id })), () => say("failed", id));
  }
});

async function answerTo({ to, from, studio }) {
  const one = waiting.get(studio);
  if (!one) return {};
  if (to === "what") return { name: one.name, size: one.file.size };
  // Messages carry words only, so a piece travels as text.
  if (to === "piece") return { piece: new Uint8Array(await one.file.slice(from, from + 6 * 1024 * 1024).arrayBuffer()).toBase64() };
  if (to === "given") {
    waiting.delete(studio);
    say("given", one.id);
  }
  return {};
}
chrome.runtime.onMessage.addListener((message, _, answer) => {
  answerTo(message).then(answer, () => answer({ failed: "the copy can't be read" }));
  return true;
});
say("here");
