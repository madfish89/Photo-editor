let splitCompare = false;
let splitPosition = 0.5;
let splitDragging = false;
let focusMode = false;
let compareStarted = 0;
let draggedLayerId = null;

function updateStudioState() {
  $("#historyBtn").disabled = !source;
  $("#focusBtn").disabled = !source;
  $("#focusBtn").setAttribute("aria-pressed", String(focusMode));
  $("#compareBtn").classList.toggle("studio-split-active", splitCompare);
  document.body.classList.toggle("split-compare", splitCompare);
}

function setFocusMode(value) {
  if (!source) value = false;
  focusMode = value;
  document.body.classList.toggle("focus-mode", focusMode);
  $("#focusBtn").classList.toggle("active", focusMode);
  updateStudioState();
  if (source) setTimeout(updateCanvasSize, 20);
}

function toggleSplit(value = !splitCompare) {
  if (!source) return;
  splitCompare = value;
  comparing = false;
  $("#canvasShell").classList.remove("compare");
  $("#compareBtn").title = splitCompare
    ? "Drag the divider · click to exit"
    : "Hold for original · click for split comparison";
  updateStudioState();
  scheduleRender();
}

const studioRenderToCanvas = renderToCanvas;
renderToCanvas = function (target, options = {}) {
  const result = studioRenderToCanvas(target, options);
  if (
    !splitCompare ||
    target !== canvas ||
    options.original ||
    options.exportScale
  )
    return result;
  const original = document.createElement("canvas");
  studioRenderToCanvas(original, { ...options, original: true });
  const width = target.width;
  const height = target.height;
  const splitX = Math.round(width * splitPosition);
  const context = target.getContext("2d");
  context.save();
  context.beginPath();
  context.rect(0, 0, splitX, height);
  context.clip();
  context.drawImage(original, 0, 0);
  context.restore();
  context.save();
  context.strokeStyle = "#ffffff";
  context.lineWidth = Math.max(1, width / 700);
  context.beginPath();
  context.moveTo(splitX, 0);
  context.lineTo(splitX, height);
  context.stroke();
  context.fillStyle = "#2563eb";
  context.strokeStyle = "#ffffff";
  context.lineWidth = Math.max(1, width / 900);
  context.beginPath();
  context.arc(splitX, height / 2, Math.max(8, width / 70), 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.restore();
  return result;
};

const studioDrawOverlay = drawObjectOverlay;
drawObjectOverlay = function () {
  studioDrawOverlay();
  if (splitCompare) {
    const overlay = $("#objectCanvas");
    overlay?.getContext("2d").clearRect(0, 0, overlay.width, overlay.height);
  }
};

function updateSplitFromPointer(event) {
  const rect = canvas.getBoundingClientRect();
  splitPosition = clamp((event.clientX - rect.left) / rect.width, 0.05, 0.95);
  scheduleRender();
}

addEventListener(
  "pointerdown",
  (event) => {
    if (!splitCompare || !$("#canvasShell").contains(event.target)) return;
    splitDragging = true;
    updateSplitFromPointer(event);
    event.preventDefault();
    event.stopImmediatePropagation();
  },
  true,
);
addEventListener(
  "pointermove",
  (event) => {
    if (!splitDragging) return;
    updateSplitFromPointer(event);
    event.preventDefault();
    event.stopImmediatePropagation();
  },
  true,
);
addEventListener("pointerup", () => {
  splitDragging = false;
});

$("#compareBtn").onpointerdown = () => {
  if (splitCompare) return;
  compareStarted = performance.now();
  comparing = true;
  $("#canvasShell").classList.add("compare");
  scheduleRender();
};
$("#compareBtn").onclick = () => {
  if (
    splitCompare ||
    !compareStarted ||
    performance.now() - compareStarted < 240
  )
    toggleSplit();
};

function showHistory() {
  if (!source) return;
  const entries = history
    .map(
      (item, index) =>
        `<button class="history-state ${index === historyIndex ? "active" : ""}" data-history-index="${index}"><span>${String(index + 1).padStart(2, "0")}</span><strong>${esc(item.label)}</strong>${index === historyIndex ? "<small>Current</small>" : ""}</button>`,
    )
    .join("");
  showGeneric("History", `<div class="history-list">${entries}</div>`);
}

async function jumpToHistory(index) {
  if (!history[index]) return;
  if (typeof finishObjectEditing === "function")
    await finishObjectEditing(false);
  historyIndex = index;
  await restoreHistory();
  $("#genericModal").classList.remove("open");
}
$("#historyBtn").onclick = showHistory;
fileActions.history = showHistory;
document.addEventListener("click", (event) => {
  const stateButton = event.target.closest("[data-history-index]");
  if (stateButton) jumpToHistory(Number(stateButton.dataset.historyIndex));
});
document.addEventListener("maverick:history", () => {
  updateStudioState();
  if (
    $("#genericModal").classList.contains("open") &&
    $("#genericTitle").textContent === "History"
  )
    showHistory();
});

const studioRenderAdjustPanel = renderAdjustPanel;
renderAdjustPanel = function () {
  studioRenderAdjustPanel();
  const look = document.createElement("section");
  look.className = "panel-section look-controls";
  look.innerHTML = `<h3 class="section-title">Look</h3><div class="look-row"><select class="select-field" id="lookSelect" aria-label="Preset look">${FILTERS.map((filter) => `<option value="${esc(filter.name)}" ${state.filter === filter.name ? "selected" : ""}>${esc(filter.name)}</option>`).join("")}</select><button class="btn small" id="saveCurrentLook" title="Save current adjustments">Save</button></div>`;
  $("#panelBody").prepend(look);
  $("#lookSelect").onchange = (event) => applyFilter(event.target.value);
  $("#saveCurrentLook").onclick = () => {
    savePreset();
    toast("Look saved locally");
  };
};

function installPanelNavigation() {
  $("#panelBody .inspector-nav")?.remove();
  const relevant =
    state.tool === "adjust" || (state.tool === "object" && objectEditing);
  if (!relevant || !source) return;
  const available = ADJUSTMENT_GROUPS.filter((group) => {
    if (state.tool === "object" && group.id === "color") {
      return group.controls.some(([key]) => key !== "tint");
    }
    return true;
  });
  const sections = $$("#panelBody .panel-section");
  available.forEach((group) => {
    const section = sections.find((item) =>
      item.querySelector(".section-title")?.textContent.startsWith(group.title),
    );
    if (section) section.dataset.sectionId = group.id;
  });
  const navigation = document.createElement("nav");
  navigation.className = "inspector-nav";
  navigation.setAttribute("aria-label", "Adjustment sections");
  navigation.innerHTML = available
    .map(
      (group) =>
        `<button data-section-target="${group.id}">${group.id === "advanced" ? "More" : group.title}</button>`,
    )
    .join("");
  const anchor =
    $("#panelBody .look-controls") || $("#panelBody .done-object-editing");
  if (anchor) anchor.after(navigation);
  else $("#panelBody").prepend(navigation);
  navigation.querySelectorAll("[data-section-target]").forEach((button) => {
    button.onclick = () => {
      navigation
        .querySelectorAll("button")
        .forEach((item) => item.classList.toggle("active", item === button));
      $(`[data-section-id="${button.dataset.sectionTarget}"]`)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    };
  });
  $$("#panelBody [data-adj], #panelBody [data-object-adjustment]").forEach(
    (input) => {
      input.title = "Drag to adjust · double-click to reset";
    },
  );
}

const studioRenderPanel = renderPanel;
renderPanel = function () {
  studioRenderPanel();
  installPanelNavigation();
  updateStudioState();
};
const studioRenderObjectPanel = renderObjectPanel;
renderObjectPanel = function () {
  studioRenderObjectPanel();
  installPanelNavigation();
  updateStudioState();
};

document.addEventListener("dblclick", (event) => {
  const input = event.target.closest("[data-adj], [data-object-adjustment]");
  if (!input) return;
  const key = input.dataset.adj || input.dataset.objectAdjustment;
  input.value = DEFAULTS[key] ?? 0;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  event.preventDefault();
});

const studioRenderLayersPanel = renderLayersPanel;
renderLayersPanel = function () {
  studioRenderLayersPanel();
  $$("#panelBody .layer-row").forEach((row) => {
    row.draggable = true;
    row.title = "Drag to reorder layers";
    row.ondragstart = (event) => {
      draggedLayerId = row.dataset.layerId;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", draggedLayerId);
      row.classList.add("dragging");
    };
    row.ondragover = (event) => {
      event.preventDefault();
      row.classList.add("drag-over");
    };
    row.ondragleave = () => row.classList.remove("drag-over");
    row.ondragend = () => {
      draggedLayerId = null;
      $$("#panelBody .layer-row").forEach((item) =>
        item.classList.remove("dragging", "drag-over"),
      );
    };
    row.ondrop = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const sourceId =
        draggedLayerId || event.dataTransfer.getData("text/plain");
      const targetId = row.dataset.layerId;
      if (!sourceId || sourceId === targetId) return;
      const from = state.layers.findIndex((layer) => layer.id === sourceId);
      if (from < 0) return;
      const [moved] = state.layers.splice(from, 1);
      const target = state.layers.findIndex((layer) => layer.id === targetId);
      if (target < 0 || !moved) return;
      state.layers.splice(target, 0, moved);
      state.selectedLayer = sourceId;
      pushHistory("Reorder layers");
      renderPanel();
      scheduleRender();
    };
  });
};

const studioLoadImage = loadImage;
loadImage = async function (...args) {
  splitCompare = false;
  splitDragging = false;
  setFocusMode(false);
  const result = await studioLoadImage(...args);
  updateStudioState();
  return result;
};

$("#focusBtn").onclick = () => setFocusMode(!focusMode);
document.addEventListener("keydown", (event) => {
  if (event.target.matches("input, textarea, select, [contenteditable]"))
    return;
  if ($(".modal-backdrop.open")) return;
  if (event.key.toLowerCase() === "f") {
    event.preventDefault();
    setFocusMode(!focusMode);
  } else if (event.key.toLowerCase() === "h") {
    event.preventDefault();
    showHistory();
  } else if (event.key === "\\") {
    event.preventDefault();
    toggleSplit();
  } else if (event.key === "Escape" && focusMode) {
    setFocusMode(false);
  }
});

updateStudioState();
Object.assign(window.__maverick, {
  showHistory,
  jumpToHistory,
  toggleSplit,
  setFocusMode,
  getStudioState: () => ({
    splitCompare,
    splitPosition,
    focusMode,
    historyIndex,
    historyLength: history.length,
  }),
});
