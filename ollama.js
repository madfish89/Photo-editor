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
  const padX = Math.max(32, Math.round(box.w * 1.25));
  const padY = Math.max(32, Math.round(box.h * 1.25));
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

function keepMainComponents(mask, width, height, bbox, seed) {
  const bw = bbox.w;
  const bh = bbox.h;
  const labels = new Int32Array(bw * bh);
  const stack = new Int32Array(bw * bh);
  const sizes = [0];
  let label = 0;
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      const local = y * bw + x;
      const global = (y + bbox.y) * width + x + bbox.x;
      if (mask[global] !== 1 || labels[local]) continue;
      label++;
      let top = 0;
      stack[top++] = local;
      labels[local] = label;
      while (top) {
        const current = stack[--top];
        sizes[label] = (sizes[label] || 0) + 1;
        const cx = current % bw;
        const cy = Math.floor(current / bw);
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
          const next = ny * bw + nx;
          const nextGlobal = (ny + bbox.y) * width + nx;
          if (!labels[next] && mask[nextGlobal] === 1) {
            labels[next] = label;
            stack[top++] = next;
          }
        }
      }
    }
  if (!label) return mask;
  const seedX = Math.round(seed.x) - bbox.x;
  const seedY = Math.round(seed.y) - bbox.y;
  const seedLabel =
    seedX >= 0 && seedY >= 0 && seedX < bw && seedY < bh
      ? labels[seedY * bw + seedX]
      : 0;
  const largest = Math.max(...sizes);
  const main = seedLabel || sizes.indexOf(largest);
  const result = new Uint8Array(width * height);
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      const component = labels[y * bw + x];
      if (
        component &&
        (component === main || sizes[component] >= largest * 0.18)
      )
        result[(y + bbox.y) * width + x + bbox.x] = 1;
    }
  return result;
}

function detectionToSelection(detection, baseSource) {
  if (!detection) return null;
  const width = baseSource.naturalWidth;
  const height = baseSource.naturalHeight;
  const work = document.createElement("canvas");
  work.width = width;
  work.height = height;
  const context = work.getContext("2d", { willReadFrequently: true });
  context.drawImage(baseSource, 0, 0);
  const pixels = context.getImageData(0, 0, width, height).data;
  const [nx, ny, nw, nh] = detection.box;
  const inner = {
    x: clamp(Math.floor(nx * width), 0, width - 1),
    y: clamp(Math.floor(ny * height), 0, height - 1),
    w: Math.max(1, Math.round(nw * width)),
    h: Math.max(1, Math.round(nh * height)),
  };
  inner.w = Math.min(inner.w, width - inner.x);
  inner.h = Math.min(inner.h, height - inner.y);
  const padX = Math.max(4, Math.ceil(inner.w * 0.08));
  const padY = Math.max(4, Math.ceil(inner.h * 0.08));
  const left = Math.max(0, inner.x - padX);
  const top = Math.max(0, inner.y - padY);
  const right = Math.min(width, inner.x + inner.w + padX);
  const bottom = Math.min(height, inner.y + inner.h + padY);
  inner.x = left;
  inner.y = top;
  inner.w = right - left;
  inner.h = bottom - top;
  const marginX = Math.max(4, Math.round(inner.w * 0.12));
  const marginY = Math.max(4, Math.round(inner.h * 0.12));
  const outer = {
    x: Math.max(0, inner.x - marginX),
    y: Math.max(0, inner.y - marginY),
    right: Math.min(width, inner.x + inner.w + marginX),
    bottom: Math.min(height, inner.y + inner.h + marginY),
  };
  const red = [];
  const green = [];
  const blue = [];
  for (let y = outer.y; y < outer.bottom; y++)
    for (let x = outer.x; x < outer.right; x++) {
      const inside =
        x >= inner.x &&
        y >= inner.y &&
        x < inner.x + inner.w &&
        y < inner.y + inner.h;
      if (inside) continue;
      const i = (y * width + x) * 4;
      red.push(pixels[i]);
      green.push(pixels[i + 1]);
      blue.push(pixels[i + 2]);
    }
  if (!red.length) return null;
  const br = median(red);
  const bg = median(green);
  const bb = median(blue);
  const variance = median(
    red.map((value, i) =>
      Math.sqrt((value - br) ** 2 + (green[i] - bg) ** 2 + (blue[i] - bb) ** 2),
    ),
  );
  const threshold = Math.max(
    20,
    objectSettings.tolerance * 1.2 + 8 + variance * 1.4,
  );
  const mask = new Uint8Array(width * height);
  const image = context.getImageData(0, 0, width, height);
  let count = 0;
  let bestDistance = -1;
  let seed = {
    x: Math.round(inner.x + inner.w / 2),
    y: Math.round(inner.y + inner.h / 2),
  };
  for (let y = inner.y; y < inner.y + inner.h; y++)
    for (let x = inner.x; x < inner.x + inner.w; x++) {
      const pixel = y * width + x;
      const i = pixel * 4;
      const distance = Math.sqrt(
        (pixels[i] - br) ** 2 +
          (pixels[i + 1] - bg) ** 2 +
          (pixels[i + 2] - bb) ** 2,
      );
      if (distance > bestDistance) {
        bestDistance = distance;
        seed = { x, y };
      }
      if (distance > threshold) {
        mask[pixel] = 1;
        count++;
      }
    }
  if (count < 12 || count > inner.w * inner.h * 0.96) {
    for (let y = inner.y; y < inner.y + inner.h; y++)
      for (let x = inner.x; x < inner.x + inner.w; x++) mask[y * width + x] = 1;
  }
  const cleaned = keepMainComponents(mask, width, height, inner, seed);
  if (bestDistance > threshold) {
    const foreground = makeMask(
      image,
      width,
      height,
      seed.x,
      seed.y,
      objectSettings.tolerance,
      true,
    );
    if (foreground.count)
      for (let i = 0; i < cleaned.length; i++)
        if (foreground.mask[i] === 1) cleaned[i] = 1;
  }
  refineMask(cleaned, width, height, inner);
  const selection = maskStats(cleaned, width, height, seed, "whole-object");
  if (!selection.count) return null;
  selection.baseMask = selection.mask.slice();
  return selection;
}

async function detectOutlinedObject(selection, options = {}) {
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
  };
}

Object.assign(window.__maverick, {
  detectWithOllama,
  detectOutlinedObject,
  detectionToSelection,
  getOllamaDetections: () => ollamaDetections,
  getOllamaReply: () => ollamaReply,
});
