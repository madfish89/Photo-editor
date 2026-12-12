/* Histogram, levels, straighten, and image sizing */
Object.assign(DEFAULTS, { levelsBlack: 0, levelsWhite: 0 });
state.adj.levelsBlack ??= 0;
state.adj.levelsWhite ??= 0;
state.straighten = 0;

const levelsProcessPixels = processPixels;
processPixels = function (target, adj) {
  levelsProcessPixels(target, adj);
  if (!adj.levelsBlack && !adj.levelsWhite) return;
  const c = target.getContext("2d", { willReadFrequently: true });
  const image = c.getImageData(0, 0, target.width, target.height);
  const p = image.data;
  const black = adj.levelsBlack * 1.2;
  const white = 255 - adj.levelsWhite * 1.2;
  const range = Math.max(8, white - black);
  for (let i = 0; i < p.length; i += 4) {
    p[i] = clamp(((p[i] - black) / range) * 255);
    p[i + 1] = clamp(((p[i + 1] - black) / range) * 255);
    p[i + 2] = clamp(((p[i + 2] - black) / range) * 255);
  }
  c.putImageData(image, 0, 0);
};

function drawHistogram() {
  const histogram = $("#histogram");
  if (!histogram || !source || canvas.hidden) return;
  const sample = document.createElement("canvas");
  sample.width = 180;
  sample.height = Math.max(1, Math.round((180 * canvas.height) / canvas.width));
  const sx = sample.getContext("2d", { willReadFrequently: true });
  sx.drawImage(canvas, 0, 0, sample.width, sample.height);
  const data = sx.getImageData(0, 0, sample.width, sample.height).data;
  const bins = new Uint32Array(64);
  for (let i = 0; i < data.length; i += 4) {
    const luminance =
      0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    bins[Math.min(63, Math.floor(luminance / 4))]++;
  }
  const c = histogram.getContext("2d");
  const width = (histogram.width = 520);
  const height = (histogram.height = 144);
  const max = Math.max(...bins);
  c.clearRect(0, 0, width, height);
  c.fillStyle = "#20242a";
  c.fillRect(0, 0, width, height);
  c.beginPath();
  c.moveTo(0, height);
  bins.forEach((value, i) => {
    const x = (i / 63) * width;
    const y = height - (Math.log1p(value) / Math.log1p(max)) * (height - 10);
    c.lineTo(x, y);
  });
  c.lineTo(width, height);
  c.closePath();
  const gradient = c.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, "#68717e");
  gradient.addColorStop(0.5, "#d7dce2");
  gradient.addColorStop(1, "#ffffff");
  c.fillStyle = gradient;
  c.fill();
}

const histogramRenderPanel = renderPanel;
renderPanel = function () {
  histogramRenderPanel();
  if (state.tool !== "adjust" || !source) return;
  if (!$("#histogram")) {
    const histogram = document.createElement("canvas");
    histogram.id = "histogram";
    histogram.className = "histogram";
    histogram.setAttribute("aria-label", "Histogram");
    $("#panelBody").prepend(histogram);
  }
  const advanced = $(".advanced");
  if (advanced && !$("#levelsControls")) {
    const levels = document.createElement("div");
    levels.id = "levelsControls";
    levels.className = "levels-group";
    levels.innerHTML =
      range("levelsBlack", "Black point", 0, 100) +
      range("levelsWhite", "White point", 0, 100);
    advanced.insertBefore(levels, advanced.children[1] || null);
    levels.querySelectorAll("[data-adj]").forEach((input) => {
      input.oninput = () => {
        const key = input.dataset.adj;
        state.adj[key] = +input.value;
        $("#value-" + key).textContent = input.value;
        input.style.setProperty("--fill", input.value + "%");
        state.filter = "Custom";
        scheduleRender();
      };
      input.onchange = () => {
        pushHistory("Levels");
        drawHistogram();
      };
    });
  }
  drawHistogram();
};

const histogramScheduleRender = scheduleRender;
scheduleRender = function () {
  histogramScheduleRender();
  requestAnimationFrame(drawHistogram);
};

