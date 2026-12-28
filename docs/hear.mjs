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
