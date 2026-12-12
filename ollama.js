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
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bounds.w * scale));
  canvas.height = Math.max(1, Math.round(bounds.h * scale));
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(
    source,
    bounds.x,
    bounds.y,
    bounds.w,
    bounds.h,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return canvas.toDataURL("image/jpeg", 0.84).split(",")[1];
}

async function detectWithOllama(region = null, options = {}) {
  const { rect = null, signal = null } = options;
  const maxSize = options.maxSize || (rect ? 512 : 768);
  const configured = window.MAVERICK_OLLAMA_ENDPOINT?.trim();
  if (!configured && location.protocol === "file:")
    throw new Error("Run npm start to use Ollama detection");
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
  if (!response.ok) throw new Error(result.error || "Detection failed");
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
  ollamaReply = result.reply;
  return result;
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
          const nextGlobal = (ny + bbox.y) * width + nx + bbox.x;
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

function applyDetection(detection, options = {}) {
  const constraint = options.constraint || null;
  const [nx, ny, nw, nh] = detection.box;
  const work = sourceWork();
  const width = work.canvas.width;
  const height = work.canvas.height;
  const p = work.data.data;
  const inner = {
    x: clamp(Math.floor(nx * width), 0, width - 1),
    y: clamp(Math.floor(ny * height), 0, height - 1),
    w: Math.max(1, Math.round(nw * width)),
    h: Math.max(1, Math.round(nh * height)),
  };
  inner.w = Math.min(inner.w, width - inner.x);
  inner.h = Math.min(inner.h, height - inner.y);
  const padX = Math.max(3, Math.ceil(inner.w * 0.06));
  const padY = Math.max(3, Math.ceil(inner.h * 0.06));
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
      red.push(p[i]);
      green.push(p[i + 1]);
      blue.push(p[i + 2]);
    }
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
  let count = 0;
  for (let y = inner.y; y < inner.y + inner.h; y++)
    for (let x = inner.x; x < inner.x + inner.w; x++) {
      const pixel = y * width + x;
      const i = pixel * 4;
      const distance = Math.sqrt(
        (p[i] - br) ** 2 + (p[i + 1] - bg) ** 2 + (p[i + 2] - bb) ** 2,
      );
      if (distance > threshold && (!constraint || constraint[pixel] === 1)) {
        mask[pixel] = 1;
        count++;
      }
    }
  if (count < 12 || count > inner.w * inner.h * 0.96) {
    for (let y = inner.y; y < inner.y + inner.h; y++)
      for (let x = inner.x; x < inner.x + inner.w; x++) {
        const pixel = y * width + x;
        if (!constraint || constraint[pixel] === 1) mask[pixel] = 1;
      }
  }
  const seed = { x: inner.x + inner.w / 2, y: inner.y + inner.h / 2 };
  let cleaned = keepMainComponents(mask, width, height, inner, seed);
  refineMask(cleaned, width, height, inner);
  if (constraint) {
    for (let y = inner.y; y < inner.y + inner.h; y++)
      for (let x = inner.x; x < inner.x + inner.w; x++) {
        const pixel = y * width + x;
        if (constraint[pixel] !== 1) cleaned[pixel] = 0;
      }
  }
  finalizeSelection(cleaned, "ollama", seed);
  return { label: detection.label, selection: objectSelection };
}

function renderDetections() {
  const list = $("#ollamaDetections");
  if (!list) return;
  list.innerHTML = ollamaDetections
    .map(
      (item, index) =>
        `<button class="detection-row" data-detection="${index}"><span>${esc(item.label)}</span><span>Select</span></button>`,
    )
    .join("");
  list.querySelectorAll("[data-detection]").forEach((button) => {
    button.onclick = () => {
      const detection = ollamaDetections[Number(button.dataset.detection)];
      ollamaDetections = [];
      applyDetection(detection);
      list.innerHTML = "";
      $("#ollamaStatus").textContent = "";
    };
  });
}

const ollamaRenderObjectPanel = renderObjectPanel;
renderObjectPanel = function () {
  ollamaRenderObjectPanel();
  if (!$("#ollamaDetect")) {
    const modeButtons = $(".object-modes");
    const section = document.createElement("div");
    section.className = "ollama-detect";
    section.innerHTML = `<button class="btn full" id="ollamaDetect">Detect</button><div class="server-status" id="ollamaStatus" role="status"></div><div class="detection-list" id="ollamaDetections"></div>`;
    modeButtons.after(section);
    $("#ollamaDetect").onclick = async () => {
      const button = $("#ollamaDetect");
      const status = $("#ollamaStatus");
      const selection = objectSelection?.bbox;
      const region = selection
        ? {
            x: selection.x / source.naturalWidth,
            y: selection.y / source.naturalHeight,
            width: selection.w / source.naturalWidth,
            height: selection.h / source.naturalHeight,
          }
        : null;
      button.disabled = true;
      button.textContent = "Detecting";
      status.textContent = "";
      try {
        const result = await detectWithOllama(region);
        if (region && result.objects[0]) {
          applyDetection(result.objects[0]);
          ollamaDetections = [];
        }
        if (!result.objects.length) status.textContent = "No objects found";
        renderDetections();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
        button.textContent = "Detect";
      }
    };
  }
  renderDetections();
};

Object.assign(window.__maverick, {
  detectWithOllama,
  applyDetection,
  getOllamaDetections: () => ollamaDetections,
  getOllamaReply: () => ollamaReply,
});
