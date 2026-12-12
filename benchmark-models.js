import { performance } from "node:perf_hooks";
import { Ollama } from "ollama";
import { detectObjects } from "./shared/ollama-detection.js";
import { testPng } from "./test-image.js";

const models = ["mimo-v2.6-flash", "minimax-m3.1-flash", "deepseek-v4.1-flash"];
const client = new Ollama({
  host: "https://ollama.com",
  headers: { Authorization: `Bearer ${process.env.OLLAMA_API_KEY}` },
});
const image = testPng();
const results = [];

for (const model of models) {
  const timings = [];
  for (let round = 0; round < 2; round++) {
    const start = performance.now();
    try {
      const result = await detectObjects(client, { image, model });
      const elapsed = Math.round(performance.now() - start);
      const labels = result.objects.map((object) => object.label);
      timings.push(elapsed);
      console.log(
        JSON.stringify({ model, round: round + 1, ms: elapsed, labels }),
      );
    } catch (error) {
      console.error(
        JSON.stringify({ model, round: round + 1, error: error.message }),
      );
      break;
    }
  }
  if (timings.length) {
    timings.sort((a, b) => a - b);
    const median =
      timings.length === 2 ? (timings[0] + timings[1]) / 2 : timings[0];
    results.push({ model, medianMs: median });
  }
}

results.sort((a, b) => a.medianMs - b.medianMs);
console.log(`Ranking: ${JSON.stringify(results)}`);
