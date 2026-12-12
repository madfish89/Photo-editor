/* Maverick precision selection and selective color */
Object.assign(objectSettings, {
  feather: 0,
  edge: 0,
  selectionSize: 42,
  temperature: 0,
  tint: 0,
  color: "#3e63dd",
  colorActive: false,
  colorStrength: 100,
  tintPreset: "none",
});
let lassoDrag = null,
  selectionPaint = null,
  selectionCursor = null,
  overlayFrame = 0,
  objectEditing = false,
  objectEditSession = null,
  objectEditDirty = false,
  objectPreviewFrame = 0,
  objectPreviewTimer = 0;
const OBJECT_TINTS = [
  ["none", "No tint"],
  ["custom", "Custom color"],
  ["#e5484d", "Red"],
  ["#f76b15", "Orange"],
  ["#f5b700", "Gold"],
  ["#30a46c", "Green"],
  ["#12a594", "Teal"],
  ["#3e63dd", "Blue"],
  ["#8e4ec6", "Purple"],
  ["#d6409f", "Pink"],
  ["#ad7f58", "Brown"],
];
function queueObjectOverlay() {
  if (overlayFrame) return;
  overlayFrame = requestAnimationFrame(() => {
    overlayFrame = 0;
    drawObjectOverlay();
  });
}
function zoomAt(factor, x = null, y = null) {
  if (!source) return;
  const stage = $("#stage").getBoundingClientRect(),
    cx = x ?? stage.x + stage.width / 2,
    cy = y ?? stage.y + stage.height / 2,
    oldZoom = state.zoom,
    newZoom = clamp(oldZoom * factor, 0.1, 10),
    k = newZoom / oldZoom,
    px = cx - (stage.x + stage.width / 2),
    py = cy - (stage.y + stage.height / 2);
  state.pan.x = px * (1 - k) + state.pan.x * k;
  state.pan.y = py * (1 - k) + state.pan.y * k;
  state.zoom = newZoom;
  updateCanvasSize();
}
$("#zoomIn").onclick = () => zoomAt(1.2);
$("#zoomOut").onclick = () => zoomAt(1 / 1.2);
$("#zoom100").onclick = () => zoomAt(1 / fitRatio / state.zoom);
$("#zoomFit").onclick = () => {
  state.zoom = 1;
  state.pan = { x: 0, y: 0 };
  updateCanvasSize();
};
$("#stage").addEventListener(
  "wheel",
  (e) => {
    if (!source) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    zoomAt(e.deltaY < 0 ? 1.08 : 1 / 1.08, e.clientX, e.clientY);
  },
  { capture: true, passive: false },
);
const precisionDrawOverlay = drawObjectOverlay;
drawObjectOverlay = function () {
  precisionDrawOverlay();
  const out = $("#objectCanvas");
  if (!out) return;
  const c = out.getContext("2d");
  if (lassoDrag && lassoDrag.points.length) {
    c.save();
    c.beginPath();
    lassoDrag.points.forEach((p, i) => {
      const x = p.x * out.width,
        y = p.y * out.height;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    });
    c.strokeStyle = "#132b50";
    c.lineWidth = 4;
    c.stroke();
    c.strokeStyle = "#fff";
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }
  if (
    selectionCursor &&
    state.tool === "object" &&
    objectSettings.mode === "paint"
  ) {
    c.save();
    c.beginPath();
    c.arc(
      selectionCursor.x * out.width,
      selectionCursor.y * out.height,
      objectSettings.selectionSize / 2 / (fitRatio * state.zoom),
      0,
      Math.PI * 2,
    );
    c.strokeStyle = "#132b50";
    c.lineWidth = 3;
    c.stroke();
    c.strokeStyle = "#fff";
    c.lineWidth = 1;
    c.stroke();
    c.restore();
  }
};
function finalizeSelection(mask, mode, seed = null, stats = null) {
  const sel = stats
    ? {
        mask,
        w: source.naturalWidth,
        h: source.naturalHeight,
        count: stats.count,
        bbox: stats.bbox,
        seed: seed || { x: 0, y: 0 },
        mode,
      }
    : maskStats(
        mask,
        source.naturalWidth,
        source.naturalHeight,
        seed || { x: 0, y: 0 },
        mode,
      );
  sel.baseMask = sel.mask.slice();
  objectSelection = sel;
  renderObjectPanel();
  queueObjectOverlay();
  return sel;
}
const precisionSelectSeed = selectSeed;
selectSeed = function (x, y, combine = null) {
  precisionSelectSeed(x, y, combine);
  if (objectSelection) objectSelection.baseMask = objectSelection.mask.slice();
};
const precisionSelectCircle = selectCircle;
selectCircle = function (start, end) {
  precisionSelectCircle(start, end);
  if (objectSelection) {
    objectSelection.baseMask = objectSelection.mask.slice();
    objectSelection.outline = { start, end };
  }
};
function combineSelection(mask, combine) {
  if (!combine || !objectSelection) return mask;
  const old = objectSelection.mask;
  for (let i = 0; i < mask.length; i++)
    mask[i] =
      combine === "add"
        ? old[i] === 1 || mask[i] === 1
          ? 1
          : 0
        : old[i] === 1 && mask[i] !== 1
          ? 1
          : 0;
  return mask;
}
function contractSelection(sel, radius) {
  const mask = new Uint8Array(sel.mask.length),
    base = sel.baseMask || sel.mask;
  for (let y = sel.bbox.y; y < sel.bbox.y + sel.bbox.h; y++)
    for (let x = sel.bbox.x; x < sel.bbox.x + sel.bbox.w; x++) {
      let keep = true;
      for (let dy = -radius; dy <= radius && keep; dy++)
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (
            nx < 0 ||
            ny < 0 ||
            nx >= sel.w ||
            ny >= sel.h ||
            base[ny * sel.w + nx] !== 1
          ) {
            keep = false;
            break;
          }
        }
      if (keep) mask[y * sel.w + x] = 1;
    }
  return maskStats(mask, sel.w, sel.h, sel.seed, sel.mode);
}
function selectionWithEdge(sel = objectSelection) {
  if (!sel) return null;
  const base = { ...sel, mask: sel.baseMask || sel.mask };
  let b = maskStats(base.mask, base.w, base.h, base.seed, base.mode);
  if (objectSettings.edge > 0) b = expandSelection(b, objectSettings.edge);
  else if (objectSettings.edge < 0)
    b = contractSelection(b, -objectSettings.edge);
  return b;
}
function updateEdgeSelection() {
  if (!objectSelection) return;
  const original = objectSelection.baseMask || objectSelection.mask.slice(),
    next = selectionWithEdge({ ...objectSelection, baseMask: original });
  next.baseMask = original;
  objectSelection = next;
  renderObjectPanel();
  queueObjectOverlay();
}
function selectionWeights(sel, feather = objectSettings.feather) {
  const weights = new Float32Array(sel.mask.length);
  const box = sel.bbox;
  for (let y = box.y; y < box.y + box.h; y++)
    for (let x = box.x; x < box.x + box.w; x++) {
      const i = y * sel.w + x;
      if (sel.mask[i] === 1) weights[i] = 1;
    }
  if (!feather) return weights;
  const c = document.createElement("canvas");
  c.width = sel.w;
  c.height = sel.h;
  const x = c.getContext("2d"),
    im = x.createImageData(sel.w, sel.h);
  for (let i = 0; i < sel.mask.length; i++)
    if (sel.mask[i] === 1) {
      const j = i * 4;
      im.data[j] = im.data[j + 1] = im.data[j + 2] = 255;
      im.data[j + 3] = 255;
    }
  x.putImageData(im, 0, 0);
  const blurred = document.createElement("canvas");
  blurred.width = sel.w;
  blurred.height = sel.h;
  const b = blurred.getContext("2d");
  b.filter = `blur(${feather}px)`;
  b.drawImage(c, 0, 0);
  const p = b.getImageData(0, 0, sel.w, sel.h).data;
  for (let i = 0; i < weights.length; i++) weights[i] = p[i * 4 + 3] / 255;
  return weights;
}
function rasterizePolygon(poly, w, h) {
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  minX = clamp(Math.floor(minX), 0, w - 1);
  minY = clamp(Math.floor(minY), 0, h - 1);
  maxX = clamp(Math.ceil(maxX), 0, w - 1);
  maxY = clamp(Math.ceil(maxY), 0, h - 1);
  const mask = new Uint8Array(w * h);
  const intersections = [];
  let count = 0;
  for (let y = minY; y <= maxY; y++) {
    intersections.length = 0;
    const scanY = y + 0.5;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i];
      const b = poly[j];
      if (a.y > scanY === b.y > scanY) continue;
      intersections.push(a.x + ((scanY - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    intersections.sort((a, b) => a - b);
    for (let i = 0; i + 1 < intersections.length; i += 2) {
      const start = Math.max(minX, Math.ceil(intersections[i] - 0.5));
      const end = Math.min(maxX, Math.floor(intersections[i + 1] - 0.5));
      for (let x = start; x <= end; x++) {
        mask[y * w + x] = 1;
        count++;
      }
    }
  }
  return {
    mask,
    stats: {
      count,
      bbox: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
    },
  };
}
function selectFreehand(points, combine = null) {
  if (points.length < 3) return;
  const poly = points.map((p) => sourcePoint(p));
  const { mask, stats } = rasterizePolygon(
    poly,
    source.naturalWidth,
    source.naturalHeight,
  );
  combineSelection(mask, combine);
  const center = poly.reduce(
    (a, p) => ({ x: a.x + p.x / poly.length, y: a.y + p.y / poly.length }),
    { x: 0, y: 0 },
  );
  finalizeSelection(mask, "lasso", center, combine ? null : stats);
}
function paintMaskAt(p) {
  if (!selectionPaint) return;
  const sp = sourcePoint(p),
    w = source.naturalWidth,
    h = source.naturalHeight,
    r = Math.max(
      1,
      (objectSettings.selectionSize / 2) *
        (source.naturalWidth / (canvas.width * fitRatio * state.zoom)),
    ),
    x0 = Math.max(0, Math.floor(sp.x - r)),
    x1 = Math.min(w - 1, Math.ceil(sp.x + r)),
    y0 = Math.max(0, Math.floor(sp.y - r)),
    y1 = Math.min(h - 1, Math.ceil(sp.y + r));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if ((x - sp.x) ** 2 + (y - sp.y) ** 2 <= r * r)
        selectionPaint.mask[y * w + x] = selectionPaint.erase ? 0 : 1;
  selectionPaint.seed = sp;
  objectSelection = {
    mask: selectionPaint.mask,
    w,
    h,
    count: 1,
    bbox: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 },
    mode: "paint",
  };
  queueObjectOverlay();
}
$("#canvasShell").addEventListener(
  "pointerdown",
  (e) => {
    if (state.tool === "object" && objectEditing) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (
      state.tool !== "object" ||
      !["lasso", "paint"].includes(objectSettings.mode) ||
      hitLayer(canvasPoint(e))?.type === "image"
    )
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    captureCanvasPointer(e);
    const p = canvasPoint(e);
    if (objectSettings.mode === "lasso") {
      lassoDrag = { points: [p] };
      if (!e.shiftKey && !e.altKey) objectSelection = null;
      renderObjectPanel();
      queueObjectOverlay();
    } else {
      const w = source.naturalWidth,
        h = source.naturalHeight,
        mask = objectSelection
          ? objectSelection.mask.slice()
          : new Uint8Array(w * h);
      selectionPaint = { mask, erase: e.altKey };
      paintMaskAt(p);
    }
  },
  true,
);
$("#canvasShell").addEventListener(
  "pointermove",
  (e) => {
    if (state.tool === "object" && objectSettings.mode === "paint") {
      selectionCursor = canvasPoint(e);
      queueObjectOverlay();
    }
    if (lassoDrag) {
      e.stopImmediatePropagation();
      const p = canvasPoint(e),
        last = lassoDrag.points.at(-1);
      if (Math.hypot(p.x - last.x, p.y - last.y) > 0.0015) {
        lassoDrag.points.push(p);
        queueObjectOverlay();
      }
    }
    if (selectionPaint) {
      e.stopImmediatePropagation();
      paintMaskAt(canvasPoint(e));
    }
  },
  true,
);
$("#canvasShell").addEventListener("pointerleave", () => {
  selectionCursor = null;
  queueObjectOverlay();
});
addEventListener(
  "pointerup",
  (e) => {
    if (lassoDrag) {
      const points = lassoDrag.points;
      lassoDrag = null;
      selectFreehand(points, e.shiftKey ? "add" : e.altKey ? "subtract" : null);
    }
    if (selectionPaint) {
      const session = selectionPaint;
      selectionPaint = null;
      finalizeSelection(session.mask, "paint", session.seed);
    }
  },
  true,
);
function resetObjectColorControls() {
  Object.assign(objectSettings, {
    hue: 0,
    saturation: 100,
    lightness: 0,
    temperature: 0,
    tint: 0,
    color: "#3e63dd",
    colorActive: false,
    colorStrength: 100,
    tintPreset: "none",
  });
}
function objectColorSignature() {
  return JSON.stringify([
    objectSettings.colorActive,
    objectSettings.color,
    objectSettings.hue,
    objectSettings.saturation,
    objectSettings.lightness,
    objectSettings.colorStrength,
  ]);
}
function hexRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
function objectMaskCanvas(selection) {
  const mask = document.createElement("canvas");
  mask.width = selection.w;
  mask.height = selection.h;
  const context = mask.getContext("2d");
  const image = context.createImageData(selection.w, selection.h);
  const weights = selectionWeights(selection, objectSettings.feather);
  for (let i = 0; i < weights.length; i++) {
    if (!weights[i]) continue;
    const j = i * 4;
    image.data[j] = image.data[j + 1] = image.data[j + 2] = 255;
    image.data[j + 3] = Math.round(weights[i] * 255);
  }
  context.putImageData(image, 0, 0);
  return mask;
}
function selectionMeanLightness(image, selection) {
  const pixels = image.data;
  const box = selection.bbox;
  let total = 0;
  let count = 0;
  for (let y = box.y; y < box.y + box.h; y++)
    for (let x = box.x; x < box.x + box.w; x++) {
      const i = y * selection.w + x;
      if (selection.mask[i] !== 1) continue;
      const j = i * 4;
      const high = Math.max(pixels[j], pixels[j + 1], pixels[j + 2]);
      const low = Math.min(pixels[j], pixels[j + 1], pixels[j + 2]);
      total += (high + low) / 510;
      count++;
    }
  return count ? total / count : 0.5;
}
function renderObjectColorCanvas(session, maxSize = Infinity) {
  const scale = Math.min(1, maxSize / Math.max(session.w, session.h));
  const width = Math.max(1, Math.round(session.w * scale));
  const height = Math.max(1, Math.round(session.h * scale));
  const output = document.createElement("canvas");
  output.width = width;
  output.height = height;
  const context = output.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.drawImage(session.baseSource, 0, 0, width, height);
  const scaledMask = document.createElement("canvas");
  scaledMask.width = width;
  scaledMask.height = height;
  const maskContext = scaledMask.getContext("2d", {
    willReadFrequently: true,
  });
  maskContext.imageSmoothingEnabled = true;
  maskContext.imageSmoothingQuality = "high";
  maskContext.drawImage(session.maskCanvas, 0, 0, width, height);
  const box = session.selection.bbox;
  const sx = width / session.w;
  const sy = height / session.h;
  const x0 = clamp(Math.floor(box.x * sx), 0, width - 1);
  const y0 = clamp(Math.floor(box.y * sy), 0, height - 1);
  const x1 = clamp(Math.ceil((box.x + box.w) * sx), x0 + 1, width);
  const y1 = clamp(Math.ceil((box.y + box.h) * sy), y0 + 1, height);
  const regionWidth = x1 - x0;
  const regionHeight = y1 - y0;
  const image = context.getImageData(x0, y0, regionWidth, regionHeight);
  const mask = maskContext.getImageData(x0, y0, regionWidth, regionHeight).data;
  const pixels = image.data;
  const target = hexRgb(objectSettings.color);
  const [targetHue, targetSaturation, targetLightness] = rgbHsl(...target);
  const strength = objectSettings.colorStrength / 100;
  for (let i = 0; i < regionWidth * regionHeight; i++) {
    const j = i * 4;
    const weight = (mask[j + 3] / 255) * strength;
    if (!weight || !pixels[j + 3]) continue;
    let [hue, saturation, lightness] = rgbHsl(
      pixels[j],
      pixels[j + 1],
      pixels[j + 2],
    );
    if (objectSettings.colorActive) {
      hue = targetHue + objectSettings.hue / 360;
      saturation = clamp(
        (targetSaturation * objectSettings.saturation) / 100,
        0,
        1,
      );
    } else {
      hue += objectSettings.hue / 360;
      saturation = clamp((saturation * objectSettings.saturation) / 100, 0, 1);
    }
    if (objectSettings.colorActive)
      lightness = targetLightness + (lightness - session.meanLightness);
    lightness = clamp(lightness + objectSettings.lightness / 200, 0, 1);
    const rgb = hslRgb(hue, saturation, lightness);
    pixels[j] = pixels[j] * (1 - weight) + rgb[0] * weight;
    pixels[j + 1] = pixels[j + 1] * (1 - weight) + rgb[1] * weight;
    pixels[j + 2] = pixels[j + 2] * (1 - weight) + rgb[2] * weight;
  }
  context.putImageData(image, x0, y0);
  return output;
}
function scheduleObjectColorPreview() {
  const session = objectEditSession;
  if (!session) return;
  objectEditDirty = objectColorSignature() !== session.lastCommittedSignature;
  if (objectPreviewFrame) cancelAnimationFrame(objectPreviewFrame);
  clearTimeout(objectPreviewTimer);
  const preview = () => {
    cancelAnimationFrame(objectPreviewFrame);
    clearTimeout(objectPreviewTimer);
    objectPreviewFrame = 0;
    if (session !== objectEditSession) return;
    renderSourceOverride = objectEditDirty
      ? renderObjectColorCanvas(session, 1000)
      : null;
    scheduleRender();
  };
  objectPreviewFrame = requestAnimationFrame(preview);
  objectPreviewTimer = setTimeout(preview, 32);
}
function startObjectEditing() {
  if (!objectSelection?.count) return;
  resetObjectColorControls();
  lassoDrag = null;
  selectionPaint = null;
  selectionCursor = null;
  const baseSelection = selectionWithEdge();
  const selection = expandSelection(baseSelection, 1);
  const meanLightness = selectionMeanLightness(
    sourceWork().data,
    baseSelection,
  );
  objectEditSession = {
    baseSource: source,
    w: source.naturalWidth,
    h: source.naturalHeight,
    selection,
    meanLightness,
    maskCanvas: objectMaskCanvas(selection),
    lastCommittedSignature: "",
    committing: null,
    commitRequested: false,
  };
  objectEditSession.lastCommittedSignature = objectColorSignature();
  objectEditDirty = false;
  objectEditing = true;
  renderSourceOverride = null;
  renderObjectPanel();
  scheduleRender();
}
async function commitObjectColorEdit() {
  const session = objectEditSession;
  if (!session) return;
  if (session.committing) {
    session.commitRequested = true;
    return session.committing;
  }
  if (!objectEditDirty) return;
  session.committing = (async () => {
    do {
      session.commitRequested = false;
      if (!objectEditDirty || session !== objectEditSession) continue;
      const signature = objectColorSignature();
      const edited = renderObjectColorCanvas(session);
      renderSourceOverride = edited;
      await commitSource(edited, "Edit object color", true);
      if (session !== objectEditSession) return;
      session.lastCommittedSignature = signature;
      objectEditDirty = signature !== objectColorSignature();
      renderSourceOverride = null;
      if (objectEditDirty) scheduleObjectColorPreview();
    } while (session.commitRequested && session === objectEditSession);
  })();
  try {
    await session.committing;
  } finally {
    if (session === objectEditSession) session.committing = null;
  }
}
async function recolorObject() {
  return commitObjectColorEdit();
}
async function settleObjectColorEdit() {
  if (!objectEditSession) return;
  if (objectEditSession.committing) {
    await objectEditSession.committing;
    return;
  }
  if (objectEditDirty) await recolorObject();
}
async function finishObjectEditing(refresh = true) {
  const session = objectEditSession;
  if (!session) return;
  await settleObjectColorEdit();
  if (session !== objectEditSession) return;
  objectEditing = false;
  objectEditSession = null;
  objectEditDirty = false;
  renderSourceOverride = null;
  if (refresh) renderObjectPanel();
  scheduleRender();
}
function discardObjectColorPreview() {
  if (objectPreviewFrame) cancelAnimationFrame(objectPreviewFrame);
  clearTimeout(objectPreviewTimer);
  objectPreviewFrame = 0;
  objectPreviewTimer = 0;
  objectEditing = false;
  objectEditSession = null;
  objectEditDirty = false;
  renderSourceOverride = null;
}
const objectEditLoadImage = loadImage;
loadImage = async function (...args) {
  discardObjectColorPreview();
  return objectEditLoadImage(...args);
};
const objectEditDownloadExport = downloadExport;
downloadExport = async function (...args) {
  await settleObjectColorEdit();
  return objectEditDownloadExport(...args);
};
function duplicateObject() {
  if (!objectSelection) return;
  const layer = extractObjectLayer(selectionWithEdge());
  state.layers.push(layer);
  state.selectedLayer = layer.id;
  objectSelection = null;
  pushHistory("Duplicate object");
  renderPanel();
  scheduleRender();
}
function renderObjectPanel() {
  $("#panelTitle").textContent = "Object";
  const hasSelection = !!objectSelection?.count;
  const disabled = hasSelection ? "" : "disabled";
  $("#panelSubtitle").textContent = hasSelection
    ? `${objectEditing ? "Live · " : ""}${objectSelection.count.toLocaleString()} px`
    : "";
  if (!objectEditing) {
    const modes = [
      ["lasso", "Circle"],
      ["paint", "Paint"],
    ];
    $("#panelBody").innerHTML =
      `<div class="tool-options object-modes two">${modes.map(([mode, name]) => `<button class="btn ${objectSettings.mode === mode ? "active" : ""}" data-pro-object-mode="${mode}">${name}</button>`).join("")}</div><p class="selection-help">${objectSettings.mode === "lasso" ? "Drag around the object. Shift-drag to add; Option-drag to subtract." : "Paint over the object. Strokes add automatically; Option paints to erase."}</p>${objectSettings.mode === "paint" ? objectRange("selectionSize", "Brush size", 4, 140) : ""}<section class="panel-section"><h3 class="section-title">Selection</h3>${objectRange("edge", "Edge", -8, 8)}${objectRange("feather", "Feather", 0, 20)}<div class="tool-options"><button class="btn" id="invertObject" ${disabled}>Invert</button><button class="btn" id="clearObject" ${disabled}>Clear</button></div></section><button class="btn accent full edit-object-button" id="editObject" ${disabled}>Edit this object</button>`;
    $$("[data-pro-object-mode]").forEach((button) => {
      button.onclick = () => {
        objectSettings.mode = button.dataset.proObjectMode;
        lassoDrag = null;
        selectionPaint = null;
        renderObjectPanel();
        queueObjectOverlay();
      };
    });
  } else {
    $("#panelBody").innerHTML =
      `<div class="live-edit-label"><span></span>Live preview</div><section class="panel-section object-color-editor"><h3 class="section-title">Color</h3><div class="swatch-row"><label for="objectColor">Color</label><input type="color" id="objectColor" value="${objectSettings.color}"></div><label class="field-label" for="objectTint">Tint</label><select class="select-field" id="objectTint">${OBJECT_TINTS.map(([value, name]) => `<option value="${value}" ${objectSettings.tintPreset === value ? "selected" : ""}>${name}</option>`).join("")}</select>${objectRange("hue", "Hue", -180, 180)}${objectRange("saturation", "Saturation", 0, 200)}${objectRange("lightness", "Lightness", -100, 100)}${objectRange("colorStrength", "Strength", 0, 100)}<button class="btn full" id="resetObjectColor">Reset color</button></section><section class="panel-section"><h3 class="section-title">Object actions</h3><div class="tool-options"><button class="btn" id="moveObject">Move</button><button class="btn" id="duplicateObject">Duplicate</button><button class="btn danger" id="deleteObject">Delete</button></div></section><button class="btn accent full" id="doneObjectEditing">Done editing</button>`;
    const colorInput = $("#objectColor");
    const tintInput = $("#objectTint");
    const updateColor = () => {
      objectSettings.color = colorInput.value;
      objectSettings.colorActive = true;
      objectSettings.tintPreset = "custom";
      tintInput.value = "custom";
      scheduleObjectColorPreview();
    };
    colorInput.oninput = updateColor;
    colorInput.onchange = async () => {
      updateColor();
      await recolorObject();
    };
    tintInput.onchange = async () => {
      objectSettings.tintPreset = tintInput.value;
      objectSettings.colorActive = !["none"].includes(tintInput.value);
      if (tintInput.value !== "none")
        objectSettings.color =
          tintInput.value === "custom" ? colorInput.value : tintInput.value;
      colorInput.value = objectSettings.color;
      scheduleObjectColorPreview();
      await recolorObject();
    };
    $("#resetObjectColor").onclick = async () => {
      resetObjectColorControls();
      renderObjectPanel();
      scheduleObjectColorPreview();
      await recolorObject();
    };
    $("#doneObjectEditing").onclick = () => finishObjectEditing();
    $("#moveObject").onclick = async () => {
      await finishObjectEditing();
      await moveObject();
    };
    $("#duplicateObject").onclick = async () => {
      await finishObjectEditing();
      await duplicateObject();
    };
    $("#deleteObject").onclick = async () => {
      await finishObjectEditing();
      await deleteObject();
    };
  }
  $$("[data-object-setting]").forEach((element) => {
    const update = () => {
      const key = element.dataset.objectSetting;
      objectSettings[key] = +element.value;
      $(`#object-${key}-value`).textContent = element.value;
      element.style.setProperty(
        "--fill",
        ((element.value - element.min) / (element.max - element.min)) * 100 +
          "%",
      );
      if (["hue", "saturation", "lightness", "colorStrength"].includes(key))
        scheduleObjectColorPreview();
    };
    element.oninput = update;
    element.onchange = async () => {
      update();
      const key = element.dataset.objectSetting;
      if (key === "edge") updateEdgeSelection();
      if (["hue", "saturation", "lightness", "colorStrength"].includes(key))
        await recolorObject();
    };
  });
  if (!objectEditing) {
    $("#clearObject").onclick = () => {
      objectSelection = null;
      renderObjectPanel();
      queueObjectOverlay();
    };
    $("#invertObject").onclick = () => {
      if (!objectSelection) return;
      const mask = new Uint8Array(objectSelection.mask.length);
      for (let i = 0; i < mask.length; i++)
        mask[i] = objectSelection.mask[i] === 1 ? 0 : 1;
      finalizeSelection(mask, objectSelection.mode, objectSelection.seed);
    };
    $("#editObject").onclick = startObjectEditing;
  }
}
/* Feathered extraction, object move/delete refinement, and clone */
function extractObjectLayer(sel = objectSelection) {
  const work = sourceWork(),
    p = work.data.data,
    weights = selectionWeights(sel);
  for (let i = 0; i < sel.w * sel.h; i++) {
    const j = i * 4;
    p[j + 3] = Math.round(p[j + 3] * weights[i]);
  }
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
  const edge = selectionWithEdge(),
    layer = extractObjectLayer(expandSelection(edge, 1)),
    work = sourceWork();
  inpaint(work, expandSelection(edge, 2));
  await commitSource(work.canvas, "Move object", false, () => {
    state.layers.push(layer);
    state.selectedLayer = layer.id;
  });
}
async function deleteObject() {
  if (!objectSelection) return;
  const work = sourceWork();
  inpaint(work, expandSelection(selectionWithEdge(), 2));
  await commitSource(work.canvas, "Delete object");
}
let cloneAnchor = null,
  cloneSession = null;
const cloneDrawOverlay = drawObjectOverlay;
drawObjectOverlay = function () {
  cloneDrawOverlay();
  if (!cloneAnchor || state.tool !== "draw" || brush.mode !== "clone") return;
  const out = $("#objectCanvas"),
    c = out.getContext("2d"),
    x = cloneAnchor.x * out.width,
    y = cloneAnchor.y * out.height;
  c.save();
  c.beginPath();
  c.arc(x, y, 8, 0, Math.PI * 2);
  c.moveTo(x - 13, y);
  c.lineTo(x + 13, y);
  c.moveTo(x, y - 13);
  c.lineTo(x, y + 13);
  c.strokeStyle = "#172a47";
  c.lineWidth = 4;
  c.stroke();
  c.strokeStyle = "#fff";
  c.lineWidth = 1.3;
  c.stroke();
  c.restore();
};
const cloneRenderDraw = renderDrawPanel;
renderDrawPanel = function () {
  cloneRenderDraw();
  const options = $("#panelBody .tool-options");
  if (options && !$("#cloneMode")) {
    const b = document.createElement("button");
    b.className =
      "btn" + (brush.mode === "clone" ? " active clone-active" : "");
    b.id = "cloneMode";
    b.textContent = "Clone";
    b.onclick = () => {
      brush.mode = "clone";
      state.selectedLayer = null;
      renderDrawPanel();
      queueObjectOverlay();
    };
    options.append(b);
  }
  if (brush.mode === "clone") {
    $("#panelSubtitle").textContent = "Clone";
    const color = $("#brushColor")?.closest(".swatch-row");
    if (color) color.style.display = "none";
  }
  queueObjectOverlay();
};
function stampClone(p) {
  if (!cloneSession) return;
  const s = cloneSession,
    dest = sourcePoint(p),
    start = sourcePoint(s.start),
    dx = dest.x - start.x,
    dy = dest.y - start.y,
    sx = s.anchorSource.x + dx,
    sy = s.anchorSource.y + dy,
    r = Math.max(1, (brush.size * source.naturalWidth) / 1400 / 2),
    work = s.work.ctx;
  work.save();
  work.beginPath();
  work.arc(dest.x, dest.y, r, 0, Math.PI * 2);
  work.clip();
  work.drawImage(s.sourceSnapshot, dest.x - sx, dest.y - sy);
  work.restore();
  const c = canvas.getContext("2d");
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.drawImage(s.previewBase, 0, 0);
  const ox = (p.x - s.start.x) * canvas.width,
    oy = (p.y - s.start.y) * canvas.height,
    dx2 = p.x * canvas.width,
    dy2 = p.y * canvas.height,
    srcX = cloneAnchor.x * canvas.width + ox,
    srcY = cloneAnchor.y * canvas.height + oy,
    rc = (brush.size * canvas.width) / 1400 / 2;
  c.save();
  c.beginPath();
  c.arc(dx2, dy2, rc, 0, Math.PI * 2);
  c.clip();
  c.drawImage(s.previewBase, dx2 - srcX, dy2 - srcY);
  c.restore();
}
$("#canvasShell").addEventListener(
  "pointerdown",
  (e) => {
    if (state.tool !== "draw" || brush.mode !== "clone") return;
    e.preventDefault();
    e.stopImmediatePropagation();
    captureCanvasPointer(e);
    const p = canvasPoint(e);
    if (e.altKey || !cloneAnchor) {
      cloneAnchor = p;
      if (!e.altKey) toast("Option-click to set clone source");
      queueObjectOverlay();
      return;
    }
    const work = sourceWork(),
      sourceSnapshot = document.createElement("canvas");
    sourceSnapshot.width = work.canvas.width;
    sourceSnapshot.height = work.canvas.height;
    sourceSnapshot.getContext("2d").drawImage(work.canvas, 0, 0);
    const previewBase = document.createElement("canvas");
    previewBase.width = canvas.width;
    previewBase.height = canvas.height;
    previewBase.getContext("2d").drawImage(canvas, 0, 0);
    cloneSession = {
      start: p,
      anchorSource: sourcePoint(cloneAnchor),
      work,
      sourceSnapshot,
      previewBase,
    };
    stampClone(p);
  },
  true,
);
$("#canvasShell").addEventListener(
  "pointermove",
  (e) => {
    if (cloneSession) {
      e.preventDefault();
      e.stopImmediatePropagation();
      stampClone(canvasPoint(e));
    }
  },
  true,
);
addEventListener(
  "pointerup",
  (e) => {
    if (cloneSession) {
      e.stopImmediatePropagation();
      const s = cloneSession;
      cloneSession = null;
      commitSource(s.work.canvas, "Clone");
    }
  },
  true,
);
Object.assign(window.__maverick, {
  selectFreehand,
  selectionWeights,
  selectionWithEdge,
  zoomAt,
  duplicateObject,
  recolorObject,
  startObjectEditing,
  finishObjectEditing,
  getObjectSettings: () => objectSettings,
  getObjectEditState: () => ({
    editing: objectEditing,
    dirty: objectEditDirty,
    active: !!objectEditSession,
    previewing: !!renderSourceOverride,
  }),
  getCloneAnchor: () => cloneAnchor,
});
