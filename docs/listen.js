// Turns speech into text on this device: a worker, so the page stays smooth. The sound never leaves the browser.
// The model (Whisper, open source) comes from Hugging Face once and the browser keeps it.
import { AutoProcessor, Tensor, WhisperForConditionalGeneration, pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";

const SECOND = 16000;
let loaded;
async function load(model, device) {
  if (loaded?.name === model + device) return loaded;
  const seen = {};
  const hear = await pipeline("automatic-speech-recognition", model, {
    device,
    dtype: device === "webgpu" ? { encoder_model: "fp32", decoder_model_merged: "q4" } : "q8",
    progress_callback(step) {
      if (step.status !== "progress") return;
      seen[step.file] = [step.loaded, step.total];
      const sum = Object.values(seen).reduce((all, one) => [all[0] + one[0], all[1] + one[1]], [0, 0]);
      postMessage({ step: "model", got: sum[0], of: sum[1] });
    },
  });
  return (loaded = { name: model + device, hear });
}

// One look at the first words tells which language it is, and how sure the model is that nobody speaks.
async function first(hear, sound) {
  const { model, processor } = hear;
  const inputs = await processor(sound);
  const start = new Tensor("int64", [50258n], [1, 1]);
  const { logits } = await model({ ...inputs, decoder_input_ids: start });
  const row = logits.data.slice(0, logits.dims.at(-1));
  const top = row.reduce((a, b) => Math.max(a, b), -Infinity);
  let all = 0;
  for (const one of row) all += Math.exp(one - top);
  const chance = (id) => Math.exp(row[id] - top) / all;
  const languages = Object.entries(model.generation_config.lang_to_id).map(([name, id]) => [name.slice(2, -2), chance(id)]).sort((a, b) => b[1] - a[1]);
  return { silent: chance(model.generation_config.no_speech_token_id ?? 50362), languages: languages.slice(0, 4) };
}

addEventListener("message", async ({ data }) => {
  try {
    const { hear } = await load(data.model, data.device);
    const parts = [];
    for (let at = 0; at < data.sound.length; at += 30 * SECOND) {
      postMessage({ step: "listen", part: at / data.sound.length });
      const sound = data.sound.subarray(at, at + 30 * SECOND);
      const guess = await first(hear, sound);
      const language = data.language || guess.languages[0][0];
      const { chunks } = await hear(sound, { language, task: "transcribe", return_timestamps: true, no_repeat_ngram_size: 4 });
      parts.push({ at: at / SECOND, guess, language, chunks });
    }
    postMessage({ step: "done", parts });
  } catch (error) {
    postMessage({ step: "failed", why: String(error?.message ?? error) });
  }
});
