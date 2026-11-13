import { beforeEach, describe, expect, it, vi } from "vitest";

import { exportToCanvas } from "@excalidraw/utils";

import { convertMermaidToExcalidraw } from "./common";

vi.mock("@excalidraw/utils", () => ({ exportToCanvas: vi.fn() }));

type Args = Parameters<typeof convertMermaidToExcalidraw>[0];
type Parser = Awaited<
  Args["mermaidToExcalidrawLib"]["api"]
>["parseMermaidToExcalidraw"];

const setup = (definition = "flowchart TD\nA") => {
  const parent = document.createElement("div");
  const preview = parent.appendChild(document.createElement("div"));
  const stale = preview.appendChild(document.createElement("canvas"));
  const parse = vi.fn<Parser>().mockResolvedValue({ elements: [] });
  const args: Args = {
    canvasRef: { current: preview },
    mermaidToExcalidrawLib: {
      loaded: true,
      api: Promise.resolve({ parseMermaidToExcalidraw: parse }),
    },
    mermaidDefinition: definition,
    setError: vi.fn(),
    data: { current: { elements: [], files: null } },
    theme: "dark",
  };
  return { args, parse, parent, preview, stale };
};

describe("shared Mermaid conversion characterization", () => {
  beforeEach(() => {
    vi.mocked(exportToCanvas).mockReset();
  });

  it("renders successful skeleton conversion and replaces the old preview", async () => {
    const { args, parse, preview, stale } = setup();
    parse.mockResolvedValue({
      elements: [{ type: "rectangle", x: 10, y: 20, width: 100, height: 50 }],
    });
    const canvas = preview.ownerDocument.createElement("canvas");
    vi.mocked(exportToCanvas).mockResolvedValue(canvas);
    expect(await convertMermaidToExcalidraw(args)).toEqual({ success: true });
    expect(args.data.current.elements).toEqual([
      expect.objectContaining({ type: "rectangle", x: 10, y: 20 }),
    ]);
    expect(args.data.current.files).toEqual({});
    expect(exportToCanvas).toHaveBeenCalledWith(
      expect.objectContaining({
        elements: args.data.current.elements,
        appState: { exportWithDarkMode: true },
      }),
    );
    expect(preview.childNodes).toHaveLength(1);
    expect(preview.firstChild).toBe(canvas);
    expect(stale.parentNode).toBeNull();
    expect(args.setError).toHaveBeenLastCalledWith(null);
  });

  it("clears an empty definition without calling the parser or exporter", async () => {
    const { args, parse, preview } = setup("");
    expect(await convertMermaidToExcalidraw(args)).toEqual({ success: false });
    expect(preview.childNodes).toHaveLength(0);
    expect(args.setError).toHaveBeenCalledWith(null);
    expect(parse).not.toHaveBeenCalled();
    expect(exportToCanvas).not.toHaveBeenCalled();
  });

  it("surfaces an export error and retains the existing preview", async () => {
    const { args, preview, stale } = setup();
    const error = new Error("Canvas export failed");
    vi.mocked(exportToCanvas).mockRejectedValue(error);
    expect(await convertMermaidToExcalidraw(args)).toEqual({
      success: false,
      error,
    });
    expect(args.setError).toHaveBeenLastCalledWith(error);
    expect(preview.firstChild).toBe(stale);
  });
});
