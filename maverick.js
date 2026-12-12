/* Maverick photo editing */
Object.assign(DEFAULTS, {
  noiseReduction: 0,
  clarity: 0,
  dehaze: 0,
  gamma: 0,
  red: 0,
  green: 0,
  blue: 0,
  midtoneContrast: 0,
  shadowTint: 0,
  highlightTint: 0,
  softGlow: 0,
  posterize: 0,
  threshold: 0,
  pixelate: 0,
  duotone: 0,
});
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const selected = () => state.layers.find((l) => l.id === state.selectedLayer);
let interactionMode = "select",
  spacePan = false,
  panDrag = null,
  layerDrag = null,
  stroke = null,
  outlineDrag = null,
  autosaveTimer = null;
const brush = { mode: "brush", size: 32, opacity: 85, color: "#000000" };
const objectSettings = {
  mode: "lasso",
  tolerance: 28,
  contiguous: true,
  hue: 0,
  saturation: 100,
  lightness: 0,
  warmth: 0,
};
const imageCache = new Map();
const coreProcessPixels = processPixels;
processPixels = function (target, adj) {
  if (adj.pixelate > 0) {
    const c = target.getContext("2d"),
      w = target.width,
      h = target.height,
      block = Math.max(
        2,
        Math.round(((adj.pixelate / 100) * Math.min(w, h)) / 28),
      ),
      tiny = document.createElement("canvas");
    tiny.width = Math.max(1, Math.ceil(w / block));
    tiny.height = Math.max(1, Math.ceil(h / block));
    tiny.getContext("2d").drawImage(target, 0, 0, tiny.width, tiny.height);
    c.save();
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, w, h);
    c.drawImage(tiny, 0, 0, w, h);
    c.restore();
  }
  coreProcessPixels(target, adj);
  if (
    ![
      "noiseReduction",
      "clarity",
      "dehaze",
      "gamma",
      "red",
      "green",
      "blue",
      "midtoneContrast",
      "shadowTint",
      "highlightTint",
      "softGlow",
      "posterize",
      "threshold",
      "duotone",
    ].some((k) => adj[k])
  )
    return;
  const w = target.width,
    h = target.height,
    c = target.getContext("2d", { willReadFrequently: true }),
    im = c.getImageData(0, 0, w, h),
    p = im.data;
  if ((adj.noiseReduction || adj.clarity) && w > 2 && h > 2) {
    const src = new Uint8ClampedArray(p),
      smooth = adj.noiseReduction / 100,
      detail = adj.clarity / 120;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const j = i + ch,
            avg =
              (src[j - 4] + src[j + 4] + src[j - w * 4] + src[j + w * 4]) / 4;
          p[j] = clamp(
            src[j] * (1 - smooth) + avg * smooth + (src[j] - avg) * detail,
          );
        }
      }
  }
  const gamma = 1 - adj.gamma / 220,
    red = adj.red * 0.45,
    green = adj.green * 0.45,
    blue = adj.blue * 0.45,
    dehaze = 1 + adj.dehaze / 150,
    poster = adj.posterize
      ? Math.max(2, Math.round(16 - adj.posterize * 0.14))
      : 0,
    duo = adj.duotone / 100;
  for (let i = 0; i < p.length; i += 4) {
    let r = p[i] + red,
      g = p[i + 1] + green,
      b = p[i + 2] + blue;
    if (adj.gamma) {
      r = 255 * Math.pow(clamp(r) / 255, gamma);
      g = 255 * Math.pow(clamp(g) / 255, gamma);
      b = 255 * Math.pow(clamp(b) / 255, gamma);
    }
    if (adj.dehaze) {
      r = (r - 128) * dehaze + 128 - adj.dehaze * 0.06;
      g = (g - 128) * dehaze + 128 - adj.dehaze * 0.06;
      b = (b - 128) * dehaze + 128 - adj.dehaze * 0.06;
    }
    let l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (adj.midtoneContrast) {
      const weight = 1 - Math.abs(l - 128) / 128,
        amt = (adj.midtoneContrast / 100) * weight;
      r += (r - l) * amt;
      g += (g - l) * amt;
      b += (b - l) * amt;
    }
    if (adj.shadowTint) {
      const sh = Math.max(0, 1 - l / 128),
        amt = adj.shadowTint * 0.18 * sh;
      r += amt;
      b += amt;
      g -= amt * 0.35;
    }
    if (adj.highlightTint) {
      const hi = Math.max(0, (l - 128) / 127),
        amt = adj.highlightTint * 0.18 * hi;
      r += amt;
      g += amt * 0.25;
      b -= amt;
    }
    if (poster) {
      r = (Math.round((r / 255) * (poster - 1)) / (poster - 1)) * 255;
      g = (Math.round((g / 255) * (poster - 1)) / (poster - 1)) * 255;
      b = (Math.round((b / 255) * (poster - 1)) / (poster - 1)) * 255;
    }
    if (adj.threshold) {
      l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const on = l > adj.threshold * 2.55 ? 255 : 0,
        amount = Math.min(1, adj.threshold / 25);
      r = r * (1 - amount) + on * amount;
      g = g * (1 - amount) + on * amount;
      b = b * (1 - amount) + on * amount;
    }
    if (duo) {
      l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const t = l / 255,
        dr = 30 + 210 * t,
        dg = 24 + 207 * t,
        db = 54 + 178 * t;
      r = r * (1 - duo) + dr * duo;
      g = g * (1 - duo) + dg * duo;
      b = b * (1 - duo) + db * duo;
    }
    p[i] = clamp(r);
    p[i + 1] = clamp(g);
    p[i + 2] = clamp(b);
  }
  c.putImageData(im, 0, 0);
  if (adj.softGlow) {
    const copy = document.createElement("canvas");
    copy.width = w;
    copy.height = h;
    copy.getContext("2d").drawImage(target, 0, 0);
    c.save();
    c.globalCompositeOperation = "screen";
    c.globalAlpha = adj.softGlow / 170;
    c.filter = `blur(${Math.max(2, w / 180)}px)`;
    c.drawImage(copy, 0, 0);
    c.restore();
  }
};
const FILTERS = [
  ["Original", {}],
  [
    "Portrait",
    {
      exposure: 5,
      contrast: 5,
      shadows: 10,
      vibrance: 12,
      temperature: 5,
      sharpness: 8,
    },
  ],
  [
    "Landscape",
    { contrast: 12, shadows: 10, vibrance: 22, temperature: -3, clarity: 13 },
  ],
  ["Vivid", { contrast: 16, saturation: 25, vibrance: 18, clarity: 8 }],
  ["Muted", { contrast: -8, saturation: -24, fade: 12 }],
  ["Warm", { temperature: 24, tint: 5, vibrance: 8 }],
  ["Cool", { temperature: -24, tint: -3, contrast: 5 }],
  [
    "Golden Hour",
    { temperature: 28, tint: 8, exposure: 5, highlights: -12, softGlow: 12 },
  ],
  ["Arctic", { temperature: -31, tint: -7, contrast: 10, saturation: -8 }],
  ["Rose", { temperature: 12, tint: 26, saturation: -6, fade: 8 }],
  [
    "Cinema",
    {
      contrast: 18,
      saturation: -12,
      temperature: -7,
      shadows: -8,
      vignette: 18,
    },
  ],
  ["Noir", { grayscale: 100, contrast: 27, shadows: -12, clarity: 15 }],
  ["Mono", { grayscale: 100, contrast: 8, fade: 5 }],
  ["Sepia", { sepia: 80, contrast: 5, fade: 8 }],
  [
    "Vintage",
    { sepia: 25, contrast: -8, fade: 25, temperature: 12, grain: 14 },
  ],
  [
    "Retro",
    {
      sepia: 14,
      saturation: -15,
      temperature: 18,
      tint: 5,
      grain: 20,
      vignette: 10,
    },
  ],
  ["Faded", { contrast: -18, saturation: -12, fade: 40 }],
  [
    "Film",
    { contrast: 7, saturation: -7, grain: 22, fade: 10, temperature: 4 },
  ],
  ["Matte", { contrast: -12, fade: 30, blacks: 20, saturation: -8 }],
  ["Dreamy", { softGlow: 34, blur: 3, brightness: 5, saturation: -5 }],
  ["Soft", { blur: 5, contrast: -8, brightness: 5, fade: 8 }],
  ["Punchy", { contrast: 25, clarity: 20, vibrance: 20, sharpness: 14 }],
  [
    "Dramatic",
    { contrast: 28, highlights: -25, shadows: -18, vignette: 30, clarity: 18 },
  ],
  [
    "Teal & Orange",
    {
      temperature: 16,
      shadowTint: -24,
      highlightTint: 20,
      contrast: 14,
      saturation: 5,
    },
  ],
  ["Lomo", { contrast: 25, saturation: 20, vignette: 45, grain: 12 }],
  ["Bloom", { softGlow: 55, brightness: 7, contrast: -5 }],
  ["Chocolate", { sepia: 35, temperature: 18, contrast: 10, saturation: -12 }],
  ["Forest", { temperature: -8, tint: -16, saturation: 8, contrast: 12 }],
  ["Coastal", { temperature: -14, tint: -8, vibrance: 18, highlights: -8 }],
  [
    "Editorial",
    { contrast: 10, saturation: -18, fade: 8, sharpness: 15, temperature: 2 },
  ],
].map(([name, adj]) => ({ name, adj }));
function applyFilter(name) {
  const f = FILTERS.find((x) => x.name === name);
  if (!f) return;
  state.adj = { ...DEFAULTS, ...f.adj };
  state.filter = name;
  pushHistory(name);
  renderPanel();
  scheduleRender();
}
function drawFilterThumb(c, name) {
  if (!source) return;
  const f = FILTERS.find((x) => x.name === name),
    adj = { ...DEFAULTS, ...f.adj },
    scale = Math.max(
      c.width / source.naturalWidth,
      c.height / source.naturalHeight,
    ),
    w = source.naturalWidth * scale,
    h = source.naturalHeight * scale,
    x = c.getContext("2d");
  x.filter = adjustmentFilter(adj);
  x.drawImage(source, (c.width - w) / 2, (c.height - h) / 2, w, h);
  x.filter = "none";
  processPixels(c, adj);
}
function baseLayer(type, name) {
  return {
    id: uid(),
    type,
    name,
    x: 0.5,
    y: 0.5,
    width: 0.3,
    height: 0.22,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blend: "source-over",
  };
}
function layerFont(l, h) {
  return `${l.italic ? "italic " : ""}${l.bold ? "600 " : "400 "} ${(l.fontSize * h) / 900}px ${l.font || "Inter, sans-serif"}`;
}
function textMetrics(l, c, h) {
  c.font = layerFont(l, h);
  const scale = h / 900,
    lines = String(l.text || "").split("\n"),
    max = Math.max(
      ...lines.map(
        (t) =>
          c.measureText(t).width +
          Math.max(0, t.length - 1) * (l.letterSpacing || 0) * scale,
      ),
      1,
    );
  return {
    lines,
    width: max,
    height: l.fontSize * scale * (l.lineHeight || 1.2) * lines.length,
  };
}
function drawText(l, c, w, h) {
  if (!l.text) return;
  const m = textMetrics(l, c, h),
    scale = h / 900;
  c.font = layerFont(l, h);
  c.textBaseline = "middle";
  c.textAlign = l.align || "center";
  if ("letterSpacing" in c)
    c.letterSpacing = (l.letterSpacing || 0) * scale + "px";
  if (l.shadow) {
    c.shadowColor = "#0008";
    c.shadowBlur = 12 * scale;
    c.shadowOffsetY = 3 * scale;
  }
  if (l.background) {
    const bw = m.width + 34 * scale,
      bh = m.height + 24 * scale;
    c.save();
    c.shadowColor = "transparent";
    c.fillStyle = l.backgroundColor || "#000c";
    c.beginPath();
    c.roundRect(-bw / 2, -bh / 2, bw, bh, 8 * scale);
    c.fill();
    c.restore();
  }
  c.fillStyle = l.color || "#fff";
  m.lines.forEach((line, i) => {
    let x = 0;
    if (l.align === "left") x = -m.width / 2;
    if (l.align === "right") x = m.width / 2;
    const y =
      (i - (m.lines.length - 1) / 2) *
      l.fontSize *
      scale *
      (l.lineHeight || 1.2);
    c.fillText(line, x, y);
  });
  if ("letterSpacing" in c) c.letterSpacing = "0px";
}
function drawShape(l, c, w, h) {
  const pw = Math.max(2, l.width * w),
    ph = Math.max(2, l.height * h);
  c.beginPath();
  if (l.shape === "ellipse") c.ellipse(0, 0, pw / 2, ph / 2, 0, 0, Math.PI * 2);
  else c.rect(-pw / 2, -ph / 2, pw, ph);
  c.fillStyle = l.fill || "#3568d4";
  c.fill();
  c.strokeStyle = l.stroke || "#fff";
  c.lineWidth = ((l.strokeWidth || 0) * w) / 1400;
  c.stroke();
}
function cachedImage(l) {
  if (imageCache.has(l.id)) return imageCache.get(l.id);
  const img = new Image();
  img.onload = () => {
    imageCache.set(l.id, img);
    scheduleRender();
  };
  img.src = l.src;
  imageCache.set(l.id, img);
  return img;
}
function renderLayers(target, skip = false) {
  if (skip || !state.layers.length) return;
  const c = target.getContext("2d"),
    w = target.width,
    h = target.height;
  state.layers.forEach((l) => {
    if (!l.visible) return;
    c.save();
    c.globalAlpha = l.opacity ?? 1;
    c.globalCompositeOperation = l.blend || "source-over";
    if (l.type === "drawing") {
      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const d = off.getContext("2d");
      l.paths.forEach((path) => {
        if (!path.points.length) return;
        d.save();
        d.globalCompositeOperation = path.erase
          ? "destination-out"
          : "source-over";
        d.globalAlpha = path.opacity;
        d.strokeStyle = path.color;
        d.lineWidth =
          Math.max(1, (path.size * w) / 1400) * (path.erase ? 1.08 : 1);
        d.lineCap = "round";
        d.lineJoin = "round";
        const pts = path.points;
        d.beginPath();
        d.moveTo(pts[0][0] * w, pts[0][1] * h);
        if (pts.length === 1) d.lineTo(pts[0][0] * w + 0.01, pts[0][1] * h);
        else
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i][0] * w + pts[i + 1][0] * w) / 2,
              my = (pts[i][1] * h + pts[i + 1][1] * h) / 2;
            d.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
          }
        if (pts.length > 1) d.lineTo(pts.at(-1)[0] * w, pts.at(-1)[1] * h);
        d.stroke();
        d.restore();
      });
      c.drawImage(off, 0, 0);
    } else {
      c.translate(l.x * w, l.y * h);
      c.rotate(((l.rotation || 0) * Math.PI) / 180);
      if (l.type === "text") drawText(l, c, w, h);
      else if (l.type === "shape") drawShape(l, c, w, h);
      else if (l.type === "image") {
        const img = cachedImage(l);
        if (img.complete || img instanceof HTMLCanvasElement)
          c.drawImage(
            img,
            (-l.width * w) / 2,
            (-l.height * h) / 2,
            l.width * w,
            l.height * h,
          );
      }
    }
    c.restore();
  });
}
const coreRenderToCanvas = renderToCanvas;
renderToCanvas = function (target, options = {}) {
  const out = coreRenderToCanvas(target, options);
  if (out) renderLayers(target, !!options.original);
  return out;
};
function layerBounds(l) {
  if (l.type === "text") {
    const m = textMetrics(
      l,
      document.createElement("canvas").getContext("2d"),
      900,
    );
    return {
      x: l.x - m.width / 1800,
      y: l.y - m.height / 1800,
      w: m.width / 900,
      h: m.height / 900,
    };
  }
  return {
    x: l.x - l.width / 2,
    y: l.y - l.height / 2,
    w: l.width,
    h: l.height,
  };
}
function updateSelectionUI() {
  const box = $("#selectionBox"),
    l = selected();
  if (!l || l.type === "drawing" || state.tool === "crop" || comparing) {
    box.classList.remove("active");
    return;
  }
  const b = layerBounds(l);
  box.classList.add("active");
  box.style.left = b.x * 100 + "%";
  box.style.top = b.y * 100 + "%";
  box.style.width = Math.max(0.006, b.w * 100) + "%";
  box.style.height = Math.max(0.006, b.h * 100) + "%";
  box.style.transform = `rotate(${l.rotation || 0}deg)`;
}
const coreUpdateCanvasSize = updateCanvasSize;
updateCanvasSize = function () {
  coreUpdateCanvasSize();
  $("#canvasShell").style.transform =
    `translate(${state.pan.x}px,${state.pan.y}px)`;
  updateSelectionUI();
  drawObjectOverlay();
};
function selectLayer(id, refresh = true) {
  state.selectedLayer = id;
  if (refresh) renderPanel();
  updateSelectionUI();
}
function addText() {
  const l = {
    ...baseLayer("text", "Text"),
    text: "",
    font: "Inter, sans-serif",
    fontSize: 74,
    bold: false,
    italic: false,
    align: "center",
    color: "#ffffff",
    letterSpacing: 0,
    lineHeight: 1.2,
    shadow: false,
    background: false,
    backgroundColor: "#000000aa",
  };
  state.layers.push(l);
  state.selectedLayer = l.id;
  state.tool = "text";
  syncTools();
  pushHistory("Add text");
  renderPanel();
  scheduleRender();
  setTimeout(() => $("#textContent")?.focus(), 30);
  return l;
}
function addShape(shape) {
  const l = {
    ...baseLayer("shape", shape === "ellipse" ? "Circle" : "Rectangle"),
    shape,
    fill: "#000000",
    stroke: "#000000",
    strokeWidth: 0,
    width: shape === "ellipse" ? 0.22 * (canvas.height / canvas.width) : 0.3,
    height: 0.22,
  };
  state.layers.push(l);
  state.selectedLayer = l.id;
  state.tool = "draw";
  syncTools();
  pushHistory(l.name);
  renderPanel();
  scheduleRender();
  return l;
}
function deleteLayer(id = state.selectedLayer) {
  const i = state.layers.findIndex((l) => l.id === id);
  if (i < 0) return;
  state.layers.splice(i, 1);
  state.selectedLayer = null;
  pushHistory("Delete layer");
  renderPanel();
  scheduleRender();
}
function duplicateLayer(id = state.selectedLayer) {
  const l = state.layers.find((x) => x.id === id);
  if (!l) return;
  const copy = JSON.parse(JSON.stringify(l));
  copy.id = uid();
  copy.name += " copy";
  copy.x = clamp(copy.x + 0.035, 0, 1);
  copy.y = clamp(copy.y + 0.035, 0, 1);
  state.layers.push(copy);
  state.selectedLayer = copy.id;
  if (copy.type === "image") {
    const img = imageCache.get(l.id);
    if (img) imageCache.set(copy.id, img);
  }
  pushHistory("Duplicate layer");
  renderPanel();
  scheduleRender();
}
function reorderLayer(action) {
  const i = state.layers.findIndex((l) => l.id === state.selectedLayer);
  if (i < 0) return;
  const [l] = state.layers.splice(i, 1),
    n =
      action === "front"
        ? state.layers.length
        : action === "back"
          ? 0
          : clamp(i + (action === "forward" ? 1 : -1), 0, state.layers.length);
  state.layers.splice(n, 0, l);
  pushHistory("Order layer");
  renderPanel();
  scheduleRender();
}
function layerRange(key, label, min, max, step, value) {
  return `<div class="control"><div class="control-label"><label>${label}</label><output class="control-value" data-layer-value="${key}">${key === "opacity" ? Math.round(value * 100) + "%" : value}</output></div><input type="range" data-layer="${key}" min="${min}" max="${max}" step="${step}" value="${value}" style="--fill:${((value - min) / (max - min)) * 100}%"></div>`;
}
function layerCommon(l) {
  return `<section class="panel-section"><h3 class="section-title">Layer</h3>${layerRange("opacity", "Opacity", 0, 1, 0.01, l.opacity)}<select class="select-field" data-layer="blend" aria-label="Blend mode">${[
    ["source-over", "Normal"],
    ["multiply", "Multiply"],
    ["screen", "Screen"],
    ["overlay", "Overlay"],
    ["darken", "Darken"],
    ["lighten", "Lighten"],
    ["difference", "Difference"],
  ]
    .map(
      ([v, n]) =>
        `<option value="${v}" ${l.blend === v ? "selected" : ""}>${n}</option>`,
    )
    .join(
      "",
    )}</select>${l.type === "drawing" ? "" : layerRange("rotation", "Rotation", -180, 180, 1, l.rotation || 0)}<div class="layer-actions"><button class="btn small" data-layer-action="backward" title="Send backward">↓</button><button class="btn small" data-layer-action="forward" title="Bring forward">↑</button><button class="btn small" data-layer-action="duplicate" title="Duplicate">${icon("copy")}</button><button class="btn small" data-layer-action="delete" title="Delete">${icon("trash")}</button></div></section>`;
}
function bindLayerControls() {
  $$("[data-layer]").forEach((el) => {
    const update = () => {
      const l = selected();
      if (!l) return;
      const key = el.dataset.layer;
      l[key] = el.type === "range" ? +el.value : el.value;
      if (el.type === "range") {
        el.style.setProperty(
          "--fill",
          ((el.value - el.min) / (el.max - el.min)) * 100 + "%",
        );
        const out = document.querySelector(`[data-layer-value="${key}"]`);
        if (out)
          out.textContent =
            key === "opacity" ? Math.round(el.value * 100) + "%" : el.value;
      }
      scheduleRender();
    };
    el.oninput = update;
    el.onchange = () => {
      update();
      pushHistory("Layer edit");
    };
  });
  $$("[data-layer-action]").forEach(
    (b) =>
      (b.onclick = () => {
        const a = b.dataset.layerAction;
        if (a === "delete") deleteLayer();
        else if (a === "duplicate") duplicateLayer();
        else reorderLayer(a);
      }),
  );
}
function renderFiltersPanel() {
  $("#panelTitle").textContent = "Filters";
  $("#panelSubtitle").textContent = "";
  $("#panelBody").innerHTML =
    `<div class="filter-search">${icon("search")}<input id="filterSearch" placeholder="Filter" aria-label="Filter looks"></div><div class="filter-grid">${FILTERS.map((f) => `<button class="filter-card ${state.filter === f.name ? "active" : ""}" data-filter="${esc(f.name)}"><canvas width="140" height="90" data-filter-thumb="${esc(f.name)}"></canvas><span>${esc(f.name)}</span></button>`).join("")}</div><div class="custom-preset"><button class="btn" id="savePreset">Save look</button><button class="btn" id="applyPreset">Apply look</button><button class="btn icon-only" id="deletePreset" title="Delete saved look">${icon("trash")}</button></div>`;
  $$("[data-filter]").forEach(
    (b) => (b.onclick = () => applyFilter(b.dataset.filter)),
  );
  $("#filterSearch").oninput = (e) =>
    $$("[data-filter]").forEach(
      (b) =>
        (b.style.display = b.dataset.filter
          .toLowerCase()
          .includes(e.target.value.toLowerCase())
          ? ""
          : "none"),
    );
  $$("[data-filter-thumb]").forEach((c) =>
    drawFilterThumb(c, c.dataset.filterThumb),
  );
  $("#savePreset").onclick = savePreset;
  $("#applyPreset").onclick = applyPreset;
  $("#deletePreset").onclick = deletePreset;
}
function addAdvancedControls() {
  const reset = $("#resetAdjustments");
  if (!reset) return;
  const advanced = ADJUSTMENT_GROUPS.find((group) => group.id === "advanced");
  reset.insertAdjacentHTML(
    "beforebegin",
    `<section class="panel-section advanced always-open"><h3 class="section-title">${advanced.title}</h3>${advanced.controls.map((control) => range(...control)).join("")}</section>`,
  );
  $$(".advanced [data-adj]").forEach((input) => {
    input.oninput = () => {
      const key = input.dataset.adj;
      state.adj[key] = +input.value;
      $("#value-" + key).textContent = input.value;
      input.style.setProperty(
        "--fill",
        ((input.value - input.min) / (input.max - input.min)) * 100 + "%",
      );
      state.filter = "Custom";
      scheduleRender();
    };
    input.onchange = () => pushHistory("Advanced adjustment");
  });
}
function shapeControls(l) {
  return `<section class="panel-section"><h3 class="section-title">${l.shape === "ellipse" ? "Circle" : "Rectangle"}</h3><div class="swatch-row"><span>Fill</span><input type="color" id="shapeFill" value="${l.fill}"></div><div class="swatch-row"><span>Stroke</span><input type="color" id="shapeStroke" value="${l.stroke}"></div>${layerRange("strokeWidth", "Stroke", 0, 30, 1, l.strokeWidth)}${layerRange("width", "Width", 0.03, 0.95, 0.01, l.width)}${layerRange("height", "Height", 0.03, 0.95, 0.01, l.height)}</section>${layerCommon(l)}`;
}
function bindShapeColors(l) {
  [
    ["shapeFill", "fill"],
    ["shapeStroke", "stroke"],
  ].forEach(([id, key]) => {
    const el = $("#" + id);
    if (!el) return;
    el.oninput = (e) => {
      l[key] = e.target.value;
      scheduleRender();
    };
    el.onchange = () => pushHistory("Shape color");
  });
}
function renderDrawPanel() {
  const l = selected(),
    shape = l?.type === "shape" ? l : null;
  $("#panelTitle").textContent = "Draw";
  $("#panelSubtitle").textContent = "";
  $("#panelBody").innerHTML =
    `<div class="tool-options"><button class="btn ${brush.mode === "brush" ? "active" : ""}" data-brush-mode="brush">${icon("brush")}Brush</button><button class="btn ${brush.mode === "eraser" ? "active" : ""}" data-brush-mode="eraser">Eraser</button></div><div class="swatch-row"><span>Color</span><input type="color" id="brushColor" value="${brush.color}"></div><div class="control"><div class="control-label"><label>Size</label><output id="brushSizeValue" class="control-value">${brush.size}</output></div><input id="brushSize" type="range" min="2" max="160" value="${brush.size}" style="--fill:${((brush.size - 2) / 158) * 100}%"></div><div class="control"><div class="control-label"><label>Opacity</label><output id="brushOpacityValue" class="control-value">${brush.opacity}%</output></div><input id="brushOpacity" type="range" min="5" max="100" value="${brush.opacity}" style="--fill:${((brush.opacity - 5) / 95) * 100}%"></div><section class="panel-section"><h3 class="section-title">Shapes</h3><div class="tool-options"><button class="btn" id="drawCircle">Circle</button><button class="btn" id="drawRectangle">Rectangle</button></div></section>${shape ? shapeControls(shape) : ""}<button class="btn full" id="clearDrawings">Clear drawings</button>`;
  $$("[data-brush-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        brush.mode = b.dataset.brushMode;
        state.selectedLayer = null;
        renderDrawPanel();
      }),
  );
  $("#brushColor").oninput = (e) => (brush.color = e.target.value);
  $("#brushSize").oninput = (e) => {
    brush.size = +e.target.value;
    $("#brushSizeValue").textContent = brush.size;
    e.target.style.setProperty("--fill", ((brush.size - 2) / 158) * 100 + "%");
  };
  $("#brushOpacity").oninput = (e) => {
    brush.opacity = +e.target.value;
    $("#brushOpacityValue").textContent = brush.opacity + "%";
    e.target.style.setProperty(
      "--fill",
      ((brush.opacity - 5) / 95) * 100 + "%",
    );
  };
  $("#drawCircle").onclick = () => addShape("ellipse");
  $("#drawRectangle").onclick = () => addShape("rectangle");
  $("#clearDrawings").onclick = () => {
    state.layers = state.layers.filter((l) => l.type !== "drawing");
    state.selectedLayer = null;
    pushHistory("Clear drawings");
    renderPanel();
    scheduleRender();
  };
  if (shape) {
    bindShapeColors(shape);
    bindLayerControls();
  }
}
function renderTextPanel() {
  let l = selected();
  if (!l || l.type !== "text") l = null;
  $("#panelTitle").textContent = "Text";
  $("#panelSubtitle").textContent = "";
  $("#panelBody").innerHTML =
    `<button class="btn accent full" id="addText">${icon("plus")}Add text</button>${l ? `<section class="panel-section text-fields"><textarea class="text-area" id="textContent" aria-label="Text">${esc(l.text)}</textarea><select class="select-field" id="textFont" aria-label="Font">${["Inter, sans-serif", "Georgia, serif", "Arial, sans-serif", "Courier New, monospace", "Trebuchet MS, sans-serif"].map((f) => `<option ${l.font === f ? "selected" : ""}>${f}</option>`).join("")}</select>${layerRange("fontSize", "Size", 12, 180, 1, l.fontSize)}<div class="toggle-row"><span>Bold</span><button class="toggle ${l.bold ? "on" : ""}" data-text-toggle="bold"></button></div><div class="toggle-row"><span>Italic</span><button class="toggle ${l.italic ? "on" : ""}" data-text-toggle="italic"></button></div><div class="align-buttons">${["left", "center", "right"].map((a) => `<button data-align="${a}" class="${l.align === a ? "active" : ""}" title="${a} align">${a === "center" ? "≣" : "≡"}</button>`).join("")}</div><div class="swatch-row"><span>Color</span><input type="color" id="textColor" value="${l.color}"></div>${layerRange("letterSpacing", "Spacing", -5, 30, 1, l.letterSpacing)}${layerRange("lineHeight", "Line height", 0.8, 2, 0.05, l.lineHeight)}<div class="toggle-row"><span>Shadow</span><button class="toggle ${l.shadow ? "on" : ""}" data-text-toggle="shadow"></button></div><div class="toggle-row"><span>Background</span><button class="toggle ${l.background ? "on" : ""}" data-text-toggle="background"></button></div></section>${layerCommon(l)}` : ""}`;
  $("#addText").onclick = addText;
  if (!l) return;
  $("#textContent").oninput = (e) => {
    l.text = e.target.value;
    scheduleRender();
  };
  $("#textContent").onchange = () => pushHistory("Edit text");
  $("#textFont").onchange = (e) => {
    l.font = e.target.value;
    pushHistory("Font");
    scheduleRender();
  };
  $("#textColor").oninput = (e) => {
    l.color = e.target.value;
    scheduleRender();
  };
  $("#textColor").onchange = () => pushHistory("Text color");
  $$("[data-text-toggle]").forEach(
    (b) =>
      (b.onclick = () => {
        l[b.dataset.textToggle] = !l[b.dataset.textToggle];
        pushHistory("Text style");
        renderTextPanel();
        scheduleRender();
      }),
  );
  $$("[data-align]").forEach(
    (b) =>
      (b.onclick = () => {
        l.align = b.dataset.align;
        pushHistory("Text align");
        renderTextPanel();
        scheduleRender();
      }),
  );
  bindLayerControls();
}
function renderLayersPanel() {
  $("#panelTitle").textContent = "Layers";
  $("#panelSubtitle").textContent = state.layers.length || "";
  $("#panelBody").innerHTML = `<div class="layer-list">${[...state.layers]
    .reverse()
    .map(
      (l) =>
        `<div class="layer-row ${l.id === state.selectedLayer ? "selected" : ""}" data-layer-id="${l.id}"><div class="layer-thumb">${l.type === "text" ? "T" : l.type === "drawing" ? "✎" : l.type === "image" ? "Obj" : "□"}</div><div class="layer-meta"><strong>${esc(l.name)}</strong></div><button class="layer-action ${l.visible ? "" : "off"}" data-visibility="${l.id}" title="Visibility">${icon("eye")}</button><button class="layer-action ${l.locked ? "" : "off"}" data-lock="${l.id}" title="Lock">${icon("lock")}</button></div>`,
    )
    .join(
      "",
    )}<div class="layer-row layer-base"><div class="layer-thumb">▧</div><div class="layer-meta"><strong>${esc(state.fileName)}</strong></div></div></div>${selected() ? `${layerCommon(selected())}<button class="btn full danger" id="deleteSelected">Delete layer</button>` : ""}`;
  $$("[data-layer-id]").forEach(
    (row) =>
      (row.onclick = (e) => {
        if (!e.target.closest("button")) selectLayer(row.dataset.layerId);
      }),
  );
  $$("[data-visibility]").forEach(
    (b) =>
      (b.onclick = () => {
        const l = state.layers.find((x) => x.id === b.dataset.visibility);
        l.visible = !l.visible;
        pushHistory("Visibility");
        renderLayersPanel();
        scheduleRender();
      }),
  );
  $$("[data-lock]").forEach(
    (b) =>
      (b.onclick = () => {
        const l = state.layers.find((x) => x.id === b.dataset.lock);
        l.locked = !l.locked;
        pushHistory("Lock");
        renderLayersPanel();
      }),
  );
  if ($("#deleteSelected")) $("#deleteSelected").onclick = () => deleteLayer();
  bindLayerControls();
}
const coreRenderPanel = renderPanel;
renderPanel = function () {
  if (!source) {
    $("#panelTitle").textContent = "";
    $("#panelSubtitle").textContent = "";
    $("#panelBody").innerHTML = "";
    return;
  }
  if (state.tool === "draw") renderDrawPanel();
  else if (state.tool === "text") renderTextPanel();
  else if (state.tool === "layers") renderLayersPanel();
  else if (state.tool === "object") renderObjectPanel();
  else {
    coreRenderPanel();
    if (state.tool === "adjust") addAdvancedControls();
  }
  updateSelectionUI();
};
const coreSyncTools = syncTools;
syncTools = function () {
  coreSyncTools();
  $("#canvasShell").classList.toggle("drawing", state.tool === "draw");
  $("#canvasShell").classList.toggle("objecting", state.tool === "object");
  if (state.tool === "crop") {
    interactionMode = "select";
    updateModeButtons();
  }
  drawObjectOverlay();
  updateSelectionUI();
};
function sourcePoint(p) {
  const sw = source.naturalWidth,
    sh = source.naturalHeight,
    rot = ((state.rotation % 360) + 360) % 360,
    swapped = rot === 90 || rot === 270,
    fw = swapped ? sh : sw,
    fh = swapped ? sw : sh;
  let dx = (state.crop.x + p.x * state.crop.w) * fw - fw / 2,
    dy = (state.crop.y + p.y * state.crop.h) * fh - fh / 2,
    a = (-rot * Math.PI) / 180,
    cos = Math.cos(a),
    sin = Math.sin(a),
    x = dx * cos - dy * sin,
    y = dx * sin + dy * cos;
  if (state.flipH) x = -x;
  if (state.flipV) y = -y;
  return { x: Math.round(x + sw / 2), y: Math.round(y + sh / 2) };
}
function sourceWork() {
  const c = document.createElement("canvas");
  c.width = source.naturalWidth;
  c.height = source.naturalHeight;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(source, 0, 0);
  return { canvas: c, ctx: x, data: x.getImageData(0, 0, c.width, c.height) };
}
function maskStats(mask, w, h, seed = { x: 0, y: 0 }, mode = "click") {
  let count = 0,
    minX = w,
    minY = h,
    maxX = 0,
    maxY = 0;
  for (let i = 0; i < w * h; i++)
    if (mask[i] === 1) {
      count++;
      const x = i % w,
        y = Math.floor(i / w);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  return {
    mask,
    w,
    h,
    count,
    seed,
    bbox: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
    mode,
  };
}
function fillMaskHoles(mask, w, h, bbox) {
  const bw = bbox.w,
    bh = bbox.h;
  if (bw < 3 || bh < 3) return;
  const outside = new Uint8Array(bw * bh),
    stack = new Int32Array(bw * bh);
  let top = 0;
  const add = (x, y) => {
    const i = y * bw + x;
    if (!outside[i] && mask[(y + bbox.y) * w + x + bbox.x] !== 1) {
      outside[i] = 1;
      stack[top++] = i;
    }
  };
  for (let x = 0; x < bw; x++) {
    add(x, 0);
    add(x, bh - 1);
  }
  for (let y = 0; y < bh; y++) {
    add(0, y);
    add(bw - 1, y);
  }
  while (top) {
    const i = stack[--top],
      x = i % bw,
      y = Math.floor(i / bw);
    if (x > 0) add(x - 1, y);
    if (x < bw - 1) add(x + 1, y);
    if (y > 0) add(x, y - 1);
    if (y < bh - 1) add(x, y + 1);
  }
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      const i = y * bw + x;
      if (!outside[i]) mask[(y + bbox.y) * w + x + bbox.x] = 1;
    }
}
function refineMask(mask, w, h, bbox) {
  if (!bbox || bbox.w < 2) return mask;
  const copy = new Uint8ClampedArray(mask);
  for (let y = bbox.y; y < bbox.y + bbox.h; y++)
    for (let x = bbox.x; x < bbox.x + bbox.w; x++) {
      const i = y * w + x;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx,
            ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && copy[ny * w + nx] === 1)
            n++;
        }
      if (copy[i] !== 1 && n >= 6) mask[i] = 1;
      else if (copy[i] === 1 && n <= 1) mask[i] = 0;
    }
  fillMaskHoles(mask, w, h, bbox);
  return mask;
}
function makeMask(data, w, h, sx, sy, tolerance, contiguous) {
  const p = data.data,
    mask = new Uint8Array(w * h),
    start = sy * w + sx,
    si = start * 4,
    sr = p[si],
    sg = p[si + 1],
    sb = p[si + 2],
    seedLimit = Math.pow(tolerance * 2.5 + 8, 2),
    outerLimit = seedLimit * 1.65,
    localLimit = Math.pow(8 + tolerance * 0.38, 2),
    distSeed = (i) => {
      const j = i * 4;
      return (
        Math.pow(p[j] - sr, 2) +
        Math.pow(p[j + 1] - sg, 2) +
        Math.pow(p[j + 2] - sb, 2)
      );
    },
    dist = (a, b) => {
      const x = a * 4,
        y = b * 4;
      return (
        Math.pow(p[x] - p[y], 2) +
        Math.pow(p[x + 1] - p[y + 1], 2) +
        Math.pow(p[x + 2] - p[y + 2], 2)
      );
    },
    accept = (i) => p[i * 4 + 3] > 10 && distSeed(i) <= seedLimit;
  if (contiguous) {
    const stack = new Int32Array(w * h),
      parents = new Int32Array(w * h),
      seen = new Uint8Array(w * h);
    let top = 0;
    stack[top] = start;
    parents[top++] = -1;
    seen[start] = 1;
    while (top) {
      const at = --top,
        i = stack[at],
        parent = parents[at];
      if (distSeed(i) > outerLimit) continue;
      if (
        parent >= 0 &&
        dist(i, parent) > localLimit &&
        distSeed(i) > seedLimit * 0.45
      )
        continue;
      mask[i] = 1;
      const x = i % w,
        y = Math.floor(i / w);
      const push = (n) => {
        if (!seen[n]) {
          seen[n] = 1;
          stack[top] = n;
          parents[top++] = i;
        }
      };
      if (x > 0) push(i - 1);
      if (x < w - 1) push(i + 1);
      if (y > 0) push(i - w);
      if (y < h - 1) push(i + w);
    }
  } else for (let i = 0; i < w * h; i++) if (accept(i)) mask[i] = 1;
  let sel = maskStats(mask, w, h, { x: sx, y: sy });
  if (!sel.count) return sel;
  refineMask(mask, w, h, sel.bbox);
  return maskStats(mask, w, h, { x: sx, y: sy });
}
function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (
      a.y > y !== b.y > y &&
      x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}
