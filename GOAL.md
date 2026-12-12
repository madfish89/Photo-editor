# Maverick product goal

Make Maverick the easiest local photo editor for precise everyday editing.

## Golden path

Open a photo → zoom and pan → click, circle, draw, or paint a selection → refine its edge → tint, recolor, move, duplicate, or remove it → undo safely → export.

## Acceptance criteria

- Object selection remains accurate while zoomed and panned.
- Click, circle, freehand, and painted selections use the same source-coordinate model.
- Optional Ollama vision detection uses `deepseek-v4.1-flash` through a server-only route, with model boxes refined into local pixel selections and no browser-exposed key.
- Lasso completion produces an immediate local highlight, then automatic AI refinement constrained to the drawn outline.
- A 120-point lasso on a 2400 × 1800 image completes in about 11 ms in the local browser test; loading indicators remain visible during asynchronous work.
- Selection add, subtract, invert, feather, and edge expansion/contraction are real pixel operations.
- Selected objects support hue, saturation, lightness, temperature, and tint.
- Objects can move, duplicate, or be removed with undoable source history.
- Common editor workflows include clone, levels, histogram, straighten, resize, crop, text, layers, and export.
- The interface starts empty and neutral, keeps advanced adjustments visible, and avoids promotional copy.
- Preview and export share the same renderer.
- Desktop and mobile workflows complete without runtime errors or external requests.

## Reference workflows

- Adobe Photoshop: object selection, lasso, selection brush, feathering, remove, clone, levels, and curves.
- Photopea: selection add/subtract, invert, expand/contract, feather, layers, masks, and blending.
- Affinity Photo: smart selection, flood selection, add/subtract, edge refinement, clone/healing, and selective edits.
- Photomator: repair by painting, selective adjustments, crop/straighten, denoise, and color controls.
