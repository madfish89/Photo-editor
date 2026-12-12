let activeLoads = 0;
let loadingLabel = "";
let loaderHideTimer = 0;
let fastPreview = false;
let previewSettleTimer = 0;
let autoLassoDetect = true;
let lassoSequence = 0;
let lassoController = null;
let lassoLoading = false;
let lastLassoMs = 0;
let lastAiMs = 0;

function updateLoadingUI() {
  let loader = $("#workLoader");
  if (!loader) {
    loader = document.createElement("div");
    loader.id = "workLoader";
    loader.className = "work-loader";
    loader.setAttribute("role", "status");
    loader.setAttribute("aria-live", "polite");
    $("#stage").append(loader);
  }
  loader.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${esc(loadingLabel)}</span>`;
  loader.classList.toggle("visible", activeLoads > 0);
  document.body.classList.toggle("is-working", activeLoads > 0);
  const status = $("#ollamaStatus");
  if (status && activeLoads && loadingLabel) status.textContent = loadingLabel;
}

function beginLoading(label) {
  clearTimeout(loaderHideTimer);
  activeLoads++;
  loadingLabel = label;
  updateLoadingUI();
}

function endLoading() {
  activeLoads = Math.max(0, activeLoads - 1);
  if (activeLoads) return;
  const status = $("#ollamaStatus");
  if (status?.textContent === loadingLabel) status.textContent = "";
  loaderHideTimer = setTimeout(() => {
    $("#workLoader")?.classList.remove("visible");
    document.body.classList.remove("is-working");
  }, 140);
}

function cancelLassoRefinement() {
  lassoSequence++;
  lassoController?.abort();
  lassoController = null;
  if (lassoLoading) {
    lassoLoading = false;
    endLoading();
  }
}

function nextPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
    setTimeout(resolve, 32);
  });
}

function withLoading(fn, label, cancelAI = false) {
  return async function (...args) {
    if (cancelAI) cancelLassoRefinement();
    beginLoading(label);
    await nextPaint();
    try {
      return await fn.apply(this, args);
    } finally {
      endLoading();
    }
  };
}

const fastLoadImage = loadImage;
loadImage = withLoading(fastLoadImage, "Opening photo");
recolorObject = withLoading(recolorObject, "Applying color", true);
moveObject = withLoading(moveObject, "Moving object", true);
deleteObject = withLoading(deleteObject, "Removing object", true);
duplicateObject = withLoading(duplicateObject, "Duplicating object", true);
downloadExport = withLoading(downloadExport, "Exporting");
$("#downloadBtn").onclick = downloadExport;

const fastRenderToCanvas = renderToCanvas;
renderToCanvas = function (target, options = {}) {
  if (
    target === canvas &&
    fastPreview &&
    !options.original &&
    !options.exportScale
  ) {
    return fastRenderToCanvas(target, { ...options, maxSize: 800 });
  }
  return fastRenderToCanvas(target, options);
};

document.addEventListener(
  "input",
  (event) => {
    if (!event.target.matches("[data-adj], #straighten")) return;
    fastPreview = true;
    clearTimeout(previewSettleTimer);
    previewSettleTimer = setTimeout(() => {
      fastPreview = false;
      scheduleRender();
    }, 120);
  },
  true,
);

function lassoCrop(box) {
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
  let best = objects[0];
  let bestOverlap = -1;
  for (const object of objects) {
    const [x, y, w, h] = object.box;
    const width = Math.max(
      0,
      Math.min(x + w, region.x + region.width) - Math.max(x, region.x),
    );
    const height = Math.max(
      0,
      Math.min(y + h, region.y + region.height) - Math.max(y, region.y),
    );
    const overlap = width * height;
    if (overlap > bestOverlap) {
      best = object;
      bestOverlap = overlap;
    }
  }
  return best;
}

async function refineLassoSelection(selection, sequence, signal) {
  const started = performance.now();
  const rect = lassoCrop(selection.bbox);
  const region = {
    x: (selection.bbox.x - rect.x) / rect.w,
    y: (selection.bbox.y - rect.y) / rect.h,
    width: selection.bbox.w / rect.w,
    height: selection.bbox.h / rect.h,
  };
  try {
    const result = await detectWithOllama(region, { rect, signal });
    lastAiMs = performance.now() - started;
    if (sequence !== lassoSequence || objectSelection !== selection) return;
    const detection = bestRegionObject(result.objects, {
      x: selection.bbox.x / source.naturalWidth,
      y: selection.bbox.y / source.naturalHeight,
      width: selection.bbox.w / source.naturalWidth,
      height: selection.bbox.h / source.naturalHeight,
    });
    if (!detection) {
      $("#ollamaStatus").textContent = "Local selection ready";
      return;
    }
    const refined = applyDetection(detection, { constraint: selection.mask });
    if (!refined.selection.count) {
      objectSelection = selection;
      renderObjectPanel();
      queueObjectOverlay();
    }
    $("#ollamaStatus").textContent = "AI selection ready";
    ollamaDetections = [];
    renderDetections();
  } catch (error) {
    if (error.name === "AbortError") return;
    const status = $("#ollamaStatus");
    if (status) status.textContent = "AI unavailable; local selection ready";
  } finally {
    if (sequence === lassoSequence && lassoLoading) {
      lassoLoading = false;
      endLoading();
    }
  }
}

const selectionVersions = new Map();

function rememberSelection(selection) {
  if (!selection?.count) return;
  selectionVersions.set(sourceVersion, selection);
  if (selectionVersions.size > 6) {
    selectionVersions.delete(selectionVersions.keys().next().value);
  }
}

const selectionFinalize = finalizeSelection;
finalizeSelection = function (...args) {
  const selection = selectionFinalize(...args);
  rememberSelection(selection);
  return selection;
};

const selectionCommitSource = commitSource;
commitSource = async function (
  canvasSource,
  label,
  keepSelection = false,
  beforePush = null,
) {
  const selection = objectSelection;
  await selectionCommitSource(canvasSource, label, keepSelection, beforePush);
  if (keepSelection) rememberSelection(selection);
};

const selectionRestoreHistory = restoreHistory;
restoreHistory = async function () {
  const previousSelection = objectSelection;
  const previousVersion = sourceVersion;
  await selectionRestoreHistory();
  if (!previousSelection && previousVersion === sourceVersion) return;
  const selection = selectionVersions.get(sourceVersion);
  if (!selection) return;
  objectSelection = selection;
  renderObjectPanel();
  queueObjectOverlay();
};

const selectionLoadImage = loadImage;
loadImage = async function (...args) {
  selectionVersions.clear();
  cancelLassoRefinement();
  return selectionLoadImage(...args);
};

const fastSelectFreehand = selectFreehand;
selectFreehand = function (points, combine = null) {
  const started = performance.now();
  const result = fastSelectFreehand(points, combine);
  lastLassoMs = performance.now() - started;
  const selection = objectSelection;
  if (
    !autoLassoDetect ||
    combine ||
    selection?.mode !== "lasso" ||
    selection.count < 16
  )
    return result;

  cancelLassoRefinement();
  const sequence = lassoSequence;
  lassoController = new AbortController();
  beginLoading("Finding edges");
  lassoLoading = true;
  setTimeout(() => {
    if (sequence === lassoSequence)
      refineLassoSelection(selection, sequence, lassoController.signal);
  }, 24);
  return result;
};

const fastRenderObjectPanel = renderObjectPanel;
renderObjectPanel = function () {
  fastRenderObjectPanel();
  updateLoadingUI();
};

Object.assign(window.__maverick, {
  getPerformanceState: () => ({
    activeLoads,
    fastPreview,
    lastLassoMs,
    lastAiMs,
    autoLassoDetect,
  }),
  setAutoLassoDetect: (enabled) => {
    autoLassoDetect = enabled;
  },
  cancelLassoRefinement,
  rasterizePolygon,
});