function median(values) {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}
function selectCircle(start, end) {
  if (!source) return;
  const cx = (start.x + end.x) / 2,
    cy = (start.y + end.y) / 2,
    rx = Math.abs(end.x - start.x) / 2,
    ry = Math.abs(end.y - start.y) / 2;
  if (rx < 0.015 || ry < 0.015) return;
  const poly = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    poly.push(
      sourcePoint({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }),
    );
  }
  const center = poly.reduce(
      (a, p) => ({ x: a.x + p.x / 64, y: a.y + p.y / 64 }),
      { x: 0, y: 0 },
    ),
    outer = poly.map((p) => ({
      x: center.x + (p.x - center.x) * 1.09,
      y: center.y + (p.y - center.y) * 1.09,
    })),
    w = source.naturalWidth,
    h = source.naturalHeight,
    minX = clamp(Math.floor(Math.min(...outer.map((p) => p.x))) - 2, 0, w - 1),
    maxX = clamp(Math.ceil(Math.max(...outer.map((p) => p.x))) + 2, 0, w - 1),
    minY = clamp(Math.floor(Math.min(...outer.map((p) => p.y))) - 2, 0, h - 1),
    maxY = clamp(Math.ceil(Math.max(...outer.map((p) => p.y))) + 2, 0, h - 1),
    work = sourceWork(),
    p = work.data.data,
    inside = new Uint8Array(w * h),
    ringR = [],
    ringG = [],
    ringB = [];
  let insideCount = 0;
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const i = y * w + x,
        inner = pointInPolygon(x, y, poly),
        out = pointInPolygon(x, y, outer);
      if (inner) {
        inside[i] = 1;
        insideCount++;
      }
      if (out && !inner) {
        const j = i * 4;
        ringR.push(p[j]);
        ringG.push(p[j + 1]);
        ringB.push(p[j + 2]);
      }
    }
  if (!insideCount) return;
  const br = median(ringR),
    bg = median(ringG),
    bb = median(ringB),
    ringVariance = ringR.map((v, i) =>
      Math.sqrt(
        Math.pow(v - br, 2) +
          Math.pow(ringG[i] - bg, 2) +
          Math.pow(ringB[i] - bb, 2),
      ),
    ),
    threshold = Math.max(
      18,
      objectSettings.tolerance * 1.15 + 10 + median(ringVariance) * 1.4,
    ),
    candidate = new Uint8Array(w * h);
  let candidateCount = 0;
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const i = y * w + x;
      if (!inside[i]) continue;
      const j = i * 4,
        d = Math.sqrt(
          Math.pow(p[j] - br, 2) +
            Math.pow(p[j + 1] - bg, 2) +
            Math.pow(p[j + 2] - bb, 2),
        );
      if (d > threshold) {
        candidate[i] = 1;
        candidateCount++;
      }
    }
  if (candidateCount < 12 || candidateCount > insideCount * 0.96)
    for (let i = 0; i < w * h; i++) candidate[i] = inside[i];
  let rough = maskStats(
    candidate,
    w,
    h,
    { x: Math.round(center.x), y: Math.round(center.y) },
    "circle",
  );
  refineMask(candidate, w, h, rough.bbox);
  objectSelection = maskStats(
    candidate,
    w,
    h,
    { x: Math.round(center.x), y: Math.round(center.y) },
    "circle",
  );
  renderObjectPanel();
  drawObjectOverlay();
}
function selectSeed(x, y, combine = null) {
  if (
    !source ||
    x < 0 ||
    y < 0 ||
    x >= source.naturalWidth ||
    y >= source.naturalHeight
  )
    return;
  const work = sourceWork(),
    next = makeMask(
      work.data,
      work.canvas.width,
      work.canvas.height,
      x,
      y,
      objectSettings.tolerance,
      objectSettings.contiguous,
    );
  if (
    combine &&
    objectSelection &&
    objectSelection.w === next.w &&
    objectSelection.h === next.h
  ) {
    for (let i = 0; i < next.mask.length; i++) {
      if (
        combine === "add" &&
        (objectSelection.mask[i] === 1 || next.mask[i] === 1)
      )
        next.mask[i] = 1;
      else if (combine === "subtract")
        next.mask[i] =
          objectSelection.mask[i] === 1 && next.mask[i] !== 1 ? 1 : 0;
      else if (objectSelection.mask[i] !== 1) next.mask[i] = 0;
    }
    objectSelection = maskStats(
      next.mask,
      next.w,
      next.h,
      objectSelection.seed,
      "click",
    );
  } else objectSelection = next;
  renderObjectPanel();
  drawObjectOverlay();
}
function drawObjectOverlay() {
  const out = $("#objectCanvas");
  if (!out) return;
  const ox = out.getContext("2d");
  ox.clearRect(0, 0, out.width, out.height);
  if (outlineDrag && state.tool === "object") {
    out.width = canvas.width;
    out.height = canvas.height;
    const a = outlineDrag.start,
      b = outlineDrag.current,
      x = ((a.x + b.x) / 2) * out.width,
      y = ((a.y + b.y) / 2) * out.height,
      rx = (Math.abs(b.x - a.x) / 2) * out.width,
      ry = (Math.abs(b.y - a.y) / 2) * out.height;
    ox.save();
    ox.beginPath();
    ox.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ox.strokeStyle = "#152c50aa";
    ox.lineWidth = 4;
    ox.stroke();
    ox.strokeStyle = "#fff";
    ox.lineWidth = 1.5;
    ox.stroke();
    ox.restore();
  }
  if (!objectSelection || state.tool !== "object" || comparing || objectEditing)
    return;
  const sel = objectSelection,
    w = sel.w,
    h = sel.h,
    maskCanvas = document.createElement("canvas");
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mc = maskCanvas.getContext("2d"),
    im = mc.createImageData(w, h),
    p = im.data;
  for (let i = 0; i < w * h; i++)
    if (sel.mask[i] === 1) {
      const j = i * 4,
        x = i % w,
        y = Math.floor(i / w),
        edge =
          x === 0 ||
          y === 0 ||
          x === w - 1 ||
          y === h - 1 ||
          sel.mask[i - 1] !== 1 ||
          sel.mask[i + 1] !== 1 ||
          sel.mask[i - w] !== 1 ||
          sel.mask[i + w] !== 1;
      p[j] = edge ? 255 : 75;
      p[j + 1] = edge ? 255 : 160;
      p[j + 2] = edge ? 255 : 230;
      p[j + 3] = edge ? 220 : 72;
    }
  mc.putImageData(im, 0, 0);
  const rot = ((state.rotation % 360) + 360) % 360,
    swapped = rot === 90 || rot === 270,
    fw = swapped ? h : w,
    fh = swapped ? w : h,
    scale = Math.min(
      canvas.width / (state.crop.w * fw),
      canvas.height / (state.crop.h * fh),
    ),
    bw = Math.max(1, Math.round(fw * scale)),
    bh = Math.max(1, Math.round(fh * scale)),
    base = document.createElement("canvas");
  base.width = bw;
  base.height = bh;
  const b = base.getContext("2d");
  b.save();
  b.translate(bw / 2, bh / 2);
  b.rotate((rot * Math.PI) / 180);
  b.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  b.drawImage(
    maskCanvas,
    (-w * scale) / 2,
    (-h * scale) / 2,
    w * scale,
    h * scale,
  );
  b.restore();
  out.width = canvas.width;
  out.height = canvas.height;
  ox.drawImage(
    base,
    Math.round(state.crop.x * bw),
    Math.round(state.crop.y * bh),
    Math.round(state.crop.w * bw),
    Math.round(state.crop.h * bh),
    0,
    0,
    out.width,
    out.height,
  );
}
async function commitSource(
  c,
  label,
  keepSelection = false,
  beforePush = null,
) {
  const data = c.toDataURL("image/png");
  source = await readImage(data);
  sourceVersion = uid();
  sourceVersions.set(sourceVersion, data);
  if (!keepSelection) objectSelection = null;
  if (beforePush) beforePush();
  pushHistory(label);
  if (typeof objectEditing === "undefined" || !objectEditing) renderPanel();
  scheduleRender();
}
function rgbHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2,
    d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslRgb(h, s, l) {
  h = (h + 1) % 1;
  if (!s) {
    const v = l * 255;
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s,
    p = 2 * l - q,
    f = (t) => {
      t = (t + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 0.5) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
function expandSelection(sel, radius = 2) {
  const mask = new Uint8Array(sel.mask.length);
  let minX = sel.w,
    minY = sel.h,
    maxX = 0,
    maxY = 0,
    count = 0;
  for (let y = sel.bbox.y; y < sel.bbox.y + sel.bbox.h; y++)
    for (let x = sel.bbox.x; x < sel.bbox.x + sel.bbox.w; x++) {
      if (sel.mask[y * sel.w + x] !== 1) continue;
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= sel.w || ny >= sel.h) continue;
          mask[ny * sel.w + nx] = 1;
        }
    }
  for (let y = 0; y < sel.h; y++)
    for (let x = 0; x < sel.w; x++)
      if (mask[y * sel.w + x]) {
        count++;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
  return {
    ...sel,
    mask,
    count,
    bbox: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
  };
}
async function recolorObject() {
  if (!objectSelection) return;
  const work = sourceWork(),
    p = work.data.data,
    sel = expandSelection(objectSelection, 1);
  for (let i = 0; i < sel.w * sel.h; i++)
    if (sel.mask[i] === 1) {
      const j = i * 4,
        [h, s, l] = rgbHsl(p[j], p[j + 1], p[j + 2]),
        rgb = hslRgb(
          h + objectSettings.hue / 360,
          clamp((s * objectSettings.saturation) / 100, 0, 1),
          clamp(l + objectSettings.lightness / 200, 0, 1),
        );
      p[j] = rgb[0];
      p[j + 1] = rgb[1];
      p[j + 2] = rgb[2];
    }
  work.ctx.putImageData(work.data, 0, 0);
  await commitSource(work.canvas, "Recolor object", true);
}
function inpaint(work, sel) {
  const { ctx, data } = work,
    p = data.data,
    w = work.canvas.width,
    h = work.canvas.height,
    pad = 12,
    b = sel.bbox,
    x0 = Math.max(0, b.x - pad),
    y0 = Math.max(0, b.y - pad),
    x1 = Math.min(w, b.x + b.w + pad),
    y1 = Math.min(h, b.y + b.h + pad),
    rw = x1 - x0,
    rh = y1 - y0,
    region = new Uint8ClampedArray(rw * rh * 4),
    m = new Uint8Array(rw * rh);
  let ar = 0,
    ag = 0,
    ab = 0,
    n = 0;
  for (let y = 0; y < rh; y++)
    for (let x = 0; x < rw; x++) {
      const si = (y + y0) * w + x + x0,
        di = y * rw + x,
        j = di * 4,
        sj = si * 4;
      m[di] = sel.mask[si] === 1 ? 1 : 0;
      region[j] = p[sj];
      region[j + 1] = p[sj + 1];
      region[j + 2] = p[sj + 2];
      region[j + 3] = 255;
      if (!m[di]) {
        ar += p[sj];
        ag += p[sj + 1];
        ab += p[sj + 2];
        n++;
      }
    }
  if (!n) return;
  ar /= n;
  ag /= n;
  ab /= n;
  for (let i = 0; i < rw * rh; i++)
    if (m[i]) {
      const j = i * 4;
      region[j] = ar;
      region[j + 1] = ag;
      region[j + 2] = ab;
    }
  const passes = Math.min(36, Math.max(10, Math.ceil(Math.max(b.w, b.h) / 3)));
  for (let pass = 0; pass < passes; pass++) {
    const prev = new Uint8ClampedArray(region);
    for (let y = 1; y < rh - 1; y++)
      for (let x = 1; x < rw - 1; x++) {
        const i = y * rw + x;
        if (!m[i]) continue;
        const j = i * 4;
        for (let ch = 0; ch < 3; ch++) {
          const k = j + ch;
          region[k] =
            (prev[k - 4] +
              prev[k + 4] +
              prev[k - rw * 4] +
              prev[k + rw * 4] +
              prev[k - rw * 4 - 4] +
              prev[k - rw * 4 + 4] +
              prev[k + rw * 4 - 4] +
              prev[k + rw * 4 + 4]) /
            8;
        }
      }
  }
  for (let y = 0; y < rh; y++)
    for (let x = 0; x < rw; x++) {
      const si = (y + y0) * w + x + x0,
        di = y * rw + x;
      if (!m[di]) continue;
      const sj = si * 4,
        dj = di * 4;
      p[sj] = region[dj];
      p[sj + 1] = region[dj + 1];
      p[sj + 2] = region[dj + 2];
    }
  ctx.putImageData(data, 0, 0);
}
function extractObjectLayer(sel = objectSelection) {
  const work = sourceWork(),
    p = work.data.data;
  for (let i = 0; i < sel.w * sel.h; i++)
    if (sel.mask[i] !== 1) p[i * 4 + 3] = 0;
  work.ctx.putImageData(work.data, 0, 0);
  const rot = ((state.rotation % 360) + 360) % 360,
    swapped = rot === 90 || rot === 270,
    fw = swapped ? sel.h : sel.w,
    fh = swapped ? sel.w : sel.h,
    base = document.createElement("canvas");
  base.width = fw;
  base.height = fh;
  const b = base.getContext("2d");
  b.save();
  b.translate(fw / 2, fh / 2);
  b.rotate((rot * Math.PI) / 180);
  b.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  b.drawImage(work.canvas, -sel.w / 2, -sel.h / 2);
  b.restore();
  const ow = Math.max(1, Math.round(state.crop.w * fw)),
    oh = Math.max(1, Math.round(state.crop.h * fh)),
    out = document.createElement("canvas");
  out.width = ow;
  out.height = oh;
  out
    .getContext("2d")
    .drawImage(
      base,
      Math.round(state.crop.x * fw),
      Math.round(state.crop.y * fh),
      ow,
      oh,
      0,
      0,
      ow,
      oh,
    );
  const oc = out.getContext("2d"),
    p2 = oc.getImageData(0, 0, ow, oh).data;
  let minX = ow,
    minY = oh,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < oh; y++)
    for (let x = 0; x < ow; x++)
      if (p2[(y * ow + x) * 4 + 3] > 0) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
  const bw = maxX - minX + 1,
    bh = maxY - minY + 1,
    cut = document.createElement("canvas");
  cut.width = bw;
  cut.height = bh;
  cut.getContext("2d").drawImage(out, minX, minY, bw, bh, 0, 0, bw, bh);
  const layer = {
    ...baseLayer("image", "Object"),
    src: cut.toDataURL("image/png"),
    x: (minX + bw / 2) / ow,
    y: (minY + bh / 2) / oh,
    width: bw / ow,
    height: bh / oh,
  };
  imageCache.set(layer.id, cut);
  return layer;
}
async function moveObject() {
  if (!objectSelection) return;
  const expanded = expandSelection(objectSelection, 2),
    layer = extractObjectLayer(expanded),
    work = sourceWork();
  inpaint(work, expanded);
  await commitSource(work.canvas, "Move object", false, () => {
    state.layers.push(layer);
    state.selectedLayer = layer.id;
  });
}
async function deleteObject() {
  if (!objectSelection) return;
  const expanded = expandSelection(objectSelection, 2),
    work = sourceWork();
  inpaint(work, expanded);
  await commitSource(work.canvas, "Delete object");
}
function objectRange(key, label, min, max) {
  return `<div class="control"><div class="control-label"><label>${label}</label><output class="control-value" id="object-${key}-value">${objectSettings[key]}</output></div><input type="range" data-object-setting="${key}" min="${min}" max="${max}" value="${objectSettings[key]}" style="--fill:${((objectSettings[key] - min) / (max - min)) * 100}%"></div>`;
}
function renderObjectPanel() {
  $("#panelTitle").textContent = "Object";
  $("#panelSubtitle").textContent = objectSelection
    ? objectSelection.count.toLocaleString() + " px"
    : "";
  $("#panelBody").innerHTML =
    `<div class="tool-options object-modes"><button class="btn ${objectSettings.mode === "click" ? "active" : ""}" data-object-mode="click">Click</button><button class="btn ${objectSettings.mode === "circle" ? "active" : ""}" data-object-mode="circle">Circle</button></div>${objectRange("tolerance", "Tolerance", 2, 100)}${objectSettings.mode === "click" ? `<div class="toggle-row"><span>Contiguous</span><button class="toggle ${objectSettings.contiguous ? "on" : ""}" id="objectContiguous"></button></div>` : ""}<section class="panel-section"><h3 class="section-title">Color</h3>${objectRange("hue", "Hue", -180, 180)}${objectRange("saturation", "Saturation", 0, 200)}${objectRange("lightness", "Lightness", -100, 100)}<button class="btn accent full" id="recolorObject" ${!objectSelection || !objectSelection.count ? "disabled" : ""}>Apply color</button></section><div class="tool-options"><button class="btn" id="moveObject" ${!objectSelection || !objectSelection.count ? "disabled" : ""}>Move to layer</button><button class="btn danger" id="deleteObject" ${!objectSelection || !objectSelection.count ? "disabled" : ""}>Delete</button></div><button class="btn full" id="clearObject" ${!objectSelection || !objectSelection.count ? "disabled" : ""}>Clear selection</button>`;
  $$("[data-object-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        objectSettings.mode = b.dataset.objectMode;
        outlineDrag = null;
        objectSelection = null;
        renderObjectPanel();
        drawObjectOverlay();
      }),
  );
  $$("[data-object-setting]").forEach((el) => {
    el.oninput = () => {
      const key = el.dataset.objectSetting;
      objectSettings[key] = +el.value;
      $(`#object-${key}-value`).textContent = el.value;
      el.style.setProperty(
        "--fill",
        ((el.value - el.min) / (el.max - el.min)) * 100 + "%",
      );
    };
    if (el.dataset.objectSetting === "tolerance")
      el.onchange = () => {
        if (objectSelection && objectSelection.mode !== "circle")
          selectSeed(objectSelection.seed.x, objectSelection.seed.y);
      };
  });
  if ($("#objectContiguous"))
    $("#objectContiguous").onclick = () => {
      objectSettings.contiguous = !objectSettings.contiguous;
      if (objectSelection && objectSelection.mode !== "circle")
        selectSeed(objectSelection.seed.x, objectSelection.seed.y);
      else renderObjectPanel();
    };
  $("#recolorObject").onclick = recolorObject;
  $("#moveObject").onclick = moveObject;
  $("#deleteObject").onclick = deleteObject;
  $("#clearObject").onclick = () => {
    objectSelection = null;
    renderObjectPanel();
    drawObjectOverlay();
  };
}
function captureCanvasPointer(e) {
  const shell = $("#canvasShell");
  try {
    shell.setPointerCapture?.(e.pointerId);
  } catch {}
}
function canvasPoint(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) / r.width,
    y: (e.clientY - r.top) / r.height,
  };
}
function hitLayer(p) {
  for (let i = state.layers.length - 1; i >= 0; i--) {
    const l = state.layers[i];
    if (!l.visible || l.type === "drawing") continue;
    const b = layerBounds(l);
    if (
      p.x >= b.x - 0.015 &&
      p.x <= b.x + b.w + 0.015 &&
      p.y >= b.y - 0.015 &&
      p.y <= b.y + b.h + 0.015
    )
      return l;
  }
  return null;
}
function updateModeButtons() {
  $("#selectMode").classList.toggle("active", interactionMode === "select");
  $("#panMode").classList.toggle("active", interactionMode === "pan");
  $("#canvasShell").classList.toggle(
    "panning",
    interactionMode === "pan" || spacePan,
  );
}
$("#selectMode").onclick = () => {
  interactionMode = "select";
  updateModeButtons();
};
$("#panMode").onclick = () => {
  interactionMode = "pan";
  updateModeButtons();
};
$("#closeInspector").onclick = () =>
  $("#inspector").classList.remove("mobile-open");
