import { describe, expect, it, vi } from "vitest";

import { exportToCanvas } from "@excalidraw/utils";

import { convertMermaidToExcalidraw } from "./common";

// Only canvas export and the external parser boundary are mocked.
// Skeleton conversion, bound-label creation, and text normalization are real.
vi.mock("@excalidraw/utils", () => ({ exportToCanvas: vi.fn() }));

type Args = Parameters<typeof convertMermaidToExcalidraw>[0];
type Parser = Awaited<
  Args["mermaidToExcalidrawLib"]["api"]
>["parseMermaidToExcalidraw"];

// Upstream reproduction and expected parser payload:
// https://github.com/excalidraw/excalidraw/issues/10952
// Keep this regression separate from the nine characterization tests.
describe("Mermaid multiline label regression (#10952)", () => {
  it.each(["<br>", "<br/>", "<br />"])(
    "converts %s in a Mermaid node label into a line break",
    async (lineBreak) => {
      const parent = document.createElement("div");
      const preview = parent.appendChild(document.createElement("div"));
      const canvas = preview.ownerDocument.createElement("canvas");
      vi.mocked(exportToCanvas).mockResolvedValue(canvas);
      const label = `User Registration${lineBreak}Process`;
      const definition = `graph TD\nA["${label}"]`;
      const parse = vi.fn<Parser>().mockResolvedValue({
        elements: [
          {
            id: "A",
            type: "rectangle",
            x: 0,
            y: 0,
            width: 1000,
            height: 150,
            label: { text: label, fontSize: 20 },
          },
        ],
      });
      const args: Args = {
        canvasRef: { current: preview },
        mermaidToExcalidrawLib: {
          loaded: true,
          api: Promise.resolve({ parseMermaidToExcalidraw: parse }),
        },
        mermaidDefinition: definition,
        setError: vi.fn(),
        data: { current: { elements: [], files: null } },
        theme: "light",
      };

      expect(await convertMermaidToExcalidraw(args)).toEqual({ success: true });
      expect(parse).toHaveBeenCalledExactlyOnceWith(definition);
      const texts = args.data.current.elements.filter(
        (element) => element.type === "text",
      );
      expect(texts).toHaveLength(1);
      // This must be a real newline, not a visible HTML tag or an automatic
      // width-dependent wrap. The node is deliberately wide enough for either.
      expect(texts[0].text).toBe("User Registration\nProcess");
    },
  );
});
