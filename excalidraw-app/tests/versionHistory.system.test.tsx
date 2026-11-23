import { CaptureUpdateAction, newElementWith } from "@excalidraw/element";
import {
  createUndoAction,
  createRedoAction,
} from "@excalidraw/excalidraw/actions/actionHistory";
import { serializeAsJSON } from "@excalidraw/excalidraw/data/json";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@excalidraw/excalidraw/tests/test-utils";

import ExcalidrawApp from "../App";
import { LocalData } from "../data/LocalData";

const openHistory = async () => {
  fireEvent.click(screen.getByTestId("main-menu-trigger"));
  fireEvent.click(await screen.findByText("Version history"));
  const dialog = await screen.findByRole("dialog", { name: "Version history" });
  await waitFor(() =>
    expect(
      within(dialog).getByRole("button", { name: "Save version" }),
    ).toBeEnabled(),
  );
  return within(dialog);
};

it("saves versions, previews the comparison, restores the editor and retains later versions across remount", async () => {
  const rectangle = API.createElement({ id: "original", x: 10 });
  const app = await render(<ExcalidrawApp />, {
    localStorageData: { elements: [rectangle] },
  });
  let dialog = await openHistory();

  const save = async (name: string) => {
    fireEvent.change(dialog.getByLabelText("Version name (optional)"), {
      target: { value: name },
    });
    fireEvent.click(dialog.getByRole("button", { name: "Save version" }));
    await dialog.findByRole("option", { name });
  };

  await save("Version 1");
  fireEvent.click(dialog.getByRole("button", { name: "Close history" }));
  act(() => {
    window.h.app.updateScene({
      elements: [
        newElementWith(API.getElement(rectangle), { x: 100 }),
        API.createElement({ id: "added" }),
      ],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  });
  dialog = await openHistory();
  await save("Version 2");
  fireEvent.click(dialog.getByRole("button", { name: "Compare versions" }));

  expect(dialog.getByText("1 added, 0 removed, 1 modified")).toBeVisible();
  expect(
    dialog.getByRole("option", { name: /original.*Moved/ }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      dialog
        .getAllByRole("img")
        .every((preview) => preview.querySelector("canvas")),
    ).toBe(true),
  );
  expect(API.getElement(rectangle).x).toBe(100);

  const exitComparison = dialog.getByRole("button", {
    name: "Exit comparison",
  });
  fireEvent.keyDown(exitComparison, { key: "z", code: "KeyZ", ctrlKey: true });
  expect(API.getElement(rectangle).x).toBe(100);
  expect(window.h.app.scene.getNonDeletedElements()).toHaveLength(2);
  fireEvent.click(exitComparison);
  const versions = dialog.getByLabelText("Saved versions");
  fireEvent.change(versions, {
    target: {
      value: (
        dialog.getByRole("option", { name: "Version 1" }) as HTMLOptionElement
      ).value,
    },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Restore" }));
  fireEvent.click(dialog.getByRole("button", { name: "Confirm restore" }));
  await dialog.findByText("Version restored.");
  expect(API.getElement(rectangle).x).toBe(10);
  expect(
    window.h.app.scene.getNonDeletedElements().map(({ id }) => id),
  ).toEqual(["original"]);
  expect(dialog.getByRole("option", { name: "Version 2" })).toBeInTheDocument();
  expect(
    dialog.getByRole("option", { name: "Before restore" }),
  ).toBeInTheDocument();
  expect(within(versions).getAllByRole("option")).toHaveLength(4);
  fireEvent.click(dialog.getByRole("button", { name: "Close history" }));
  API.executeAction(createUndoAction(window.h.history));
  expect(API.getElement(rectangle).x).toBe(100);
  expect(window.h.app.scene.getNonDeletedElements()).toHaveLength(2);
  API.executeAction(createRedoAction(window.h.history));
  expect(API.getElement(rectangle).x).toBe(10);
  expect(window.h.app.scene.getNonDeletedElements()).toHaveLength(1);
  await act(async () => {
    LocalData.flushSave();
  });
  app.unmount();

  await render(<ExcalidrawApp />);
  dialog = await openHistory();
  expect(dialog.getByRole("option", { name: "Version 1" })).toBeInTheDocument();
  expect(dialog.getByRole("option", { name: "Version 2" })).toBeInTheDocument();
  expect(API.getElement(rectangle).x).toBe(10);
});

it("starts a fresh history after a successful file import and keeps that scope after remount", async () => {
  const initial = API.createElement({ id: "local" });
  const app = await render(<ExcalidrawApp />, {
    localStorageData: { elements: [initial] },
  });
  let dialog = await openHistory();
  fireEvent.change(dialog.getByLabelText("Version name (optional)"), {
    target: { value: "Local checkpoint" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Save version" }));
  await dialog.findByRole("option", { name: "Local checkpoint" });
  fireEvent.click(dialog.getByRole("button", { name: "Close history" }));

  const drawing = API.createElement({ id: "imported" });
  const file = new File(
    [serializeAsJSON([drawing], {}, {}, "local")],
    "other.excalidraw",
    { type: "application/json" },
  );
  await act(async () => {
    await window.h.app.loadFileToCanvas(file, null);
  });
  expect(
    window.h.app.scene.getNonDeletedElements().map(({ id }) => id),
  ).toEqual(["imported"]);
  dialog = await openHistory();
  expect(dialog.getByText("No saved versions yet.")).toBeVisible();
  fireEvent.change(dialog.getByLabelText("Version name (optional)"), {
    target: { value: "Imported checkpoint" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Save version" }));
  await dialog.findByRole("option", { name: "Imported checkpoint" });
  await act(async () => {
    LocalData.flushSave();
  });
  app.unmount();

  await render(<ExcalidrawApp />);
  dialog = await openHistory();
  expect(
    dialog.getByRole("option", { name: "Imported checkpoint" }),
  ).toBeInTheDocument();
  expect(dialog.queryByRole("option", { name: "Local checkpoint" })).toBeNull();
});