$("#canvasShell").addEventListener("pointerdown", (e) => {
  if (!source || state.tool === "crop" || e.target.closest(".crop-box")) return;
  const p = canvasPoint(e);
  if (interactionMode === "pan" || spacePan) {
    panDrag = { x: e.clientX, y: e.clientY, pan: { ...state.pan } };
    e.preventDefault();
    return;
  }
  const hit = hitLayer(p);
  if (state.tool === "object" && !(hit?.type === "image")) {
    if (objectSettings.mode === "circle") {
      outlineDrag = { start: p, current: p };
      objectSelection = null;
      renderObjectPanel();
      drawObjectOverlay();
      e.preventDefault();
      return;
    }
    const sp = sourcePoint(p);
    selectSeed(sp.x, sp.y, e.shiftKey ? "add" : e.altKey ? "subtract" : null);
    return;
  }
  if (hit && state.tool !== "draw") {
    selectLayer(hit.id, false);
    if (!hit.locked) layerDrag = { layer: hit, start: p, x: hit.x, y: hit.y };
    updateSelectionUI();
    return;
  }
  if (state.tool === "draw") {
    e.preventDefault();
    captureCanvasPointer(e);
    if (brush.mode === "eraser") {
      const l = [...state.layers]
        .reverse()
        .find((l) => l.type === "drawing" && l.visible && !l.locked);
      if (!l) return;
      stroke = {
        layer: l,
        path: {
          points: [[p.x, p.y]],
          size: brush.size,
          opacity: 1,
          color: "#000",
          erase: true,
        },
      };
    } else {
      const l = { ...baseLayer("drawing", "Brush"), paths: [] };
      state.layers.push(l);
      state.selectedLayer = l.id;
      stroke = {
        layer: l,
        path: {
          points: [[p.x, p.y]],
          size: brush.size,
          opacity: brush.opacity / 100,
          color: brush.color,
          erase: false,
        },
      };
      l.paths.push(stroke.path);
    }
    if (!stroke.layer.paths.includes(stroke.path))
      stroke.layer.paths.push(stroke.path);
    scheduleRender();
    return;
  }
  state.selectedLayer = null;
  updateSelectionUI();
});
addEventListener("pointermove", (e) => {
  if (outlineDrag) {
    outlineDrag.current = canvasPoint(e);
    drawObjectOverlay();
  }
  if (panDrag) {
    state.pan.x = panDrag.pan.x + e.clientX - panDrag.x;
    state.pan.y = panDrag.pan.y + e.clientY - panDrag.y;
    $("#canvasShell").style.transform =
      `translate(${state.pan.x}px,${state.pan.y}px)`;
  }
  if (layerDrag) {
    const p = canvasPoint(e);
    layerDrag.layer.x = clamp(layerDrag.x + p.x - layerDrag.start.x, 0, 1);
    layerDrag.layer.y = clamp(layerDrag.y + p.y - layerDrag.start.y, 0, 1);
    scheduleRender();
  }
  if (stroke) {
    const p = canvasPoint(e),
      pts = stroke.path.points,
      last = pts.at(-1);
    if (Math.hypot(p.x - last[0], p.y - last[1]) > 0.0015) {
      pts.push([clamp(p.x, -0.1, 1.1), clamp(p.y, -0.1, 1.1)]);
      scheduleRender();
    }
  }
});
addEventListener("pointerup", (e) => {
  if (outlineDrag) {
    const d = outlineDrag;
    outlineDrag = null;
    selectCircle(d.start, canvasPoint(e));
  }
  if (layerDrag) {
    layerDrag = null;
    pushHistory("Move layer");
  }
  if (stroke) {
    stroke = null;
    pushHistory("Brush stroke");
  }
  panDrag = null;
});
$("#stage").addEventListener(
  "wheel",
  (e) => {
    if (!source) return;
    e.preventDefault();
    state.zoom = clamp(state.zoom * (e.deltaY < 0 ? 1.1 : 0.9), 0.1, 8);
    updateCanvasSize();
  },
  { passive: false },
);
$("#zoomFit").addEventListener("click", () => {
  state.pan = { x: 0, y: 0 };
  updateCanvasSize();
});
function projectData() {
  return {
    version: 1,
    app: "Maverick",
    savedAt: new Date().toISOString(),
    photoId: state.photoId,
    source: source?.src,
    state: snapshot(),
  };
}
function dbOpen() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("maverick-photo", 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("projects"))
        db.createObjectStore("projects");
      if (!db.objectStoreNames.contains("recent"))
        db.createObjectStore("recent", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function recentThumbnail() {
  const thumbnail = document.createElement("canvas");
  renderToCanvas(thumbnail, { maxSize: 320 });
  return thumbnail.toDataURL("image/jpeg", 0.8);
}
function recentCard(record) {
  const date = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(record.updatedAt));
  return `<article class="recent-card"><button class="recent-open" data-recent-id="${esc(record.id)}"><img src="${record.thumbnail}" alt="" loading="lazy"><span class="recent-card-copy"><strong>${esc(record.name)}</strong><small>${esc(date)}</small><span>Edit again</span></span></button><button class="recent-delete" data-recent-delete="${esc(record.id)}" aria-label="Delete ${esc(record.name)}" title="Delete photo">${icon("trash")}</button></article>`;
}
function renderRecentPhotos(records) {
  const empty = $("#recentEmpty");
  if (empty) empty.hidden = !records.length || !!source;
  [$("#recentEmptyList"), $("#recentModalList")]
    .filter(Boolean)
    .forEach((grid) => {
      grid.innerHTML = records.length
        ? records.map(recentCard).join("")
        : '<p class="recent-none">No recent photos yet.</p>';
    });
}
async function getRecentPhotos() {
  const db = await dbOpen();
  try {
    const records = await new Promise((resolve, reject) => {
      const request = db.transaction("recent").objectStore("recent").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return records.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);
  } finally {
    db.close();
  }
}
async function storeRecentProject(db) {
  const data = projectData();
  const record = {
    id: state.photoId,
    name: state.fileName,
    updatedAt: Date.now(),
    thumbnail: recentThumbnail(),
    data,
  };
  const records = await new Promise((resolve, reject) => {
    const transaction = db.transaction("recent", "readwrite");
    const store = transaction.objectStore("recent");
    store.put(record);
    const request = store.getAll();
    let kept = [];
    request.onsuccess = () => {
      const sorted = request.result.sort((a, b) => b.updatedAt - a.updatedAt);
      kept = sorted.slice(0, 5);
      sorted.slice(5).forEach((item) => store.delete(item.id));
    };
    transaction.oncomplete = () => resolve(kept);
    transaction.onerror = () => reject(transaction.error);
  });
  renderRecentPhotos(records);
}
async function showRecentPhotos() {
  try {
    const records = await getRecentPhotos();
    showGeneric(
      "Recent photos",
      '<div class="recent-grid recent-modal-grid" id="recentModalList"></div>',
    );
    renderRecentPhotos(records);
  } catch {
    toast("Recent photos could not be opened");
  }
}
async function openRecentProject(id) {
  try {
    const db = await dbOpen();
    const record = await new Promise((resolve, reject) => {
      const request = db.transaction("recent").objectStore("recent").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (!record) return toast("That recent photo is no longer available");
    await applyProjectData(record.data);
    $("#genericModal").classList.remove("open");
    toast("Opened recent photo");
  } catch {
    toast("Recent photo could not be opened");
  }
}
async function deleteRecentProject(id) {
  try {
    const db = await dbOpen();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction("recent", "readwrite");
      transaction.objectStore("recent").delete(id);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
    const records = await getRecentPhotos();
    if (records.some((record) => record.id === id))
      throw new Error("Recent photo was not deleted");
    renderRecentPhotos(records);
    toast("Removed from recent photos");
  } catch {
    toast("Recent photo could not be deleted");
  }
}
async function refreshRecentPhotos() {
  try {
    renderRecentPhotos(await getRecentPhotos());
  } catch {
    $("#recentEmpty").hidden = true;
  }
}
document.addEventListener("click", (event) => {
  const remove = event.target.closest("[data-recent-delete]");
  if (remove) {
    event.preventDefault();
    event.stopPropagation();
    deleteRecentProject(remove.dataset.recentDelete);
    return;
  }
  const card = event.target.closest("[data-recent-id]");
  if (card) openRecentProject(card.dataset.recentId);
});
async function saveProject(notify = false) {
  if (!source) return false;
  if (typeof settleObjectColorEdit === "function")
    await settleObjectColorEdit();
  try {
    $("#saveLabel").textContent = "Saving";
    const db = await dbOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("projects", "readwrite");
      tx.objectStore("projects").put(projectData(), "current");
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    await storeRecentProject(db);
    db.close();
    $("#saveState").hidden = false;
    $("#saveLabel").textContent = "Saved";
    if (notify) toast("Saved");
    return true;
  } catch (e) {
    $("#saveLabel").textContent = "Not saved";
    return false;
  }
}
function scheduleAutosave() {
  if (!state.autoSave) return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => saveProject(false), 800);
}
async function restoreProject() {
  try {
    const db = await dbOpen(),
      data = await new Promise((resolve, reject) => {
        const r = db
          .transaction("projects")
          .objectStore("projects")
          .get("current");
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
    db.close();
    if (!data) return toast("No saved project");
    await applyProjectData(data);
  } catch (e) {
    toast("Project could not be opened");
  }
}
async function applyProjectData(data) {
  if (!data || data.app !== "Maverick" || !data.source || !data.state)
    throw new Error("Invalid project");
  await loadImage(data.source, data.state.fileName || "Untitled");
  const s = data.state;
  state.adj = { ...DEFAULTS, ...s.adj };
  state.rotation = s.rotation || 0;
  state.flipH = !!s.flipH;
  state.flipV = !!s.flipV;
  state.crop = s.crop || { x: 0, y: 0, w: 1, h: 1 };
  state.filter = s.filter || "Original";
  state.fileName = s.fileName || "Untitled";
  state.photoId = data.photoId || state.photoId;
  state.layers = s.layers || [];
  state.selectedLayer = s.selectedLayer || null;
  $("#fileName").value = state.fileName;
  history = [];
  historyIndex = -1;
  pushHistory("Open project");
  renderPanel();
  scheduleRender();
}
async function downloadProject() {
  if (!source) return;
  if (typeof settleObjectColorEdit === "function")
    await settleObjectColorEdit();
  const blob = new Blob([JSON.stringify(projectData())], {
      type: "application/json",
    }),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = cleanName(state.fileName) + ".maverick.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function importProjectFile(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = async () => {
    try {
      await applyProjectData(JSON.parse(r.result));
    } catch (e) {
      toast("Invalid project file");
    }
  };
  r.readAsText(file);
}
function savePreset() {
  if (!source) return;
  localStorage.setItem("maverick-preset", JSON.stringify(state.adj));
}
function applyPreset() {
  const raw = localStorage.getItem("maverick-preset");
  if (!raw) return;
  state.adj = { ...DEFAULTS, ...JSON.parse(raw) };
  state.filter = "Custom";
  pushHistory("Apply look");
  renderPanel();
  scheduleRender();
}
function deletePreset() {
  localStorage.removeItem("maverick-preset");
}
function showGeneric(title, html) {
  $("#genericTitle").textContent = title;
  $("#genericBody").innerHTML = html;
  $("#genericModal").classList.add("open");
}
function showInfo() {
  if (!source) return;
  showGeneric(
    "Photo information",
    `<div class="info-grid"><div class="info-card"><small>Name</small><strong>${esc(state.fileName)}</strong></div><div class="info-card"><small>Filter</small><strong>${esc(state.filter)}</strong></div><div class="info-card"><small>Source</small><strong>${source.naturalWidth} × ${source.naturalHeight}</strong></div><div class="info-card"><small>Output</small><strong>${canvas.width} × ${canvas.height}</strong></div><div class="info-card"><small>Layers</small><strong>${state.layers.length}</strong></div><div class="info-card"><small>Color</small><strong>sRGB</strong></div></div>`,
  );
}
function showShortcuts() {
  showGeneric(
    "Keyboard shortcuts",
    `<div class="shortcut-list">${[
      ["Open", "⌘ / Ctrl O"],
      ["Export", "⌘ / Ctrl E"],
      ["Save", "⌘ / Ctrl S"],
      ["Undo", "⌘ / Ctrl Z"],
      ["Redo", "⇧ ⌘ / Ctrl Z"],
      ["Fit", "⌘ / Ctrl 0"],
      ["Actual pixels", "⌘ / Ctrl 1"],
      ["Brush", "B"],
      ["Select", "V"],
      ["Text", "T"],
      ["Delete layer", "Delete"],
      ["Pan", "Space"],
    ]
      .map(([a, b]) => `<span>${a}</span><kbd>${b}</kbd>`)
      .join("")}</div>`,
  );
}
function resetAll() {
  if (!source) return;
  if (typeof discardObjectColorPreview === "function")
    discardObjectColorPreview();
  state.adj = { ...DEFAULTS };
  state.rotation = 0;
  state.flipH = state.flipV = false;
  state.crop = { x: 0, y: 0, w: 1, h: 1 };
  state.layers = [];
  state.selectedLayer = null;
  state.filter = "Original";
  state.pan = { x: 0, y: 0 };
  objectSelection = null;
  pushHistory("Reset");
  renderPanel();
  scheduleRender();
}
$("#fileMenuBtn").onclick = (e) => {
  e.stopPropagation();
  $("#fileMenu").hidden = !$("#fileMenu").hidden;
};
document.addEventListener("click", (e) => {
  if (!e.target.closest("#fileMenu") && !e.target.closest("#fileMenuBtn"))
    $("#fileMenu").hidden = true;
});
const fileActions = {
  open: () => $("#fileInput").click(),
  save: () => saveProject(true),
  recent: showRecentPhotos,
  import: () => $("#projectInput").click(),
  project: downloadProject,
  info: showInfo,
  shortcuts: showShortcuts,
  reset: resetAll,
};
$$("[data-file-action]").forEach(
  (b) =>
    (b.onclick = () => {
      fileActions[b.dataset.fileAction]();
      $("#fileMenu").hidden = true;
    }),
);
$("#projectInput").onchange = (e) => {
  importProjectFile(e.target.files[0]);
  e.target.value = "";
};
addEventListener("keydown", (e) => {
  const mod = e.metaKey || e.ctrlKey,
    typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (mod && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveProject(true);
  }
  if (mod && e.key === "0") {
    e.preventDefault();
    $("#zoomFit").click();
  }
  if (mod && e.key === "1") {
    e.preventDefault();
    state.zoom = 1 / fitRatio;
    updateCanvasSize();
  }
  if (e.code === "Space" && !typing && source) {
    spacePan = true;
    updateModeButtons();
    e.preventDefault();
  }
  if (!typing && source && e.key === "Delete") deleteLayer();
  if (!typing && source && e.key.toLowerCase() === "b") {
    state.tool = "draw";
    syncTools();
    renderPanel();
  }
  if (!typing && e.key.toLowerCase() === "v") {
    interactionMode = "select";
    updateModeButtons();
  }
  if (!typing && source && e.key.toLowerCase() === "t") addText();
});
addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    spacePan = false;
    updateModeButtons();
  }
});
$("#genericModal").addEventListener("click", (e) => {
  if (e.target.id === "genericModal") e.target.classList.remove("open");
});
document.body.classList.add("no-source");
const coreLoadImage = loadImage;
loadImage = async function (src, name = "Untitled photo") {
  const img = await coreLoadImage(src, name);
  document.body.classList.remove("no-source");
  return img;
};
refreshRecentPhotos();
window.__maverick = {
  state,
  FILTERS,
  addText,
  addShape,
  renderToCanvas,
  saveProject,
  restoreProject,
  projectData,
  getRecentPhotos,
  showRecentPhotos,
  openRecentProject,
  deleteRecentProject,
  layerBounds,
  selectSeed,
  selectCircle,
  recolorObject,
  moveObject,
  deleteObject,
  makeMask,
  sourceWork,
  inpaint,
  getSelection: () => objectSelection,
  setObjectSetting: (k, v) => (objectSettings[k] = v),
};
