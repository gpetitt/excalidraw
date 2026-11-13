import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MermaidToExcalidraw from "./MermaidToExcalidraw";
import { convertMermaidToExcalidraw } from "./common";
import { getMermaidAutoFixCandidates } from "./utils/mermaidAutoFix";

import type { MermaidToExcalidrawLibProps } from "./types";

vi.mock("../App", () => ({ useApp: () => ({}) }));
vi.mock("../../context/ui-appState", () => ({
  useUIAppState: () => ({ theme: "light" }),
}));
vi.mock("../Trans", () => ({ default: () => null }));
vi.mock("./TTDDialogSubmitShortcut", () => ({
  TTDDialogSubmitShortcut: () => null,
}));
vi.mock("./TTDDialogPanel", () => ({
  TTDDialogPanel: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));
vi.mock("./TTDDialogPanels", () => ({
  TTDDialogPanels: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));
vi.mock("./TTDDialogInput", () => ({
  TTDDialogInput: ({ input }: { input: string }) => (
    <textarea aria-label="source" value={input} readOnly />
  ),
}));
vi.mock("./TTDDialogOutput", () => ({
  TTDDialogOutput: ({
    autoFixAvailable,
    onApplyAutoFix,
  }: {
    autoFixAvailable: boolean;
    onApplyAutoFix: () => void;
  }) => (
    <button disabled={!autoFixAvailable} onClick={onApplyAutoFix}>
      Apply fix
    </button>
  ),
}));
vi.mock("./common", () => ({
  convertMermaidToExcalidraw: vi.fn(),
  insertToEditor: vi.fn(),
  resetPreview: vi.fn(),
  saveMermaidDataToStorage: vi.fn(),
}));
vi.mock("./utils/mermaidAutoFix", () => ({
  getMermaidAutoFixCandidates: vi.fn(),
}));

type Parser = Awaited<
  MermaidToExcalidrawLibProps["api"]
>["parseMermaidToExcalidraw"];
const syntaxError = new Error("Parse error on line 2: invalid token");

const mount = async (parse: Parser) => {
  const library = {
    loaded: true,
    api: Promise.resolve({ parseMermaidToExcalidraw: parse }),
  };
  render(<MermaidToExcalidraw isActive mermaidToExcalidrawLib={library} />);
  await act(async () => {});
};

const finishProbe = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
};

describe("Mermaid auto-fix processing characterization", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(getMermaidAutoFixCandidates).mockReset();
    vi.mocked(convertMermaidToExcalidraw).mockImplementation(async () => ({
      success: false,
      error: syntaxError,
    }));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("offers the first valid candidate and applies it only on user action", async () => {
    const candidate = "flowchart TD\nA[Fixed]";
    vi.mocked(getMermaidAutoFixCandidates).mockReturnValue([
      candidate,
      "unused",
    ]);
    const parse = vi.fn<Parser>().mockResolvedValue({ elements: [] });
    await mount(parse);
    expect(parse).not.toHaveBeenCalled();
    await finishProbe();
    expect(parse).toHaveBeenCalledExactlyOnceWith(candidate);
    expect(screen.getByRole("button", { name: "Apply fix" })).toBeEnabled();
    expect(screen.getByRole("textbox")).not.toHaveValue(candidate);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Apply fix" }));
    });
    expect(screen.getByRole("textbox")).toHaveValue(candidate);
  });

  it("stops expanding failed candidates at depth four", async () => {
    vi.mocked(getMermaidAutoFixCandidates).mockImplementation((text) => [
      `${text}\n%% next`,
    ]);
    const parse = vi.fn<Parser>().mockRejectedValue(syntaxError);
    await mount(parse);
    await finishProbe();
    expect(parse).toHaveBeenCalledTimes(4);
    expect(getMermaidAutoFixCandidates).toHaveBeenCalledTimes(4);
    const attempts = parse.mock.calls.map(([text]) => text);
    expect(attempts[3]).toBe(attempts[0] + "\n%% next".repeat(3));
    expect(screen.getByRole("button", { name: "Apply fix" })).toBeDisabled();
  });

  it("does not offer a repair when all candidates fail with non-syntax errors", async () => {
    vi.mocked(getMermaidAutoFixCandidates).mockReturnValue([
      "candidate one",
      "candidate two",
    ]);
    const parse = vi
      .fn<Parser>()
      .mockRejectedValue(new Error("Renderer unavailable"));
    await mount(parse);
    await finishProbe();
    expect(parse.mock.calls).toEqual([["candidate one"], ["candidate two"]]);
    expect(screen.getByRole("button", { name: "Apply fix" })).toBeDisabled();
  });
});
