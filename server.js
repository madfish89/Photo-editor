import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Ollama } from "ollama";

const root = path.dirname(fileURLToPath(import.meta.url));
const model = "mimo-v2.6-flash";
const publicFiles = new Set([
  "index.html",
  "base.css",
  "maverick.css",
  "pro-tools.css",
  "ollama.css",
  "core.js",
  "maverick.js",
  "pro-tools.js",
  "editor-tools.js",
  "ollama.js",
]);

function client() {
  const key = process.env.OLLAMA_API_KEY;
  if (!key) {
    const error = new Error("OLLAMA_API_KEY is not configured");
    error.status = 503;
    throw error;
  }
  return new Ollama({
    host: "https://ollama.com",
    headers: { Authorization: `Bearer ${key}` },
  });
}

function normalizedBox(box) {
  if (!Array.isArray(box) || box.length !== 4) return null;
  let values = box.map(Number);
  if (!values.every(Number.isFinite)) return null;
  if (Math.max(...values) > 1) {
    if (Math.max(...values) > 1000 || Math.min(...values) < 0) return null;
    values = values.map((value) => value / 1000);
  }
  const [x, y, right, bottom] = values;
  const left = Math.max(0, Math.min(1, x));
  const top = Math.max(0, Math.min(1, y));
  const clampedRight = Math.max(left, Math.min(1, right));
  const clampedBottom = Math.max(top, Math.min(1, bottom));
  if (clampedRight - left < 0.005 || clampedBottom - top < 0.005) return null;
  return [left, top, clampedRight - left, clampedBottom - top];
}

function parseDetectionReply(reply) {
  const match = reply.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("The model did not return JSON");
  const parsed = JSON.parse(match[0]);
  const objects = Array.isArray(parsed.objects) ? parsed.objects : [];
  return objects.slice(0, 8).flatMap((object, index) => {
    const box = normalizedBox(object.box);
    if (!box) return [];
    const label = String(object.label || `Object ${index + 1}`).slice(0, 80);
    return [{ label, box }];
  });
}

async function detectObjects({ image, region = null }) {
  if (
    typeof image !== "string" ||
    image.length < 100 ||
    image.length > 3_000_000
  ) {
    const error = new Error("Invalid image data");
    error.status = 400;
    throw error;
  }
  const encoded = image.replace(/^data:image\/[a-z]+;base64,/, "");
  const focus = region
    ? ` The user selected approximate region ${JSON.stringify(region)}. Return the main object touching that region.`
    : "";
  const prompt = `Detect prominent objects in this image.${focus} Return only JSON with this shape: {"objects":[{"label":"short object name","box":[left,top,right,bottom]}]}. Coordinates must be normalized from 0 to 1 relative to the full image. Use tight boxes around distinct visible objects. Return at most 6 objects. Do not use markdown.`;
  const response = await client().chat({
    model,
    messages: [{ role: "user", content: prompt, images: [encoded] }],
    stream: false,
    think: false,
    options: { temperature: 0, num_predict: 700 },
  });
  const reply = response.message.content;
  return { model, reply, objects: parseDetectionReply(reply) };
}

function httpError(error) {
  const status = error.status || 502;
  const messages = {
    400: "Invalid detection request",
    401: "Ollama authentication failed",
    402: "This model is not included in the current plan",
    404: "The Ollama model was not found",
    429: "The Ollama usage limit was reached",
    503: error.message,
  };
  return { status, message: messages[status] || "The Ollama request failed" };
}

async function requestJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 3_200_000) {
      const error = new Error("Request is too large");
      error.status = 400;
      throw error;
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (request, response) => {
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; connect-src 'self'",
  );
  if (request.method === "POST" && request.url === "/api/ollama/detect") {
    try {
      const input = await requestJson(request);
      const result = await detectObjects(input);
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(result));
    } catch (error) {
      const { status, message } = httpError(error);
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ error: message }));
    }
    return;
  }
  if (request.method !== "GET") {
    response.writeHead(405);
    response.end();
    return;
  }
  const pathname = new URL(request.url, "http://localhost").pathname;
  const name =
    pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
  if (!publicFiles.has(name)) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  const content = await readFile(path.join(root, name));
  const types = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
  };
  response.writeHead(200, {
    "Content-Type": types[path.extname(name)] || "application/octet-stream",
  });
  response.end(content);
});

export { detectObjects, parseDetectionReply };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  server.listen(port, "127.0.0.1", () => {
    console.log(`Maverick: http://127.0.0.1:${port}`);
  });
}
