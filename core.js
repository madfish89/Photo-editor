const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const icon = (n) => `<svg class="icon"><use href="#i-${n}"/></svg>`;
const DEFAULTS = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  hue: 0,
  fade: 0,
  sharpness: 0,
  blur: 0,
  grain: 0,
  vignette: 0,
  sepia: 0,
  grayscale: 0,
  invert: 0,
};
const ADJUSTMENT_GROUPS = [
  {
    id: "light",
    title: "Light",
    controls: [
      ["exposure", "Exposure", -100, 100, 1],
      ["brightness", "Brightness", -100, 100, 1],
      ["contrast", "Contrast", -100, 100, 1],
      ["highlights", "Highlights", -100, 100, 1],
      ["shadows", "Shadows", -100, 100, 1],
      ["whites", "Whites", -100, 100, 1],
      ["blacks", "Blacks", -100, 100, 1],
    ],
  },
  {
    id: "color",
    title: "Color",
    controls: [
      ["saturation", "Saturation", -100, 100, 1],
      ["vibrance", "Vibrance", -100, 100, 1],
      ["temperature", "Temperature", -100, 100, 1],
      ["tint", "Tint", -100, 100, 1],
      ["hue", "Hue", -180, 180, 1],
    ],
  },
  {
    id: "effects",
    title: "Effects",
    controls: [
      ["sharpness", "Sharpness", 0, 100, 1],
      ["blur", "Blur", 0, 100, 1],
      ["fade", "Fade", 0, 100, 1],
      ["grain", "Grain", 0, 100, 1],
      ["vignette", "Vignette", 0, 100, 1],
      ["sepia", "Sepia", 0, 100, 1],
      ["grayscale", "Black & white", 0, 100, 1],
      ["invert", "Invert", 0, 100, 1],
    ],
  },
  {
    id: "advanced",
    title: "More adjustments",
    controls: [
      ["levelsBlack", "Black point", 0, 100, 1],
      ["levelsWhite", "White point", 0, 100, 1],
      ["noiseReduction", "Noise reduction", 0, 100, 1],
      ["clarity", "Clarity", 0, 100, 1],
      ["dehaze", "Dehaze", 0, 100, 1],
      ["gamma", "Gamma", -100, 100, 1],
      ["red", "Red balance", -100, 100, 1],
      ["green", "Green balance", -100, 100, 1],
      ["blue", "Blue balance", -100, 100, 1],
      ["midtoneContrast", "Midtone contrast", -100, 100, 1],
      ["shadowTint", "Shadow tint", -100, 100, 1],
      ["highlightTint", "Highlight tint", -100, 100, 1],
      ["softGlow", "Soft glow", 0, 100, 1],
      ["posterize", "Posterize", 0, 100, 1],
      ["threshold", "Threshold", 0, 100, 1],
      ["pixelate", "Pixelate", 0, 100, 1],
      ["duotone", "Duotone", 0, 100, 1],
    ],
  },
];
const state = {
  adj: { ...DEFAULTS },
  rotation: 0,
  flipH: false,
  flipV: false,
  crop: { x: 0, y: 0, w: 1, h: 1 },
  tool: "adjust",
  zoom: 1,
  filter: "Original",
  fileName: "Untitled",
  photoId: "",
  layers: [],
  selectedLayer: null,
  pan: { x: 0, y: 0 },
  autoSave: true,
};
let source = null,
  history = [],
  historyIndex = -1,
  renderQueued = false,
  renderFrame = 0,
  renderTimer = 0,
  comparing = false,
  fitRatio = 1,
  cropDrag = null,
  exportFormat = "png",
  sourceVersion = "",
  sourceVersions = new Map(),
  objectSelection = null,
  renderSourceOverride = null;
const canvas = $("#canvas"),
  ctx = canvas.getContext("2d", { willReadFrequently: true });
