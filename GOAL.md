# Maverick product goal

Make Maverick a precise, immediate, local photo editor with a professional workflow and minimal friction.

## Golden path

Open a photo → choose a Look or adjust sliders → make a manual Circle/Paint selection → edit the selected region → compare with a draggable split → jump through History → export.

## Acceptance criteria

- Object selection remains accurate while zoomed and panned.
- **Circle** is the default freehand outline tool; **Paint** creates and extends a pixel selection.
- Shift-drag adds a Circle selection and Option-drag subtracts one. Paint strokes add automatically; Option paints to erase.
- Selection add, subtract, invert, feather, and edge expansion/contraction are real pixel operations.
- Object editing is local-only: no AI client, classification, identification request, or automatic whole-object expansion.
- Selection highlighting stays hidden throughout object editing.
- Object editing includes the Adjust sliders except **Tint**, for 36 total sliders.
- Live Object previews process only the selection plus a 48-pixel source margin at a 420px working size.
- Neutral pixel passes are skipped, and auto-commits never rebuild the active slider.
- Input changes auto-commit after 200 ms of quiet and on release, with no Applying adjustments loader.
- Full-resolution commits create undoable history and auto-save into the current Recent project.
- Adjust provides 30 inline Looks, section navigation, live histogram, and double-click slider reset.
- Compare supports hold-for-original and a draggable before/after split with correct pixels on both sides.
- History lists named states and restores a selected state.
- Focus mode hides the tool rail and inspector and can be exited with F or Escape.
- Layers support undoable drag-to-reorder without triggering external-file drop actions.
- IndexedDB keeps five recent editable projects with Edit again and delete actions.
- Draw contains Brush, Eraser, Circle, and Rectangle, with no Clone section.
- Brush and shape drawing accept pointer input without existing layers intercepting the stroke.
- The interface starts empty and neutral, keeps advanced adjustments visible, and avoids promotional copy.
- Preview and export share the same renderer.
- Desktop and mobile workflows complete without runtime errors or unexpected external requests.

## Reference workflows

See `DESIGN.md` for the cited Lightroom, Photoshop, Photopea, Affinity Photo, and Photomator review.
