# Maverick Photo Editing

A multi-file photo editor that works offline for local editing. Ollama object detection uses the included Cloudflare Worker or the local Node server. Keep the files together when deploying the static site.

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
- **Detect** uses `deepseek-v4.1-flash` vision detection and refines returned boxes into local pixel masks.
- **Lasso** highlights immediately, then automatically refines the outlined object with a cropped 512-pixel AI request.
- Loading indicators appear during opening, AI refinement, color edits, object actions, and export.
- Adjustment sliders use an 800-pixel live preview and settle at full preview quality after 120 ms.

## Other editing tools

- **Adjust:** photographic controls, expanded advanced adjustments, live histogram, and levels.
- **Crop:** aspect ratios, rotation, flipping, and straightening.
- **Draw:** Brush, Eraser, Clone, Circle, and Rectangle. Paint and shapes default to black.
- **Clone:** Option-click a source, then drag to copy it elsewhere.
- **Text:** blank, editable text layers.
- **Layers:** movement, visibility, locking, opacity, rotation, ordering, duplication, and blend modes.
- **File → Image size:** aspect-locked or custom resizing.

## Cloudflare deployment

The deployed Worker is:

```text
https://maverick-ollama.maverickroneal.workers.dev
```

Its health route is `/health`; detection is `/api/ollama/detect`. `runtime-config.js` already contains the full detection endpoint. The Worker accepts browser requests from `https://madfish89.github.io` and the local development origins.

The Ollama key is an encrypted Cloudflare secret named `OLLAMA_API_KEY`. It is not in browser code, Wrangler configuration, Git, or the project ZIP.

To redeploy after changes:

```sh
cd cloudflare
npm install
npx wrangler login
npx wrangler deploy --secrets-file .dev.vars
```

For a new local Worker setup, copy `cloudflare/.dev.vars.example` to `cloudflare/.dev.vars` and save your key there. Never commit that file. Change `ALLOWED_ORIGIN` in `cloudflare/wrangler.jsonc` if the GitHub Pages owner changes.

Publish the static HTML, CSS, JavaScript, and `runtime-config.js` to GitHub Pages. The Cloudflare folder is backend source and is not required by the static site at runtime.

Test the deployed Worker through the app's test code:

```sh
OLLAMA_TEST_ENDPOINT=https://maverick-ollama.maverickroneal.workers.dev/api/ollama/detect \
OLLAMA_TEST_ORIGIN=https://madfish89.github.io \
npm run test:ollama
```

## Local development

1. Run `npm install`.
2. Save `OLLAMA_API_KEY=your_key` in the project's gitignored `.env` file.
3. Run `npm start` and open `http://127.0.0.1:3000`.

The configured Cloudflare endpoint works in local development too. To use only the local Node route, clear `MAVERICK_OLLAMA_ENDPOINT` in `runtime-config.js`; `server.js` will then serve `/api/ollama/detect` itself. Run the direct local API test with `npm run test:ollama`. Compare the three supported flash vision models with `npm run benchmark:models`.

## Projects and shortcuts

Projects auto-save locally with IndexedDB. **Export project** creates an editable `.maverick.json` file. The File menu includes save, restore, project import/export, image size, photo information, shortcuts, and reset.

- ⌘/Ctrl+O: open; ⌘/Ctrl+E: export; ⌘/Ctrl+S: save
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
- `fast-tools.css`, `fast-tools.js`: scanline lasso, automatic refinement, loaders, selection history, and live-preview performance
- `runtime-config.js`: public Worker endpoint, never secrets
- `shared/ollama-detection.js`: backend-neutral model request and response parsing
- `server.js`: local static server and Ollama route
- `cloudflare/`: deployable Worker, Wrangler configuration, and tests
- `test-ollama.js`: real local or deployed vision request test

Run `python3 build.py` to package the complete project as `maverick-photo-editing.zip` beside the project folder. Secret files and dependencies are excluded; run `npm install` after extraction.

## Verification

Tests cover the editing workflows, real Ollama replies, exact object-mask coverage, Worker health and CORS, and deployed detection using the GitHub Pages origin. The deployed Worker also completed a real browser-originated detection from Maverick without runtime errors. Performance tests measured a 120-point, 2400 × 1800 lasso at about 11 ms and verified immediate highlighting, AI refinement, selection-aware undo/redo, object dragging, loading indicators, and 800-to-1400-pixel preview settling. No commit or Git push is performed by the build.
