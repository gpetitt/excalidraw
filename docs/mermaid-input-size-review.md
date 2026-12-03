# Mermaid input size control review

The shared validator rejects definitions longer than 100,000 JavaScript UTF-16 code units before parsing. Exactly 100,000 is accepted. It throws an Error handled by each path's existing catch block.

## Scope and parser inventory

- App.tsx: Mermaid paste conversion; oversized Mermaid falls through to existing ordinary paste behavior.
- TTDDialog/common.ts: shared dialog conversion and AI preview, including restored input. One guard covers both initial parsing and the quote-normalized retry because quote replacement preserves length.
- TTDDialog/MermaidToExcalidraw.tsx: each auto-fix candidate is independently validated because transformations may increase length.
- TTDDialog/hooks/useTextGeneration.ts: completed AI response parsing, an additional entry point.

These are all five production parseMermaidToExcalidraw calls found in repository source. Remaining matches are documentation examples, test mocks, or type references. The existing utils/mermaidValidation.ts is a preview syntax heuristic, not another parser call.

## Security rationale

This is an application-level resource limit that reduces CPU/memory exhaustion and UI unresponsiveness from oversized diagrams. Validation belongs at the boundary immediately before handing untrusted text to the parser, with one reusable policy across paste, manual input, AI output, and auto-fix candidates. A UI-only limit would miss other entry points.

This does not fix Mermaid dependency advisories, guarantee bounded work for complex diagrams under the limit, impose parsing timeouts, rate-limit repeated inputs, sanitize SVG, or limit earlier clipboard/network/storage allocation. It does not modify the external parser library or protect consumers calling that library directly. JavaScript string length measures UTF-16 code units rather than bytes or grapheme clusters.

## Verification

Commands were run from the repository root using yarn.cmd because PowerShell blocks yarn.ps1.

```text
yarn.cmd test:app --watch=false packages/excalidraw/components/TTDDialog/common.test.ts packages/excalidraw/components/TTDDialog/mermaidValidation.test.ts packages/excalidraw/tests/MermaidToExcalidraw.test.tsx packages/excalidraw/tests/clipboard.test.tsx
```

PASS: 4 files, 34 tests, exit 0. Includes 5 validator cases, 4 new shared-conversion cases, 2 existing shared-conversion regressions, 2 dialog tests, and 21 clipboard tests. Accepted-input conversion tests mock a parser failure to prove the original string reaches the parser and its error remains intact; they do not claim a 100,000-character diagram actually renders. Existing component tests exercise normal conversion. Oversized quoted input proves the parser retry is not reached. Tests emitted an act() warning and an expected invalid-paste warning.

```text
yarn.cmd test:typecheck
```

PASS: tsc, exit 0.

```text
yarn.cmd build
```

PASS: production Vite build, PWA generation, and build-version script, exit 0. Warnings included unresolved font URLs, dependency directives/sourcemaps, chunk size, stale Browserslist data, and Node deprecation output. The initial sandboxed test/build attempts failed because esbuild could not read ancestor directories; both were rerun successfully outside the sandbox.

```text
yarn.cmd eslint --max-warnings=0 packages/excalidraw/components/App.tsx packages/excalidraw/components/TTDDialog/common.ts packages/excalidraw/components/TTDDialog/common.test.ts packages/excalidraw/components/TTDDialog/mermaidValidation.ts packages/excalidraw/components/TTDDialog/mermaidValidation.test.ts packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.tsx packages/excalidraw/components/TTDDialog/hooks/useTextGeneration.ts
```

Initial lint: exit 1, four formatting/import-order warnings in App.tsx and common.test.ts. Other selected files had no diagnostics. Fixed and verified affected files with:

```text
yarn.cmd eslint --fix --max-warnings=0 packages/excalidraw/components/App.tsx packages/excalidraw/components/TTDDialog/common.test.ts
```

PASS: exit 0. Only whitespace/import placement changed after tests/typecheck. git diff --check also passed.

## Original and modified code

