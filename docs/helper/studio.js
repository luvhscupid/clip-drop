// On TikTok Studio's upload page: when clip-drop opened this tab, brings the copy over and puts it in the page's own
// file field, as if it had been picked there. It never presses anything, and reads nothing else on the page.
// In any other tab, and while nobody is signed in, it does nothing.
(async () => {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const ask = async (to, from) => {
    const said = await chrome.runtime.sendMessage({ to, from });
    if (said?.failed) throw new Error(said.failed);
    return said ?? {};
  };
  // The field for videos, not the one for photos.
  const find = () => [...document.querySelectorAll('input[type="file"]')].find((one) => !one.disabled && (!one.accept || /video|\.mp4/i.test(one.accept)));
  async function field(ms) {
    for (const end = Date.now() + ms; Date.now() < end; await wait(250)) if (find()) return find();
    throw new Error("TikTok's upload field isn't there");
  }

  let about = {};
  let gone = false;
  for (let tries = 0; tries < 4 && !about.size; tries++) {
    if (tries) await wait(500);
    gone = false;
    about = await ask("what").catch(() => ((gone = true), {}));
  }
  if (!about.size && !gone) return;

  // A small line at the bottom, out of reach of TikTok's own styles.
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);pointer-events:none";
  const line = document.createElement("div");
  line.setAttribute("role", "status");
  line.style.cssText = "max-width:min(440px,86vw);padding:13px 20px;border-radius:26px;background:rgba(23,18,15,.92);color:#fff;font:500 15px/1.45 -apple-system,'Segoe UI',sans-serif;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.35)";
  box.attachShadow({ mode: "closed" }).append(line);
  const tell = (text) => {
    if (!box.isConnected) document.body.append(box);
    line.textContent = text;
  };

  try {
    if (gone) throw new Error("clip-drop's page is closed");
    tell("Your clip is coming from cupid-drop");
    await field(60000);
    const parts = [];
    for (let got = 0; got < about.size; ) {
      const { piece } = await ask("piece", got);
      const bytes = Uint8Array.fromBase64(piece ?? "");
      if (!bytes.length) throw new Error("a piece is missing");
      parts.push(new Blob([bytes])); // the browser can put these on disk
      got += bytes.length;
      tell(`Your clip is coming from cupid-drop: ${Math.floor((got / about.size) * 100)}%`);
    }
    const file = new File(parts, about.name, { type: "video/mp4" });
    if (file.size !== about.size) throw new Error("the copy came over in the wrong size");
    const input = await field(5000);
    const list = new DataTransfer();
    list.items.add(file);
    input.files = list.files;
    for (const type of ["input", "change"]) input.dispatchEvent(new Event(type, { bubbles: true }));
    await ask("given").catch(() => {});
    tell("Here is your clip. Check it, then press Post. Nothing showing? Save the copy in cupid-drop and drop it here.");
    await wait(9000);
    box.remove();
  } catch (error) {
    console.warn("clip-drop to TikTok:", error.message);
    tell("Your clip couldn't be put in here. Press Save the copy in cupid-drop, and drop the file on this page.");
    await wait(20000);
    box.remove();
  }
})();