function toast(message) {
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = '<span class="dot"></span>' + message;
  $("#toasts").append(el);
  setTimeout(() => el.remove(), 2600);
}
function clamp(v, a = 0, b = 255) {
  return Math.max(a, Math.min(b, v));
}
function cleanName(s) {
  return (
    s
      .trim()
      .replace(/[^a-z0-9-_ ]/gi, "")
      .replace(/\s+/g, "-")
      .toLowerCase() || "maverick-edit"
  );
}
function snapshot() {
  return JSON.parse(
    JSON.stringify({
      adj: state.adj,
      rotation: state.rotation,
      flipH: state.flipH,
      flipV: state.flipV,
      crop: state.crop,
      filter: state.filter,
      fileName: state.fileName,
      layers: state.layers,
      selectedLayer: state.selectedLayer,
    }),
  );
}
function pushHistory(label) {
  history = history.slice(0, historyIndex + 1);
  history.push({ ...snapshot(), sourceVersion, label });
  if (history.length > 60) history.shift();
  historyIndex = history.length - 1;
  updateHistoryButtons();
  if (source) {
    $("#saveState").hidden = false;
    $("#saveLabel").textContent = "Saved";
  }
  if (typeof scheduleAutosave === "function") scheduleAutosave();
  document.dispatchEvent(new CustomEvent("maverick:history"));
}
function readImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
async function restoreHistory() {
  const h = history[historyIndex];
  if (!h) return;
  if (h.sourceVersion && h.sourceVersion !== sourceVersion) {
    const src = sourceVersions.get(h.sourceVersion);
    if (src) {
      source = await readImage(src);
      sourceVersion = h.sourceVersion;
    }
  }
  objectSelection = null;
  Object.assign(
    state,
    JSON.parse(
      JSON.stringify({
        adj: h.adj,
        rotation: h.rotation,
        flipH: h.flipH,
        flipV: h.flipV,
        crop: h.crop,
        filter: h.filter,
        fileName: h.fileName,
        layers: h.layers || [],
        selectedLayer: h.selectedLayer || null,
      }),
    ),
  );
  $("#fileName").value = state.fileName;
  renderPanel();
  scheduleRender();
  updateHistoryButtons();
  updateCropUI();
  if (typeof updateSelectionUI === "function") updateSelectionUI();
}
function updateHistoryButtons() {
  $("#undoBtn").disabled = historyIndex <= 0;
  $("#redoBtn").disabled = historyIndex >= history.length - 1;
}
async function loadImage(src, name = "Untitled photo") {
  const img = await readImage(src);
  source = img;
  renderSourceOverride = null;
  sourceVersion =
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  sourceVersions = new Map([[sourceVersion, src]]);
  state.photoId = sourceVersion;
  state.fileName = name.replace(/\.[^.]+$/, "");
  state.adj = { ...DEFAULTS };
  state.rotation = 0;
  state.flipH = state.flipV = false;
  state.crop = { x: 0, y: 0, w: 1, h: 1 };
  state.filter = "Original";
  state.zoom = 1;
  state.layers = [];
  state.selectedLayer = null;
  state.pan = { x: 0, y: 0 };
  objectSelection = null;
  $("#fileName").value = state.fileName;
  $("#canvasShell").hidden = false;
  $("#emptyWorkspace").hidden = true;
  $("#exportBtn").disabled = false;
  history = [];
  historyIndex = -1;
  pushHistory("Open");
  renderPanel();
  scheduleRender();
  return img;
}
function openFiles(files) {
  const file = files && files[0];
  if (!file || !file.type.startsWith("image/")) {
    toast("Choose an image file");
    return;
  }
  if (file.size > 40 * 1024 * 1024) {
    toast("Choose an image under 40 MB");
    return;
  }
  const reader = new FileReader();
  reader.onload = () =>
    loadImage(reader.result, file.name).catch(() =>
      toast("This image could not be opened"),
    );
  reader.readAsDataURL(file);
}
function adjustmentFilter(adj) {
  return `brightness(${100 + adj.exposure + adj.brightness}%) contrast(${100 + adj.contrast}%) saturate(${Math.max(0, 100 + adj.saturation)}%) hue-rotate(${adj.hue}deg) blur(${adj.blur / 20}px) sepia(${adj.sepia}%) grayscale(${adj.grayscale}%) invert(${adj.invert}%)`;
}
function processPixels(target, adj) {
  const w = target.width,
    h = target.height;
  if (!w || !h) return;
  if (
    ![
      "sharpness",
      "temperature",
      "tint",
      "vibrance",
      "highlights",
      "shadows",
      "whites",
      "blacks",
      "fade",
      "grain",
      "vignette",
    ].some((key) => adj[key])
  )
    return;
  const c = target.getContext("2d", { willReadFrequently: true });
  const data = c.getImageData(0, 0, w, h),
    p = data.data;
  if (adj.sharpness > 0 && w > 2 && h > 2) {
    const src = new Uint8ClampedArray(p),
      amount = adj.sharpness / 85;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          const j = i + ch,
            lap =
              4 * src[j] -
              src[j - 4] -
              src[j + 4] -
              src[j - w * 4] -
              src[j + w * 4];
          p[j] = clamp(src[j] + lap * amount);
        }
      }
  }
  const temp = adj.temperature * 0.32,
    tint = adj.tint * 0.25,
    vib = adj.vibrance / 100,
    fade = adj.fade * 0.45,
    grain = adj.grain * 0.32,
    vig = adj.vignette / 100;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = p[i],
        g = p[i + 1],
        b = p[i + 2];
      r += temp;
      b -= temp;
      g += tint;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const hi = Math.max(0, (l - 128) / 127),
        sh = Math.max(0, (128 - l) / 128);
      const tone =
        adj.highlights * hi * 0.55 +
        adj.shadows * sh * 0.55 +
        adj.whites * hi * hi * 0.4 -
        adj.blacks * sh * sh * 0.4;
      r += tone;
      g += tone;
      b += tone;
      if (vib) {
        const mx = Math.max(r, g, b),
          mn = Math.min(r, g, b),
          sat = (mx - mn) / 255,
          amt = vib * (1 - sat) * 0.65;
        r += (r - l) * amt;
        g += (g - l) * amt;
        b += (b - l) * amt;
      }
      if (fade) {
        r = r * (1 - fade / 255) + fade;
        g = g * (1 - fade / 255) + fade;
        b = b * (1 - fade / 255) + fade;
      }
      if (vig) {
        const dx = (x / w - 0.5) * 2,
          dy = (y / h - 0.5) * 2,
          d = Math.min(1, Math.sqrt(dx * dx + dy * dy) / 1.3),
          v = 1 - vig * d * d * 0.75;
        r *= v;
        g *= v;
        b *= v;
      }
      if (grain) {
        const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        const noise = n * grain;
        r += noise;
        g += noise;
        b += noise;
      }
      p[i] = clamp(r);
      p[i + 1] = clamp(g);
      p[i + 2] = clamp(b);
    }
  }
  c.putImageData(data, 0, 0);
}
function renderToCanvas(target, options = {}) {
  if (!source) return null;
  const { maxSize = 1400, exportScale = 1, original = false } = options;
  const adj = original ? DEFAULTS : state.adj;
  const rot = ((state.rotation % 360) + 360) % 360,
    swapped = rot === 90 || rot === 270;
  const sw = source.naturalWidth,
    sh = source.naturalHeight,
    fullW = swapped ? sh : sw,
    fullH = swapped ? sw : sh;
  const baseScale = Math.min(1, maxSize / Math.max(fullW, fullH)) * exportScale;
  const bw = Math.max(1, Math.round(fullW * baseScale)),
    bh = Math.max(1, Math.round(fullH * baseScale));
  const base = document.createElement("canvas");
  base.width = bw;
  base.height = bh;
  const b = base.getContext("2d");
  b.imageSmoothingQuality = "high";
  b.filter = adjustmentFilter(adj);
  b.save();
  b.translate(bw / 2, bh / 2);
  b.rotate((rot * Math.PI) / 180);
  b.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  b.drawImage(
    renderSourceOverride || source,
    (-sw * baseScale) / 2,
    (-sh * baseScale) / 2,
    sw * baseScale,
    sh * baseScale,
  );
  b.restore();
  b.filter = "none";
  const cr = state.crop,
    x = Math.round(cr.x * bw),
    y = Math.round(cr.y * bh),
    w = Math.max(1, Math.round(cr.w * bw)),
    h = Math.max(1, Math.round(cr.h * bh));
  target.width = w;
  target.height = h;
  const t = target.getContext("2d", { willReadFrequently: true });
  t.drawImage(base, x, y, w, h, 0, 0, w, h);
  processPixels(target, adj);
  return target;
}
function scheduleRender() {
  if (renderQueued) return;
  renderQueued = true;
  const render = () => {
    if (!renderQueued) return;
    renderQueued = false;
    cancelAnimationFrame(renderFrame);
    clearTimeout(renderTimer);
    renderToCanvas(canvas, { original: comparing });
    updateCanvasSize();
    $("#dimensions").textContent = `${canvas.width} × ${canvas.height}`;
    updateCropUI();
  };
  renderFrame = requestAnimationFrame(render);
  renderTimer = setTimeout(render, 32);
}
function updateCanvasSize() {
  const stage = $("#stage"),
    pad = 70;
  fitRatio = Math.min(
    (stage.clientWidth - pad) / canvas.width,
    (stage.clientHeight - pad) / canvas.height,
    1,
  );
  const ratio = fitRatio * state.zoom;
  canvas.style.width = canvas.width * ratio + "px";
  canvas.style.height = canvas.height * ratio + "px";
  $("#canvasShell").style.width = canvas.style.width;
  $("#canvasShell").style.height = canvas.style.height;
  $("#zoomValue").textContent = Math.round(ratio * 100) + "%";
}
function range(key, label, min = -100, max = 100, step = 1) {
  const value = state.adj[key];
  return `<div class="control"><div class="control-label"><label for="adj-${key}">${label}</label><output class="control-value" id="value-${key}">${value}</output></div><input id="adj-${key}" data-adj="${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" style="--fill:${((value - min) / (max - min)) * 100}%"></div>`;
}
function renderAdjustPanel() {
  $("#panelTitle").textContent = "Adjust";
  $("#panelSubtitle").textContent =
    state.filter === "Original" ? "" : state.filter;
  const sections = ADJUSTMENT_GROUPS.filter((group) => group.id !== "advanced")
    .map(
      (group) =>
        `<section class="panel-section"><h3 class="section-title">${group.title} <button data-reset-group="${group.id}">Reset</button></h3>${group.controls.map((control) => range(...control)).join("")}</section>`,
    )
    .join("");
  $("#panelBody").innerHTML =
    `${sections}<button class="btn full" id="resetAdjustments">Reset all adjustments</button>`;
  bindPanelControls();
}
function renderCropPanel() {
  $("#panelTitle").textContent = "Crop";
  $("#panelSubtitle").textContent = "";
  $("#panelBody").innerHTML =
    `<section class="panel-section"><h3 class="section-title">Aspect ratio</h3><div class="ratio-grid">${[
      ["free", "Free"],
      ["1:1", "1:1"],
      ["4:5", "4:5"],
      ["3:2", "3:2"],
      ["16:9", "16:9"],
      ["9:16", "9:16"],
      ["4:3", "4:3"],
      ["original", "Original"],
    ]
      .map(([v, l]) => `<button class="ratio" data-ratio="${v}">${l}</button>`)
      .join(
        "",
      )}</div><button class="btn accent full" id="applyCrop">${icon("check")}Apply crop</button></section><section class="panel-section"><h3 class="section-title">Transform</h3><div class="transform-grid"><button data-transform="left" title="Rotate left">${icon("rotate-left")}</button><button data-transform="right" title="Rotate right">${icon("rotate-right")}</button><button data-transform="flipH" title="Flip horizontal">${icon("flip-h")}</button><button data-transform="flipV" title="Flip vertical">${icon("flip-v")}</button></div></section><button class="btn full" id="resetCrop">Reset crop & transforms</button>`;
  $$("[data-ratio]").forEach(
    (b) => (b.onclick = () => setRatio(b.dataset.ratio)),
  );
  $$("[data-transform]").forEach(
    (b) => (b.onclick = () => transform(b.dataset.transform)),
  );
  $("#applyCrop").onclick = () => {
    pushHistory("Crop");
    state.tool = "adjust";
    syncTools();
    renderPanel();
    toast("Crop applied");
  };
  $("#resetCrop").onclick = () => {
    state.crop = { x: 0, y: 0, w: 1, h: 1 };
    state.rotation = 0;
    state.flipH = state.flipV = false;
    pushHistory("Reset crop");
    scheduleRender();
  };
}
function renderPanel() {
  if (state.tool === "crop") renderCropPanel();
  else renderAdjustPanel();
}
function bindPanelControls() {
  $$("[data-adj]").forEach((input) => {
    input.oninput = () => {
      const key = input.dataset.adj,
        value = +input.value;
      state.adj[key] = value;
      $("#value-" + key).textContent = value;
      input.style.setProperty(
        "--fill",
        ((value - +input.min) / (+input.max - +input.min)) * 100 + "%",
      );
      state.filter = "Custom";
      scheduleRender();
    };
    input.onchange = () => pushHistory("Adjust " + input.dataset.adj);
  });
  $("#resetAdjustments").onclick = () => {
    state.adj = { ...DEFAULTS };
    state.filter = "Original";
    pushHistory("Reset adjustments");
    renderPanel();
    scheduleRender();
  };
  $$("[data-reset-group]").forEach(
    (b) =>
      (b.onclick = () => {
        const groups = {
          light: [
            "exposure",
            "brightness",
            "contrast",
            "highlights",
            "shadows",
            "whites",
            "blacks",
          ],
          color: ["saturation", "vibrance", "temperature", "tint", "hue"],
          effects: [
            "sharpness",
            "blur",
            "fade",
            "grain",
            "vignette",
            "sepia",
            "grayscale",
            "invert",
          ],
        };
        groups[b.dataset.resetGroup].forEach((k) => (state.adj[k] = 0));
        pushHistory("Reset group");
        renderPanel();
        scheduleRender();
      }),
  );
}
function syncTools() {
  $$("[data-tool]").forEach((b) =>
    b.classList.toggle("active", b.dataset.tool === state.tool),
  );
  $("#cropOverlay").classList.toggle("active", state.tool === "crop");
  updateCropUI();
  if (innerWidth < 700) $("#inspector").classList.add("mobile-open");
}
function setRatio(ratio) {
  const c = state.crop;
  if (ratio === "free") return;
  const rot = ((state.rotation % 360) + 360) % 360,
    frameRatio =
      rot === 90 || rot === 270
        ? source.naturalHeight / source.naturalWidth
        : source.naturalWidth / source.naturalHeight;
  if (ratio === "original") ratio = String(frameRatio);
  const [a, b] = ratio.split(":").map(Number),
    target = a / b;
  let w = 1,
    h = 1;
  if (target > frameRatio) h = frameRatio / target;
  else w = target / frameRatio;
  const cx = c.x + c.w / 2,
    cy = c.y + c.h / 2;
  w = Math.min(w, 1);
  h = Math.min(h, 1);
  state.crop = {
    x: clamp(cx - w / 2, 0, 1 - w),
    y: clamp(cy - h / 2, 0, 1 - h),
    w,
    h,
  };
  scheduleRender();
  $$("[data-ratio]").forEach((x) =>
    x.classList.toggle("active", x.dataset.ratio === ratio),
  );
}
function transform(action) {
  if (action === "left") state.rotation = (state.rotation + 270) % 360;
  if (action === "right") state.rotation = (state.rotation + 90) % 360;
  if (action === "flipH") state.flipH = !state.flipH;
  if (action === "flipV") state.flipV = !state.flipV;
  state.crop = { x: 0, y: 0, w: 1, h: 1 };
  pushHistory("Transform");
  scheduleRender();
}
function updateCropUI() {
  if (!state.crop) return;
  const c = state.crop,
    b = $("#cropBox");
  b.style.left = c.x * 100 + "%";
  b.style.top = c.y * 100 + "%";
  b.style.width = c.w * 100 + "%";
  b.style.height = c.h * 100 + "%";
}
function startCropDrag(e, handle = null) {
  if (state.tool !== "crop") return;
  e.preventDefault();
  const rect = $("#canvasShell").getBoundingClientRect();
  cropDrag = {
    startX: e.clientX,
    startY: e.clientY,
    rect,
    initial: { ...state.crop },
    handle,
  };
  e.target.setPointerCapture?.(e.pointerId);
}
function moveCropDrag(e) {
  if (!cropDrag) return;
  const d = cropDrag,
    dx = (e.clientX - d.startX) / d.rect.width,
    dy = (e.clientY - d.startY) / d.rect.height,
    c = { ...d.initial };
  if (d.handle === "se") {
    c.w = clamp(c.w + dx, 0.03, 1 - c.x);
    c.h = clamp(c.h + dy, 0.03, 1 - c.y);
  } else if (d.handle === "nw") {
    const right = c.x + c.w,
      bottom = c.y + c.h;
    c.x = clamp(c.x + dx, 0, right - 0.03);
    c.y = clamp(c.y + dy, 0, bottom - 0.03);
    c.w = right - c.x;
    c.h = bottom - c.y;
  } else {
    c.x = clamp(c.x + dx, 0, 1 - c.w);
    c.y = clamp(c.y + dy, 0, 1 - c.h);
  }
  state.crop = c;
  updateCropUI();
}
function endCropDrag() {
  if (!cropDrag) return;
  cropDrag = null;
  scheduleRender();
}
function updateExportSummary() {
  const size = { 0.5: "Half size", 1: "Original size", 2: "Double size" }[
    $("#exportScale").value
  ];
  $("#exportSummary").textContent =
    `${exportFormat === "jpeg" ? "JPG" : exportFormat.toUpperCase()} · ${size}`;
  $("#qualityRow").style.display = exportFormat === "png" ? "none" : "block";
}
async function downloadExport() {
  if (!source) return;
  const button = $("#downloadBtn");
  button.disabled = true;
  button.textContent = "Rendering…";
  await new Promise((r) => setTimeout(r, 30));
  try {
    const out = document.createElement("canvas"),
      scale = +$("#exportScale").value;
    renderToCanvas(out, { maxSize: Infinity, exportScale: scale });
    const blob = await new Promise((resolve) =>
      out.toBlob(
        resolve,
        `image/${exportFormat}`,
        +$("#exportQuality").value / 100,
      ),
    );
    if (!blob) throw new Error("Export failed");
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download =
      cleanName($("#exportName").value) +
      "." +
      (exportFormat === "jpeg" ? "jpg" : exportFormat);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $("#exportModal").classList.remove("open");
    toast(
      `Exported ${a.download} · ${(blob.size / 1024 / 1024).toFixed(1)} MB`,
    );
  } catch (e) {
    toast("Export failed. Try a smaller image size.");
  } finally {
    button.disabled = false;
    button.innerHTML = icon("export") + "Download";
  }
}
$$("[data-tool]").forEach(
  (b) =>
    (b.onclick = async () => {
      if (!source) return;
      if (
        state.tool === "object" &&
        b.dataset.tool !== "object" &&
        typeof finishObjectEditing === "function"
      )
        await finishObjectEditing(false);
      state.tool = b.dataset.tool;
      syncTools();
      renderPanel();
    }),
);
$("#openBtn").onclick =
  $("#railOpen").onclick =
  $("#emptyOpen").onclick =
    () => $("#fileInput").click();
