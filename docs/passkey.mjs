// The owner's way in: Windows Hello or Face ID instead of Google's window. A small server on Vercel checks the
// passkey and gives this page a Google pass that lasts an hour. Everything is kept in memory: a reload asks again.
const RENEW = 2 * 60_000; // get a new pass when less than this is left
const STALE = 4 * 60_000; // options fetched ahead are good for five minutes at the server
const SCOPES = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/youtube.upload";

export const words = {
  cancelled: "The passkey check was closed. Try again.",
  already_here: "This device already has the passkey.",
  no_passkeys: "This browser can't use passkeys. On your phone open the page in Safari, on your PC in Chrome or Edge.",
  offline: "No connection to the sign-in server. Check your internet and try again.",
  signed_out: "Your hour is up. Use your passkey again.",
  passkey_again: "Use your passkey once more to change this.",
  unknown_passkey: "This passkey isn't one of your two devices.",
  bad_passkey: "The passkey check didn't pass. Try again.",
  bad_challenge: "That took too long or was used already. Try again.",
  other_device: "Use the passkey of the device you're holding, not one from another device.",
  syncing_passkey: "That passkey went to a password manager that copies it to other devices. Try again and pick Windows Hello or This device.",
  not_a_phone: "This place is for your iPhone. Open the link there.",
  link_over: "This link has run out. Make a new one on your other device.",
  full: "Both places are taken. Take a device out first, or start over with Google.",
  not_owner: "That Google account doesn't own the clips. Use the one your clips are in.",
  drive_box: "Tick the Google Drive box in Google's window, or this page can't change clips.",
  again: "Google wants to ask you once more. Tap the button again.",
  google_refused: "Google did not let you in. Try again.",
  google_closed: "Google's window was closed or blocked. Allow pop-ups for this page, then try again.",
  google_gone: "Google has ended the access. Connect Google again.",
  google_down: "Google isn't answering. Try again in a minute.",
  wrong_secret: "The Google secret in Vercel doesn't fit. Put it in again.",
  not_ready: "The sign-in server isn't set up yet.",
  slow_down: "Too many tries. Wait a minute.",
  busy: "The sign-in server is busy. Try again.",
  wrong_site: "The sign-in server only answers the real clip-drop page.",
  bad_request: "Something went wrong on this page. Reload it.",
  trouble: "Something went wrong at the sign-in server. Try again in a minute.",
};
const said = (code) => Object.assign(new Error(words[code] ?? words.trouble), { plain: true, code }); // fit for the screen

const toText = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const toBytes = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
const ids = (list = []) => list.map((one) => ({ ...one, id: toBytes(one.id), type: "public-key" }));

// Google's pop-up with a one-time code for the server. Call googleReady() first: phones block a window that opens late.
let library;
export const googleReady = () => (library ??= new Promise((resolve, reject) => {
  if (globalThis.google?.accounts?.oauth2) return resolve();
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.onload = () => resolve();
  script.onerror = () => {
    library = undefined;
    reject(said("google_down"));
  };
  document.head.append(script);
}));
const googleCode = (clientId) => new Promise((resolve, reject) => {
  google.accounts.oauth2.initCodeClient({
    client_id: clientId,
    scope: SCOPES,
    ux_mode: "popup",
    callback: ({ code }) => (code ? resolve(code) : reject(said("google_refused"))),
    error_callback: () => reject(said("google_closed")),
  }).requestCode();
});

