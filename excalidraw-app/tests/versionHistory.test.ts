import { arrayToMap, toBrandedType } from "@excalidraw/common";
import { getDefaultAppState } from "@excalidraw/excalidraw/appState";
import { restoreElements } from "@excalidraw/excalidraw/data/restore";
import { getNonDeletedElements } from "@excalidraw/element";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { pointFrom } from "@excalidraw/math";

import type { DataURL } from "@excalidraw/excalidraw/types";

import type { FileId, SceneElementsMap } from "@excalidraw/element/types";

import { compareScenes } from "../data/versionComparison";
import { VersionHistory } from "../data/versionHistory";
import {
  createSnapshot,
  prepareRestore,
  readSnapshots,
} from "../data/versionSnapshots";

import type { SnapshotEditor, SnapshotScene } from "../data/versionSnapshots";

const scene = (
  elements: SnapshotScene["elements"] = getNonDeletedElements([
    API.createElement({ id: "rect" }),
  ]),
): SnapshotScene => ({
  elements,
  appState: { name: null, viewBackgroundColor: "#fff" },
  files: {},
});

const editorFor = (current: SnapshotScene): SnapshotEditor => {
  const elements = getNonDeletedElements(
    restoreElements(current.elements, null),
  );
  return {
    getSceneElements: () => elements,
    getSceneElementsMapIncludingDeleted: () =>
      toBrandedType<SceneElementsMap>(arrayToMap(elements)),
    getAppState: () => ({
      ...getDefaultAppState(),
      ...current.appState,
      width: 800,
      height: 600,
      offsetLeft: 0,
      offsetTop: 0,
    }),
    getFiles: () => current.files,
    updateScene: vi.fn(),
    addFiles: vi.fn(),
    setViewport: vi.fn(),
  };
};

describe("version repository", () => {
  it("persists concurrent writes, isolates diagrams, supports duplicates names, rename and deletion", async () => {
    const history = new VersionHistory("repo-test");
    const otherTab = new VersionHistory("repo-test");
    const first = createSnapshot("repo-test", scene(), "Same name", "First", 1);
    const second = createSnapshot(
      "repo-test",
      scene(),
      "Same name",
      "Second",
      2,
    );
    await Promise.all([history.append([first]), otherTab.append([second])]);
    expect(await otherTab.list()).toEqual([second, first]);
    expect(await new VersionHistory("other-drawing").list()).toEqual([]);
    await history.rename(first.id, " Renamed ");
    expect((await otherTab.get(first.id))?.name).toBe("Renamed");
    await otherTab.remove(second.id);
    expect(await history.get(second.id)).toBeUndefined();
    await expect(history.append([second], second.id)).rejects.toThrow(
      "deleted",
    );
    expect(await history.list()).toHaveLength(1);
    await expect(history.append([first])).rejects.toThrow("duplicate");
    expect(await history.list()).toHaveLength(1);
  });

  it("leaves the drawing untouched when the restore transaction fails", async () => {
    const original = createSnapshot("quota", scene([]), "", "");
    const editor = editorFor(scene());
    const history = new VersionHistory("quota", {
      read: async () => [original],
      update: async () => {
        throw new Error("Quota exceeded");
      },
    });
    await expect(history.restore(original, editor, () => true)).rejects.toThrow(
      "Quota exceeded",
    );
    expect(editor.updateScene).not.toHaveBeenCalled();
    expect(editor.addFiles).not.toHaveBeenCalled();
    expect(await history.list()).toEqual([original]);
  });

  it("keeps the outgoing backup when the editor fails after applying the scene", async () => {
    const history = new VersionHistory("partial-restore");
    const target = createSnapshot("partial-restore", scene(), "Target", "", 1);
    await history.append([target]);
    const editor = editorFor(scene([]));
    vi.mocked(editor.setViewport).mockImplementation(() => {
      throw new Error("Viewport unavailable");
    });
    await expect(history.restore(target, editor, () => true)).rejects.toThrow(
      "Viewport unavailable",
    );
    expect(editor.updateScene).toHaveBeenCalledTimes(1);
    expect((await history.list()).map(({ name }) => name)).toEqual([
      "Before restore",
      "Target",
    ]);
  });

  it("restores an image and settings without replacing the same file ID used by undo", async () => {
    const id = "picture" as FileId;
    const image = API.createElement({ type: "image", id: "image", fileId: id });
    const file = {
      id,
      created: 1,
      mimeType: "image/png",
      dataURL: "data:image/png;base64,b2xk" as DataURL,
    } as const;
    const original = {
      ...scene(getNonDeletedElements([image])),
      appState: { name: "Original", viewBackgroundColor: "#fff" },
      files: { [id]: file },
    };
    const current = {
      ...original,
      files: {
        [id]: { ...file, dataURL: "data:image/png;base64,bmV3" as DataURL },
      },
    };
    const history = new VersionHistory("files");
    const saved = createSnapshot("files", original, "Original", "");
    await history.append([saved]);
    const editor = editorFor(current);
    const { updated } = await history.restore(saved, editor, () => true);
    expect(updated).toHaveLength(3);
    const restoredFiles = vi.mocked(editor.addFiles).mock.calls[0][0];
    expect(restoredFiles[0]).toMatchObject({
      mimeType: file.mimeType,
      dataURL: file.dataURL,
    });
    expect(restoredFiles[0].id).not.toBe(id);
    expect(editor.updateScene).toHaveBeenCalledWith(
      expect.objectContaining({
        elements: [
          expect.objectContaining({
            fileId: restoredFiles[0].id,
            status: "pending",
          }),
        ],
        appState: expect.objectContaining(original.appState),
      }),
    );
  });

  it("ignores malformed, foreign, duplicate and unsupported records", () => {
    const valid = createSnapshot("drawing", scene(), "", "");
    expect(
      readSnapshots(
        [
          null,
          {},
          valid,
          valid,
          { ...valid, id: " " },
          { ...valid, schema: 2 },
          { ...valid, diagramId: "foreign" },
          { ...valid, scene: { elements: null } },
          { ...valid, scene: { ...valid.scene, elements: [{ id: "broken" }] } },
        ],
        "drawing",
      ),
    ).toEqual([valid]);
    expect(readSnapshots(undefined, "drawing")).toEqual([]);
    expect(() => new VersionHistory(" invalid ")).toThrow("Invalid drawing ID");
  });

  it("restores independent supported scene data and strips active embedded content", () => {
    const original = scene(
      getNonDeletedElements([
        API.createElement({ type: "rectangle", id: "restore" }),
        {
          ...API.createElement({ type: "embeddable", id: "embed" }),
          link: "https://example.com",
        },
      ]),
    );
    const stored = {
      ...original,
      appState: { ...original.appState, zenModeEnabled: true },
    };
    const restored = prepareRestore(stored);
    expect(restored.appState).toEqual(original.appState);
    expect(restored.elements.map((element) => element.id)).toEqual([
      "restore",
      "embed",
    ]);
    expect(restored.elements[1].link).toBeNull();
    expect(original.elements[1].link).toBe("https://example.com");
    expect(prepareRestore(scene([])).elements).toEqual([]);
  });
});

