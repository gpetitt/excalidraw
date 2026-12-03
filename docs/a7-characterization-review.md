# A7 Step 2: characterization tests for review

Nine new tests characterize current behavior without production-code changes.

| Component | Normal | Boundary | Error |
| --- | --- | --- | --- |
| Shared conversion | Successful skeleton conversion updates elements/files and replaces the preview canvas | Empty definition clears preview and skips parsing/export | Canvas export rejection is returned and displayed while retaining the existing preview |
| Mermaid paste | Plain-paste modifier bypasses Mermaid conversion and preserves source text | Exactly 100,000 characters reach the parser and produce diagram elements | 100,001 characters bypass parsing and fall back to ordinary text |
| Auto-fix processing | First accepted candidate is offered and applied only on user action | Failed candidate expansion stops at depth four | Rejected candidates do not expose an apply action |

## Files

- packages/excalidraw/components/TTDDialog/common.characterization.test.ts
- packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.characterization.test.tsx
- packages/excalidraw/tests/clipboard.test.tsx (new nested characterization group)

Existing tests covered parser-error identity, quote retries, direct conversion size rejection, basic Mermaid paste, and dialog snapshots. These new tests add different observable outcomes and the component auto-fix loop. They do not duplicate the candidate-generation utility tests. The auto-fix tests use controlled candidate generation/parser collaborators while exercising the real component state, timer, selection, depth limit, and apply handler. They do not claim end-to-end Mermaid parser correctness. The paste tests exercise the app clipboard route with the existing parser mock.

## Verification

```text
yarn.cmd test:app --run packages/excalidraw/components/TTDDialog/common.characterization.test.ts packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.characterization.test.tsx packages/excalidraw/tests/clipboard.test.tsx
```

Final Vitest result: 3 files passed, 30 tests passed, including 9 new cases. See a7-characterization-run.log. Tests ran outside the sandbox after esbuild's configuration loading was blocked inside it. The final run emits expected warnings for invalid and oversized Mermaid paste, and reports Done successfully. PowerShell's redirected native stderr wrapper returned status 1 despite the successful Vitest summary; that wrapper status is not evidence of a failing test.

```text
yarn.cmd eslint --max-warnings=0 packages/excalidraw/components/TTDDialog/common.characterization.test.ts packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.characterization.test.tsx packages/excalidraw/tests/clipboard.test.tsx
```

Lint passed, exit 0. git diff --check passed.

## AI use log / correction

Codex initially padded the end of clipboard input to construct the size-boundary fixture. Existing clipboard normalization trims trailing whitespace, so the parser received a shorter string and the assertions failed. Codex corrected the fixture by placing padding inside a Mermaid comment before a final non-whitespace line. The corrected tests passed. This was a test-fixture mistake, not an application defect, and is not Red-phase evidence. Codex also corrected a Vitest/Jest matcher typing mismatch by explicitly importing Vitest expect and wrapped the asynchronous apply action in act.

## Review gate and later stages

No commit has been created. Review these tests before the A7-Tests commit. Stage only the three test files above; broad staging would include earlier uncommitted A5 production changes. Do not count those pre-existing changes as an A7 fix.

The genuine bug/Red test, Green fix, Refactor, full-suite reruns, final coverage, and wiki evidence remain later stages. Preserve a separate failing-test commit and its actual output before implementing a fix. Do not use a fixture failure as the genuine bug.

TypeScript check: yarn.cmd test:typecheck passed (exit 0).
