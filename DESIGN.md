# Five-editor design review

This pass uses official documentation to guide specific workflow improvements. It is not a claim of feature-for-feature parity with commercial editors.

| Editor            | Documented workflow                                                                                                                                                          | Maverick implementation                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Lightroom Classic | The Develop workspace combines presets, history, histogram, local adjustments, and Before/After views. It also supports double-clicking individual sliders to reset them.[1] | Inline **Look** presets, compact adjustment sections, live histogram, split comparison, and double-click slider reset. |
| Photoshop         | The History panel records named image states and lets the user select an earlier state to continue from it.[2]                                                               | **History** dialog with labeled states, current-state marking, and click-to-restore.                                   |
| Photopea          | Its Layers panel supports selection, visibility, opacity, blend modes, and drag-and-drop reordering.[3]                                                                      | Existing layer properties retained; rows now support drag-to-reorder with undoable history.                            |
| Affinity Photo    | Its History panel presents labeled entries and allows jumping directly to a selected state.[4]                                                                               | A compact ordered history list with direct state navigation.                                                           |
| Photomator        | Its interface places primary tools in the toolbar, contextual options in a sidebar, and offers presets plus a draggable split comparison.[5]                                 | Refined top toolbar and inspector, inline Looks, draggable before/after divider, and focus mode.                       |

## Design priorities

1. Keep the photo central and reduce unnecessary chrome.
2. Keep high-frequency actions visible and advanced controls organized.
3. Make every new control perform a real edit or navigation action.
4. Preserve undo, auto-save, editable layers, and full-resolution export.
5. Keep Object editing local: no AI request or automatic mask expansion.

## Sources

[1] https://helpx.adobe.com/lightroom-classic/desktop/process-and-develop-photos/develop-module-tools.html — Lightroom Classic Develop module
[2] https://helpx.adobe.com/photoshop/desktop/get-started/set-up-toolbars-panels/manage-image-states.html — Photoshop image states
[3] https://www.photopea.com/learn/layers — Photopea Layers
[4] https://affinity.help/photo2/en-US.lproj/pages/Panels/historyPanel.html — Affinity Photo History panel
[5] https://support.pixelmator.com/photomator-user-guide/get-started/interface-overview — Photomator interface overview
