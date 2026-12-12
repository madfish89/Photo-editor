let activeLoads = 0;
let loadingLabel = "";
let loaderHideTimer = 0;
let fastPreview = false;
let previewSettleTimer = 0;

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
  loaderHideTimer = setTimeout(() => {
    $("#workLoader")?.classList.remove("visible");
    document.body.classList.remove("is-working");
  }, 140);
}

function nextPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
    setTimeout(resolve, 32);
  });
}

function withLoading(fn, label) {
  return async function (...args) {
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
recolorObject = withLoading(recolorObject, "Applying adjustments");
moveObject = withLoading(moveObject, "Moving object");
deleteObject = withLoading(deleteObject, "Removing object");
duplicateObject = withLoading(duplicateObject, "Duplicating object");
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
    if (
      !event.target.matches(
        "[data-adj], [data-object-setting], [data-object-adjustment], #straighten",
      )
    )
      return;
    fastPreview = true;
    clearTimeout(previewSettleTimer);
    previewSettleTimer = setTimeout(() => {
      fastPreview = false;
      scheduleRender();
    }, 120);
  },
  true,
);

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
  return selectionLoadImage(...args);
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
  }),
  rasterizePolygon,
});
