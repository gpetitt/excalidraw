# Diagram version history design

People revising a diagram need durable checkpoints, a way to inspect what changed, and a safe way back to an earlier drawing. A local user can save, rename, delete, preview, compare, and restore checkpoints. Reloading the app must retain checkpoints. Restoring must retain later versions and produce a checkpoint of both the outgoing and restored scenes.

## Identity and persistence

The web app has one autosaved drawing slot per origin. History uses an opaque ID stored alongside the local scene settings. Existing installations share a legacy ID until the next explicit scene import. Successful file opens, scene drops, and accepted URL imports rotate the ID. A second tab adopts the ID with the existing autosave synchronization. Clearing the canvas is an edit within the current drawing. Reopening the same file is a fresh timeline because file handles are optional and paths are unavailable. The app has no browser for archived timelines from a replaced local drawing. Collaboration does not use the local timeline. History is device and browser specific and excluded from export and cloud synchronization.

A version stores a schema number, ID, diagram ID, timestamp, optional label, generated summary, live elements, drawing background and name, and referenced image data. Deleted elements are represented by absence. Sort by timestamp and then ID. The web app uses its existing idb-keyval dependency with a dedicated IndexedDB store. Per-timeline read-modify-write transactions prevent updates in one tab from rewriting another tab's changes. Two restoration entries commit together before the scene changes. Storage failures leave the live drawing alone and are reported in the dialog. Full snapshots trade storage for independent recovery. Users can delete versions to recover space.

## Architecture

```mermaid
flowchart LR
    Menu --> Dialog
    Dialog --> Comparison
    Dialog --> SnapshotService
    SnapshotService --> IndexedDB
    SnapshotService --> EditorAPI
    Dialog --> CanvasExport
    EditorAPI --> ExistingAutosave
```

The dialog is the GRASP Controller. The snapshot service owns capture and validation, and the comparison engine owns change classification as Information Experts. The repository isolates storage using an adapter and keeps IndexedDB transactions separate from the editor. The UI uses the existing dialog and canvas renderer. Stable IDs match elements. Geometry, text, style, relationships, meaningful remaining fields, and relative stacking order are compared independently. Side-by-side previews render the original styles with color-coded outlines and a selectable change list. Separate views preserve visibility of removed elements and avoid applying historical state to the editor.

Incremental patches would reduce duplicated data but add replay, migration, compaction, and deletion dependencies. Undo history is a second alternative, but it stores transient deltas and selection state and is designed for editing rather than durable checkpoints. LocalStorage is simpler but its tighter quota and synchronous writes are poor fits for embedded images. A full snapshot repository in IndexedDB keeps each checkpoint independent without a backend.

Restore uses the existing element repair and scene update APIs and captures the transition in undo history. Existing autosave persists the active drawing and files. The feature is additive for existing library consumers. Imported elements are normalized through the existing restore pipeline. Persisted versions are validated and only supported schemas are loaded. The preview uses canvas rendering and does not instantiate clickable historic links or inject markup.

Tests cover persistence and mutations, comparison categories and metadata, scope boundaries, and the menu-to-restore workflow on the real editor. Manual checks cover browser reload and visual inspection.

## Acceptance and rollout

- A local author can save an unnamed checkpoint or give it a name. A second app launch loads the same timeline, and duplicate names still refer to distinct IDs.
- A reviewer can choose any two saved versions, see both original drawings at the same scale, and identify additions, removals, modifications, and moves. The live scene stays untouched while the dialog is open.
- An author can restore a version after confirmation. Both the outgoing drawing and the restored drawing get entries. Existing entries remain available, and editor Undo and Redo apply the scene transition.
- A failed history transaction keeps the drawing in place. A confirmed deletion affects only the chosen checkpoint.
- A file open, scene drop, accepted link import, or retained collaboration scene starts a separate local timeline. Editor undo is cleared at that boundary so it cannot reintroduce a different drawing into the current timeline. Ordinary edits, including Clear Canvas, stay inside the same timeline.

## Trust boundary and limits

The record schema validates known element types, stable IDs, required structure, basic geometry and point data, and referenced image data URLs before a version becomes selectable. The restore pipeline repairs relationships and fractional order. Unsupported future-schema records are carried through mutations. Restored generated iframes become inert and restored external embeds lose their source URL, so choosing Restore cannot activate saved embedded content. Ordinary drawing links follow the editor's existing link handling. The existing file decoder and SVG normalizer handle restored image data. If a historical image ID collides with different live bytes, the restore assigns a fresh ID so Undo still refers to the live image bytes.

The app's file format is unchanged. Replacing the local drawing archives the old timeline in IndexedDB, with no in-app way to reopen or remove that archive. No automatic checkpoints, retention policy, history export, synchronization, or shared collaboration history are included. Storage remains subject to browser quotas and clearing site data erases it. Very large drawings may render slowly because checkpoint independence is prioritized over deduplication. The previews suppress frame-name decoration and interactive embeds.
