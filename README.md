# Maverick Photo Editing

A local, multi-file photo editor with Circle/Paint selection, AI-assisted whole-object masking, selective adjustments, drawing, layers, and export.

## Golden path

1. Choose **Open** or drop in a JPG, PNG, WebP, GIF, or AVIF.
2. Zoom with the mouse wheel and pan while holding Space.
3. Use **Object → Circle** or **Paint** to select part of the photo.
4. Choose **Edit this object**. Maverick locates the outlined object and expands the mask to its full edges.
5. Adjust the object with 36 sliders from **Adjust**; the separate Tint control is omitted.
6. Changes preview and save automatically without an **Applying adjustments** loader.
7. Undo/redo and hold **Compare** to check the result.
8. Choose **Export** for PNG, JPG, or WebP at 0.5×, 1×, or 2×.

## Object editing

- **Circle** is the default freehand outline tool. Drag around the desired area, even if the outline is approximate.
- Shift-drag adds a Circle selection; Option-drag subtracts one.
- **Paint** creates a precise selection. Strokes add automatically; Option paints to erase.
- **Edge** expands or contracts the selection. **Feather** softens its transition.
- **Invert** selects the opposite pixels; **Clear** removes the selection.
- **Edit this object** sends a reduced crop with surrounding context to the configured AI route.
- The returned bounding box locates the object; a local connected-foreground mask expands beyond an inaccurate box to the object's actual edges.
- No object class or classification label is shown.
- If AI fails, the original outline and all local controls remain usable.
- The selection highlight stays hidden throughout editing.
- Object controls match **Adjust**, except **Tint** is omitted: Light, remaining Color controls, Effects, Black/White point, and More adjustments.
- Every slider updates only the selected object during `input`; outside pixels remain unchanged.
- Slider changes auto-commit at full source resolution after a short 160 ms quiet period. Releasing the slider also commits immediately.
- Saving is silent: there is no **Applying adjustments** loader or separate Apply button.
- Committed changes create undoable history and auto-save into the current Recent project.
- **Done editing** returns to the selection tools.

## AI whole-object selection

- `runtime-config.js` contains only the public Cloudflare Worker endpoint, never an API key.
- AI requests happen only after **Edit this object**; there is no Detect button or selection-time request.
- The browser sends a cropped JPEG thumbnail through the existing Worker, which uses `deepseek-v4.1-flash` and returns bounding boxes.
- The model label is ignored. Local mask cleanup and connected foreground expansion determine the editable selection.
- The Ollama key remains in the Worker secret or local server environment. Local adjustments do not require an AI response.
- The deployed Worker health route is `https://maverick-ollama.maverickroneal.workers.dev/health`.
- To use the local Node AI route instead, clear `MAVERICK_OLLAMA_ENDPOINT` and run `node --env-file=.env server.js` with `OLLAMA_API_KEY` in the gitignored `.env` file.

## Recent photos and saving

- Maverick uses IndexedDB, not cookies, to store image projects locally.
- The five most recently edited photos are kept with a thumbnail and the full editable project.
- Further edits to the same photo update its existing recent entry.
- Open a recent photo from the empty start page or **File → Recent photos → Edit again**.
- Use the trash button on a recent card to delete that stored photo without opening it.
- Recent storage is specific to this browser and site origin. Clearing site data removes it.
- The current project auto-saves to IndexedDB. **File → Export project** creates a portable `.maverick.json` backup.

## Other editing tools

- **Adjust:** photographic controls, Levels, More adjustments, and a live histogram.
- **Crop:** aspect ratios, rotation, flipping, and straightening.
- **Draw:** Brush, Eraser, Circle, and Rectangle. Paint and shapes default to black. Clone is removed.
- Brush strokes work over existing shapes without accidentally moving the shape.
- **Text:** blank, editable text layers.
- **Layers:** movement, visibility, locking, opacity, rotation, ordering, duplication, and blend modes.
- **File → Image size:** aspect-locked or custom resizing.

## Local development

```sh
npm install
npm start
```

Open `http://127.0.0.1:3000`. The configured Worker provides AI masking assistance without a browser key. Keep the HTML, CSS, and JavaScript files together.

## Shortcuts

- ⌘/Ctrl+O: open; ⌘/Ctrl+E: export; ⌘/Ctrl+S: save
- ⌘/Ctrl+Z: undo; add Shift to redo
- ⌘/Ctrl+0: fit; ⌘/Ctrl+1: actual pixels
- B: brush; V: select; T: add text
- Space: pan; Delete: remove selected layer

## Project structure

- `index.html`: interface, recent-photo containers, and SVG icons
- `base.css`, `core.js`: base styling, shared adjustment definitions, renderer, input, and history
- `maverick.css`, `maverick.js`: drawing, layers, projects, and deletable recent-photo storage
- `pro-tools.css`, `pro-tools.js`: Circle/Paint selection, silent selective adjustments, and edit sessions
- `editor-tools.js`: histogram, levels processing, straightening, resizing, and transform-aware overlay
- `ollama.js`: cropped detection requests and whole-object mask construction
- `runtime-config.js`: public AI endpoint only
- `shared/ollama-detection.js`: backend-neutral model request and response parsing
- `fast-tools.css`, `fast-tools.js`: non-adjustment loaders, reduced-size live rendering, and selection history
- `server.js`: local static server and optional local AI route

Run `python3 build.py` to package the project as `maverick-photo-editing.zip` beside the project folder. Secret files and dependencies are excluded; run `npm install` after extraction. The build does not commit or push to Git.

## Verification

```sh
node --check core.js
node --check maverick.js
node --check pro-tools.js
node --check editor-tools.js
node --check ollama.js
node --check fast-tools.js
python3 -m py_compile build.py
python3 build.py
```

Browser verification uses real PNG input and a partial Circle outline. Checks cover exact whole-object bounds, no classification label, 36 sliders with Tint removed, input-only silent auto-save into IndexedDB, unchanged outside pixels, AI failure fallback, Clone removal, and recent-photo deletion.
