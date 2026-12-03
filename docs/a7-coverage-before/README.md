# A7 baseline coverage

Measured on 2026-11-13 against the current working tree, including the existing uncommitted Mermaid input-size control. No production code or Vitest configuration was changed for this run.

## Command

```text
yarn.cmd test:coverage --run --coverage.reportsDirectory=docs/a7-coverage-before --coverage.reportOnFailure
```

The initial sandboxed attempt could not load the config because esbuild was denied access to ancestor directories. The command above was rerun outside the sandbox. `run.log` records that completed run.

## Results

- Overall line coverage: **66.45%** (285,590 / 429,735).
- Overall branch coverage: **82.22%** (13,334 / 16,217).
- Statements: 66.45%; functions: 66.30%.
- Test files: 125 passed, 1 failed (126 total).
- Tests: 1,920 passed, 1 failed, 47 skipped, 1 todo (1,969 total).
- Duration: 221.05 seconds.
- Exit code: **1**, due to the test failure, not coverage thresholds.
- Failure: `packages/excalidraw/tests/scene/export.test.ts` > `exportToSvg` > `with a CJK font`: timed out after 30,000 ms.

This is a baseline from a run with one failing test, not a fully passing suite. No test failure was fixed or suppressed.

## Existing configuration

`vitest.config.mts` uses jsdom, setupTests.ts, globals, and parallel hooks. Existing coverage reporters are text, json-summary, json, html, and lcovonly. Thresholds are lines 60%, branches 70%, functions 63%, and statements 60%; all were met. The config has no explicit coverage source include/exclude filters. The generated overall report includes dependency/generated entries as well as application source, so these totals reflect existing collection scope, not application-only coverage.

The run warned of mixed installed versions: Vitest 3.0.6 and @vitest/coverage-v8 3.0.7. Dependencies were left unchanged.

## Artifacts

- `index.html`: browsable HTML report.
- `coverage-summary.json`: machine-readable totals and per-file summaries.
- `coverage-final.json`: detailed coverage data.
- `lcov.info`: LCOV data.
- `run.log`: full command output, failure, and coverage table.
