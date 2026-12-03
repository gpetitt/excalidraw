# A8 Design Patterns and GRASP Refactoring

## Command

`ActionManager` is the invoker in [manager.tsx](../packages/excalidraw/actions/manager.tsx). Its `registerAction(action: Action)` stores a command by name. `executeAction<T extends Action>(action: T, source: ActionSource = "api", value: Parameters<T["perform"]>[2] = null)` checks interaction and viewport rules, gathers editor state, and dispatches the command. The updater handles synchronous and asynchronous results.

`Action<TData>` is the command interface in [types.ts](../packages/excalidraw/actions/types.ts). Its `perform: ActionFn<TData>` takes `readonly OrderedExcalidrawElement[]`, `Readonly<AppState>`, `TData | undefined`, and `AppClassProperties`, returning `ActionResult | Promise<ActionResult>`. The factories `createUndoAction` and `createRedoAction` in [actionHistory.tsx](../packages/excalidraw/actions/actionHistory.tsx) return concrete command objects from a `History` receiver. `App` creates the manager and registers both commands in [App.tsx](../packages/excalidraw/components/App.tsx).

The action objects let shortcuts, UI controls, and API calls dispatch operations through one contract. The history commands keep their undo and redo behavior with the command objects and call the receiver through closures.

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

Existing dispatch and registration excerpts

```ts
this.updater(action.perform(elements, appState, value, this.app));
```

```ts
this.actionManager.registerAction(createUndoAction(this.history));
this.actionManager.registerAction(createRedoAction(this.history));
```

## Observer

`History` publishes stack status through `onHistoryChangedEmitter: Emitter<[HistoryChangedEvent]>`. `HistoryChangedEvent` carries the read-only `isUndoStackEmpty` and `isRedoStackEmpty` flags. `record(delta: StoreDelta)`, `clear()`, and the undo and redo implementation publish events when the stacks change. [history.ts](../packages/excalidraw/history.ts)

`Emitter<T>` manages `Subscriber<T>` callbacks, whose signature is `(...payload: T) => void`. `on(...handlers: Subscriber<T>[] | Subscriber<T>[][]): UnsubscribeCallback` registers callbacks, and `trigger(...payload: T)` calls them and returns the emitter. `useEmitter<TEvent extends unknown>(emitter: Emitter<[TEvent]>, initialState: TEvent)` subscribes a React state update and calls the unsubscribe function on cleanup. The undo and redo `PanelComponent` callbacks use the resulting event flags to disable their buttons. The subscriber callback and hook are functions. [emitter.ts](../packages/common/src/emitter.ts), [useEmitter.ts](../packages/excalidraw/hooks/useEmitter.ts), [actionHistory.tsx](../packages/excalidraw/actions/actionHistory.tsx)

This keeps UI controls in sync with undo and redo availability while allowing `History` to manage its stacks independently of React.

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

Existing publication excerpt from `History.record`

```ts
this.onHistoryChangedEmitter.trigger(
  new HistoryChangedEvent(this.isUndoStackEmpty, this.isRedoStackEmpty),
);
```

## Adapter

`VersionHistory` is the client of the `HistoryStorage` target type. Its constructor accepts `diagramId: string` and `storage: HistoryStorage = createHistoryStorage()`. The functional adapter `createHistoryStorage(): HistoryStorage` returns an object whose `read(id: string): Promise<unknown>` and `update(id: string, transform: (previous: unknown) => unknown): Promise<void>` delegate to the `idb-keyval` adaptee. The factory lazily creates and reuses the store via `createStore(dbName: string, storeName: string): UseStore`. The adaptee's `get<T>(key: IDBValidKey, customStore?: UseStore): Promise<T | undefined>` and `update<T>(key: IDBValidKey, updater: (oldValue: T | undefined) => T, customStore?: UseStore): Promise<void>` accept the store that the adapter supplies. [versionHistory.ts](../excalidraw-app/data/versionHistory.ts)

That boundary lets `VersionHistory` read records and perform transactional updates by drawing ID while the adapter supplies the database and store details. Tests can inject a `HistoryStorage` object that simulates a failed write. [versionHistory.test.ts](../excalidraw-app/tests/versionHistory.test.ts)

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

Existing adapter implementation

