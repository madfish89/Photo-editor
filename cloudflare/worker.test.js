import assert from "node:assert/strict";
import test from "node:test";
import worker from "./worker.js";
import { parseDetectionReply } from "../shared/ollama-detection.js";

const env = { ALLOWED_ORIGIN: "https://madfish89.github.io" };

test("health response identifies the configured model", async () => {
  const response = await worker.fetch(
    new Request("https://worker.test/health"),
    env,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    model: "deepseek-v4.1-flash",
  });
});

test("GitHub Pages and local development origins are accepted", async () => {
  for (const origin of [
    "https://madfish89.github.io",
    "http://127.0.0.1:3000",
  ]) {
    const request = new Request("https://worker.test/health", {
      headers: { Origin: origin },
    });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  }
});

test("unknown origins are rejected", async () => {
  const request = new Request("https://worker.test/health", {
    headers: { Origin: "https://example.com" },
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 403);
});

test("the actual Ollama coordinate format is normalized", () => {
  const objects = parseDetectionReply(
    '```json\n{"objects":[{"label":"blue rectangle","box":[143,314,356,700]}]}\n```',
  );
  assert.equal(objects[0].label, "blue rectangle");
  assert.ok(Math.abs(objects[0].box[0] - 0.143) < 0.0001);
  assert.ok(Math.abs(objects[0].box[2] - 0.213) < 0.0001);
});