$("#fileInput").onchange = (e) => {
  openFiles(e.target.files);
  e.target.value = "";
};
$("#undoBtn").onclick = async () => {
  if (typeof finishObjectEditing === "function") await finishObjectEditing();
  if (historyIndex > 0) {
    historyIndex--;
    restoreHistory();
  }
};
$("#redoBtn").onclick = async () => {
  if (typeof finishObjectEditing === "function") await finishObjectEditing();
  if (historyIndex < history.length - 1) {
    historyIndex++;
    restoreHistory();
  }
};
$("#fileName").onchange = (e) => {
  state.fileName = e.target.value.trim() || "Untitled photo";
  e.target.value = state.fileName;
  pushHistory("Rename");
};
$("#compareBtn").onpointerdown = () => {
  comparing = true;
  $("#canvasShell").classList.add("compare");
  scheduleRender();
};
addEventListener("pointerup", () => {
  if (comparing) {
    comparing = false;
    $("#canvasShell").classList.remove("compare");
    scheduleRender();
  }
});
$("#zoomIn").onclick = () => {
  state.zoom = clamp(state.zoom * 1.2, 0.1, 8);
  updateCanvasSize();
};
$("#zoomOut").onclick = () => {
  state.zoom = clamp(state.zoom / 1.2, 0.1, 8);
  updateCanvasSize();
};
$("#zoomFit").onclick = () => {
  state.zoom = 1;
  updateCanvasSize();
};
$("#zoom100").onclick = () => {
  state.zoom = 1 / fitRatio;
  updateCanvasSize();
};
new ResizeObserver(() => source && updateCanvasSize()).observe($("#stage"));
$("#cropBox").onpointerdown = (e) =>
  startCropDrag(e, e.target.dataset.handle || null);