The complete patch below contains original (-) and modified (+) code, including imports and tests. Each @@ header gives the original and modified starting line numbers and lengths. Paths are repository-relative.

```diff
diff --git a/packages/excalidraw/components/App.tsx b/packages/excalidraw/components/App.tsx
index da64b07c1..496b43033 100644
--- a/packages/excalidraw/components/App.tsx
+++ b/packages/excalidraw/components/App.tsx
@@ -419,11 +419,14 @@ import { isPointHittingTextAutoResizeHandle } from "../textAutoResizeHandle";
 import { textWysiwyg } from "../wysiwyg/textWysiwyg";
 import { isOverScrollBars } from "../scene/scrollbars";
 import { isMaybeMermaidDefinition } from "../mermaid";
+
 import { LassoTrail } from "../lasso";
 import { EraserTrail } from "../eraser";
 import { getShortcutKey } from "../shortcut";
 import { tryParseSpreadsheet } from "../charts";
 
+import { validateMermaidInput } from "./TTDDialog/mermaidValidation";
+
 import ConvertElementTypePopup, {
   getConversionTypeFromElements,
   convertElementTypePopupAtom,
@@ -4576,6 +4579,7 @@ class App extends React.Component<AppProps, AppState> {
     if (!isPlainPaste && isMaybeMermaidDefinition(data.text)) {
       const api = await import("@excalidraw/mermaid-to-excalidraw");
       try {
+        validateMermaidInput(data.text);
         const { elements: skeletonElements, files = {} } =
           await api.parseMermaidToExcalidraw(data.text);
 
diff --git a/packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.tsx b/packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.tsx
index 4bf3f1776..3142e880a 100644
--- a/packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.tsx
+++ b/packages/excalidraw/components/TTDDialog/MermaidToExcalidraw.tsx
@@ -22,6 +22,7 @@ import {
   isMermaidAutoFixableError,
 } from "./utils/mermaidError";
 import { getMermaidAutoFixCandidates } from "./utils/mermaidAutoFix";
+import { validateMermaidInput } from "./mermaidValidation";
 import {
   convertMermaidToExcalidraw,
   insertToEditor,
@@ -173,6 +174,7 @@ const MermaidToExcalidraw = ({
           triedCandidates += 1;
 
           try {
+            validateMermaidInput(current.text);
             await api.parseMermaidToExcalidraw(current.text);
             if (!cancelled) {
               setAutoFixCandidate(current.text);
diff --git a/packages/excalidraw/components/TTDDialog/common.test.ts b/packages/excalidraw/components/TTDDialog/common.test.ts
index 907c347e2..229b00b60 100644
--- a/packages/excalidraw/components/TTDDialog/common.test.ts
+++ b/packages/excalidraw/components/TTDDialog/common.test.ts
@@ -34,6 +34,42 @@ const createConvertArgs = (
 };
 
 describe("convertMermaidToExcalidraw", () => {
+  it.each(["graph TD\nA --> B", "a".repeat(100_000)])(
+    "passes accepted input to the parser",
+    async (definition) => {
+      const parseError = new Error("Parser reached");
+      const parse = vi
+        .fn<ParseMermaidToExcalidraw>()
+        .mockRejectedValue(parseError);
+      const result = await convertMermaidToExcalidraw(
+        createConvertArgs(definition, parse),
+      );
+      expect(parse).toHaveBeenCalledExactlyOnceWith(definition);
+      expect(result).toEqual({ success: false, error: parseError });
+    },
+  );
+
+  it.each(["a".repeat(100_001), '"'.repeat(100_001)])(
+    "rejects oversized input before parsing or retrying",
+    async (definition) => {
+      const parse = vi.fn<ParseMermaidToExcalidraw>();
+      const args = createConvertArgs(definition, parse);
+      const originalData = args.data.current;
+      const result = await convertMermaidToExcalidraw(args);
+      expect(parse).not.toHaveBeenCalled();
+      expect(result).toEqual({
+        success: false,
+        error: new Error(
+          "Mermaid definition exceeds the maximum length of 100000 characters.",
+        ),
+      });
+      if (!result.success) {
+        expect(args.setError).toHaveBeenCalledWith(result.error);
+      }
+      expect(args.data.current).toBe(originalData);
+    },
+  );
+
   it("returns the original parse error when quote-normalized fallback also fails", async () => {
     const originalError = new Error("Parse error on line 9: ...");
     const fallbackError = new Error("Parse error on line 6: ...");
diff --git a/packages/excalidraw/components/TTDDialog/common.ts b/packages/excalidraw/components/TTDDialog/common.ts
index 6f92f9970..59e41a017 100644
--- a/packages/excalidraw/components/TTDDialog/common.ts
+++ b/packages/excalidraw/components/TTDDialog/common.ts
@@ -15,6 +15,8 @@ import type {
 
 import { EditorLocalStorage } from "../../data/EditorLocalStorage";
 
+import { validateMermaidInput } from "./mermaidValidation";
+
 import type { MermaidToExcalidrawLibProps } from "./types";
 
 import type { AppClassProperties, BinaryFiles } from "../../types";
@@ -72,6 +74,8 @@ export const convertMermaidToExcalidraw = async ({
 
   let ret;
   try {
+    // Quote normalization below preserves length, so this covers the retry too.
+    validateMermaidInput(mermaidDefinition);
     const api = await mermaidToExcalidrawLib.api;
 
     try {
diff --git a/packages/excalidraw/components/TTDDialog/hooks/useTextGeneration.ts b/packages/excalidraw/components/TTDDialog/hooks/useTextGeneration.ts
index e31847ae0..ade6628a4 100644
--- a/packages/excalidraw/components/TTDDialog/hooks/useTextGeneration.ts
+++ b/packages/excalidraw/components/TTDDialog/hooks/useTextGeneration.ts
@@ -9,6 +9,7 @@ import { t } from "../../../i18n";
 
 import { errorAtom, rateLimitsAtom, chatHistoryAtom } from "../TTDContext";
 import { useChatAgent } from "../Chat";
+import { validateMermaidInput } from "../mermaidValidation";
 
 import {
   addMessages,
@@ -191,6 +192,7 @@ export const useTextGeneration = ({
       }
 
       try {
+        validateMermaidInput(generatedResponse ?? "");
         await parseMermaidToExcalidraw(generatedResponse ?? "");
         trackEvent("ai", "mermaid parse success", "ttd");
       } catch (error: any) {
```