function transformGeometry(
  sw = source.naturalWidth,
  sh = source.naturalHeight,
) {
  const quarter = ((state.rotation % 360) + 360) % 360;
  const total = quarter + (state.straighten || 0);
  const swapped = quarter === 90 || quarter === 270;
  const fullW = swapped ? sh : sw;
  const fullH = swapped ? sw : sh;
  const radians = (total * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const cover = Math.max(
    (fullW * cos + fullH * sin) / sw,
    (fullW * sin + fullH * cos) / sh,
    1,
  );
  return { quarter, total, fullW, fullH, radians, cover };
}

renderToCanvas = function (target, options = {}) {
  if (!source) return null;
  const { maxSize = 1400, exportScale = 1, original = false } = options;
  const adj = original ? DEFAULTS : state.adj;
  const sw = source.naturalWidth;
  const sh = source.naturalHeight;
  const g = transformGeometry(sw, sh);
  const baseScale =
    Math.min(1, maxSize / Math.max(g.fullW, g.fullH)) * exportScale;
  const bw = Math.max(1, Math.round(g.fullW * baseScale));
  const bh = Math.max(1, Math.round(g.fullH * baseScale));
  const base = document.createElement("canvas");
  base.width = bw;
  base.height = bh;
  const b = base.getContext("2d");
  b.imageSmoothingQuality = "high";
  b.filter = adjustmentFilter(adj);
  b.save();
  b.translate(bw / 2, bh / 2);
  b.rotate(g.radians);
  b.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  b.drawImage(
    renderSourceOverride || source,
    (-sw * baseScale * g.cover) / 2,
    (-sh * baseScale * g.cover) / 2,
    sw * baseScale * g.cover,
    sh * baseScale * g.cover,
  );
  b.restore();
  b.filter = "none";
  const crop = state.crop;
  const x = Math.round(crop.x * bw);
  const y = Math.round(crop.y * bh);
  const w = Math.max(1, Math.round(crop.w * bw));
  const h = Math.max(1, Math.round(crop.h * bh));
  target.width = w;
  target.height = h;
  const t = target.getContext("2d", { willReadFrequently: true });
  t.drawImage(base, x, y, w, h, 0, 0, w, h);
  processPixels(target, adj);
  renderLayers(target, !!original);
  return target;
};

sourcePoint = function (p) {
  const sw = source.naturalWidth;
  const sh = source.naturalHeight;
  const g = transformGeometry(sw, sh);
  const dx = (state.crop.x + p.x * state.crop.w) * g.fullW - g.fullW / 2;
  const dy = (state.crop.y + p.y * state.crop.h) * g.fullH - g.fullH / 2;
  const angle = -g.radians;
  let x = dx * Math.cos(angle) - dy * Math.sin(angle);
  let y = dx * Math.sin(angle) + dy * Math.cos(angle);
  if (state.flipH) x = -x;
  if (state.flipV) y = -y;
  return {
    x: Math.round(x / g.cover + sw / 2),
    y: Math.round(y / g.cover + sh / 2),
  };
};

drawObjectOverlay = function () {
  const out = $("#objectCanvas");
  if (!out || !source) return;
  out.width = canvas.width;
  out.height = canvas.height;
  const c = out.getContext("2d");
  c.clearRect(0, 0, out.width, out.height);
  if (objectSelection && state.tool === "object" && !comparing) {
    const sel = objectSelection;
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = sel.w;
    maskCanvas.height = sel.h;
    const mc = maskCanvas.getContext("2d");
    const image = mc.createImageData(sel.w, sel.h);
    for (let i = 0; i < sel.w * sel.h; i++) {
      if (sel.mask[i] !== 1) continue;
      const j = i * 4;
      const x = i % sel.w;
      const y = Math.floor(i / sel.w);
      const edge =
        x === 0 ||
        y === 0 ||
        x === sel.w - 1 ||
        y === sel.h - 1 ||
        sel.mask[i - 1] !== 1 ||
        sel.mask[i + 1] !== 1 ||
        sel.mask[i - sel.w] !== 1 ||
        sel.mask[i + sel.w] !== 1;
      image.data[j] = edge ? 255 : 75;
      image.data[j + 1] = edge ? 255 : 160;
      image.data[j + 2] = edge ? 255 : 230;
      image.data[j + 3] = edge ? 220 : 72;
    }
    mc.putImageData(image, 0, 0);
    const g = transformGeometry(sel.w, sel.h);
    const scale = Math.min(
      canvas.width / (state.crop.w * g.fullW),
      canvas.height / (state.crop.h * g.fullH),
    );
    const bw = Math.max(1, Math.round(g.fullW * scale));
    const bh = Math.max(1, Math.round(g.fullH * scale));
    const base = document.createElement("canvas");
    base.width = bw;
    base.height = bh;
    const b = base.getContext("2d");
    b.save();
    b.translate(bw / 2, bh / 2);
    b.rotate(g.radians);
    b.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
    b.drawImage(
      maskCanvas,
      (-sel.w * scale * g.cover) / 2,
      (-sel.h * scale * g.cover) / 2,
      sel.w * scale * g.cover,
      sel.h * scale * g.cover,
    );
    b.restore();
    c.drawImage(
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
  if (outlineDrag && state.tool === "object") {
    const a = outlineDrag.start;
    const b = outlineDrag.current;
    c.save();
    c.beginPath();
    c.ellipse(
      ((a.x + b.x) / 2) * out.width,
      ((a.y + b.y) / 2) * out.height,
      (Math.abs(b.x - a.x) / 2) * out.width,
      (Math.abs(b.y - a.y) / 2) * out.height,
      0,
      0,
      Math.PI * 2,
    );
    c.strokeStyle = "#152c50";
    c.lineWidth = 4;
    c.stroke();
    c.strokeStyle = "#fff";
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }
  if (lassoDrag?.points.length) {
    c.save();
    c.beginPath();
    lassoDrag.points.forEach((p, i) =>
      i
        ? c.lineTo(p.x * out.width, p.y * out.height)
        : c.moveTo(p.x * out.width, p.y * out.height),
    );
    c.strokeStyle = "#152c50";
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
    c.strokeStyle = "#152c50";
    c.lineWidth = 3;
    c.stroke();
    c.strokeStyle = "#fff";
    c.lineWidth = 1;
    c.stroke();
    c.restore();
  }
  if (cloneAnchor && state.tool === "draw" && brush.mode === "clone") {
    const x = cloneAnchor.x * out.width;
    const y = cloneAnchor.y * out.height;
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
  }
};

extractObjectLayer = function (sel = objectSelection) {
  const work = sourceWork();
  const p = work.data.data;
  const weights = selectionWeights(sel);
  for (let i = 0; i < sel.w * sel.h; i++)
    p[i * 4 + 3] = Math.round(p[i * 4 + 3] * weights[i]);
  work.ctx.putImageData(work.data, 0, 0);
  const g = transformGeometry(sel.w, sel.h);
  const base = document.createElement("canvas");
  base.width = g.fullW;
  base.height = g.fullH;
  const b = base.getContext("2d");
  b.save();
  b.translate(g.fullW / 2, g.fullH / 2);
  b.rotate(g.radians);
  b.scale(state.flipH ? -1 : 1, state.flipV ? -1 : 1);
  b.drawImage(
    work.canvas,
    (-sel.w * g.cover) / 2,
    (-sel.h * g.cover) / 2,
    sel.w * g.cover,
    sel.h * g.cover,
  );
  b.restore();
  const ow = Math.max(1, Math.round(state.crop.w * g.fullW));
  const oh = Math.max(1, Math.round(state.crop.h * g.fullH));
  const out = document.createElement("canvas");
  out.width = ow;
  out.height = oh;
  out
    .getContext("2d")
    .drawImage(
      base,
      Math.round(state.crop.x * g.fullW),
      Math.round(state.crop.y * g.fullH),
      ow,
      oh,
      0,
      0,
      ow,
      oh,
    );
  const pixels = out.getContext("2d").getImageData(0, 0, ow, oh).data;
  let minX = ow,
    minY = oh,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < oh; y++)
    for (let x = 0; x < ow; x++) {
      if (!pixels[(y * ow + x) * 4 + 3]) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const cut = document.createElement("canvas");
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
};

const straightenSnapshot = snapshot;
snapshot = () => ({ ...straightenSnapshot(), straighten: state.straighten });
const straightenRestore = restoreHistory;
restoreHistory = async function () {
  const entry = history[historyIndex];
  await straightenRestore();
  state.straighten = entry?.straighten || 0;
  scheduleRender();
};
const straightenLoad = loadImage;
loadImage = async function (src, name = "Untitled photo") {
  state.straighten = 0;
  return straightenLoad(src, name);
};
const straightenApplyProject = applyProjectData;
applyProjectData = async function (data) {
  await straightenApplyProject(data);
  state.straighten = data.state.straighten || 0;
  scheduleRender();
};
const straightenReset = resetAll;
resetAll = function () {
  state.straighten = 0;
  straightenReset();
};
fileActions.reset = resetAll;

const baseCropPanel = renderCropPanel;
renderCropPanel = function () {
  baseCropPanel();
  const section = document.createElement("section");
  section.className = "panel-section straighten-section";
  section.innerHTML = `<div class="control"><div class="control-label"><label for="straighten">Straighten</label><output class="control-value" id="straightenValue">${state.straighten}°</output></div><input id="straighten" type="range" min="-30" max="30" step="0.1" value="${state.straighten}"></div>`;
  const transform = $("#panelBody .panel-section:nth-child(2)");
  $("#panelBody").insertBefore(section, transform || $("#resetCrop"));
  const input = $("#straighten");
  const update = () => {
    $("#straightenValue").textContent = input.value + "°";
    input.style.setProperty("--fill", ((+input.value + 30) / 60) * 100 + "%");
  };
  update();
  input.oninput = () => {
    state.straighten = +input.value;
    update();
    scheduleRender();
  };
  input.onchange = () => pushHistory("Straighten");
  $("#resetCrop").addEventListener("click", () => {
    state.straighten = 0;
    input.value = 0;
    update();
  });
};

function showResizeDialog() {
  if (!source) return;
  const width = source.naturalWidth;
  const height = source.naturalHeight;
  showGeneric(
    "Image size",
    `<div class="resize-grid"><div><label for="resizeWidth">Width</label><input id="resizeWidth" type="number" min="1" max="10000" value="${width}"></div><div><label for="resizeHeight">Height</label><input id="resizeHeight" type="number" min="1" max="10000" value="${height}"></div></div><label class="inline-check"><input id="resizeLock" type="checkbox" checked>Keep proportions</label><button class="btn primary full" id="applyResize">Resize</button>`,
  );
  const widthInput = $("#resizeWidth");
  const heightInput = $("#resizeHeight");
  const lock = $("#resizeLock");
  widthInput.oninput = () => {
    if (lock.checked)
      heightInput.value = Math.max(
        1,
        Math.round((+widthInput.value * height) / width),
      );
  };
  heightInput.oninput = () => {
    if (lock.checked)
      widthInput.value = Math.max(
        1,
        Math.round((+heightInput.value * width) / height),
      );
  };
  $("#applyResize").onclick = async () => {
    const w = clamp(Math.round(+widthInput.value), 1, 10000);
    const h = clamp(Math.round(+heightInput.value), 1, 10000);
    const resized = document.createElement("canvas");
    resized.width = w;
    resized.height = h;
    const c = resized.getContext("2d");
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(source, 0, 0, w, h);
    $("#genericModal").classList.remove("open");
    await commitSource(resized, "Resize image");
  };
}
fileActions.resize = showResizeDialog;
const resizeItem = document.createElement("button");
resizeItem.dataset.fileAction = "resize";
resizeItem.textContent = "Image size";
resizeItem.onclick = () => {
  showResizeDialog();
  $("#fileMenu").hidden = true;
};
$("[data-file-action='info']").before(resizeItem);

Object.assign(window.__maverick, {
  transformGeometry,
  drawHistogram,
  showResizeDialog,
});