export function makeDoor({ server, clientId, fetch = globalThis.fetch.bind(globalThis), credentials = globalThis.navigator?.credentials, askGoogle = googleCode, now = Date.now }) {
  let session = null;
  let sessionEnds = 0;
  let google = null; // { token, until, youtube }
  let ahead = null; // sign-in options fetched before the tap
  let place = null; // what is needed to make this device's passkey
  let renewing = null;

  const ask = async (what, more) => {
    let answer;
    let body;
    try {
      answer = await fetch(server, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ do: what, ...more }) });
      body = await answer.json();
    } catch {
      throw said("offline");
    }
    if (answer.ok) return body;
    if (body.error === "signed_out") leave();
    throw said(body.error);
  };
  const leave = () => {
    session = google = null;
    sessionEnds = 0;
  };
  const take = (pass) => (google = pass && { token: pass.token, until: now() + pass.expiresIn * 1000, youtube: pass.youtube });
  const enter = (answer) => {
    session = answer.session;
    sessionEnds = now() + answer.sessionFor * 1000;
    take(answer.google);
    return { device: answer.device };
  };
  const prompt = async (run) => {
    if (!credentials?.get || !credentials.create) throw said("no_passkeys");
    try {
      return await run();
    } catch (error) {
      if (error.plain) throw error;
      throw said(error.name === "InvalidStateError" ? "already_here" : error.name === "NotAllowedError" || error.name === "AbortError" ? "cancelled" : "bad_passkey");
    }
  };
  const base = (made, response) => ({ id: made.id, rawId: toText(made.rawId), type: made.type, authenticatorAttachment: made.authenticatorAttachment ?? undefined, clientExtensionResults: made.getClientExtensionResults(), response });
  // Tells the device to forget a passkey the server won't take, where the browser can.
  const forget = (options, id) => globalThis.PublicKeyCredential?.signalUnknownCredential?.({ rpId: options.rp?.id ?? options.rpId, credentialId: id })?.catch?.(() => {});
  const fromGoogle = async (more) => {
    place = null;
    const answer = await ask("google", { code: await askGoogle(clientId), ...more });
    if (answer.ticket) place = answer;
    return answer;
  };

  const door = {
    // { ready: the server has its Google secret, setUp: there is at least one passkey }
    status: () => ask("status"),
    signedIn: () => Boolean(session && now() < sessionEnds),
    needsGoogle: () => Boolean(door.signedIn() && !google),
    canYouTube: () => Boolean(google?.youtube),

    // Before the tap: with the options at hand the prompt can open at once.
    async prepare() {
      const { options } = await ask("sign-in-options");
      ahead = { options, at: now() };
    },
    // Opens Windows Hello or Face ID. May be tried as the owner page opens; if that throws "cancelled", show a button.
    async signIn() {
      if (!ahead || now() - ahead.at > STALE) await door.prepare();
      const { options } = ahead;
      ahead = null;
      const made = await prompt(() => credentials.get({ publicKey: { ...options, challenge: toBytes(options.challenge), allowCredentials: ids(options.allowCredentials) } }));
      const { clientDataJSON, authenticatorData, signature, userHandle } = made.response;
      try {
        return enter(await ask("sign-in", { response: base(made, { clientDataJSON: toText(clientDataJSON), authenticatorData: toText(authenticatorData), signature: toText(signature), userHandle: userHandle ? toText(userHandle) : undefined }) }));
      } catch (error) {
        if (error.code === "unknown_passkey") forget(options, made.id);
        throw error;
      }
    },
    signOut: leave,

    // Google's token for Drive and YouTube, good for at least two more minutes.
    async pass() {
      if (!door.signedIn()) throw said("signed_out");
      if (!google) throw said("google_gone");
      if (google.until - now() < RENEW) {
        renewing ??= ask("token", { session }).then(({ google: fresh }) => take(fresh)).finally(() => (renewing = null));
        await renewing;
      }
      return google.token;
    },

    /* Setting up. Each of these is one tap; makePasskey is the next tap, because the prompt needs a tap of its own. */
    connectGoogle: (slot) => fromGoogle({ slot }), // the first device. slot: "pc" or "phone"
    startOver: (slot) => fromGoogle({ slot, startOver: true }), // both devices lost: clears both passkeys. Ask "are you sure" first
    async reconnectGoogle() {
      take((await fromGoogle({ session })).google);
    },
    linkIn: (hash) => /^#pair=[\w.-]+$/.test(hash),
    async join(hash) {
      const ticket = hash.slice("#pair=".length);
      place = { ticket, ...(await ask("enrol-options", { ticket })) };
      return place;
    },
    async makePasskey() {
      const { ticket } = place ?? {};
      if (!ticket) throw said("link_over");
      if (!place.options) Object.assign(place, await ask("enrol-options", { ticket }));
      const { options } = place;
      place.options = null; // good for one try
      const made = await prompt(() => credentials.create({ publicKey: { ...options, challenge: toBytes(options.challenge), user: { ...options.user, id: toBytes(options.user.id) }, excludeCredentials: ids(options.excludeCredentials) } }));
      const { clientDataJSON, attestationObject } = made.response;
      try {
        const answer = enter(await ask("enrol", { ticket, response: base(made, { clientDataJSON: toText(clientDataJSON), attestationObject: toText(attestationObject), transports: made.response.getTransports?.() ?? [] }) }));
        place = null;
        return answer;
      } catch (error) {
        if (!["offline", "trouble"].includes(error.code)) forget(options, made.id); // on those two the server may have kept it
        throw error;
      }
    },

    /* Looking after the devices. The last three want a passkey check from the last five minutes: on "passkey_again" call signIn() and repeat. */
    devices: async () => (await ask("devices", { session })).devices, // [{ slot, synced, addedAt, usedAt, here }]
    pairLink: () => ask("pair", { session }), // { slot, link, qr: "<svg…>", expiresIn }
    remove: (slot) => ask("remove", { session, slot }),
    async cutOff() {
      const answer = await ask("cut-off", { session });
      leave();
      return answer; // googleToo false: also remove clip-drop at myaccount.google.com/connections
    },
  };
  return door;
}
