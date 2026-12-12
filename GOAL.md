# Maverick product goal

Make Maverick the easiest local photo editor for precise everyday editing.

## Golden path

Open a photo → zoom and pan → circle or paint a selection → refine its edge → choose **Edit this object** → adjust its color live → undo safely → export.

## Acceptance criteria

- Object selection remains accurate while zoomed and panned.
- **Circle** is the default freehand outline tool; **Paint** creates and extends a pixel selection.
- Shift-drag adds a Circle selection and Option-drag subtracts one. Paint strokes add automatically; Option paints to erase.
- The Object page is manual-only: no AI controls, automatic detection, or model requests.
- Selection add, subtract, invert, feather, and edge expansion/contraction are real pixel operations.
- **Edit this object** opens the color workflow only after selection is complete.
- Color picker, tint presets, hue, saturation, lightness, and strength update the object preview live.
- Completed color adjustments commit at full source resolution and remain undoable.
- IndexedDB keeps the five most recently edited photos with full editable projects.
- Recent photos appear on the empty start page and in File, and **Edit again** restores their source and layers.
- Objects can move, duplicate, or be removed with undoable source history.
- Common editor workflows include clone, levels, histogram, straighten, resize, crop, text, layers, and export.
- Brush and shape drawing accept real pointer input without existing layers intercepting the stroke.
- The interface starts empty and neutral, keeps advanced adjustments visible, and avoids promotional copy.
- Preview and export share the same renderer.
- Desktop and mobile workflows complete without runtime errors or external requests.

## Reference workflows

- Adobe Photoshop: object selection, freehand outline, selection brush, feathering, remove, clone, levels, and curves.
- Photopea: selection add/subtract, invert, expand/contract, feather, layers, masks, and blending.
- Affinity Photo: freehand selection, selection brush, add/subtract, edge refinement, clone/healing, and selective edits.
- Photomator: repair by painting, selective adjustments, crop/straighten, denoise, and color controls.
