# Final Project: Code Complete

## Feature and acceptance

An Excalidraw author can create a named or automatically labeled checkpoint, browse it after restarting, rename or delete it, preview it without altering the canvas, compare it with another checkpoint, and restore it with confirmation. The outgoing scene and later versions remain recoverable. Comparison includes added, removed, moved, resized, text, style, relationship, stacking, and other element changes.

## Conventions and design

The web app provides the menu and dialog. It uses the existing editor scene update, local autosave, canvas rendering, and repair APIs. The package import callback is optional for hosts. Storage follows the app's idb-keyval convention and comparison is independent of editor undo. Browser APIs introduced by the preview use the mounted node's owner document.

Full snapshots preserve image bytes and remain independent when a neighboring version is deleted. Shared-scale comparison keeps position changes visible in small drawings. Diagram identity follows the local canvas slot and rotates when another drawing replaces it. Retaining the remote drawing after a session starts a new local timeline.

## Automated tests

All ten feature tests passed, including the real editor workflows for restoration and separate histories after file import. All 131 test files passed. Vitest reported 1,943 passing tests, 47 skipped, and one todo. TypeScript, ESLint, and the web production build passed. Headless Chrome verified all four comparison colors, rename and delete, restoration, and persistence across page reload. The [PR notes](./PR.md) contain the commands and detailed results.

## Self-review

1. An undo assertion exposed that restoring historical element revisions could bypass the editor's delta detection. Restoration now issues fresh revisions for elements that already exist, and the workflow checks both Undo and Redo.
2. The first scope check covered separate repository keys. A real file-import workflow now checks isolation through the running editor and a subsequent remount.
3. Review of image restoration exposed a potential collision between historical and live image bytes under the same ID. Restore assigns a fresh file ID for the historical bytes, and a unit test verifies the new scene reference and preserved original file.

## Likely reviewer questions

- **Why not keep incremental patches?** Full snapshots trade disk space for independent reconstruction and deletion. The IndexedDB storage path provides room for images without adding a backend.
- **Why is a reopened file a fresh timeline?** The browser may not expose a persistent file handle, and names can collide. A new opaque ID is safer than guessing the two drawings are the same.
- **Can a saved embed execute on restore?** The preview draws on canvas. Restore disables generated iframe content and external embed sources. Ordinary editor links keep their existing behavior.
- **What happens if storage fills during restore?** The outgoing and restored checkpoints share an IndexedDB transaction. The editor is updated only after it succeeds. A test verifies that a rejected write leaves the editor untouched.

## AI-assisted development log

Codex investigated the scene import, persistence, undo, dialog, and renderer paths and wrote the design before editing production code. Codex implemented the feature, added repository and editor workflow tests, and used a failing undo test to trace the editor's version nonce requirement. The repository's own lint, type checking, Vitest, and Vite commands were used for verification. A mistakenly broad formatting command was stopped. Two affected generated artifacts were recovered from their original reporting inputs. The original whitespace of the untracked characterization Markdown was unavailable.

## Five-minute demo

| Time | Action |
| --- | --- |
| 0:00 | Draw a rectangle and label. Save Version 1 from the main menu. |
| 1:00 | Move the rectangle, change the label, and add an arrow. Save Version 2. |
| 2:00 | Compare Version 1 and Version 2. Inspect the changed rectangle and point out the movement outline, text change, and green arrow. |
| 3:00 | Restore Version 1. Show Version 2 and Before restore still in the list. Close the dialog and undo and redo the restore. |
| 4:00 | Refresh, reopen history, and verify persistence. Open a different file and show that it begins with a separate timeline. |
