import { deflateSync } from "node:zlib";
import { detectObjects } from "./server.js";

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const result = Buffer.alloc(data.length + 12);
  result.writeUInt32BE(data.length, 0);
  name.copy(result, 4);
  data.copy(result, 8);
  result.writeUInt32BE(crc32(Buffer.concat([name, data])), data.length + 8);
  return result;
}

function testPng() {
  const width = 320;
  const height = 240;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const i = row + 1 + x * 3;
      const circle = (x - 225) ** 2 + (y - 120) ** 2 < 45 ** 2;
      const square = x >= 45 && x <= 115 && y >= 75 && y <= 165;
      const color = circle
        ? [210, 55, 55]
        : square
          ? [45, 90, 190]
          : [232, 228, 220];
      raw[i] = color[0];
      raw[i + 1] = color[1];
      raw[i + 2] = color[2];
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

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