```ts
const createHistoryStorage = (): HistoryStorage => {
  let store: ReturnType<typeof createStore>;
  const getStore = () =>
    (store ??= createStore("excalidraw-version-history", "diagrams"));
  return {
    read: (id) => get(id, getStore()),
    update: (id, transform) => update(id, transform, getStore()),
  };
};
```

## Strategy in scene comparison

The original `compareScenes` had data-driven field groups alongside inline stacking and image-aware comparisons. It had no common contract for running those algorithms. The field, relative-order, and image-content rules need different inputs and can change independently. `ComparisonStrategy` pairs each modification kind with a `hasChanged` function. The field strategies share a factory expression, while the order and other strategies capture scene-specific data. The order strategy computes crossings once for common IDs, so adding or deleting an element alone leaves the relative order unchanged.

`compareScenes` still matches elements by ID and owns output ordering, counts, scene settings, and summaries. It runs the strategies in field, stacking-order, and other order. Tests cover a simultaneous order and image content change and equivalent image content under different file IDs. [versionComparison.ts](../excalidraw-app/data/versionComparison.ts)

Implementation commit `2b700fa9ade6b547c3f3091ef7a5e84ff4a1df9e`

**Before** · Inline matched-element rules in `compareScenes`

```ts
const a: Record<string, unknown> = { ...prior };
const b: Record<string, unknown> = { ...element };
for (const kind of Object.keys(fields) as (keyof typeof fields)[]) {
  if (fields[kind].some((key) => !equal(a[key], b[key]))) {
    kinds.push(kind);
  }
}
if (reordered.has(element.id)) {
  kinds.push("order");
}
if (
  [...new Set([...Object.keys(a), ...Object.keys(b)])].some(
    (key) => !excluded.has(key) && !equal(a[key], b[key]),
  ) ||
  (prior.type === "image" &&
    element.type === "image" &&
    (prior.fileId ? older.files[prior.fileId]?.dataURL : undefined) !==
      (element.fileId ? newer.files[element.fileId]?.dataURL : undefined))
) {
  kinds.push("other");
}
```

**After** · Typed strategy contract

```ts
interface ComparisonStrategy {
  kind: ModificationKind;
  hasChanged: (before: ComparisonElement, after: ComparisonElement) => boolean;
}
```

**After** · Ordered strategy composition

```ts
const strategies = [
  ...fieldStrategies,
  createOrderStrategy(
    older.elements.filter(({ id }) => after.has(id)),
    newer.elements.filter(({ id }) => before.has(id)),
  ),
  createOtherStrategy(older, newer),
];
```

**After** · Matched-element dispatch

```ts
const a = { ...prior };
const b = { ...element };
for (const strategy of strategies) {
  if (strategy.hasChanged(a, b)) {
    kinds.push(strategy.kind);
  }
}
```

## GRASP High Cohesion in restoration

High Cohesion assigns closely related responsibilities to the same module. `prepareRestorationSnapshots` prepares the target with the existing restore rules, captures the editor scene, and constructs both snapshots with one timestamp and the same labels and summary. `VersionHistory.restore` handles drawing identity, the repository append, the post-transaction identity and drift checks, editor updates, and recovery. It discards both new snapshots on drift and retains the backup if applying the scene fails.

The new helper imports `versionComparison.ts` and `versionSnapshots.ts`. Comparison already imports `SnapshotScene` as a type from `versionSnapshots.ts`. Giving the helper its own module keeps that dependency one-way. [versionRestoreSnapshots.ts](../excalidraw-app/data/versionRestoreSnapshots.ts), [versionHistory.ts](../excalidraw-app/data/versionHistory.ts)

Implementation commit `18310ebcf403e12d2f42c3108e7a56e1ad66650b`

**Before** · Snapshot construction inside `VersionHistory.restore`

```ts
const target = prepareRestore(version.scene);
const current = captureScene(editor);
const timestamp = Date.now();
const backup = createSnapshot(
  this.diagramId,
  current,
  "Before restore",
  "Drawing before restoration",
  timestamp,
);
const restored = createSnapshot(
  this.diagramId,
  target,
  "",
  `Restored ${snapshotLabel(version)}. ${
    compareScenes(current, target).summary
  }`,
  timestamp + 1,
);
```

**After** · Preparation and transaction steps in `VersionHistory.restore`

```ts
const { target, current, backup, restored } = prepareRestorationSnapshots(
  version,
  editor,
);
const updated = await this.append([backup, restored], version.id);
```