addEventListener("pointermove", moveCropDrag);
addEventListener("pointerup", endCropDrag);
addEventListener("dragover", (e) => {
  e.preventDefault();
  document.body.classList.add("drop-active");
});
addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("drop-active");
});
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("drop-active");
  openFiles(e.dataTransfer.files);
});
addEventListener("paste", (e) => {
  if (e.clipboardData?.files.length) openFiles(e.clipboardData.files);
});
$("#exportBtn").onclick = () => {
  if (!source) return;
  $("#exportName").value = cleanName(state.fileName);
  updateExportSummary();
  $("#exportModal").classList.add("open");
};
$$("[data-close]").forEach(
  (b) => (b.onclick = () => $("#" + b.dataset.close).classList.remove("open")),
);
$("#exportModal").onclick = (e) => {
  if (e.target.id === "exportModal") e.target.classList.remove("open");
};
$$("[data-format]").forEach(
  (b) =>
    (b.onclick = () => {
      exportFormat = b.dataset.format;
      $$("[data-format]").forEach((x) => x.classList.toggle("active", x === b));
      updateExportSummary();
    }),
);
$("#exportScale").onchange = updateExportSummary;
$("#exportQuality").oninput = (e) => {
  $("#qualityValue").textContent = e.target.value + "%";
  e.target.style.setProperty(
    "--fill",
    ((e.target.value - 10) / 90) * 100 + "%",
  );
};
$("#downloadBtn").onclick = downloadExport;
addEventListener("keydown", (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === "z") {
    e.preventDefault();
    e.shiftKey ? $("#redoBtn").click() : $("#undoBtn").click();
  }
  if (mod && e.key.toLowerCase() === "o") {
    e.preventDefault();
    $("#fileInput").click();
  }
  if (mod && e.key.toLowerCase() === "e") {
    e.preventDefault();
    $("#exportBtn").click();
  }
  if (e.key === "Escape") {
    $$(".modal-backdrop.open").forEach((m) => m.classList.remove("open"));
  }
});

$("#exportBtn").disabled = true;
$("#undoBtn").disabled = true;
$("#redoBtn").disabled = true;
$("#panelBody").innerHTML = "";
$("#panelTitle").textContent = "";
$("#panelSubtitle").textContent = "";
