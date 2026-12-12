# Maverick product goal

Make Maverick the easiest local photo editor for precise everyday editing.

## Golden path

Open a photo → zoom and pan → circle or paint an approximate selection → choose **Edit this object** → expand the mask to the whole object → adjust and save live → undo safely → export.

## Acceptance criteria

- Object selection remains accurate while zoomed and panned.
- **Circle** is the default freehand outline tool; **Paint** creates and extends a pixel selection.
- Shift-drag adds a Circle selection and Option-drag subtracts one. Paint strokes add automatically; Option paints to erase.
- Selection add, subtract, invert, feather, and edge expansion/contraction are real pixel operations.
- **Edit this object** sends a crop with surrounding context through the existing server-only AI route.
- AI boxes locate the intended object; local connected-foreground expansion selects its full edges even when the box is inaccurate.
- No object classification or label is shown. Failed AI retains the original outline and all local controls.
- Selection highlighting stays hidden throughout object editing.
- Object editing includes the Adjust sliders except **Tint**, for 36 total sliders.
- Sliders change only the selected object during input and leave outside pixels unchanged.
- Input changes auto-commit after 160 ms of quiet and on release, with no **Applying adjustments** loader or Apply button.
- Full-resolution commits create undoable history and auto-save into the current Recent project.
- IndexedDB keeps the five most recently edited photos with full editable projects.
- Recent photos appear on the empty start page and in File; **Edit again** restores them and the trash button deletes them without opening.
- Draw contains Brush, Eraser, Circle, and Rectangle, with no Clone section.
- Brush and shape drawing accept real pointer input without existing layers intercepting the stroke.
- The interface starts empty and neutral, keeps advanced adjustments visible, and avoids promotional copy.
- Preview and export share the same renderer.
- Desktop and mobile workflows complete without runtime errors or unexpected external requests.

## Reference workflows

- Adobe Photoshop: object selection, freehand outline, selection brush, feathering, levels, and curves.
- Photopea: selection add/subtract, invert, expand/contract, feather, layers, masks, and blending.
- Affinity Photo: freehand selection, selection brush, add/subtract, edge refinement, and selective edits.
- Photomator: repair by painting, selective adjustments, crop/straighten, denoise, and color controls.
