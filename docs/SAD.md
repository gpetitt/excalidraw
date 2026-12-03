# Excalidraw Software Architecture Document

**CSCI 360: Software Architecture, Security, and Testing**

**Fall 2026 · Final Project Part 2**

**Student: Grant Petitt**

**Repository:** [gpetitt/excalidraw](https://github.com/gpetitt/excalidraw)

**Final implementation branch:** [feat/a8-design-patterns](https://github.com/gpetitt/excalidraw/tree/feat/a8-design-patterns), revision `2a5540ae49bbc4b890486a42c08a4a093feef60f`

**Documentation branch:** `feat/final-project-part-2`

## Contents

1. [Introduction](#1-introduction)
2. [Use Case View](#2-use-case-view)
3. [Logical View](#3-logical-view)
4. [Architectural View](#4-architectural-view)
5. [GRASP Analysis](#5-grasp-analysis)
6. [Design Patterns](#6-design-patterns)
7. [Security Analysis](#7-security-analysis)
8. [Global and Cultural Impact](#8-global-and-cultural-impact)
9. [Testing](#9-testing)
10. [Activity and State Diagrams](#10-activity-and-state-diagrams)
11. [Architecture Decision Records](#11-architecture-decision-records)
12. [Conclusion](#12-conclusion)

## 1. Introduction

Excalidraw is an open-source, browser-based whiteboard for creating hand-drawn-style diagrams, sketches, and visual notes. Its intended users include people drawing on their own, collaborators sharing a live canvas, and developers embedding the editor in a web application. Those roles follow from the product and SDK capabilities. [Repository README](../README.md), [Excalidraw SDK](https://plus.excalidraw.com/docs/sdk)

The web app uses TypeScript and React, Jotai for shared UI state, browser canvas rendering, and Vite for the application build. It distributes editor and element logic as workspace packages. Live rooms use Socket.IO and Firebase integration. Local Version History uses IndexedDB through `idb-keyval`. [Root manifest](../package.json), [App manifest](../excalidraw-app/package.json), [Collaboration client](../excalidraw-app/collab/Collab.tsx), [History repository](../excalidraw-app/data/versionHistory.ts)

This document traces user goals to the application boundaries, code, and verification evidence. My Part 1 contribution was **Version History and Rollback**. An editor can save a durable local checkpoint, see what changed, and restore a version while preserving later checkpoints and a copy of the outgoing scene. The canvas, export, undo and redo, and live collaboration are existing upstream capabilities. The feature integrates with the existing editor and autosave paths. A8 subsequently introduced comparison strategies and extracted restoration snapshot preparation. [Part 1 record](Final-Project-Code-Complete.md), [Implementation and validation](PR.md), [A8 record](A8-Design-Patterns.md)

A **scene** is the drawing's live elements plus relevant settings and assets. A **snapshot** is a saved copy of the scene data needed for recovery. A **timeline** is the set of checkpoints associated with one local drawing ID. An **SSD** shows observable messages across the system boundary. Internal sequence diagrams show calls between actual modules. UML multiplicities describe how many instances can participate at an association end. A dashed arrow in a design class diagram denotes a dependency. Stereotypes distinguish TypeScript types and function components from classes. The use case diagram uses Mermaid ellipses for goals and a boundary rectangle for the web app.

## 2. Use Case View

### Actors and system requirements

The **canvas creator** edits and exports drawings and manages local versions. A **remote collaborator** joins a live room and edits its shared scene. The **Socket.IO relay** and **Firebase services** support the collaboration use case. A **host application developer** integrates the editor through the SDK. That developer falls outside the web-app boundary of this diagram. The browser's local stores are infrastructure within the system design. [Earlier requirements](<Requirements and Use Cases>), [SDK entry point](../packages/excalidraw/index.tsx), [Collaboration transport](../excalidraw-app/collab/Portal.tsx), [Firebase integration](../excalidraw-app/data/firebase.ts)

| ID | Functional requirement | Evidence |
| --- | --- | --- |
| FR-1 | Draw, connect, move, and style elements on the canvas. | [Editor](../packages/excalidraw/components/App.tsx), [Element creation](../packages/element/src/newElement.ts) |
| FR-2 | Preview and export a drawing as a PNG with selected export options. | [Image export dialog](../packages/excalidraw/components/ImageExportDialog.tsx), [Blob export](../packages/excalidraw/data/blob.ts) |
| FR-3 | Start or join a live room and exchange scene updates. | [Collab](../excalidraw-app/collab/Collab.tsx), [Portal](../excalidraw-app/collab/Portal.tsx) |
| FR-4 | Autosave the live local drawing and reload it later. | [LocalData](../excalidraw-app/data/LocalData.ts), [Local scene storage](../excalidraw-app/data/localStorage.ts) |
| FR-5 | Save, browse, preview, compare, restore, rename, and delete local checkpoints. | [Version History dialog](../excalidraw-app/components/VersionHistoryDialog.tsx), [History repository](../excalidraw-app/data/versionHistory.ts) |

```mermaid
flowchart LR
    creator["Actor: Canvas creator"]
    peer["Actor: Remote collaborator"]
    relay["Supporting actor: Socket.IO relay"]
    firebase["Supporting actor: Firebase"]
    subgraph app["Excalidraw web app"]
        draw([Create and edit drawing])
        png([Export drawing as PNG])
        room([Collaborate in a live room])
        save([Save a version])
        browse([Browse version history])
        preview([Preview a version])
        compare([Compare two versions])
        restore([Restore a version])
        rename([Rename a version])
        remove([Delete a version])
    end
    creator --- draw & png & room
    creator --- save & browse & preview & compare & restore & rename & remove
    peer --- room
    room --- relay & firebase
```

The lines show actor participation. Browsing provides entry to the other history operations. Opening the dialog alone does not run a comparison, restore, rename, or deletion, so the diagram does not mark these goals as required included behavior. Restore confirmation and preservation of the outgoing scene are steps of one use case.

**Version History user story:** As a person revising a diagram, I want to save and compare checkpoints and restore an earlier state, so I can revisit a decision without losing later work. I selected this scope for the course project. The Part 1 design records the problem and acceptance criteria. I found no documented upstream request for this feature in the project artifacts reviewed. [Part 1 Wiki](https://github.com/gpetitt/excalidraw/wiki/Final-Project-Part-1), [Feature design](DESIGN.md)

### Refined existing use cases

| Use case | Preconditions | Main success scenario | Alternative flows and postconditions |
| --- | --- | --- | --- |
| Create a system diagram | Editor is ready and accepts interaction. | Select a tool, draw and release a shape, and repeat with text or connectors. Select elements to adjust style. | A canceled gesture does not complete a new shape. Completed elements are in the active scene. Local autosave and editor undo follow their existing paths. |
| Export PNG | A scene and exportable elements are available. | Open image export, choose options, inspect the preview, and request PNG. The browser receives generated image data for saving. | A failed export displays an error. Export does not create a Version History entry. |
| Collaborate in a live room | The browser can reach the collaboration services. | Start a session, share its room link, and exchange updates with a peer who joins. | Connection and decryption errors are handled by collaboration code. Concurrent element updates use reconciliation. The local history control is unavailable in a live room. |

[Editor](../packages/excalidraw/components/App.tsx), [Image export dialog](../packages/excalidraw/components/ImageExportDialog.tsx), [Collab](../excalidraw-app/collab/Collab.tsx), [Web app](../excalidraw-app/App.tsx)

### Version History use cases

All seven use cases require an active local drawing outside live collaboration. Mutations require the current drawing to remain valid for the open dialog.

| ID and goal | Preconditions | Main success scenario | Alternative flows and postconditions |
| --- | --- | --- | --- |
| VH-1 Save a version | History loaded and referenced images available. | Enter an optional name and select Save version. Capture the scene, summarize changes since the latest displayed version, and append the new record. | A missing image or failed write shows an error. Success adds and selects a checkpoint. The live scene is unchanged. |
| VH-2 Browse history | Editor and local drawing ID available. | Open Version history from the main menu. Load valid records newest first and display the latest entry when available. | An empty timeline shows an empty state. Failed loading shows an error. Browsing does not mutate the timeline. |
| VH-3 Preview a version | At least one saved version. | Select the version. Read its label, timestamp and summary, and render the saved scene on a preview canvas. | Selecting another version replaces the preview. The live editor and snapshots are unchanged. |
| VH-4 Compare two versions | At least two saved versions. | Enter comparison, choose Older and Newer, and inspect the summary, synchronized bounds and change outlines. Optionally isolate a changed element. | Equal IDs prompt for two different versions. Exit comparison to return to single preview. The live drawing is unchanged. |
| VH-5 Restore a version | Target selected in the active drawing's history. | Request and confirm restore. Prepare the target and backup, save both restoration records together, verify identity and drift, then apply the target to the editor. | Cancel leaves state unchanged. Failed append prevents applying the target. Failed post-write checks trigger removal of both appended records. Editor failure triggers removal of the restored record and retains the outgoing backup. Success keeps prior checkpoints and selects the new restored entry. |
| VH-6 Rename a version | Target selected. | Open Rename, edit the name, and select Save name. | Cancel leaves the record alone. A stale ID causes an error. Success updates only the trimmed label. Blank names fall back to a date label. |
| VH-7 Delete a version | Target selected. | Request deletion, confirm, and refresh the list from the returned records. | Cancel leaves the record alone. If the ID is already absent, the removal filter is effectively a no-op. Success leaves the live drawing and other checkpoints intact. |

[Dialog behavior](../excalidraw-app/components/VersionHistoryDialog.tsx), [Repository operations](../excalidraw-app/data/versionHistory.ts), [Snapshot validation and sorting](../excalidraw-app/data/versionSnapshots.ts)

## 3. Logical View

### Domain model

The model describes concepts. A local drawing has a timeline, even when it has no checkpoints. A checkpoint belongs to one timeline and records one scene state. Scene states own their element copies, and a comparison uses one state in each role. An image element can refer to a saved image asset. The room relationship describes an active editing mode, separate from the local checkpoint timeline. Prior references to contributor permission levels are excluded because the examined model does not establish those attributes. [Earlier domain analysis](https://github.com/gpetitt/excalidraw/wiki/Build-Demo-and-Applied-Analysis), [Snapshot types](../excalidraw-app/data/versionSnapshots.ts), [Comparison](../excalidraw-app/data/versionComparison.ts), [Collab](../excalidraw-app/collab/Collab.tsx)

```mermaid
classDiagram
    class LocalDrawing
    class DrawingTimeline
    class Checkpoint
    class SceneState
    class DrawingElement
    class ImageAsset
    class ComparisonResult
    class ElementChange
    class LiveRoom
    class SharedDrawing
    class Collaborator
    LocalDrawing "1" *-- "1" DrawingTimeline
    DrawingTimeline "1" *-- "0..*" Checkpoint
    Checkpoint "1" *-- "1" SceneState : records
    LocalDrawing "1" *-- "1" SceneState : active state
    SceneState "1" *-- "0..*" DrawingElement
    SceneState "1" *-- "0..*" ImageAsset
    DrawingElement "0..*" --> "0..1" ImageAsset : image reference
    ComparisonResult "0..*" --> "2" SceneState : before and after
    ComparisonResult "1" *-- "0..*" ElementChange
    LiveRoom "1" -- "1" SharedDrawing
    LiveRoom "0..1" -- "0..*" Collaborator : active participation
```

The active-state and checkpoint-state associations refer to different copies. The comparison result holds change IDs and category lists in code. It does not persist a graph of object references.

### Design class diagrams

`VersionHistory` is the repository class. Its default `HistoryStorage` is an object returned by `createHistoryStorage`. `Snapshot`, `SnapshotScene`, and `SnapshotEditor` are type aliases. The restore function isolates snapshot preparation and depends on the comparison and snapshot modules without a reverse runtime import. [VersionHistory](../excalidraw-app/data/versionHistory.ts), [Snapshot types](../excalidraw-app/data/versionSnapshots.ts), [Restore preparation](../excalidraw-app/data/versionRestoreSnapshots.ts)

```mermaid
classDiagram
    class VersionHistory {
        -diagramId: string
        -storage: HistoryStorage
        +list() Promise~Snapshot[]~
        +get(id)
        +append(entries, restoredId)
        +restore(version, editor, isCurrent)
        +rename(id, name)
        +remove(id)
        -change(transform)
        -discard(ids)
    }
    class HistoryStorage {
        <<type alias>>
        +read(id) Promise~unknown~
        +update(id, transform) Promise~void~
    }
    class createHistoryStorage {
        <<function>>
    }
    class Snapshot {
        <<type alias>>
        +schema: 1
        +id: string
        +diagramId: string
        +createdAt: number
        +name: string
        +summary: string
        +scene: SnapshotScene
    }
    class SnapshotScene {
        <<type alias>>
        +elements: readonly NonDeletedExcalidrawElement[]
        +appState
        +files: BinaryFiles
    }
    class prepareRestorationSnapshots {
        <<function>>
    }
    class SnapshotEditor {
        <<type alias>>
        +getSceneElements()
        +getSceneElementsMapIncludingDeleted()
        +getAppState()
        +getFiles()
        +addFiles(files)
        +updateScene(scene)
        +setViewport(options)
    }
    VersionHistory --> HistoryStorage : uses
    VersionHistory ..> createHistoryStorage : default factory
    createHistoryStorage ..> HistoryStorage : returns
    VersionHistory ..> Snapshot : reads and writes
    Snapshot *-- SnapshotScene
    VersionHistory ..> prepareRestorationSnapshots : delegates
    prepareRestorationSnapshots ..> SnapshotEditor : captures
    prepareRestorationSnapshots ..> Snapshot : constructs
```

`ComparisonStrategy` is a module-private interface. `fieldStrategies`, `createOrderStrategy`, and `createOtherStrategy` supply structurally typed objects. The `VersionHistoryDialog`, `SinglePreview`, `VersionComparison`, and `VersionPreview` participants are React function components. The app passes `ExcalidrawImperativeAPI` to the dialog. `SnapshotEditor` is a `Pick` of that API. [Comparison strategy](../excalidraw-app/data/versionComparison.ts), [UI components](../excalidraw-app/components/VersionHistoryDialog.tsx), [Preview](../excalidraw-app/components/VersionPreview.tsx), [Editor API type](../packages/excalidraw/types.ts)

```mermaid
classDiagram
    class VersionHistoryDialog {
        <<function component>>
        +diagramId
        +editor
        +isCurrent
        +onClose
    }
    class SinglePreview {
        <<function component>>
    }
    class VersionComparison {
        <<function component>>
    }
    class VersionPreview {
        <<function component>>
    }
    class ExcalidrawImperativeAPI {
        <<interface>>
    }
    class VersionHistory
    class compareScenes {
        <<function>>
    }
    class ComparisonStrategy {
        <<interface>>
        +kind: ModificationKind
        +hasChanged(before, after) boolean
    }
    class fieldStrategies {
        <<array of strategy objects>>
    }
    class createOrderStrategy {
        <<function>>
    }
    class createOtherStrategy {
        <<function>>
    }
    VersionHistoryDialog ..> VersionHistory : creates
    VersionHistoryDialog ..> ExcalidrawImperativeAPI : receives
    VersionHistoryDialog ..> SinglePreview : renders
    VersionHistoryDialog ..> VersionComparison : renders
    SinglePreview ..> VersionPreview : renders
    VersionComparison ..> VersionPreview : renders twice
    VersionComparison ..> compareScenes : calls
    compareScenes ..> ComparisonStrategy : invokes
    fieldStrategies ..> ComparisonStrategy : conforms
    createOrderStrategy ..> ComparisonStrategy : returns
    createOtherStrategy ..> ComparisonStrategy : returns
```

### System sequence diagrams

**Create and export a drawing.** The SSD updates the earlier drawing and PNG workflows. The application handles autosave separately when local edits occur, so the diagram omits an invented explicit save call at the end of every gesture. [Earlier SSDs](<SSDs and Operation Contracts>), [Editor](../packages/excalidraw/components/App.tsx), [PNG export](../packages/excalidraw/components/ImageExportDialog.tsx)

```mermaid
sequenceDiagram
    actor User as Creator
    participant App as Excalidraw web app
    User->>App: Select a tool and draw an element
    App-->>User: Show the drawn element
    User->>App: Open image export
    App-->>User: Show preview and export options
    User->>App: Change options and request PNG
    App-->>User: Provide the PNG or show an export error
```

**Collaborate in a live room.** This SSD shows the observable room workflow with two actors. Socket events and persistence are internal to the overall system interaction described here. [Collaboration client](../excalidraw-app/collab/Collab.tsx)

```mermaid
sequenceDiagram
    actor Creator
    participant App as Excalidraw live collaboration
    actor Peer
    Creator->>App: Start live session
    App-->>Creator: Show shareable room link
    Creator-->>Peer: Share the room link
    Peer->>App: Open the link and join
    App-->>Peer: Display the room drawing
    Creator->>App: Edit the drawing
    App-->>Peer: Display synchronized scene update
```

**Manage checkpoints.** The SSD hides repository and editor internals. In the comparison portion, the user can revisit the selectors without saving or applying a scene.

```mermaid
sequenceDiagram
    actor User as Creator
    participant App as Excalidraw web app
    User->>App: Open Version history
    App-->>User: Display timeline
    User->>App: Save version with optional name
    App-->>User: Show selected checkpoint or saving error
    User->>App: Enter comparison and choose two different versions
    App-->>User: Show older and newer previews and change summary
    User->>App: Exit comparison and select target
    User->>App: Request restore
    App-->>User: Ask for confirmation
    User->>App: Confirm restore
    App-->>User: Show restored scene and updated timeline or error
```

### Internal interactions

**Save checkpoint.** The dialog's `run` checks `isCurrent` before capture. The first save uses a fixed summary. Later saves compare against the newest snapshot currently loaded in the dialog. [Dialog save](../excalidraw-app/components/VersionHistoryDialog.tsx), [Snapshot creation](../excalidraw-app/data/versionSnapshots.ts), [Append](../excalidraw-app/data/versionHistory.ts)

```mermaid
sequenceDiagram
    actor User
    participant UI as VersionHistoryDialog
    participant Snap as versionSnapshots.ts
    participant Diff as compareScenes
    participant Repo as VersionHistory
    participant Store as HistoryStorage / IndexedDB
    User->>UI: Save version
    UI->>UI: run and check isCurrent
    UI->>Snap: captureScene(editor)
    opt A previous displayed checkpoint exists
        UI->>Diff: compareScenes(previous.scene, scene)
        Diff-->>UI: summary
    end
    UI->>Snap: createSnapshot(diagramId, scene, name, summary)
    UI->>Repo: append([version])
    Repo->>Store: update(diagramId, transform)
    Store-->>Repo: Transaction completes or rejects
    alt Committed
        Repo-->>UI: Updated snapshots
        UI-->>User: Version saved and selected
    else Rejected
        UI-->>User: Show saving error
    end
```

**Compare checkpoints.** The two snapshots are already loaded. Their labels are UI roles selected by the user. The comparator reports direction relative to the supplied before and after arguments. [VersionComparison](../excalidraw-app/components/VersionHistoryDialog.tsx), [Comparison strategies](../excalidraw-app/data/versionComparison.ts), [Preview renderer](../excalidraw-app/components/VersionPreview.tsx)

```mermaid
sequenceDiagram
    actor User
    participant UI as VersionHistoryDialog
    participant View as VersionComparison
    participant Diff as compareScenes
    participant Preview as VersionPreview
    User->>UI: Select Older and Newer
    alt Two different IDs
        UI->>View: Render with older and newer
        View->>Diff: compareScenes(older.scene, newer.scene)
        Diff-->>View: Changes, counts, settings flag, summary
        View->>View: Compute common bounds
        View->>Preview: Render each saved scene with change overlays
        View-->>User: Display side-by-side result
    else Same ID
        UI-->>User: Prompt for different versions
    end
```

**Restore checkpoint.** The storage write and the editor mutation are different steps. The two appended records share one storage transaction. Compensation is attempted by a later transaction, which may itself fail. [Repository restore](../excalidraw-app/data/versionHistory.ts), [Restoration preparation](../excalidraw-app/data/versionRestoreSnapshots.ts), [Editor application](../excalidraw-app/data/versionSnapshots.ts)

```mermaid
sequenceDiagram
    actor User
    participant UI as VersionHistoryDialog
    participant Repo as VersionHistory
    participant Prep as prepareRestorationSnapshots
    participant Store as HistoryStorage / IndexedDB
    participant Editor as Editor API
    User->>UI: Confirm restore
    UI->>Repo: restore(selected, editor, isCurrent)
    Repo->>Repo: Validate diagram ID and isCurrent
    break Identity check fails
        Repo-->>UI: Reject before preparation
    end
    Repo->>Prep: Prepare target and backup
    Prep->>Editor: Read current scene and referenced files
    Prep-->>Repo: Target, current, backup, restored or preparation error
    break Preparation fails
        Repo-->>UI: Reject before storage write
    end
    Repo->>Store: Append both records atomically
    alt Append rejects
        Repo-->>UI: Reject without applying target
    else Append commits
        Repo->>Repo: Check isCurrent again and compare current with recaptured scene
        alt Drawing or compared scene changed, or capture fails
            Repo->>Store: Discard backup and restored records
            Repo-->>UI: Report failure
        else Checks pass
            Repo->>Editor: applyRestore adds files, updates scene, and fits viewport
            alt Editor operation fails
                Repo->>Store: Discard restored record and retain backup
                Repo-->>UI: Report failure
            else Editor operation completes
                Repo-->>UI: Updated timeline and restored record
                UI-->>User: Show restored scene and success status
            end
        end
    end
```

### Operation contracts

| Operation | Preconditions | Success postconditions | Failure postconditions |
| --- | --- | --- | --- |
| Confirm element creation | A supported tool owns an in-progress drawing gesture. | The finalized element is in the scene and the editor can capture its change in undo history. | Cancelling the gesture leaves no committed new element from it. |
| Export PNG | An image export is available with selected options. | The system produces PNG data for the selected scene and options. | The live scene and checkpoint store remain unchanged. |
| Start live session | No room is currently active. The collaboration service is available for success. | A room link is available and the client joins through the configured relay. | The connection error is surfaced by the collaboration flow. |
| Save version (VH-1) | Current local drawing, loaded history, and all referenced image data available. | A new schema-1 snapshot is stored under the drawing ID. The live scene is unchanged. | Validation, capture, or write failure prevents a successful append and is reported. |
| Compare versions (VH-4) | Two distinct loaded snapshot IDs. | A directional result contains each changed element ID and its categories, counts, a settings flag, and a summary. | The UI prompts for a different pair if both IDs are equal. No data is written. |
| Restore version (VH-5) | Target belongs to the active drawing, remains stored, and can be prepared. | Editor receives normalized elements, referenced files, and saved drawing settings. The outgoing and restored checkpoints are in history and prior entries remain. | Append failure avoids editor changes. Drift triggers removal of both entries. Failure during apply can leave a partially updated editor, so the outgoing backup is kept. Cleanup itself depends on storage availability. |

[Earlier contracts](<SSDs and Operation Contracts>), [Editor](../packages/excalidraw/components/App.tsx), [Restore implementation](../excalidraw-app/data/versionHistory.ts), [Comparison implementation](../excalidraw-app/data/versionComparison.ts)

## 4. Architectural View

Excalidraw combines a browser application, reusable editor packages, event-driven state and rendering, and a client/server collaboration subsystem. The following groups show responsibilities. Direct calls across groups are part of the design. For example, the dialog calls both the editor API and the repository, while the repository calls pure scene comparison for drift detection. [Earlier Logical Architecture](<Logical Architecture>), [Web app](../excalidraw-app/App.tsx), [VersionHistory](../excalidraw-app/data/versionHistory.ts)

```mermaid
flowchart TD
    subgraph ui["Presentation"]
        menu["AppMainMenu"]
        dialog["VersionHistoryDialog"]
        preview["VersionPreview"]
    end
    subgraph orchestration["Application and coordination"]
        host["excalidraw-app App.tsx"]
        comparison["compareScenes with strategies"]
        snapshots["versionSnapshots.ts"]
        preparation["Restore snapshot preparation"]
        repo["VersionHistory"]
    end
    subgraph editor["Editor and drawing"]
        api["Editor API"]
        canvas["Canvas export"]
        undo["Undo and redo"]
    end
    subgraph persistence["Browser persistence"]
        adapter["createHistoryStorage"]
        store[("IndexedDB checkpoints")]
        local["LocalData autosave"]
    end
    subgraph ext["External collaboration dependencies"]
        collab["Collab and Portal"]
        services["Socket.IO and Firebase"]
    end
    host --> menu & local & collab
    menu -->|opens via host callback| dialog
    dialog --> preview & repo & comparison & snapshots
    preview --> canvas
    repo --> preparation & comparison & snapshots & adapter
    preparation --> snapshots & comparison
    adapter -->|idb-keyval| store
    snapshots --> api
    api -->|immediate update capture| undo
    api -->|scene change| local
    collab --> services
```

| Integration | Change and purpose |
| --- | --- |
| App shell and menu | The shell tracks the local diagram ID, exposes the menu action only for an eligible local drawing, and keys the dialog by ID. The current-drawing predicate protects asynchronous restore. [App](../excalidraw-app/App.tsx), [AppMainMenu](../excalidraw-app/components/AppMainMenu.tsx) |
| Import and autosave | Diagram replacement hooks rotate scope following successful imports, while ordinary scene edits stay in the same scope. The active ID is stored with local scene settings and adopted through existing local tab synchronization. [LocalData](../excalidraw-app/data/LocalData.ts), [Local storage](../excalidraw-app/data/localStorage.ts), [Export and load actions](../packages/excalidraw/actions/actionExport.tsx) |
| Checkpoint and comparison modules | New functional helpers capture, prepare, compare, and render stored scenes. The repository uses an IndexedDB transaction for mutations. The A8 preparation helper depends on both comparison and snapshots. [Snapshots](../excalidraw-app/data/versionSnapshots.ts), [Restore helper](../excalidraw-app/data/versionRestoreSnapshots.ts) |
| Existing editor behavior | Preview uses the publisher's canvas export pipeline with saved files and bounds. Restore adds referenced files, applies an immediate editor update and fits the viewport. Existing autosave handles the live result, and undo and redo remain editor operations. [Preview](../excalidraw-app/components/VersionPreview.tsx), [applyRestore](../excalidraw-app/data/versionSnapshots.ts), [History](../packages/excalidraw/history.ts) |
| Dialog and collaboration | The feature uses the existing dialog, keeps editor shortcuts out of the history view, and hides history while collaborating. The history repository does not participate in live-room synchronization. [Dialog](../excalidraw-app/components/VersionHistoryDialog.tsx), [Shared Dialog](../packages/excalidraw/components/Dialog.tsx), [Collab](../excalidraw-app/collab/Collab.tsx) |

At deployment, the browser runs the Vite-built web app and owns the checkpoint database. The app can be served as a static bundle, with a service worker configured in Vite. Server and network dependencies are separate for live rooms. Local checkpoint operations make no application-server request for the saved history itself. [Vite config](../excalidraw-app/vite.config.mts), [Dockerfile](../Dockerfile), [History storage](../excalidraw-app/data/versionHistory.ts)

## 5. GRASP Analysis

| Principle | Component and responsibility | Why this assignment matters |
| --- | --- | --- |
| Information Expert | `compareScenes` owns comparison of element IDs, fields, image contents, and stacking order because it has both scenes. | Dialogs and restore coordination can consume a result without duplicating classification. [Comparison](../excalidraw-app/data/versionComparison.ts) |
| Creator | `createSnapshot` assembles IDs, timestamps, metadata and scene data and validates the result. | All snapshot creation paths use the same schema checks and independent scene copies. [Snapshots](../excalidraw-app/data/versionSnapshots.ts) |
| Controller | `VersionHistoryDialog` handles user intents and delegates persistence and restore; `VersionHistory.restore` coordinates a single restore operation. | User confirmation and errors stay with the UI, while storage and recovery stay testable behind the UI. [Dialog](../excalidraw-app/components/VersionHistoryDialog.tsx), [Repository](../excalidraw-app/data/versionHistory.ts) |
| Low Coupling | `VersionHistory` takes a `HistoryStorage`; preparation and application use `SnapshotEditor`. | Tests can supply the required storage or editor operations without importing unrelated host behavior. [Repository tests](../excalidraw-app/tests/versionHistory.test.ts) |
| High Cohesion | `prepareRestorationSnapshots` groups scene preparation, current-scene capture, and construction of the two related snapshots. | Repository coordination reads as identity check, append, recheck, apply and recovery. [GRASP commit](https://github.com/gpetitt/excalidraw/commit/18310ebcf403e12d2f42c3108e7a56e1ad66650b) |
| Polymorphism | The `ComparisonStrategy` interface abstracts different `hasChanged` implementations. | The same dispatch handles simple field equality, relative-order calculation, and remaining changes. [Comparison](../excalidraw-app/data/versionComparison.ts) |
| Pure Fabrication | `VersionHistory` manages persistence and consistency as a software repository. | The domain snapshot stays data; storage mechanics remain in a focused class. [Repository](../excalidraw-app/data/versionHistory.ts) |
| Indirection | `createHistoryStorage` returns thin functions between the repository and `idb-keyval`. | IndexedDB setup and transactions stay behind an injectable contract. [Repository](../excalidraw-app/data/versionHistory.ts) |
| Protected Variations | The storage contract and `readSnapshots` guard against format and implementation changes. | Unsupported newer records are preserved during writes when they match the drawing and valid ID shape; schema-1 readers avoid treating them as supported entries. [Repository](../excalidraw-app/data/versionHistory.ts), [Validation](../excalidraw-app/data/versionSnapshots.ts) |

```mermaid
flowchart TD
    repo["VersionHistory.restore"]
    prepare["prepareRestorationSnapshots"]
    snap["versionSnapshots.ts helpers"]
    diff["compareScenes"]
    write["VersionHistory.append and discard"]
    apply["applyRestore"]
    repo -->|prepare both entries| prepare
    prepare -->|prepare, capture, create| snap
    prepare -->|generate restored summary| diff
    repo -->|transaction and recovery| write
    repo -->|detect drift| diff
    repo -->|apply after checks| apply
```

The refactoring moved snapshot construction out of `restore` in commit `18310ebcf403e12d2f42c3108e7a56e1ad66650b`. `versionComparison.ts` already imported the `SnapshotScene` type. Putting the combined preparation logic in its own module left the dependencies directed toward comparison and snapshot primitives. [A8 before and after](A8-Design-Patterns.md#grasp-high-cohesion-in-restoration)

## 6. Design Patterns

### Command · Behavioral

`ActionManager` invokes `Action` objects. `App` registers the objects returned by `createUndoAction` and `createRedoAction`. Both close over a `History` receiver and delegate through their `perform` functions. The invoker applies the action result through its updater, which handles synchronous and asynchronous actions. This gives UI, shortcut and API dispatch a common contract. [ActionManager](../packages/excalidraw/actions/manager.tsx), [Action](../packages/excalidraw/actions/types.ts), [Commands](../packages/excalidraw/actions/actionHistory.tsx), [History](../packages/excalidraw/history.ts)

```ts
this.updater(action.perform(elements, appState, value, this.app));
```

```mermaid
classDiagram
    class App
    class ActionManager {
        +registerAction(action: Action) void
        +executeAction(action: T, source: ActionSource, value) void
    }
    class Action {
        <<interface>>
        +perform: ActionFn
    }
    class createUndoAction {
        <<function>>
    }
    class createRedoAction {
        <<function>>
    }
    class History {
        +undo(elements: SceneElementsMap, appState: AppState)
        +redo(elements: SceneElementsMap, appState: AppState)
    }
    App --> ActionManager : creates and registers
    App ..> createUndoAction : calls
    App ..> createRedoAction : calls
    ActionManager --> Action : stores and dispatches
    createUndoAction ..> Action : returns undo object
    createRedoAction ..> Action : returns redo object
    createUndoAction ..> History : captures receiver
    createRedoAction ..> History : captures receiver
```

### Observer · Behavioral

`History` publishes `HistoryChangedEvent` through `onHistoryChangedEmitter`. `Emitter` holds subscriber callbacks. The undo and redo controls use `useEmitter` to update their disabled state and remove the subscription on cleanup. History therefore updates stack availability independently of React. [History](../packages/excalidraw/history.ts), [Emitter](../packages/common/src/emitter.ts), [useEmitter](../packages/excalidraw/hooks/useEmitter.ts), [Controls](../packages/excalidraw/actions/actionHistory.tsx)

```ts
this.onHistoryChangedEmitter.trigger(
  new HistoryChangedEvent(this.isUndoStackEmpty, this.isRedoStackEmpty),
);
```

```mermaid
classDiagram
    class History {
        +onHistoryChangedEmitter: Emitter
        +record(delta: StoreDelta) void
        +clear() void
    }
    class Emitter~T~ {
        +on(...handlers) UnsubscribeCallback
        +off(...handlers) void
        +trigger(...payload: T) Emitter
    }
    class HistoryChangedEvent {
        +isUndoStackEmpty: boolean
        +isRedoStackEmpty: boolean
    }
    class Subscriber~T~ {
        <<function type>>
    }
    class useEmitter {
        <<React hook>>
    }
    History *-- Emitter : owns
    History ..> HistoryChangedEvent : publishes
    Emitter --> Subscriber : registers and invokes
    useEmitter ..> Emitter : subscribes and cleans up
    useEmitter ..> Subscriber : supplies state callback
```

### Adapter · Structural

`VersionHistory` calls the `HistoryStorage` contract. `createHistoryStorage` returns an adapter object with `read` and `update` delegates, using a lazily created store. The adaptee is the `idb-keyval` module. Storage names and database setup stay outside history operations. [Adapter implementation](../excalidraw-app/data/versionHistory.ts)

```ts
return {
  read: (id) => get(id, getStore()),
  update: (id, transform) => update(id, transform, getStore()),
};
```

```mermaid
classDiagram
    class VersionHistory {
        +list() Promise~Snapshot[]~
    }
    class HistoryStorage {
        <<type alias>>
        +read(id: string) Promise~unknown~
        +update(id: string, transform) Promise~void~
    }
    class createHistoryStorage {
        <<factory function>>
    }
    class idbKeyval["idb-keyval"] {
        <<module>>
        +createStore(dbName: string, storeName: string) UseStore
        +get(key: IDBValidKey, customStore) Promise
        +update(key: IDBValidKey, updater, customStore) Promise~void~
    }
    VersionHistory --> HistoryStorage : uses
    VersionHistory ..> createHistoryStorage : defaults to
    createHistoryStorage ..> HistoryStorage : returns conforming object
    createHistoryStorage ..> idbKeyval : delegates
```

### Strategy · Behavioral

Before A8, the matched-element branch combined field rules, order checks, and image-aware comparisons. The refactor gives each modification category a `ComparisonStrategy` with a kind and a test function. Field strategies use configured key groups. The order strategy computes crossings among common IDs once. The other strategy checks uncategorized fields and image data while respecting excluded metadata. Addition, removal, summary, and setting-change handling remain in `compareScenes`. [Comparison source](../excalidraw-app/data/versionComparison.ts), [Strategy commit](https://github.com/gpetitt/excalidraw/commit/2b700fa9ade6b547c3f3091ef7a5e84ff4a1df9e)

Before, inside the matched-element branch:

```ts
if (reordered.has(element.id)) {
  kinds.push("order");
}
```

After, with the field strategies first, then order and other:

```ts
interface ComparisonStrategy {
  kind: ModificationKind;
  hasChanged: (before: ComparisonElement, after: ComparisonElement) => boolean;
}
```

```ts
for (const strategy of strategies) {
  if (strategy.hasChanged(a, b)) {
    kinds.push(strategy.kind);
  }
}
```

The second design class diagram in Section 3 shows the Strategy participants and their actual TypeScript forms. The focused A8 regression test verifies an equivalent image after an ID change and the order of simultaneous stacking and content changes. Section 9 records its run results. GoF describes how participants collaborate, while GRASP explains why responsibilities belong with those participants. Strategy uses polymorphism to vary classification while `compareScenes` remains responsible for matching and aggregating results. [Regression test](../excalidraw-app/tests/versionHistory.test.ts), [A8 excerpts](A8-Design-Patterns.md)

## 7. Security Analysis

### Assets and trust boundaries

The relevant assets are live drawing contents, history snapshots, saved images, drawing names and backgrounds, local drawing IDs, and collaboration room information. A drawing ID scopes lookups and writes. A holder of local browser access is outside the isolation the ID provides. Scene and clipboard inputs cross the editor boundary. History records cross a separate storage boundary, where the repository validates each record before using it. The collaboration client exchanges encrypted scene data through the relay when live rooms are active. [Snapshot schema](../excalidraw-app/data/versionSnapshots.ts), [Identity](../excalidraw-app/data/localStorage.ts), [Portal](../excalidraw-app/collab/Portal.tsx), [Security Analysis Wiki](https://github.com/gpetitt/excalidraw/wiki/Security-Analysis)

```mermaid
flowchart TD
    user["Files, clipboard, user input"]
    external["External embeds"]
    subgraph browser["Browser and origin"]
        editor["Editor and import handlers"]
        parser["Mermaid integration"]
        history["Version History"]
        inbound["Validated restoration"]
        storage[("IndexedDB history")]
        live[("Local scene and images")]
        collab["Collab and Portal"]
    end
    subgraph remote["External service boundary"]
        relay["Socket.IO relay"]
        firebase["Firebase services"]
    end
    user --> editor
    editor --> parser & history & live & collab
    history <-->|history transactions| storage
    history --> inbound --> editor
    external --> editor
    collab <-->|encrypted scene updates| relay
    collab <-->|collaboration persistence| firebase
```

### Misuse cases

```mermaid
flowchart LR
    room([Join or edit live room])
    convert([Convert Mermaid input])
    save([Save or restore a checkpoint])
    reopen([Read a local drawing timeline])
    wrong["Misuse: wrong timeline association"]
    corrupt["Misuse: malformed snapshot"]
    quota["Misuse: storage exhaustion"]
    stale["Misuse: stale or partial restoration"]
    retained["Misuse: recover content removed from the live scene"]
    access["Misuse: unauthorized room access"]
    flood["Misuse: excessive collaboration traffic"]
    input["Misuse: untrusted or oversized Mermaid"]
    wrong -. threatens .-> reopen
    retained -. threatens .-> reopen
    corrupt -. threatens .-> save
    quota -. threatens .-> save
    stale -. threatens .-> save
    access -. threatens .-> room
    flood -. threatens .-> room
    input -. threatens .-> convert
```

| Misuse | Potential outcome | Observed control or remaining exposure |
| --- | --- | --- |
| Incorrect timeline association | A user restores a scene from another local drawing. | The active ID, record ID, and current-drawing checks scope writes and restore. An accepted import rotates the local ID. |
| Malformed historical snapshot | Bad data reaches the renderer or restore pipeline. | `readSnapshots` filters invalid records by schema, drawing, IDs, supported element shapes, settings, and image references. Preparation normalizes and repairs elements and disables historical active embeds. |
| Browser storage exhaustion | Saving or restoration cannot record a checkpoint. | The dialog reports storage errors. The restore append completes before the editor changes. User-directed deletion can release snapshot storage. |
| Stale or partial restoration | A new canvas is overwritten, or the canvas changes before an error surfaces. | The second identity and drift checks run after append. They trigger cleanup. Apply failure preserves the outgoing backup where the recovery write succeeds. |
| Recover deleted canvas content | Earlier snapshots retain elements the user later removed from the active drawing. | The user may delete individual versions in the current timeline. There is no history-wide purge control or picker for replaced timelines in the feature UI. Closing the app or deleting a live shape does not guarantee erasure of stored copies. |
| Malformed or oversized Mermaid input | Parser work may affect the editor. | The verified size limit bounds accepted string length on checked paths. Smaller inputs and dependent parser bugs remain separate risks. |
| Unauthorized room access or traffic flood | Disclosure, tampering, or loss of availability. | The room link carries access material and scene data is encrypted in the client. The deployment's server authorization and traffic limits were not verified. |

[Restore and compensation](../excalidraw-app/data/versionHistory.ts), [Snapshot checks](../excalidraw-app/data/versionSnapshots.ts), [Trust boundaries in Part 1](DESIGN.md), [Prior misuse cases](https://github.com/gpetitt/excalidraw/wiki/Security-Analysis)

### STRIDE and OWASP

Ratings below are qualitative estimates based on the identified preconditions, with no incident-frequency data.

| STRIDE | Affected component and risk | Likelihood / impact | Countermeasure and evidence limit |
| --- | --- | --- | --- |
| Spoofing | Collaboration room access via a disclosed link. | Conditional on link disclosure / high for sensitive drawings. | Room key encryption is in the client. Identity-based authorization by a deployed relay remains unverified. |
| Tampering | Modified local snapshots or stale target selection. | Conditional on invalid data or concurrent changes / high for drawing integrity. | Schema and identity validation, transactional append, and post-append drift check are implemented. Local owner-level tampering is still possible. |
| Repudiation | A local version label or timestamp is treated as proof of authorship. | Plausible if checkpoint data is used for audit / medium. | Checkpoints record names and times but contain no signer or immutable audit trail. |
| Information disclosure | Prior content remains in browser storage or a room link is shared beyond its intended audience. | Conditional on local access or link disclosure / high for confidential content. | Local history avoids server synchronization. The snapshot store is not an application-level encrypted vault. |
| Denial of service | Browser quota, large previews, expensive inputs or relay overload. | Plausible for image-heavy work / medium to high depending on subsystem. | Restore waits for storage, the preview caps rendering scale, and known Mermaid entry points check length. Service throttling remains unverified. |
| Elevation of privilege | Untrusted content gains capabilities across an embed or rendering boundary. | Conditional on a reachable unsafe path / high if browser execution results. | History uses canvas preview and disables active historical embed sources before apply. The source and public advisories do not prove every rendering route is safe. |

The previous OWASP analysis mapped uncertain room authorization to Broken Access Control, unsafe rendering to Injection, resource assumptions to Insecure Design, and dependency findings to Vulnerable and Outdated Components under the OWASP 2021 taxonomy. These are scoped mappings. CI release provenance and deployed infrastructure settings were not independently validated. Two historical upstream security reports demonstrate the importance of the rendering boundary. One concerned stored XSS in web embeds and the other concerned Mermaid conversion. Their advisories describe patched releases. They are historical evidence about upstream, separate from the size check and local restore controls. [Security Analysis Wiki](https://github.com/gpetitt/excalidraw/wiki/Security-Analysis), [Web embed advisory](https://github.com/excalidraw/excalidraw/security/advisories/GHSA-m64q-4jqh-f72f), [Mermaid conversion advisory](https://github.com/excalidraw/excalidraw/security/advisories/GHSA-39h7-pwv7-rc3x)

### Software supply chain

Syft **1.54.1** generated the historical CycloneDX **1.7** SBOM on November 4, 2026. The Wiki records `syft dir:. --exclude "**/node_modules/**" -o cyclonedx-json=docs/sbom.json` and `osv-scanner scan source -r . --format json --output-file docs/osv-results.json`. The OSV JSON does not identify a scanner version. The numbers below were recalculated from the committed artifacts; they describe that scan and dependency inventory. The Wiki's narrative totals differ from the machine-readable artifacts. [SBOM](sbom.json), [OSV output](osv-results.json), [Historical methodology](https://github.com/gpetitt/excalidraw/wiki/Security-Analysis#part-6--software-supply-chain)

| Measure | Count | Definition |
| --- | --: | --- |
| SBOM component rows | 1,618 | Entries in the CycloneDX components array, including repeated identities across cataloged sources. |
| Distinct SBOM identities | 1,445 | Deduplicated by package URL type, group, name, and version. |
| Distinct component name strings | 1,226 | Deduplicated by name only; a name can span versions or namespaces. |
| Affected dependency occurrences | 142 | Package rows across the three OSV lockfile results. |
| Distinct affected versioned dependencies | 127 | Deduplicated OSV ecosystem/name/version tuples. |
| Advisory matches | 547 | One vulnerability row per reported match in each affected package occurrence. Root 279, docs 222, Next.js example 46. |
| Distinct advisory IDs | 319 | Exact identifiers from vulnerability rows, without merging alias IDs. |

The root lockfile entry for Mermaid 11.12.2 includes `GHSA-3rrr-jr9j-h3q3` in the artifact. The application makes Mermaid conversion calls. Reachability of the advisory's affected diagram behavior was not established in the Wiki or source evidence reviewed. The scan figures therefore measure dependency matches, not confirmed reachable vulnerabilities or production exposure. The prior report proposes signed build provenance and dependency patching. Neither is claimed as a new implemented control here. [Root lockfile](../yarn.lock), [OSV JSON](osv-results.json), [Earlier triage](https://github.com/gpetitt/excalidraw/wiki/Security-Analysis#selected-vulnerable-dependency-mermaid)

### Implemented control and feature-specific controls

The editor's `validateMermaidInput` rejects a JavaScript string length above **100,000 UTF-16 code units**. The checked integrations are shared conversion, clipboard Mermaid detection, auto-fix candidate parsing, and generated Mermaid processing. The assignment review reports 34 targeted tests, type checking, and a production build. The code and focused validator tests are present in `e13bf7868`. This is a resource bound, and dependency advisories have separate remediation. [Validator](../packages/excalidraw/components/TTDDialog/mermaidValidation.ts), [Review and verification](mermaid-input-size-review.md), [Commit](https://github.com/gpetitt/excalidraw/commit/e13bf78682eb50b63fadcbd5d4867a9773ac35ae)

For restore, `applyRestore` remaps a file ID when the saved and current bytes differ, adds files before scene update, and bumps current element revisions. Preview does not install historical HTML or enable interactive links. Restore strips the source link of historical embeddable elements and replaces generated iframe data with an error record. The dialog stops propagation of keyboard events other than Escape on keydown and contains clipboard events. It uses native labels and status messages, but event containment is not a separate access-control boundary. Snapshot coverage of drawing state is intentionally limited to live elements, referenced files, the saved name and background. [Snapshot and apply helpers](../excalidraw-app/data/versionSnapshots.ts), [Preview renderer](../excalidraw-app/components/VersionPreview.tsx), [Dialog isolation](https://github.com/gpetitt/excalidraw/commit/74f32a4bc94c5851bdc3169dc545dc8adc7c7b05)

## 8. Global and Cultural Impact

### 8.1 Who actually uses Excalidraw

The examined checkout has 58 JSON files in the editor locales directory, including coverage metadata. The language registration list and completion filter, rather than that file count, determine which locales are offered. The source registers examples across scripts, including Japanese, Korean, Chinese, Arabic, Hebrew and Persian. The official contribution guide directs translation contributions to Crowdin. Git shortlog for the implementation revision reported 378 author identities after Git's identity grouping. These sources show community participation and design for multiple language markets. They cannot establish contributors' locations, unique real-world people, usage by country, or user demographics. [Locales](../packages/excalidraw/locales), [Language registration](../packages/excalidraw/i18n.ts), [Project contribution guide](https://plus.excalidraw.com/docs/sdk/contributing)

The deployment evidence shows a browser app and an embeddable npm SDK, including browser and Next.js examples. The application build targets recent supported browsers and explicitly excludes legacy engines such as IE 11 and Safari before 12. These are build targets; the checkout does not supply a cross-browser certification for Version History. Official product pages describe educational diagrams and collaboration for students and teachers and professional uses such as software architecture diagrams. Those are documented use cases and product audiences, without an observed adoption rate. No production telemetry or representative usage dataset was available in the repository or Wiki. [Browserslist](../excalidraw-app/package.json), [Browser example](../examples/with-script-in-browser), [Next.js example](../examples/with-nextjs), [Education](https://plus.excalidraw.com/education), [Software architecture use case](https://plus.excalidraw.com/use-cases/software-architecture-diagram)

### 8.2 and 8.4 Software assumptions and architectural locations

| Assumption | Exact source and behavior | Affected users | Layer and change difficulty |
| --- | --- | --- | --- |
| History controls can be understood in English. | `VersionHistoryDialog` uses literal “Version history”, “Save version”, and confirmation and recovery text. `VersionPreview` also hardcodes the accessible preview label. | Users of localized editor interfaces, including users who rely on spoken labels. | Presentation. Moderate for UI strings because translation plumbing exists. Historical persisted summaries require separate compatibility work. [Dialog](../excalidraw-app/components/VersionHistoryDialog.tsx), [Preview](../excalidraw-app/components/VersionPreview.tsx) |
| One selected language determines document direction. | `setLanguage` sets `document.documentElement.dir` from `Language.rtl`. `getPreferredLanguage` selects the first detected preference that its lookup considers, with an English fallback. | RTL users and hosts needing independently directed editor instances. | Presentation and host integration. Local CSS fixes can be limited; moving document-wide direction to instance scope affects editor integration. [i18n](../packages/excalidraw/i18n.ts), [Language detector](../excalidraw-app/app-language/language-detector.ts) |
| One labeled raster preview is enough for inspecting the drawing. | `VersionPreview` renders a 2D canvas into one `role="img"` host. Its accessible name identifies the version but does not enumerate shapes, layout or editable relationships. | Blind and low-vision users and people who cannot interpret color or detailed shapes reliably. | Rendering and presentation. A structured text view is moderate; equivalent interactive spatial navigation is a larger design change. [Preview](../excalidraw-app/components/VersionPreview.tsx) |
| The browser can store and retain IndexedDB data for this origin. | `createHistoryStorage` lazily opens the dedicated IndexedDB store and `run` reports storage exceptions in the dialog. | Users on managed or shared devices, restrictive browsing modes, or devices with limited storage. | Persistence. An alternative durable backend or cross-device history would add identity, retention and synchronization design. [Storage adapter](../excalidraw-app/data/versionHistory.ts), [Error paths](../excalidraw-app/components/VersionHistoryDialog.tsx) |
| Live-room users can reach configured external services. | `Collab.startCollaboration` initiates a Socket.IO connection using `VITE_APP_WS_SERVER_URL`. The local history menu remains outside room mode. | Users with blocked or slow networks and teams intending to preserve room checkpoints. | Infrastructure and application coordination. Offline-first collaborative history would be a cross-layer change. [Collab](../excalidraw-app/collab/Collab.tsx), [App](../excalidraw-app/App.tsx) |

### 8.3 Underserved users

Blind or low-vision users can get less information from the saved-scene preview. The dialog supplies native selects, announcement roles and a change list with type and category text. These expose some comparison information through ordinary controls. `VersionPreview` offers a single accessible name for the raster image. It has no per-element semantic descriptions, and shapes, relationships, and positions shown visually are not available through that preview name. The project has a public upstream accessibility-audit issue. It is historical context, while the source verifies the specific Version History gap. This review did not include a screen reader session, and it cannot certify accessibility conformance. [Upstream accessibility audit issue #7492](https://github.com/excalidraw/excalidraw/issues/7492), [History controls](../excalidraw-app/components/VersionHistoryDialog.tsx), [Preview image host](../excalidraw-app/components/VersionPreview.tsx)

### 8.5 Legal and regulatory reach

| Source | What it means for deployment |
| --- | --- |
| GDPR | Articles 3–5 tie scope and duties to the context of personal-data processing. A hosted operator or organization using the software may be a controller or processor depending on who determines purposes and means. Identifiable names, images or room records can be personal data. A deployer must assess its processing, retention, rights and security obligations. Local-only checkpoints change where records are held. They do not establish compliance or decide who is responsible for a particular deployment. [Official GDPR text](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng) |
| EU Cyber Resilience Act | The Act concerns in-scope products with digital elements made available on the EU market. Free and open-source software supplied outside a commercial activity has an exclusion. The Act also treats qualifying open-source software stewards separately. A commercial distributor or operator should assess its product and role, including any remote processing integral to the product. The fork alone does not establish market placement or an applicable role. [Regulation (EU) 2024/2847](https://eur-lex.europa.eu/eli/reg/2024/2847/oj/eng), [European Commission open-source guidance](https://digital-strategy.ec.europa.eu/en/policies/cra-open-source) |
| WCAG | WCAG is a technical standard. Keyboard operability and text alternatives are relevant to the preview. Which version and level an organization must meet depends on laws, procurement, contracts or policy that adopt it. No conformance audit was performed here. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) |
| U.S. Section 508 | U.S. federal agencies have accessibility duties for covered ICT they develop, procure, maintain or use. An agency adopter or a vendor responding to procurement may need conformance evidence. This does not impose the same duty on every contributor to a public repository. [U.S. federal Section 508 guidance](https://www.section508.gov/manage/laws-and-policies/) |
| EN 301 549 | This European ICT accessibility standard can be used for procurement and for assessing web and mobile accessibility within the relevant EU framework. Commission Decision 2021/1339 references V3.2.1 for the Web Accessibility Directive. Scope depends on the covered operator and product. [Commission decision](https://eur-lex.europa.eu/eli/dec_impl/2021/1339/oj/eng) |
| MIT license | The repository license allows use, modification and redistribution subject to retaining its copyright and permission notices in copies or substantial portions. Licensing does not establish privacy, security or accessibility compliance for a deployment. [Repository license](../LICENSE) |

### 8.6 Impact of Version History

Local checkpointing supports experimentation and recovery for people who work in the same browser profile. It does not follow a user between browsers, devices or origins. The feature is hidden in live rooms, and a reopened file takes a new timeline on successful import. Users in classrooms or shared labs can lose access when the browser profile is replaced. The application can perform checkpoint reads and writes without contacting a history service after it loads. Initial app loading, optional collaboration and external assets remain separate network considerations. No slow-network or large-drawing benchmark was located. Full snapshots copy all live elements and referenced image data, writes process the current timeline, and comparison renders two previews. Over time this can burden low-memory or low-quota devices. [Feature design](DESIGN.md), [App eligibility](../excalidraw-app/App.tsx), [Capture and storage](../excalidraw-app/data/versionSnapshots.ts), [Preview](../excalidraw-app/components/VersionPreview.tsx)

### 8.7 Recommended improvement

Internationalize the Version History controls, error messages and accessible labels through the existing `t` API. Update `AppMainMenu.tsx`, `VersionHistoryDialog.tsx`, `VersionPreview.tsx`, and `packages/excalidraw/locales/en.json` first, with translations through the existing contribution workflow. This helps non-English users and people who hear accessible names read aloud. Keep saved checkpoint names unchanged. For a subsequent iteration, represent new generated summaries with structured counts or a versioned message key, while continuing to display existing stored strings. This avoids rewriting historic records just to translate the UI. [Menu](../excalidraw-app/components/AppMainMenu.tsx), [Dialog](../excalidraw-app/components/VersionHistoryDialog.tsx), [Preview](../excalidraw-app/components/VersionPreview.tsx), [English source catalog](../packages/excalidraw/locales/en.json)

A reasonable engineering estimate is one to two days for UI keys, fallback behavior and automated checks, plus translator lead time. Structured persisted summaries need a separate schema and compatibility review. Test a translated locale, English fallback, an RTL locale, longer labels, confirmation and error announcements, and old snapshots. Each new message adds ongoing translation and review work. This is a proposed improvement.

## 9. Testing

### TDD and characterization evidence

The A7 exercise concerned Mermaid line breaks rendered as literal text, an upstream issue. The characterization commit `9734ee4e2` added nine cases spanning shared conversion, clipboard, and automatic correction. A subsequent Red review and local failure log recorded the line-break regression before the fix. The Green review describes replacing parser-produced break tags with newline characters before conversion to editor elements. The current `common.ts` and `common.regression.test.ts` contain the normalization and regression. Both entered the branch in the broader `e13bf7868` commit. Searching local and remote-tracking Git history by A7 and issue number did not locate separate Red, Green, or Refactor commits for this exercise. The A8 commits concern scene history and are separate from this TDD evidence. [Issue #10952](https://github.com/excalidraw/excalidraw/issues/10952), [Characterization commit](https://github.com/gpetitt/excalidraw/commit/9734ee4e2ad4c07a4d2cb073c4c8db35fa879cc1), [Red review](a7-red-review.md), [Green review](a7-green-review.md), [Committed normalization and tests](https://github.com/gpetitt/excalidraw/commit/e13bf78682eb50b63fadcbd5d4867a9773ac35ae)

| Historical run | Recorded result |
| --- | --- |
| A7 baseline | Vitest V8 coverage, 125 files passed and 1 failed. The CJK font SVG export timed out. 1,920 passed, 1 failed, 47 skipped, 1 todo. |
| A7 characterization | 30 tests passed across 3 files, including the 9 characterization cases. |
| A7 Green | 33 targeted tests passed in 4 files. The full run without coverage recorded 1,933 passing tests in 129 files, with 47 skipped and 1 todo. |
| Final Project Part 1 | 10 focused tests passed. The full run recorded 1,943 passing tests in 131 files, with 47 skipped and 1 todo. The record also documents a headless Chrome production-bundle workflow. |
| A8 | 11 focused tests passed after each refactoring. The full run recorded 1,944 passing tests in 131 files, with 47 skipped and 1 todo. TypeScript, ESLint, scoped formatting, and the production build passed. |

[A7 baseline](a7-coverage-before/README.md), [Characterization review](a7-characterization-review.md), [Green review](a7-green-review.md), [Part 1 tests](PR.md#validation), [A8 validation](A8-Design-Patterns.md#validation)

### Coverage evidence

The checked-in baseline `coverage-summary.json` reports **66.45% lines**, **66.45% statements**, **82.22% branches**, and **66.30% functions**. Per-file line and branch values are `common.ts` **69.54% / 87.50%**, `MermaidToExcalidraw.tsx` **65.50% / 82.14%**, and editor `components/App.tsx` **77.77% / 81.86%**. The baseline included generated entries and a failed test. Its working tree included an uncommitted input-size control. The Green review explicitly reports a non-coverage run. The reviewed report directories and A7 Wiki did not provide a comparable measured after-coverage artifact, or a Version History coverage percentage. [Coverage report](a7-coverage-before/coverage-summary.json), [Baseline scope](a7-coverage-before/README.md), [Vitest configuration](../vitest.config.mts), [A7 Wiki](https://github.com/gpetitt/excalidraw/wiki/Test-Driven-Development)

### Version History tests and current validation

`versionHistory.test.ts` exercises scene capture and validation, adapter-backed CRUD, same-drawing isolation, two repository instances writing to the same store, quota-like rejected writes, partial editor failure with a preserved backup, image ID conflicts, scene settings, category order, and image content comparison. `versionHistory.system.test.tsx` drives the editor and dialog through saving, comparison, restoration, undo, redo, remount, and fresh identity after import. The repository tests inject failures, so they show behavior after a simulated failure rather than measuring a browser's actual storage quota. Part 1 recorded Chrome checks for comparison outlines, rename and deletion confirmation, persisted history, and shortcut isolation. [Repository tests](../excalidraw-app/tests/versionHistory.test.ts), [System tests](../excalidraw-app/tests/versionHistory.system.test.tsx), [Browser evidence](PR.md#validation)

| Current command | Result |
| --- | --- |
| `yarn.cmd test:app --run versionHistory` | 11 tests passed across 2 files. The Firebase configuration warning was emitted by the test environment. |
| `yarn.cmd test:app --run --maxWorkers=3 --minWorkers=3` | Passed. All 131 files passed, with 1,944 tests passed, 47 skipped and 1 todo. |
| `yarn.cmd test:typecheck` | Passed, exit 0. |
| `yarn.cmd test:code` | Passed, exit 0. The JSX utility emitted diagnostics but ESLint reported no lint failures. |
| `yarn.cmd build:app` | Passed, exit 0. Vite generated the app and service worker. Chunk size and stale Browserslist warnings were reported. |
| `node_modules/.bin/prettier.cmd --check docs/SAD.md docs/Resume-Evidence.md docs/Final-Part-2-AI-Use-Log.md docs/SAD-Build.md docs/diagrams/render-sad.mjs` | Documentation-scoped formatting check. |
| `git diff --cached --check` and `git diff --check feat/a8-design-patterns HEAD` | Documentation diff whitespace checks. |

No evidence of screen reader testing, RTL history testing, a current multi-browser matrix, actual storage-quota measurement, or large-drawing benchmarks was located in the test suites and project documentation. Two-repository and remount tests provide narrower concurrency and persistence evidence. They do not represent a simultaneous real-browser multi-tab campaign. The Part 1 undo test exposed a fixture that bypassed editor revision tracking. Testing through the normal editor update API and preserving revision bumps made the undo behavior observable. The A7 padding error exposed another important boundary: the paste pipeline trims some input, so a fixture's apparent size can differ from the parser input. [Part 1 review](PR.md#validation), [A7 fixture correction](a7-characterization-review.md)

## 10. Activity and State Diagrams

I searched the Wiki, tracked docs, and Git subjects for the Week 12 deliverables. The [Project Outcome Analysis](<Project Outcome Analysis>) discussed activity and state diagrams as potential deliverables. I did not locate a standalone Week 12 artifact in the inspected sources. These diagrams are therefore newly based on the implementation.

### Restore activity

The first validation checks the drawing and target before the transaction. The second check protects the editor after the asynchronous write. Storage compensation is a later operation. [Repository](../excalidraw-app/data/versionHistory.ts), [Dialog](../excalidraw-app/components/VersionHistoryDialog.tsx)

```mermaid
---
config:
    flowchart:
        rankSpacing: 20
---
flowchart TD
    selected(["Target selected"])
    confirm{"Confirm restore?"}
    prepare["Validate identity and prepare target, backup and restored entry"]
    ready{"Preparation succeeds?"}
    append["Append both entries in one transaction"]
    stored{"Storage committed?"}
    check{"Drawing still current and scene unchanged?"}
    apply["Apply files, scene and viewport"]
    applied{"Editor update succeeds?"}
    both["Attempt to discard both entries"]
    one["Attempt to discard restored entry and keep backup"]
    failure(["Show error"])
    cancel(["Return to selected version"])
    done(["Select restored entry and show success"])
    selected --> confirm
    confirm -->|Cancel| cancel
    confirm -->|Confirm| prepare --> ready
    ready -->|No| failure
    ready -->|Yes| append --> stored
    stored -->|No| failure
    stored -->|Yes| check
    check -->|No or capture error| both --> failure
    check -->|Yes| apply --> applied
    applied -->|No| one --> failure
    applied -->|Yes| done
```

### Dialog state

The states summarize actual combinations of `versions`, `comparing`, `confirmation`, `busy`, and `error`. They are a conceptual view of the component's React state, not a separately implemented state machine. A failed restore leaves the confirmation available because it is cleared only after success. [Dialog state and handlers](../excalidraw-app/components/VersionHistoryDialog.tsx)

```mermaid
stateDiagram-v2
    [*] --> Loading: dialog mounts
    Loading --> Browse: list resolves
    Loading --> LoadError: list rejects
    Browse --> Comparing: compare with at least two entries
    Comparing --> Browse: exit comparison
    Browse --> ConfirmingRestore: request restore
    ConfirmingRestore --> Browse: cancel
    ConfirmingRestore --> Restoring: confirm and set busy
    Restoring --> Browse: success selects restored entry
    Restoring --> ConfirmingRestore: failure shows error
    Browse --> Closed: close
    Comparing --> Closed: close
    ConfirmingRestore --> Closed: close
    LoadError --> Closed: close
    Closed --> [*]
```

## 11. Architecture Decision Records

### ADR-001 · Full snapshots instead of incremental changes

- **Status:** Accepted and implemented.
- **Decision date:** November 23, 2026, date of the earliest located implementation and design commit.
- **Context:** Restore, preview, comparison and deletion need access to a chosen checkpoint independently of later edits.
- **Decision:** Store a complete normalized schema record with live elements, drawing name and background, and referenced image bytes.
- **Alternatives considered:** Incremental patches or replaying editor undo entries.
- **Reasons alternatives were rejected:** Patch chains require reconstruction, migration, and careful deletion or compaction. Undo deltas support editor interaction rather than portable independent states.
- **Positive consequences:** Each snapshot can be read, previewed and restored independently.
- **Negative consequences:** Copies duplicate elements and image data, increasing browser storage and clone cost.
- **Supporting evidence:** [Design](DESIGN.md), [Implementation commit](https://github.com/gpetitt/excalidraw/commit/0b201039fe7602616a3fb8278e8757a04a3e6c1f), [Snapshot schema](../excalidraw-app/data/versionSnapshots.ts).

### ADR-002 · IndexedDB instead of LocalStorage for checkpoints

- **Status:** Accepted and implemented.
- **Decision date:** November 23, 2026, date of the earliest located implementation and design commit.
- **Context:** The application already has an autosaved local canvas, and the new feature must hold substantial scene and image data and tolerate concurrent writes.
- **Decision:** Use a dedicated IndexedDB store through `idb-keyval` and a per-drawing transaction for writes. Keep the active drawing ID with local scene settings.
- **Alternatives considered:** Use the existing LocalStorage path or add a server-side repository.
- **Reasons alternatives were rejected:** LocalStorage is synchronous and was a poor fit for image-heavy records and safe read-modify-write. A service would expand the feature beyond the documented local scope and require a remote identity model.
- **Positive consequences:** Asynchronous structured storage and atomic append of both restore records.
- **Negative consequences:** Origin and browser scope, potential storage eviction and quota failure, dependence on a readable browser store.
- **Supporting evidence:** [Design](DESIGN.md), [Implementation commit](https://github.com/gpetitt/excalidraw/commit/0b201039fe7602616a3fb8278e8757a04a3e6c1f), [Adapter](../excalidraw-app/data/versionHistory.ts).

### ADR-003 · Persistent checkpoints separate from undo

- **Status:** Accepted and implemented.
- **Decision date:** November 23, 2026, date of the earliest located design commit.
- **Context:** Undo supports immediate editing. A checkpoint should remain available across reloads and restore should preserve subsequent saved work.
- **Decision:** Use an independent history repository. Apply a successful restore through the existing editor capture path so it can still be undone.
- **Alternatives considered:** Extend undo deltas into durable checkpoint data or restore destructively in place.
- **Reasons alternatives were rejected:** Undo deltas are tied to editing state; destructive replacement would remove a recovery point.
- **Positive consequences:** Users can restore deliberately, keep later snapshots, and undo the visible restore.
- **Negative consequences:** Two history concepts require clear UI language, and repository and editor changes cannot be one atomic transaction.
- **Supporting evidence:** [Design](DESIGN.md), [Scene apply implementation](../excalidraw-app/data/versionSnapshots.ts), [Workflow tests](../excalidraw-app/tests/versionHistory.system.test.tsx).

### ADR-004 · Strategy-based comparison

- **Status:** Accepted and implemented.
- **Decision date:** December 2, 2026, date of the implementation commit.
- **Context:** Scene comparison classified several different kinds of changes inside one matched-element loop.
- **Decision:** Run a small ordered array of `ComparisonStrategy` objects, with field, order and other-property implementations.
- **Alternatives considered:** Keep inline branches or introduce a class hierarchy per strategy.
- **Reasons alternatives were rejected:** Inline rules tied multiple concerns to orchestration. A hierarchy introduced classes and shared lifecycle needs the code did not have.
- **Positive consequences:** Comparison dispatch is uniform, and independently changing algorithms can remain focused while the API stays compatible.
- **Negative consequences:** Readers must follow the strategy composition and understand the per-comparison dependencies for order and assets.
- **Supporting evidence:** [Strategy commit](https://github.com/gpetitt/excalidraw/commit/2b700fa9ade6b547c3f3091ef7a5e84ff4a1df9e), [A8 design record](A8-Design-Patterns.md), [Comparison tests](../excalidraw-app/tests/versionHistory.test.ts).

## 12. Conclusion

The project showed how a feature that looks like a new menu item can depend on import identity, renderer utilities, browser transactions and editor update semantics. Reusing the existing scene update and autosave path kept the visible restore consistent with the editor. Independent checkpoints made it possible to inspect or delete one version without replaying others. The design still pays in duplicated storage and lacks cross-device history, and a successful storage transaction does not guarantee that every later editor operation succeeds.

For another iteration, I would establish a supported old-snapshot compatibility test matrix earlier and pair translation work with a textual preview for assistive technologies. The testing evidence shows why measuring through real entry points matters. An undo fixture initially bypassed revision tracking. A paste fixture used whitespace that the editor trimmed. The corrections exercised the actual editor boundary rather than changing expected production behavior. The security assignment showed that a verified size cap, a vulnerable dependency match, and demonstrated reachability answer different questions. [Part 1 review](PR.md#validation), [A7 correction](a7-characterization-review.md), [Security-control verification](mermaid-input-size-review.md)

Codex accelerated source tracing, drafting, diagram generation, and validation. Its suggestions and generated code still required checking against the repository and outcomes. Earlier automation had a formatting command whose scope included generated artifacts and a fixture that used direct scene manipulation. For this document, Codex recomputed the artifact totals where the Wiki disagreed and used the actual restore and comparison code to resolve earlier names and assumptions. The student supplied the coursework objectives, feature context, and complete rubric. [Part 1 AI record](Final-Project-Code-Complete.md#ai-assisted-development-log), [Part 2 AI Use Log](Final-Part-2-AI-Use-Log.md)

### Evidence baseline

The project Wiki was inspected through its Git repository at `178fa1f8deab5000b062e4afa767a3826eeecf43`. Implementation statements refer to the A8 baseline on the title page. Earlier submissions and machine-readable reports are labeled historical where used. The [build notes for this SAD](SAD-Build.md) describe how to reproduce diagram and PDF generation. The [Resume Evidence draft](Resume-Evidence.md) links the coursework claims to commits and checks.