**After** · Extracted helper

```ts
export const prepareRestorationSnapshots = (
  version: Snapshot,
  editor: SnapshotEditor,
) => {
  const target = prepareRestore(version.scene);
  const current = captureScene(editor);
  const timestamp = Date.now();
  const backup = createSnapshot(
    version.diagramId,
    current,
    "Before restore",
    "Drawing before restoration",
    timestamp,
  );
  const restored = createSnapshot(
    version.diagramId,
    target,
    "",
    `Restored ${snapshotLabel(version)}. ${
      compareScenes(current, target).summary
    }`,
    timestamp + 1,
  );
  return { target, current, backup, restored };
};
```

## GoF and GRASP

GoF patterns describe reusable ways for participants to collaborate. Command encapsulates editor actions, Observer propagates events, Adapter translates a storage interface, and Strategy puts comparison algorithms behind a shared contract. GRASP guides the assignment of responsibilities. High Cohesion guided the placement of snapshot preparation alongside its related work while the repository method kept coordinating the restore operation.

## Two-minute presentation plan

| Time | What to show |
| --- | --- |
| 0:00–0:15 | Open Version History and show what gets compared and restored. |
| 0:15–0:45 | Use the three class diagrams to trace one undo dispatch, one stack notification, and one storage update. |
| 0:45–1:15 | Show the old classification branch, then trace the ordered strategy loop and the image regression test. |
| 1:15–1:45 | Show the extracted preparation helper and follow restore through append, drift checking, and failure recovery. |
| 1:45–2:00 | Summarize GoF versus GRASP and show the validation results and implementation commits. |

## Validation

Commands were run from the repository root on Windows. The `yarn.cmd` launcher uses the installed Yarn without relying on PowerShell script execution.

| Command | Result |
| --- | --- |
| `yarn.cmd test:app --run versionHistory` | Passed after each implementation change. Both runs passed 11 tests in 2 files. |
| `yarn.cmd test:app --run --maxWorkers=3 --minWorkers=3` | Passed all 131 test files. 1,944 tests passed, 47 skipped, 1 todo, and zero failed. |
| `yarn.cmd test:typecheck` | Passed after each implementation change. |
| `yarn.cmd test:code` | Passed repository-wide ESLint with zero reported warnings or errors. The JSX utility emitted informational diagnostics. |
| `yarn.cmd eslint --max-warnings=0 excalidraw-app/data/versionComparison.ts excalidraw-app/data/versionHistory.ts excalidraw-app/data/versionRestoreSnapshots.ts excalidraw-app/tests/versionHistory.test.ts` | Passed scoped ESLint. The Strategy files also passed a scoped run before the restoration refactoring. |
| `node_modules/.bin/prettier.cmd --check excalidraw-app/data/versionComparison.ts excalidraw-app/data/versionHistory.ts excalidraw-app/data/versionRestoreSnapshots.ts excalidraw-app/tests/versionHistory.test.ts docs/A8-Design-Patterns.md` | Passed scoped formatting. |
| `yarn.cmd build:app` | Passed and generated the production application and service worker. Vite emitted warnings about font paths, mixed imports, and chunk sizes. |
| `git diff --check` and `git diff --check e13bf7868 HEAD` | Passed Git whitespace validation. |
| `node --input-type=module` with a script extracting the Mermaid fences and calling `mermaid.parse` under JSDOM | All three diagrams parsed as class diagrams with installed Mermaid 11.12.2. |

The first feature test attempt hit a sandbox file-access error before Vitest loaded its config. Running the same command outside the sandbox resolved it. The first formatting attempt used the repository `yarn.cmd prettier` script, whose built-in glob also scanned the existing coverage reports and exhausted Node's heap. The direct binary check used only the listed A8 files.

## AI Use Log

| Activity | AI contribution | Verification |
| --- | --- | --- |
| Pattern analysis | Codex traced the action dispatch, event subscription, and storage adapter. | Cross-checked names, signatures, and dependencies against the cited source files and installed `idb-keyval` declarations. |
| Implementation | Codex refactored the comparison and restore preparation and wrote the image/order regression test. | Reviewed both diffs and ran the checks recorded above. |
| Documentation | Codex drafted the Mermaid diagrams, code comparisons, and presentation plan. | Copied refactoring excerpts from the Git revisions and checked the Mermaid source with the installed parser. |
