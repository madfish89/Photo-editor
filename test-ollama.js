import { detectObjects } from "./server.js";
import { testPng } from "./test-image.js";

try {
  const endpoint = process.env.OLLAMA_TEST_ENDPOINT;
  let result;
  if (endpoint) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: process.env.OLLAMA_TEST_ORIGIN || "http://127.0.0.1:3000",
      },
      body: JSON.stringify({ image: testPng() }),
    });
    result = await response.json();
    if (!response.ok)
      throw new Error(result.error || `HTTP ${response.status}`);
  } else {
    result = await detectObjects({ image: testPng() });
  }
  console.log(`Model: ${result.model}`);
  console.log(`Reply: ${result.reply}`);
  console.log(`Parsed detections: ${JSON.stringify(result.objects)}`);
  if (!result.objects.length)
    throw new Error("No usable object boxes were returned");
} catch (error) {
  console.error(`Ollama test failed: ${error.message}`);
  process.exitCode = 1;
}