The validator file was an empty, untracked file before this work. The validator test file is new. Their full modified contents follow with line numbers.

### packages/excalidraw/components/TTDDialog/mermaidValidation.ts

```text
1: // JavaScript string length counts UTF-16 code units, not bytes.
2: export const MAX_MERMAID_INPUT_LENGTH = 100_000;
3: 
4: export const validateMermaidInput = (definition: string): void => {
5:   if (definition.length > MAX_MERMAID_INPUT_LENGTH) {
6:     throw new Error(
7:       `Mermaid definition exceeds the maximum length of ${MAX_MERMAID_INPUT_LENGTH} characters.`,
8:     );
9:   }
10: };
```

### packages/excalidraw/components/TTDDialog/mermaidValidation.test.ts

```text
1: import { describe, expect, it } from "vitest";
2: 
3: import { validateMermaidInput } from "./mermaidValidation";
4: 
5: describe("validateMermaidInput", () => {
6:   it.each(["", "graph TD\nA --> B", "a".repeat(100_000)])(
7:     "accepts input up to and including 100,000 characters",
8:     (definition) => {
9:       expect(() => validateMermaidInput(definition)).not.toThrow();
10:     },
11:   );
12: 
13:   it.each([100_001, 200_000])("rejects %i characters", (length) => {
14:     expect(() => validateMermaidInput("a".repeat(length))).toThrow(
15:       "Mermaid definition exceeds the maximum length of 100000 characters.",
16:     );
17:   });
18: });
```

No changes were committed, pushed, or submitted as a PR. Proposed commit after review: `A5-Fix: Limit Mermaid input size in diagram conversion`.