describe("compare scenes", () => {
  it("reports image content changes after stacking order and ignores file IDs alone", () => {
    const fileId = "original" as FileId;
    const replacementId = "replacement" as FileId;
    const image = API.createElement({ type: "image", id: "image", fileId });
    const shape = API.createElement({ id: "shape" });
    const file = {
      id: fileId,
      mimeType: "image/png" as const,
      dataURL: "data:image/png;base64,b2xk" as DataURL,
      created: 0,
    };
    const before = {
      ...scene(getNonDeletedElements([image, shape])),
      files: { [fileId]: file },
    };
    const replacement = { ...image, fileId: replacementId };
    const after = {
      ...scene(getNonDeletedElements([replacement, shape])),
      files: { [replacementId]: { ...file, id: replacementId } },
    };
    expect(compareScenes(before, after).changes).toEqual([]);

    const reordered = {
      ...after,
      elements: [...after.elements].reverse(),
      files: {
        [replacementId]: {
          ...after.files[replacementId],
          dataURL: "data:image/png;base64,bmV3" as DataURL,
        },
      },
    };
    expect(compareScenes(before, reordered).changes).toEqual([
      { id: "shape", label: "rectangle", kinds: ["order"] },
      { id: "image", label: "image", kinds: ["order", "other"] },
    ]);
  });

  it("ignores metadata and handles identical and empty drawings", () => {
    const previous = scene();
    expect(compareScenes(scene([]), scene([])).changes).toEqual([]);
    expect(compareScenes(previous, previous).changes).toEqual([]);
    const metadata = previous.elements.map((element) => ({
      ...element,
      version: 50,
      updated: 40,
      versionNonce: 30,
      created: 20,
    }));
    expect(compareScenes(previous, scene(metadata)).summary).toBe(
      "No drawing changes",
    );
  });

  it("classifies simultaneous changes and ignores order shifts caused by additions or removals", () => {
    const shape = API.createElement({ id: "shape", x: 20, y: 20 });
    const text = API.createElement({
      type: "text",
      id: "text",
      text: "Before",
    });
    const arrow = API.createElement({
      type: "arrow",
      id: "arrow",
      points: [pointFrom(0, 0), pointFrom(100, 100)],
    });
    const before = scene(
      getNonDeletedElements([
        API.createElement({ id: "removed" }),
        shape,
        text,
        arrow,
      ]),
    );
    const after = scene(
      getNonDeletedElements([
        { ...shape, x: 40, width: 150, strokeColor: "#ff0000", locked: true },
        API.createElement({ id: "added" }),
        { ...text, text: "After", originalText: "After" },
        {
          ...arrow,
          startBinding: {
            elementId: shape.id,
            fixedPoint: [0.5, 0.5],
            mode: "inside",
          },
        },
      ]),
    );
    const result = compareScenes(before, after);
    expect(result.changes).toEqual([
      {
        id: "shape",
        label: "rectangle",
        kinds: ["moved", "resized", "style", "other"],
      },
      { id: "added", label: "rectangle", kinds: ["added"] },
      { id: "text", label: "text", kinds: ["text"] },
      { id: "arrow", label: "arrow", kinds: ["relationships"] },
      { id: "removed", label: "rectangle", kinds: ["removed"] },
    ]);
    expect(result.summary).toBe("1 added, 1 removed, 3 modified");
    expect(result.counts).toMatchObject({
      moved: 1,
      resized: 1,
      style: 1,
      relationships: 1,
    });
    expect(
      compareScenes(before, {
        ...before,
        elements: [...before.elements].reverse(),
      }).counts.order,
    ).toBe(4);
    expect(
      compareScenes(before, {
        ...before,
        appState: { name: "Untitled", viewBackgroundColor: "#000" },
      }).settingsChanged,
    ).toBe(true);
  });
});
