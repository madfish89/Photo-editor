export const OLLAMA_MODEL = "deepseek-v4.1-flash";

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

export function parseDetectionReply(reply) {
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

function detectionPrompt(region) {
  const focus = region
    ? ` The user selected approximate region ${JSON.stringify(region)}. Return the main object touching that region.`
    : "";
  return `Detect prominent objects in this image.${focus} Return only JSON with this shape: {"objects":[{"label":"short object name","box":[left,top,right,bottom]}]}. Coordinates must be normalized from 0 to 1 relative to the full image. Use tight boxes around distinct visible objects. Return at most 6 objects. Do not use markdown.`;
}

export async function detectObjects(
  client,
  { image, region = null, model = OLLAMA_MODEL },
) {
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
  const response = await client.chat({
    model,
    messages: [
      {
        role: "user",
        content: detectionPrompt(region),
        images: [encoded],
      },
    ],
    stream: false,
    think: false,
    options: { temperature: 0, num_predict: 300 },
  });
  const reply = response.message.content;
  return {
    model,
    reply,
    objects: parseDetectionReply(reply),
  };
}

export function ollamaHttpError(error) {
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
