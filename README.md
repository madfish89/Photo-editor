# Maverick Photo Editing

A local, multi-file photo editor. Keep the project files together and open `index.html` in a modern browser for offline editing. Ollama object detection requires the included local server and an API key.

## Golden path

1. Choose **Open** or drop in a JPG, PNG, WebP, GIF, or AVIF.
2. Zoom with the mouse wheel and pan while holding Space.
3. Use **Object** to select, recolor, move, duplicate, or remove part of the photo.
4. Undo/redo and hold **Compare** to check the original.
5. Choose **Export** for PNG, JPG, or WebP at 0.5×, 1×, or 2×.

## Object editing

- **Click** selects a color region. Shift-click adds a region; Option-click subtracts one.
- **Circle** detects the foreground inside a dragged ellipse.
- **Lasso** follows a freehand outline.
- **Paint** creates a selection with an adjustable brush.
- **Edge** expands or contracts the selection. **Feather** softens its transition.
- **Invert** selects the opposite pixels.
- **Apply color** adjusts hue, saturation, lightness, temperature, and tint.
- **Move**, **Duplicate**, and **Delete** preserve undo history.

## Other editing tools

- **Adjust:** photographic controls, expanded advanced adjustments, live histogram, and levels.
- **Crop:** aspect ratios, rotation, flipping, and straightening.
- **Draw:** Brush, Eraser, Clone, Circle, and Rectangle. Paint and shapes default to black.
- **Clone:** Option-click a source, then drag to copy it elsewhere.
- **Text:** blank, editable text layers.
- **Layers:** movement, visibility, locking, opacity, rotation, ordering, duplication, and blend modes.
- **File → Image size:** aspect-locked or custom resizing.

## Ollama object detection

1. Run `npm install`.
2. Save `OLLAMA_API_KEY=your_key` in the project's `.env` file. The file is gitignored and is never included in the ZIP.
3. Run `npm start` and open `http://127.0.0.1:3000`.
4. Choose **Object → Detect**. Maverick sends a reduced image to the local `/api/ollama/detect` route; `server.js` calls `mimo-v2.6-flash` with Ollama's official JavaScript client.
5. Select a returned object to convert its model box into a refined local pixel mask. Existing selections are refined as a focused region.

The key is read only by server code. Browser files contain no API key and make no direct Ollama requests. Run the real API test again with `npm run test:ollama`.

## Projects

The File menu includes save, restore, project import/export, image size, photo information, shortcuts, and reset. Projects auto-save locally with IndexedDB. **Export project** creates an editable `.maverick.json` file.

## Shortcuts

- ⌘/Ctrl+O: open
- ⌘/Ctrl+E: export
- ⌘/Ctrl+S: save
- ⌘/Ctrl+Z: undo; add Shift to redo
- ⌘/Ctrl+0: fit; ⌘/Ctrl+1: actual pixels
- B: brush; V: select; T: add text
- Space: pan; Delete: remove selected layer

## Project structure

- `index.html`: semantic interface and SVG icons
- `base.css`, `core.js`: base styling and shared editing renderer
- `maverick.css`, `maverick.js`: primary tools, layers, objects, and projects
- `pro-tools.css`, `pro-tools.js`: precision selections, selective color, and clone
- `editor-tools.js`: histogram, levels, straightening, and resizing
- `ollama.css`, `ollama.js`: detection controls and model-box mask refinement
- `server.js`: static server and server-only Ollama chat route
- `test-ollama.js`: real vision request and reply parsing test
- `GOAL.md`: product goal and acceptance criteria

Run `python3 build.py` to package the complete project as `maverick-photo-editing.zip` beside the project folder.

## Verification

Browser tests cover empty startup, real file import, cursor-centered zoom, panning, click/circle/lasso/painted selections, add/subtract, edge refinement, feathering, selective tint, object move/duplicate/delete, clone pixels, histogram and levels, straightening, resizing, source-aware undo/redo, project save/restore, and valid image downloads. Ollama tests covered real vision replies, box parsing, the browser-to-local-server route, and exact object-mask coverage. Desktop and mobile checks complete without runtime errors or unexpected external requests.
