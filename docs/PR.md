# Local diagram version history

## Problem and implementation

Undo is useful during editing. Diagram authors also need named checkpoints they can revisit after restarting the browser. The web app now offers **Main menu > Version history** to save, browse, rename, delete, preview, compare, and restore checkpoints.

- The IndexedDB repository uses the existing idb-keyval dependency. Each version is a self-contained snapshot with live elements, drawing name and background, and referenced images. Transactional updates protect checkpoint writes across tabs.
- Imported or retained collaborative drawings get a distinct local timeline. The ID follows the app's local autosave state, including ordinary tab synchronization. The public editor adds an optional successful file-import callback.
- Comparison matches stable IDs. Shared-scale previews show additions in green, removals in red, modifications in amber, and moves with dashed blue outlines. The change selector lists the categories for each affected element.
- Restore saves the outgoing scene and the restored checkpoint together before updating the editor. Undo and Redo use the editor's existing change store. The normal autosave path persists the resulting scene.

See [DESIGN.md](./DESIGN.md) for alternatives, module responsibilities, and tradeoffs.

## Launch and manual reproduction

From the repository root in Windows PowerShell:

```powershell
yarn.cmd install --frozen-lockfile
yarn.cmd --cwd excalidraw-app vite --host 127.0.0.1
```

1. Open the local address printed by Vite. Draw a rectangle and add a text label.
2. Open **Main menu > Version history**. Enter **Version 1** and choose **Save version**.
3. Close the dialog. Move the rectangle, edit the label, and add an arrow. Save **Version 2**.
4. Choose **Compare versions**. Select Version 1 as older and Version 2 as newer. Inspect the rectangle in the change selector and look for the blue outline in both previews.
5. Exit comparison. Select Version 1 and choose **Restore > Confirm restore**. Check the canvas and verify that Version 2 and **Before restore** remain available.
6. Close history. Undo and redo the restoration, then refresh and reopen history.
7. Rename a version and confirm a deletion. To verify document isolation, open a different Excalidraw file and check that it starts with an empty history.

## Validation

| Command from repository root | Result |
| --- | --- |
| `yarn.cmd test:app run excalidraw-app/tests/versionHistory.test.ts excalidraw-app/tests/versionHistory.system.test.tsx` | Eight repository/comparison tests and two editor workflow tests passed. |
| `yarn.cmd test:app run --maxWorkers=4 --minWorkers=1 --silent` | All 131 test files passed. Vitest reported 1,943 passing tests, 47 skipped and one todo. |
| `yarn.cmd test:typecheck` | TypeScript passed. |
| `yarn.cmd test:code` | ESLint passed with the repository's maximum-warning limit. |
| `yarn.cmd build:app` | Vite built the web app and its service worker. Warnings included unresolved Assistant font URLs, large chunks and outdated Browserslist data. |
| `node_modules/.bin/prettier.cmd --check docs/DESIGN.md docs/PR.md docs/Final-Project-Code-Complete.md` | Passed. The new TypeScript and SCSS files also passed their scoped Prettier check. |
| `git diff --check 9734ee4e2..HEAD` | Passed. |

Headless Chrome sessions exercised the production bundle served with `yarn.cmd --cwd excalidraw-app vite preview --host 127.0.0.1 --port 4173 --strictPort`. The first saved two versions of one drawing, restored the one-element version, reloaded the page, and found all four entries. The second drew and moved shapes, read the actual canvas pixels for green, red, amber and dashed-blue outlines, then renamed a version, canceled a deletion, and confirmed deletion. A final run pressed Undo and Delete while comparing and verified that the active scene retained both elements.

Earlier runs exposed a preview-label error, a dialog accessibility regression for callers with their own title markup, and an undo test fixture that bypassed the editor's revision tracking. Each was corrected. Final review also restricted restore to the two supported scene settings, deferred opening the history database until first use, and preserved the outgoing backup if an editor operation fails after the storage commit. The final workflow edits through the supported scene update API and asserts the restore, undo, redo, and reload results.

## Compatibility, security, and limits

History is scoped to the current local browser and origin. History records never enter collaboration, scene export, or cloud storage. An imported file creates a fresh timeline even if it was opened earlier. Prior timelines remain in storage after replacement but there is no timeline picker. Full snapshots can use substantial storage for image-heavy drawings. The UI is currently English.

Previews use the existing canvas exporter. They do not attach saved HTML or create interactive links. Restoration normalizes elements, preserves ordinary images and bindings, disables embedded active content, and preserves the current file handle. Review the drawing replacement hooks, recovery from quota failure, and the separation between the IndexedDB checkpoint commit and the app's existing local scene autosave.

## Changed files

| Area | Existing files modified | Files added |
| --- | --- | --- |
| Web app and collaboration | `excalidraw-app/App.tsx`, `excalidraw-app/collab/Collab.tsx`, `excalidraw-app/components/AppMainMenu.tsx` | `excalidraw-app/components/VersionHistoryDialog.tsx`, `excalidraw-app/components/VersionHistoryDialog.scss`, `excalidraw-app/components/VersionPreview.tsx` |
| Persistence and comparison | `excalidraw-app/data/LocalData.ts`, `excalidraw-app/data/localStorage.ts` | `excalidraw-app/data/versionSnapshots.ts`, `excalidraw-app/data/versionHistory.ts`, `excalidraw-app/data/versionComparison.ts` |
| Editor integration | `packages/excalidraw/actions/actionExport.tsx`, `packages/excalidraw/actions/types.ts`, `packages/excalidraw/components/App.tsx`, `packages/excalidraw/components/Dialog.tsx`, `packages/excalidraw/history.ts`, `packages/excalidraw/index.tsx`, `packages/excalidraw/types.ts` |  |
| Verification |  | `excalidraw-app/tests/versionHistory.test.ts`, `excalidraw-app/tests/versionHistory.system.test.tsx` |
| Documentation |  | `docs/DESIGN.md`, `docs/PR.md`, `docs/Final-Project-Code-Complete.md` |

## Local implementation commits

The feature branch is `feat/diagram-version-history`.

| Commit      | Change                                                 |
| ----------- | ------------------------------------------------------ |
| `0b201039f` | Snapshot storage, design, and comparison               |
| `7691f1080` | Web editor integration and visual history interface    |
| `40fed998c` | Repository and editor workflow tests                   |
| `7a83cfcdb` | Restore failure recovery and saved-settings validation |
| `74f32a4bc` | Keyboard and clipboard isolation inside history        |
