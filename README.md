# Maverick Photo Editing

A local, multi-file photo editor with manual object selection, live recoloring, drawing, layers, and export. The editor does not load a browser AI module or make model requests.

## Golden path

1. Choose **Open** or drop in a JPG, PNG, WebP, GIF, or AVIF.
2. Zoom with the mouse wheel and pan while holding Space.
3. Use **Object → Circle** or **Paint** to select part of the photo.
4. Choose **Edit this object** and adjust its color live.
5. Undo/redo and hold **Compare** to check the result.
6. Choose **Export** for PNG, JPG, or WebP at 0.5×, 1×, or 2×.

## Object editing

- **Circle** is the default freehand outline tool. Drag around the desired area.
- Shift-drag adds a Circle selection; Option-drag subtracts one.
- **Paint** creates a precise selection. Strokes add automatically; Option paints to erase.
- **Edge** expands or contracts the selection. **Feather** softens its transition.
- **Invert** selects the opposite pixels; **Clear** removes the selection.
- **Edit this object** opens the live color editor after selection is complete.
- Choose an exact color with the color picker or a named option from **Tint**.
- **Hue**, **Saturation**, **Lightness**, and **Strength** update the preview during input.
- Color changes use the original selected colors as their base, so repeated adjustments do not compound.
- Completed adjustments commit at full source resolution and create undoable history entries.
- **Move**, **Duplicate**, and **Delete** remain available in the object editor.

## Recent photos and saving

- Maverick uses IndexedDB, not cookies, to store image projects locally.
- The five most recently edited photos are kept with a thumbnail and the full editable project.
- Further edits to the same photo update its existing recent entry.
- Open a recent photo from the empty start page or **File → Recent photos → Edit again**.
- Recent storage is specific to this browser and site origin. Clearing site data removes it.
- The current project also auto-saves to IndexedDB. **File → Export project** creates a portable `.maverick.json` backup.

## Other editing tools

- **Adjust:** photographic controls, expanded advanced adjustments, live histogram, and levels.
- **Crop:** aspect ratios, rotation, flipping, and straightening.
- **Draw:** Brush, Eraser, Clone, Circle, and Rectangle. Paint and shapes default to black.
- Brush strokes work over existing shapes without accidentally moving the shape.
- **Text:** blank, editable text layers.
- **Layers:** movement, visibility, locking, opacity, rotation, ordering, duplication, and blend modes.
- **File → Image size:** aspect-locked or custom resizing.

## Local development

```sh
npm install
npm start
```

Open `http://127.0.0.1:3000`. No AI key is required for the editor. Keep the HTML, CSS, and JavaScript files together.

## Shortcuts

- ⌘/Ctrl+O: open; ⌘/Ctrl+E: export; ⌘/Ctrl+S: save
- ⌘/Ctrl+Z: undo; add Shift to redo
- ⌘/Ctrl+0: fit; ⌘/Ctrl+1: actual pixels
- B: brush; V: select; T: add text
- Space: pan; Delete: remove selected layer

## Project structure

- `index.html`: interface, recent-photo containers, and SVG icons
- `base.css`, `core.js`: base styling, shared renderer, input, and history
- `maverick.css`, `maverick.js`: drawing, layers, projects, and recent-photo storage
- `pro-tools.css`, `pro-tools.js`: Circle/Paint selection and live object color
- `editor-tools.js`: histogram, levels, straightening, and resizing
- `fast-tools.css`, `fast-tools.js`: loaders, reduced-size live rendering, and selection history
- `server.js`: local development server

Run `python3 build.py` to package the project as `maverick-photo-editing.zip` beside the project folder. Secret files and dependencies are excluded; run `npm install` after extraction. The build does not commit or push to Git.

## Verification

Run syntax and packaging checks with:

```sh
node --check core.js
node --check maverick.js
node --check pro-tools.js
node --check editor-tools.js
node --check fast-tools.js
python3 -m py_compile build.py
python3 build.py
```

Browser verification covers real PNG input, Circle and Paint pointer handlers, live color edits, full-resolution rendering, undo, Draw over existing layers, recent-project restore, the five-photo limit, mobile layout, and export.
