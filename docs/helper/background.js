// Opens TikTok Studio for a clip-drop tab, and passes words between those two tabs. Two tabs can't talk to each other
// by themselves. Which one belongs to which is kept in the browser's memory (storage.session), because Chrome puts this
// file to sleep after half a minute.
const STUDIO = "https://www.tiktok.com/tiktokstudio/upload?from=webapp";
const nameOf = (studio) => `studio ${studio}`;

async function handle({ to, from }, tab) {
  if (to === "open") {
    const { id } = await chrome.tabs.create({ url: STUDIO, openerTabId: tab });
    await chrome.storage.session.set({ [nameOf(id)]: tab });
    return { studio: id };
  }
  const clip = (await chrome.storage.session.get(nameOf(tab)))[nameOf(tab)];
  if (clip === undefined) return {}; // a TikTok tab that clip-drop didn't open: nothing for it
  const said = await chrome.tabs.sendMessage(clip, { to, from, studio: tab });
  if (to === "given") await chrome.storage.session.remove(nameOf(tab));
  return said;
}

chrome.runtime.onMessage.addListener((message, sender, answer) => {
  handle(message, sender.tab.id).then(answer, (error) => answer({ failed: String(error?.message ?? error) }));
  return true; // the answer comes later
});
