# Maverick Photo Editing

A local, multi-file photo editor with selective adjustments, Looks, split comparison, clickable History, editable layers, recent projects, and full-resolution export.

## Golden path

1. Choose **Open** or drop in a JPG, PNG, WebP, GIF, or AVIF.
2. Zoom with the mouse wheel and pan while holding Space.
3. Choose an inline **Look**, or adjust Light, Color, Effects, Levels, and More adjustments.
4. For a local edit, use **Object → Circle** or **Paint**, then **Edit this object**.
5. Click **Compare** for a draggable before/after split, or hold it for the original.
6. Open **History** to jump to a named earlier state.
7. Choose **Export** for PNG, JPG, or WebP at 0.5×, 1×, or 2×.

## Studio workflow

- **Looks:** 30 real presets built into Adjust, with local **Save** for current adjustment settings.
- **Split comparison:** click Compare and drag the divider. Original pixels appear on the left and edited pixels on the right. Hold Compare for a temporary original view instead.
- **History:** select any labeled state to restore it. The current state is marked.
- **Focus mode:** hide the tool rail and inspector to give the photo more room. Press F or Escape to toggle/exit.
- **Section navigation:** jump directly to Light, Color, Effects, or More adjustments.
- **Slider reset:** double-click an adjustment slider to restore its default value.
- **Layer ordering:** drag layer rows to reorder them; the operation is undoable.

## Object editing

- Object editing is completely local. It loads no AI client and makes no identification or whole-object requests.
- **Circle** is the default freehand outline tool. Shift-drag adds; Option-drag subtracts.
- **Paint** creates a precise selection. Strokes add automatically; Option paints to erase.
- **Edge**, **Feather**, **Invert**, and **Clear** refine the manual selection.
- **Edit this object** hides the highlight and opens 36 sliders from Adjust; **Tint** is omitted.
- Live previews process only the selection plus a 48-pixel source margin at a 420px working size.
- Neutral pixel passes are skipped. Auto-commits do not rebuild or replace the slider being dragged.
- Changes auto-commit after 200 ms of quiet and on release, with no Applying adjustments loader.
- Full-resolution commits support undo/redo and auto-save into the current Recent project.
- **Done editing** returns to selection tools.

## Recent photos and saving

- IndexedDB stores the five most recently edited photos with thumbnails and editable projects.
- Further edits update the same entry.
- Open work from the start page or **File → Recent photos → Edit again**.
- Use a card's trash button to delete it without opening it.
- Storage is local to this browser and site origin. Clearing site data removes it.
- **File → Export project** creates a portable `.maverick.json` backup.

## Other editing tools

- **Adjust:** photographic controls, Looks, Levels, More adjustments, and live histogram.
- **Crop:** aspect ratios, rotation, flipping, and straightening.
- **Draw:** Brush, Eraser, Circle, and Rectangle. Brush and shapes default to black; Clone is removed.
- **Text:** blank, editable text layers.
- **Layers:** selection, movement, drag ordering, visibility, locking, opacity, rotation, duplication, and blend modes.
- **File → Image size:** aspect-locked or custom resizing.

## Local development

```sh
npm install
npm start
```

Open `http://127.0.0.1:3000`. No AI key is required. Keep the HTML, CSS, and JavaScript files together.

## Shortcuts

- ⌘/Ctrl+O: open; ⌘/Ctrl+E: export; ⌘/Ctrl+S: save
- ⌘/Ctrl+Z: undo; add Shift to redo
- ⌘/Ctrl+0: fit; ⌘/Ctrl+1: actual pixels
- H: History; F: focus mode; Escape: exit focus mode
- Backslash: toggle split comparison
- B: brush; V: select; T: add text
- Space: pan; Delete: remove selected layer

## Project structure

- `index.html`: interface, SVG icons, and recent-photo containers
- `base.css`, `core.js`: base layout, adjustment definitions, renderer, input, and history
- `maverick.css`, `maverick.js`: layers, drawing, projects, and recent-photo storage
- `pro-tools.css`, `pro-tools.js`: Circle/Paint selection and optimized selective adjustments
- `editor-tools.js`: histogram, levels, straightening, resizing, and transform-aware rendering
- `fast-tools.css`, `fast-tools.js`: loaders, reduced-size rendering, and selection history
- `studio.css`, `studio.js`: professional chrome, Looks, split comparison, History, focus mode, and layer dragging
- `server.js`: local development server
- `DESIGN.md`: cited five-editor review and implemented design decisions

Run `python3 build.py` to create `maverick-photo-editing.zip` beside the project folder. Secret files and dependencies are excluded; run `npm install` after extraction. The build does not commit or push to Git.

## Verification

```sh
node --check core.js
node --check maverick.js
node --check pro-tools.js
node --check editor-tools.js
node --check fast-tools.js
node --check studio.js
python3 -m py_compile build.py
python3 build.py
```

Browser checks cover clean import and Recent restore, preset pixels, slider reset, split comparison and divider dragging, History restoration, focus mode, layer drag ordering, mobile layout, and selective Object edits. A representative restored 600×450 fixture measured a **31 ms** Object preview, with the active slider remaining connected and focused and outside pixels unchanged.
