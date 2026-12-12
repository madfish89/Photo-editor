import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Ollama } from "ollama";
import {
  detectObjects as runDetection,
  ollamaHttpError,
  parseDetectionReply,
} from "./shared/ollama-detection.js";

const root = path.dirname(fileURLToPath(import.meta.url));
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
  "fast-tools.css",
  "studio.css",
  "fast-tools.js",
  "studio.js",
  "runtime-config.js",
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

async function detectObjects(input) {
  return runDetection(client(), input);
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
    "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; connect-src 'self' https://*.workers.dev",
  );
  if (request.method === "POST" && request.url === "/api/ollama/detect") {
    try {
      const input = await requestJson(request);
      const result = await detectObjects(input);
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(result));
    } catch (error) {
      const { status, message } = ollamaHttpError(error);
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
