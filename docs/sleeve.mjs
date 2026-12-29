// The cover: a picture of the owner's own, or this plain one with the title on a colour. Drawn once, so that a phone's lock
// screen and a chat can show it too. The key picks the colour, in the order of the circle of fifths, or the title does, until another is chosen.
const INKS = [["#c5301d", "#ffe3c4"], ["#db5a14", "#fff0cf"], ["#e8a317", "#3a1608"], ["#a3a11c", "#fffbd6"], ["#2b7a3d", "#f3f7c4"], ["#0b7566", "#ffe9c7"], ["#0c6c94", "#e2f7ff"], ["#1c50b8", "#ffe9d2"], ["#3a3cad", "#fff0d9"], ["#642b94", "#ffe3ee"], ["#97226d", "#ffe7d1"], ["#b01d47", "#ffe2dc"]];
export const COLOURS = INKS.length;
export const inksOf = (ink) => INKS[ink];
// Without a key the title picks: always the same one for the same title.
const inkOfTitle = (title) => [...title.toLowerCase()].reduce((sum, sign) => (sum * 31 + sign.codePointAt(0)) % 9973, 7) % COLOURS;
export const inkOfKey = (key, title) => (key < 0 ? inkOfTitle(title) : ((key % 12) * 7 + (key >= 12 ? 9 : 0)) % 12);
const FONT = 'Archivo, "Arial Black", sans-serif';
export function drawCover(pen, size, { title, ink, line }) {
  const [ground, text] = INKS[ink];
  pen.fillStyle = ground;
  pen.fillRect(0, 0, size, size);
  pen.fillStyle = text;
  pen.textBaseline = "alphabetic";
  const edge = size * 0.075;
  const wide = size - edge * 2;
  const words = title.trim().split(/\s+/);
  const width = (what, tall) => { pen.font = `700 ${tall}px ${FONT}`; return pen.measureText(what).width; };
  // As large as it goes: the longest word fills the width, and the lines fill at most three quarters of the height.
  let best = { tall: 0 };
  for (let many = 1; many <= Math.min(5, words.length); many++) {
    const lines = Array(many).fill("");
    let k = 0;
    const share = title.length / many;
    for (const word of words) { if (lines[k] && k < many - 1 && (lines[k].length + word.length / 2 > share || words.length <= many)) k++; lines[k] += (lines[k] ? " " : "") + word; }
    const full = lines.filter(Boolean);
    const tall = Math.min(wide / Math.max(...full.map((one) => width(one, 100) / 100)), (size * 0.74) / full.length / 0.92, size * 0.34);
    if (tall > best.tall * 1.05) best = { tall, full };
  }
  pen.font = `700 ${best.tall}px ${FONT}`;
  best.full.forEach((one, i) => pen.fillText(one, edge - best.tall * 0.04, edge + best.tall * (0.74 + i * 0.92)));
  pen.font = `700 ${size * 0.05}px ${FONT}`;
  pen.fillText(line, edge, size - edge);
}
// Whether a picture moves, from what is in the file: "gif", "webp" or "". A name or a type can say anything.
export async function movesAs(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const says = (at, word) => [...word].every((sign, i) => bytes[at + i] === sign.charCodeAt(0));
  if (says(0, "RIFF") && says(8, "WEBP")) return says(12, "VP8X") && bytes[20] & 2 ? "webp" : "";
  if (!says(0, "GIF8")) return "";
  let frames = 0;
  for (let i = 13; i < bytes.length - 3 && frames < 2; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 4) frames++; // what stands before every frame
  return frames > 1 ? "gif" : "";
}
