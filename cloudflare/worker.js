import { Ollama } from "ollama/browser";
import {
  OLLAMA_MODEL,
  detectObjects,
  ollamaHttpError,
} from "../shared/ollama-detection.js";

const localOrigins = new Set([
  "http://127.0.0.1:3000",
  "http://localhost:3000",
]);

function cors(request, env) {
  const origin = request.headers.get("Origin");
  const site = env.ALLOWED_ORIGIN || "https://madfish89.github.io";
  const allowed = !origin || origin === site || localOrigins.has(origin);
  return {
    allowed,
    headers: {
      "Access-Control-Allow-Origin": origin || site,
      "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Cache-Control": "no-store",
      Vary: "Origin",
    },
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function ollamaClient(env) {
  if (!env.OLLAMA_API_KEY) {
    const error = new Error("OLLAMA_API_KEY is not configured");
    error.status = 503;
    throw error;
  }
  return new Ollama({
    host: "https://ollama.com",
    headers: { Authorization: `Bearer ${env.OLLAMA_API_KEY}` },
  });
}

export default {
  async fetch(request, env) {
    const access = cors(request, env);
    if (!access.allowed)
      return json({ error: "Origin not allowed" }, 403, access.headers);
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: access.headers });

    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, model: OLLAMA_MODEL }, 200, access.headers);
    }
    if (request.method !== "POST" || url.pathname !== "/api/ollama/detect") {
      return json({ error: "Not found" }, 404, access.headers);
    }

    try {
      const input = await request.json();
      const result = await detectObjects(ollamaClient(env), input);
      return json(result, 200, access.headers);
    } catch (error) {
      const { status, message } = ollamaHttpError(error);
      return json({ error: message }, status, access.headers);
    }
  },
};
