# A7 Green phase review

## Scope

Only the Green phase was completed. No commit, push, or Refactor phase was performed. The sole production change in this phase is in packages/excalidraw/components/TTDDialog/common.ts, inside convertMermaidToExcalidraw.

The regression test, all nine characterization tests, clipboard tests, and inspected existing security files were compared against their pre-Green contents and remain unchanged. The earlier uncommitted A5 validation code in common.ts is preserved. The diff below compares against the start of this phase, so it excludes those earlier edits; a plain git diff against HEAD also includes the earlier A5 changes.

## Behavior

Parser-produced bound-label text and standalone text are normalized before convertToExcalidrawElements, so newline characters participate in sizing and binding. The replacement handles <br>, <br/>, and <br /> (also case-insensitively). Ordinary strings, existing newline characters, and unrelated tags are left as text. No DOM/HTML parser, HTML rendering, dependency, or input validation change was introduced. The parser input and error/retry handling are untouched. The existing clipboard conversion path in App.tsx is outside this fix's scope.

## Exact production diff

```diff
diff --git a/packages/excalidraw/components/TTDDialog/common.ts b/packages/excalidraw/components/TTDDialog/common.ts
index 59e41a017..726a1db74 100644
--- a/packages/excalidraw/components/TTDDialog/common.ts
+++ b/packages/excalidraw/components/TTDDialog/common.ts
@@ -102,9 +102,28 @@ export const convertMermaidToExcalidraw = async ({
     setError(null);
 
     data.current = {
-      elements: convertToExcalidrawElements(elements, {
-        regenerateIds: true,
-      }),
+      elements: convertToExcalidrawElements(
+        elements.map((element) => {
+          // Normalize Mermaid line breaks as text before sizing bound labels.
+          if ("label" in element && element.label) {
+            return {
+              ...element,
+              label: {
+                ...element.label,
+                text: element.label.text.replace(/<br\s*\/?>/gi, "\n"),
+              },
+            };
+          }
+          if (element.type === "text") {
+            return {
+              ...element,
+              text: element.text.replace(/<br\s*\/?>/gi, "\n"),
+            };
+          }
+          return element;
+        }),
+        { regenerateIds: true },
+      ),
       files,
     };
 
```

## Commands and results

All commands ran from the repository root. Native output was captured using cmd.exe /d /c with redirection to avoid PowerShell's native-stderr formatting. The first sandboxed targeted/full-suite attempts failed during config loading due to esbuild ancestor-directory access restrictions. Both commands were rerun outside the sandbox, with the successful results below. The log retains the failed full-suite startup as well as the completed run; the startup error is not a test failure.

### Regression and characterization tests

```text
yarn.cmd test:app --run packages/excalidraw/components/TTDDialog/common.regression.test.ts packages/excalidraw/components/TTDDialog/common.characterization.test.ts packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.characterization.test.tsx packages/excalidraw/tests/clipboard.test.tsx
```

PASS, exit 0: 4 files, 33 tests. This includes all 3 unchanged regression cases, all 9 unchanged characterization cases, and the existing 21 clipboard tests. Duration: 21.18 seconds. Expected invalid/oversized paste warnings were emitted.

### Complete test suite

```text
yarn.cmd test:app --run
```

PASS, exit 0: **129 files passed; 1,933 tests passed, 0 failed, 47 skipped, 1 todo (1,981 total)**. Duration: 164.11 seconds. The baseline CJK-font export timeout did not recur. This was a complete test run without coverage; the after-coverage run belongs to a later assignment step.

### TypeScript

```text
yarn.cmd test:typecheck
```

PASS, exit 0. Repository TypeScript check completed successfully.

### Lint

```text
yarn.cmd eslint --max-warnings=0 packages/excalidraw/components/TTDDialog/common.ts
```

PASS, exit 0. Lint was scoped to the production file changed in this phase; no repository-wide lint claim is made. git diff --check also passed.

## Evidence and files

- packages/excalidraw/components/TTDDialog/common.ts: the production change above.
- docs/a7-green-review.md: this review and exact commands.
- docs/a7-green-run.log: captured test output, startup restriction, TypeScript output, lint output, and completed exit statuses. Like other .log files, it is ignored by Git; explicitly stage it with git add -f only when the Green commit is authorized.

No regression or characterization tests were changed. Other working-tree changes predate this phase. Red evidence in docs/a7-red-failure.log was not overwritten. Nothing is staged for Green.
