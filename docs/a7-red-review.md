# A7 Red phase: Mermaid node labels retain literal line-break tags

## Characterization commit

9734ee4e2ad4c07a4d2cb073c4c8db35fa879cc1

https://github.com/gpetitt/excalidraw/commit/9734ee4e2ad4c07a4d2cb073c4c8db35fa879cc1

Message: A7-Tests: Characterize Mermaid conversion components

Only the three reviewed characterization test files were staged and committed. The commit is local and has not been pushed; its GitHub URL will resolve only after publishing the commit.

## Existing bug report

https://github.com/excalidraw/excalidraw/issues/10952

The issue was checked and displayed as Open. It reports that Mermaid parser skeletons can contain literal <br> strings in text/label.text and that Excalidraw renders those strings literally, affecting paste and shared dialog conversion.

## Local defect and expected behavior

Function: convertMermaidToExcalidraw, packages/excalidraw/components/TTDDialog/common.ts:45. Its conversion handoff is at line 105 in the current working tree.

The function passes parser-produced skeleton elements directly to convertToExcalidrawElements. A rectangle label containing User Registration<br>Process remains that literal string in the resulting bound text element. The expected label has a real newline between User Registration and Process. The local regression also reproduces the problem for <br/> and <br />.

## Regression test and scope

packages/excalidraw/components/TTDDialog/common.regression.test.ts

One parameterized regression group with three cases. It mocks the external parser boundary to supply the skeleton payload described in the upstream issue and mocks canvas export. Shared conversion and creation of actual Excalidraw bound text elements remain real. This establishes the application conversion defect for the reported parser output; it does not independently test the parser library or prove an end-to-end browser reproduction.

Before checking the defect, each case verifies successful conversion, the original parser input, and exactly one resulting text element. A wide node avoids confusing automatic width-based text wrapping with explicit line-break conversion.

The final assertion at line 62 checks the actual output text. All three cases fail there with a literal tag instead of a newline. This is an assertion failure caused by behavior, not a timeout, configuration problem, or intentionally thrown fake application error.

## Exact command and result

```text
cmd.exe /d /c "yarn.cmd test:app --run packages/excalidraw/components/TTDDialog/common.regression.test.ts > docs/a7-red-failure.log 2>&1"
```

The first sandboxed attempt could not load configuration. The completed run was outside the sandbox; the log contains only that completed run, with stdout and stderr preserved.

- Vitest: 1 failed test file, 3 failed tests.
- Exit code: 1 (expected for Red).
- Duration: 8.08 seconds.
- Exact output: docs/a7-red-failure.log.

Representative output:

```text
AssertionError: expected 'User Registration<br>Process' to be 'User Registration\nProcess' // Object.is equality

- Expected
+ Received

- User Registration
- Process
+ User Registration<br>Process
```

Lint passed for the new regression file. No production changes or Green fix were made. The nine characterization tests are unchanged from the A7-Tests commit. The Red test and evidence are uncommitted for review. Earlier A5 security changes remain uncommitted and must not be staged for Red.

TypeScript check (yarn.cmd test:typecheck) passed, exit 0. The repository ignores .log files; when the Red commit is authorized, stage this specific evidence file with git add -f docs/a7-red-failure.log so it is preserved. No files are currently staged.
