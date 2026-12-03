# Resume Evidence

## Project entry draft

**Excalidraw · Version History and Rollback**

**Role:** CS student and feature developer on an Excalidraw fork

**Project:** Added durable local checkpoints, visual comparison, and recoverable restoration to the existing browser whiteboard.

**Technologies:** TypeScript, React, IndexedDB, idb-keyval, Vitest, and Vite. [Public repository](https://github.com/gpetitt/excalidraw)

### 1. Persistent checkpoints

> Implemented seven Version History workflows in React and TypeScript, persisting drawing checkpoints in IndexedDB across reloads.

- **Source:** [VersionHistoryDialog](../excalidraw-app/components/VersionHistoryDialog.tsx), [history repository](../excalidraw-app/data/versionHistory.ts), [system tests](../excalidraw-app/tests/versionHistory.system.test.tsx).
- **Commits:** [Storage and comparison](https://github.com/gpetitt/excalidraw/commit/0b201039fe7602616a3fb8278e8757a04a3e6c1f), [editor integration](https://github.com/gpetitt/excalidraw/commit/7691f10807081f66c23641459758bb57cab10ae4).
- **Verification:** The seven flows are save, browse, preview, compare, restore, rename, and delete. The system suite verifies the main save, compare, restore and remount path. Part 1 also recorded browser checks for renaming and deletion. [Feature design](DESIGN.md), [Part 1 validation](PR.md#validation).

### 2. Restore and recoverability

> Integrated checkpoint restoration with Excalidraw’s TypeScript editor API, saving two records atomically and preserving a recovery snapshot on partial editor failure.

- **Source:** [Repository restore](../excalidraw-app/data/versionHistory.ts), [editor integration helpers](../excalidraw-app/data/versionSnapshots.ts).
- **Commit:** [Preserve recovery after partial failure](https://github.com/gpetitt/excalidraw/commit/7a83cfcdbae1761de5d67e0a8212813a279f8bda).
- **Verification:** Repository tests cover rejected writes and partial editor failures. System tests verify undo and redo around restore. [Unit and repository tests](../excalidraw-app/tests/versionHistory.test.ts), [System tests](../excalidraw-app/tests/versionHistory.system.test.tsx), [Part 1 record](Final-Project-Code-Complete.md).

### 3. Strategy and High Cohesion

> Refactored scene comparison into typed TypeScript strategies and extracted restore snapshot preparation, with 11 Version History tests passing after each refactoring.

- **Source:** [Comparison](../excalidraw-app/data/versionComparison.ts), [restore preparation](../excalidraw-app/data/versionRestoreSnapshots.ts), [comparison regression](../excalidraw-app/tests/versionHistory.test.ts).
- **Commits:** [Strategy](https://github.com/gpetitt/excalidraw/commit/2b700fa9ade6b547c3f3091ef7a5e84ff4a1df9e), [High Cohesion](https://github.com/gpetitt/excalidraw/commit/18310ebcf403e12d2f42c3108e7a56e1ad66650b).
- **Verification:** Both refactorings have separate commits. The regression verifies stacking and image changes, and A8 validation records the 11 passing feature tests. [A8 record](A8-Design-Patterns.md#validation).

### 4. Defensive input validation

> Added a 100,000-code-unit limit to TypeScript Mermaid input validation and verified the integration with a 34-test focused run.

- **Source:** [Validator](../packages/excalidraw/components/TTDDialog/mermaidValidation.ts), [Shared conversion](../packages/excalidraw/components/TTDDialog/common.ts), [Validator tests](../packages/excalidraw/components/TTDDialog/mermaidValidation.test.ts).
- **Commit:** [Committed Mermaid validation and related artifacts](https://github.com/gpetitt/excalidraw/commit/e13bf78682eb50b63fadcbd5d4867a9773ac35ae).
- **Verification:** The security review records 34 targeted passes, plus type checking and production build results. Boundary tests and integration mocks confirm the expected size-check behavior on tested paths. [Security review](mermaid-input-size-review.md).

## Supported technical skills

TypeScript and React, browser persistence with IndexedDB, transaction and recovery design, test-driven regression analysis with Vitest, editor API integration, GoF and GRASP analysis, defensive input validation, Mermaid architecture modeling, and CycloneDX and OSV artifact interpretation.

The work is documented on the course fork. This draft makes no claim of an upstream merge or upstream pull request.
