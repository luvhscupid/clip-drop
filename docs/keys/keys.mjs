// Where the owner adds the PC and the iPhone, sees which devices can get in, and shuts them out again.
const NAMES = { pc: "PC", phone: "iPhone" };
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);
const day = (time) => new Date(time).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export async function start({ door, root, hash, phone, ready, clearHash, every = setInterval }) {
  const slot = phone ? "phone" : "pc";
  const here = `this ${NAMES[slot]}`;
  let clock;

  // One screen: words, buttons and a place for trouble. Each button is { label, main, run, quiet }.
  const show = (body, buttons = [], trouble = "") => {
    clearInterval(clock);
    root.innerHTML = `${body}<p class="note bad" role="alert"></p><div class="act"></div>`;
    const alert = root.querySelector("[role=alert]");
    alert.textContent = trouble;
    for (const { label, main, run, quiet } of buttons) {
      const button = root.ownerDocument.createElement("button");
      Object.assign(button, { type: "button", textContent: label, className: quiet ? "quiet" : `pill press${main ? " w" : ""}` });
      button.onclick = async () => {
        const all = root.querySelectorAll("button");
        for (const one of all) one.disabled = true;
        alert.textContent = "";
        try {
          await run();
        } catch (error) {
          if (!error.plain) console.error(error);
          alert.textContent = error.plain ? error.message : "Something went wrong. Reload the page.";
          for (const one of all) one.disabled = false;
        }
      };
      root.querySelector(".act").append(button);
    }
    return root;
  };
  const sure = (question, label, run, back = devices) => show(`<h2>Are you sure?</h2><p>${question}</p>`, [{ label, main: true, run }, { label: "No, go back", run: back }]);
  // These want a passkey check from the last five minutes.
  const recently = async (run) => {
    try {
      return await run();
    } catch (error) {
      if (error.code !== "passkey_again") throw error;
      await door.signIn();
      return run();
    }
  };

  const create = () => show(
    `<h2>Now the passkey for ${here}</h2><p>${phone ? "Face ID will ask you once." : "Windows Hello will ask for your face, finger or PIN. If the browser asks where to save the passkey, pick Windows Hello or This device."}</p>`,
    [{ label: "Create the passkey", main: true, run: async () => { await door.makePasskey(); await devices(); } }],
  );
  const first = () => show(
    `<h2>Set up ${here}</h2><p>Google asks you once, with the account your clips are in. Keep both boxes ticked: Drive is for your clips, YouTube for uploads. After this you only use your passkey.</p><p>Google may say it hasn't verified this app. The app is your own: press Advanced, then continue.</p>`,
    [{ label: "Connect Google", main: true, run: async () => { await door.connectGoogle(slot); create(); } }],
  );
  const startOver = () => sure(
    `This takes both passkeys out. Google asks you once more, with the account your clips are in, and then you make a new passkey on ${here}.`,
    "Yes, start over",
    async () => { await door.startOver(slot); create(); },
    locked,
  );
  const locked = () => show(
    "<h2>Your devices</h2><p>Only your PC and your iPhone can open this.</p>",
    [{ label: "Use your passkey", main: true, run: async () => { await door.signIn(); await devices(); } }, { label: "Lost your devices?", quiet: true, run: startOver }],
  );

  const link = (pair) => {
    show(
      `<h2>Add your ${NAMES[pair.slot]}</h2><div class="code" data-link="${escapeHtml(pair.link)}">${pair.qr}</div><p>${pair.slot === "phone" ? "Point your iPhone's camera at this and open the link in Safari." : "Open this link on your PC."} It works once, for <b data-left>5:00</b>.</p>`,
      [{ label: "Done", main: true, run: devices }, { label: "Copy the link", run: () => navigator.clipboard.writeText(pair.link).then(devicesCopied) }],
    );
    const ends = Date.now() + pair.expiresIn * 1000;
    const left = root.querySelector("[data-left]");
    clock = every(() => {
      const seconds = Math.max(0, Math.round((ends - Date.now()) / 1000));
      left.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
      if (!seconds) devices().catch(() => locked());
    }, 1000);
  };
  const devicesCopied = () => {
    const button = [...root.querySelectorAll("button")].find((one) => one.textContent === "Copy the link");
    if (button) button.textContent = "Copied";
    for (const one of root.querySelectorAll("button")) one.disabled = false;
  };

  async function devices() {
    const list = await door.devices();
    const missing = Object.keys(NAMES).find((one) => !list.some((device) => device.slot === one));
    const rows = list.map((device) => `<li><b>${device.here ? "This " : ""}${NAMES[device.slot]}</b><span>last used ${escapeHtml(day(device.usedAt))}</span></li>`).join("");
    const synced = list.some((device) => device.synced) ? "<p class=\"small\">Your iPhone keeps its passkey in iCloud, so your other Apple devices with iCloud passwords switched on can use it too.</p>" : "";
    show(`<h2>${list.length} of 2 devices</h2><ul class="devices">${rows}</ul>${synced}`, [
      ...(door.needsGoogle() ? [{ label: "Connect Google again", main: true, run: async () => { await door.reconnectGoogle(); await devices(); } }] : []),
      ...(missing ? [{ label: `Add your ${NAMES[missing]}`, main: true, run: async () => link(await recently(door.pairLink)) }] : []),
      ...list.filter((device) => !device.here).map((device) => ({
        label: `Remove ${NAMES[device.slot]}`,
        run: () => sure(`Your ${NAMES[device.slot]} can't get in any more until you add it again.`, "Yes, remove it", async () => { await recently(() => door.remove(device.slot)); await devices(); }),
      })),
      { label: "Cut off all access", quiet: true, run: () => sure("Both passkeys stop working and Google's access ends. Your clips stay where they are.", "Yes, cut it off", async () => {
        const { googleToo } = await recently(door.cutOff);
        show(`<h2>All access is cut off</h2><p>${googleToo ? "To use the owner page again, reload this page and set it up." : "Google didn't answer, so also remove clip-drop at myaccount.google.com/connections."}</p>`);
      }) },
    ]);
  }

  show("<p>One moment…</p>");
  try {
    if (door.linkIn(hash)) {
      clearHash(); // the link is worth something until it's used
      await door.join(hash);
      return void create();
    }
    const { ready: up, setUp } = await door.status();
    if (!up) return void show("<h2>Not yet</h2><p>The sign-in server isn't set up yet. It still waits for its Google secret.</p>");
    ready().catch(() => {}); // Google's sign-in code, before the tap that needs it
    (setUp ? locked : first)();
  } catch (error) {
    show(`<h2>That didn't work</h2><p>${escapeHtml(error.plain ? error.message : "Something went wrong. Reload the page.")}</p>`);
  }
}
