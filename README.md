# Maverick Photo Editing

A self-contained photo editor. Open `index.html` in a modern browser. No server, account, install, or network connection is required.

## Use

1. Choose **Open** or drop in a JPG, PNG, WebP, GIF, or AVIF.
2. Use the left rail for **Adjust, Crop, Object, Draw, Text, and Layers**. More adjustments are always expanded under the main adjustment controls.
3. Undo/redo and hold **Compare** to check the original.
4. Choose **Export** for PNG, JPG, or WebP at 0.5×, 1×, or 2×.

## Object editing

- Select **Object** and use **Click** to select a color region. Shift-click adds a region; Option-click subtracts one.
- Use **Circle** and drag around an object to detect the foreground inside the outline.
- Adjust **Tolerance** and toggle **Contiguous** to refine the pixel selection.
- **Apply color** changes hue, saturation, and lightness inside the selected region.
- **Move to layer** extracts the region and fills its previous location. Drag the extracted object to reposition it.
- **Delete** fills the selected region from surrounding pixels.
- Source-changing object edits support undo and redo.

## Drawing and text

- **Draw** includes Brush, Eraser, Circle, and Rectangle, all with black defaults.
- Text layers start empty and remain editable.
- Layers support movement, visibility, locking, opacity, rotation, ordering, duplication, and blend modes.

## Projects

The File menu includes save, restore, project import/export, photo information, shortcuts, and reset. Projects auto-save locally with IndexedDB. **Export project** creates an editable `.maverick.json` file.

## Shortcuts

- ⌘/Ctrl+O: open
- ⌘/Ctrl+E: export
- ⌘/Ctrl+S: save
- ⌘/Ctrl+Z: undo; add Shift to redo
- ⌘/Ctrl+0: fit; ⌘/Ctrl+1: actual pixels
- B: brush; V: select; T: add text
- Space: pan; Delete: remove selected layer

## Verification

Browser tests covered empty startup, real file import, neutral initial adjustments, empty text, pointer drawing, circle geometry, layer movement, adaptive click selection, selection add/subtract, circle-around-object selection and deletion, recoloring, object extraction, source-aware undo/redo, project save/restore, and valid PNG/JPG/WebP downloads. Desktop and mobile layouts completed without runtime errors or unexpected network resources.

## Rebuild

Editable sources are `index.template.html`, `maverick.css`, and `maverick.js`. Run:

```sh
python3 build.py
```

The generated `index.html` is the complete deliverable.
# Photo-editor
