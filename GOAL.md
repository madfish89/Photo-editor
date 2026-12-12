# Maverick product goal

Make Maverick the easiest local photo editor for precise everyday editing.

## Golden path

Open a photo → zoom and pan → circle or paint a selection → refine its edge → choose **Edit this object** → see the AI-identified object → adjust it with the full Adjust slider set → undo safely → export.

## Acceptance criteria

- Object selection remains accurate while zoomed and panned.
- **Circle** is the default freehand outline tool; **Paint** creates and extends a pixel selection.
- Shift-drag adds a Circle selection and Option-drag subtracts one. Paint strokes add automatically; Option paints to erase.
- Selection add, subtract, invert, feather, and edge expansion/contraction are real pixel operations.
- **Edit this object** sends a reduced crop through the existing server-only AI route and displays the best-matching object label.
- AI identification runs only on demand, leaves the user's mask unchanged, discards stale responses, and preserves local editing on failure.
- Selection highlighting stays hidden throughout object editing.
- Object editing exposes exactly the same 37 sliders as Adjust, including Levels and More adjustments.
- Sliders update only the selected object during input, leave outside pixels unchanged, and commit once at full source resolution on change.
- Object adjustments support undo and redo with restored source pixels.
- IndexedDB keeps the five most recently edited photos with full editable projects.
- Recent photos appear on the empty start page and in File, and **Edit again** restores their source and layers.
- Common editor workflows include clone, levels, histogram, straighten, resize, crop, text, layers, and export.
- Brush and shape drawing accept real pointer input without existing layers intercepting the stroke.
- The interface starts empty and neutral, keeps advanced adjustments visible, and avoids promotional copy.
- Preview and export share the same renderer.
- Desktop and mobile workflows complete without runtime errors or unexpected external requests.

## Reference workflows

- Adobe Photoshop: object selection, freehand outline, selection brush, feathering, clone, levels, and curves.
- Photopea: selection add/subtract, invert, expand/contract, feather, layers, masks, and blending.
- Affinity Photo: freehand selection, selection brush, add/subtract, edge refinement, clone/healing, and selective edits.
- Photomator: repair by painting, selective adjustments, crop/straighten, denoise, and color controls.
