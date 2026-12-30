// The sound wave of a beat, for its play bar: 110 signs, one for each bar, from quiet (0) to loud (z). Everything happens in
// this browser. left and right: Float32Array. rest(): lets the page breathe between long parts.
const BARS = 110;
export async function measure(left, right, rate, rest = async () => {}) {
  const long = left.length;
  // Low, middle and high count by themselves, so that a loud 808 doesn't hide the rest.
  const a = 1 - Math.exp((-2 * Math.PI * 130) / rate);
  const b = 1 - Math.exp((-2 * Math.PI * 5000) / rate);
  let [l1, l2, h1, h2] = [0, 0, 0, 0];
  const tall = [];
  for (let bar = 0; bar < BARS; bar++) {
    const [from, to] = [Math.floor((bar * long) / BARS), Math.floor(((bar + 1) * long) / BARS)];
    let [low, mid, high] = [0, 0, 0];
    for (let i = from; i < to; i++) {
      const x = (left[i] + right[i]) / 2;
      l1 += a * (x - l1);
      l2 += a * (l1 - l2);
      h1 += b * (x - h1);
      h2 += b * (h1 - h2);
      const top = x - h1;
      const middle = h2 - l1;
      low += l2 * l2;
      mid += middle * middle;
      high += top * top;
    }
    const count = Math.max(1, to - from);
    tall.push(Math.sqrt(low / count) + Math.sqrt(mid / count) + Math.sqrt(high / count) * 1.5);
    if (bar % 10 === 9) await rest();
  }
  const most = Math.max(...tall) || 1;
  return { long: long / rate, wave: tall.map((one) => Math.round((one / most) ** 1.5 * 35).toString(36)).join("") };
}
// A FLAC as a WAV with the very same samples, for a browser that can read the one but not play it. 24 bits hold every FLAC up to
// that depth exactly, and at its own rate nothing is worked out anew.
export async function waveFile(flac) {
  const head = new DataView(await flac.slice(0, 22).arrayBuffer());
  if (head.getUint32(0) !== 0x664c6143) throw new Error("not a FLAC"); // "fLaC"
  const rate = head.getUint32(18) >>> 12;
  const both = await new (window.OfflineAudioContext ?? window.webkitOfflineAudioContext)(2, 1, rate).decodeAudioData(await flac.arrayBuffer());
  const sides = [both.getChannelData(0), both.getChannelData(both.numberOfChannels > 1 ? 1 : 0)];
  const bytes = both.length * 6;
  const top = new DataView(new ArrayBuffer(44));
  for (const [at, word] of [[0, "RIFF"], [8, "WAVEfmt "], [36, "data"]]) for (let i = 0; i < word.length; i++) top.setUint8(at + i, word.charCodeAt(i));
  for (const [at, value] of [[4, 36 + bytes], [16, 16], [24, rate], [28, rate * 6], [40, bytes]]) top.setUint32(at, value, true);
  for (const [at, value] of [[20, 1], [22, 2], [32, 6], [34, 24]]) top.setUint16(at, value, true);
  const body = new Uint8Array(bytes);
  for (let i = 0, at = 0; i < both.length; i++) for (const side of sides) {
    const value = Math.max(-8388608, Math.min(8388607, Math.round(side[i] * 8388608)));
    body[at++] = value;
    body[at++] = value >> 8;
    body[at++] = value >> 16;
  }
  return new Blob([top, body], { type: "audio/wav" });
}
