# Maverick Photo Editing

A local, multi-file photo editor with Circle/Paint selection, AI object identification, selective adjustments, drawing, layers, and export.

## Golden path

1. Choose **Open** or drop in a JPG, PNG, WebP, GIF, or AVIF.
2. Zoom with the mouse wheel and pan while holding Space.
3. Use **Object → Circle** or **Paint** to select part of the photo.
4. Choose **Edit this object**. Maverick sends a small crop of the outlined area for AI identification.
5. Adjust the identified object with the same 37 sliders available on **Adjust**.
6. Undo/redo and hold **Compare** to check the result.
7. Choose **Export** for PNG, JPG, or WebP at 0.5×, 1×, or 2×.

## Object editing

- **Circle** is the default freehand outline tool. Drag around the desired area.
- Shift-drag adds a Circle selection; Option-drag subtracts one.
- **Paint** creates a precise selection. Strokes add automatically; Option paints to erase.
- **Edge** expands or contracts the selection. **Feather** softens its transition.
- **Invert** selects the opposite pixels; **Clear** removes the selection.
- **Edit this object** sends a reduced crop of the selection to the configured AI route and displays the best-matching object label.
- AI identification does not change the mask or block editing. If it fails, the local selection and all controls remain usable.
- The selection highlight is hidden throughout editing so the image stays clear.
- The Object editor has the complete **Adjust** slider set: Light, Color, Effects, Black/White point, and More adjustments.
- Each slider updates only the selected object during `input`; pixels outside the mask remain unchanged.
- On `change`, the adjustment commits once at full source resolution and creates undoable history.
- **Done editing** returns to the selection tools.

## AI identification

- `runtime-config.js` contains only the public Cloudflare Worker endpoint, never an API key.
- AI requests happen only after **Edit this object**; there is no separate Detect button or automatic selection-time request.
- The browser sends a cropped JPEG thumbnail through the existing Worker, which uses `deepseek-v4.1-flash` and returns a label and bounding box.
- The Ollama key remains in the Worker secret or local server environment. Local adjustments do not require an AI response.
- The deployed Worker health route is `https://maverick-ollama.maverickroneal.workers.dev/health`.
- To use the local Node AI route instead, clear `MAVERICK_OLLAMA_ENDPOINT` and run `node --env-file=.env server.js` with `OLLAMA_API_KEY` in the gitignored `.env` file.

## Recent photos and saving

- Maverick uses IndexedDB, not cookies, to store image projects locally.
- The five most recently edited photos are kept with a thumbnail and the full editable project.
- Further edits to the same photo update its existing recent entry.
- Open a recent photo from the empty start page or **File → Recent photos → Edit again**.
- Recent storage is specific to this browser and site origin. Clearing site data removes it.
- The current project auto-saves to IndexedDB. **File → Export project** creates a portable `.maverick.json` backup.

## Other editing tools

- **Adjust:** the same photographic controls used by Object, plus a live histogram.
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

Open `http://127.0.0.1:3000`. The configured Worker provides AI identification without a browser key. Keep the HTML, CSS, and JavaScript files together.

## Shortcuts

- ⌘/Ctrl+O: open; ⌘/Ctrl+E: export; ⌘/Ctrl+S: save
- ⌘/Ctrl+Z: undo; add Shift to redo
- ⌘/Ctrl+0: fit; ⌘/Ctrl+1: actual pixels
- B: brush; V: select; T: add text
- Space: pan; Delete: remove selected layer

## Project structure

- `index.html`: interface, recent-photo containers, and SVG icons
- `base.css`, `core.js`: base styling, shared adjustment definitions, renderer, input, and history
- `maverick.css`, `maverick.js`: drawing, layers, projects, and recent-photo storage
- `pro-tools.css`, `pro-tools.js`: Circle/Paint selection, selective adjustments, and edit sessions
- `editor-tools.js`: histogram, levels processing, straightening, resizing, and transform-aware overlay
- `ollama.js`: cropped object-identification requests and result selection
- `runtime-config.js`: public AI endpoint only
- `shared/ollama-detection.js`: backend-neutral model request and response parsing
- `fast-tools.css`, `fast-tools.js`: loaders, reduced-size live rendering, and selection history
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

Browser verification covers real PNG input, Circle selection, real AI identification, persistent unhighlighted editing, parity of all 37 sliders, selective live pixels, undo/redo, offline fallback, recent-project restore, and export.
