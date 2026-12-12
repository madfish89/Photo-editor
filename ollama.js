let ollamaDetections = [];
let ollamaReply = "";

function detectionThumbnail(maxSize = 768, rect = null) {
  const bounds = rect || {
    x: 0,
    y: 0,
    w: source.naturalWidth,
    h: source.naturalHeight,
  };
  const scale = Math.min(1, maxSize / Math.max(bounds.w, bounds.h));
  const thumbnail = document.createElement("canvas");
  thumbnail.width = Math.max(1, Math.round(bounds.w * scale));
  thumbnail.height = Math.max(1, Math.round(bounds.h * scale));
  const context = thumbnail.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(
    source,
    bounds.x,
    bounds.y,
    bounds.w,
    bounds.h,
    0,
    0,
    thumbnail.width,
    thumbnail.height,
  );
  return thumbnail.toDataURL("image/jpeg", 0.84).split(",")[1];
}

async function detectWithOllama(region = null, options = {}) {
  const { rect = null, signal = null } = options;
  const maxSize = options.maxSize || (rect ? 512 : 768);
  const configured = window.MAVERICK_OLLAMA_ENDPOINT?.trim();
  if (!configured && location.protocol === "file:")
    throw new Error("Run npm start to identify objects with AI");
  if (!configured && location.hostname.endsWith("github.io"))
    throw new Error("Set the Cloudflare Worker URL in runtime-config.js");
  const endpoint = configured || "/api/ollama/detect";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: detectionThumbnail(maxSize, rect), region }),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Identification failed");
  if (!Array.isArray(result.objects))
    throw new Error("Invalid identification response");
  if (rect) {
    result.objects = result.objects.map((object) => ({
      ...object,
      box: [
        (rect.x + object.box[0] * rect.w) / source.naturalWidth,
        (rect.y + object.box[1] * rect.h) / source.naturalHeight,
        (object.box[2] * rect.w) / source.naturalWidth,
        (object.box[3] * rect.h) / source.naturalHeight,
      ],
    }));
  }
  ollamaDetections = result.objects;
  ollamaReply = result.reply || "";
  return result;
}

function selectionDetectionCrop(box) {
  const width = source.naturalWidth;
  const height = source.naturalHeight;
  const padX = Math.max(12, Math.round(box.w * 0.18));
  const padY = Math.max(12, Math.round(box.h * 0.18));
  const x = Math.max(0, box.x - padX);
  const y = Math.max(0, box.y - padY);
  const right = Math.min(width, box.x + box.w + padX);
  const bottom = Math.min(height, box.y + box.h + padY);
  return { x, y, w: right - x, h: bottom - y };
}

function bestRegionObject(objects, region) {
  let best = null;
  let bestOverlap = 0;
  for (const object of objects) {
    const [x, y, width, height] = object.box;
    const overlapWidth = Math.max(
      0,
      Math.min(x + width, region.x + region.width) - Math.max(x, region.x),
    );
    const overlapHeight = Math.max(
      0,
      Math.min(y + height, region.y + region.height) - Math.max(y, region.y),
    );
    const overlap = overlapWidth * overlapHeight;
    if (overlap > bestOverlap) {
      best = object;
      bestOverlap = overlap;
    }
  }
  return best || objects[0] || null;
}

async function identifyOutlinedObject(selection, options = {}) {
  const box = selection.bbox;
  const rect = selectionDetectionCrop(box);
  const region = {
    x: (box.x - rect.x) / rect.w,
    y: (box.y - rect.y) / rect.h,
    width: box.w / rect.w,
    height: box.h / rect.h,
  };
  const result = await detectWithOllama(region, {
    rect,
    signal: options.signal,
    maxSize: 512,
  });
  const detection = bestRegionObject(result.objects, {
    x: box.x / source.naturalWidth,
    y: box.y / source.naturalHeight,
    width: box.w / source.naturalWidth,
    height: box.h / source.naturalHeight,
  });
  return {
    ...result,
    detection,
    label: detection?.label || "",
  };
}

Object.assign(window.__maverick, {
  detectWithOllama,
  identifyOutlinedObject,
  getOllamaDetections: () => ollamaDetections,
  getOllamaReply: () => ollamaReply,
});
