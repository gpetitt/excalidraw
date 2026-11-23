import { randomId } from "@excalidraw/common";
import {
  CaptureUpdateAction,
  getNonDeletedElements,
} from "@excalidraw/element";
import { getCommonBounds } from "@excalidraw/element/bounds";
import { bumpVersion } from "@excalidraw/element/mutateElement";
import { restoreElements } from "@excalidraw/excalidraw/data/restore";

import type {
  FileId,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

export type SnapshotEditor = Pick<
  ExcalidrawImperativeAPI,
  | "getSceneElements"
  | "getSceneElementsMapIncludingDeleted"
  | "getAppState"
  | "getFiles"
  | "addFiles"
  | "updateScene"
  | "setViewport"
>;

export type SnapshotScene = {
  elements: readonly NonDeletedExcalidrawElement[];
  appState: Pick<AppState, "name" | "viewBackgroundColor">;
  files: BinaryFiles;
};

export type Snapshot = {
  schema: 1;
  id: string;
  diagramId: string;
  createdAt: number;
  name: string;
  summary: string;
  scene: SnapshotScene;
};

export const isHistoryId = (id: unknown): id is string =>
  typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isPoint = (value: unknown) =>
  Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

const elementTypes = new Set([
  "rectangle",
  "diamond",
  "ellipse",
  "text",
  "line",
  "arrow",
  "freedraw",
  "image",
  "frame",
  "magicframe",
  "iframe",
  "embeddable",
]);

const isSnapshot = (value: unknown, diagramId: string): value is Snapshot => {
  if (
    !isRecord(value) ||
    value.schema !== 1 ||
    !isHistoryId(value.id) ||
    value.diagramId !== diagramId ||
    typeof value.createdAt !== "number" ||
    !Number.isFinite(value.createdAt) ||
    Math.abs(value.createdAt) > 8.64e15 ||
    typeof value.name !== "string" ||
    typeof value.summary !== "string" ||
    !isRecord(value.scene)
  ) {
    return false;
  }
  const { elements, appState, files } = value.scene;
  if (
    !Array.isArray(elements) ||
    !isRecord(appState) ||
    !isRecord(files) ||
    !(appState.name === null || typeof appState.name === "string") ||
    typeof appState.viewBackgroundColor !== "string"
  ) {
    return false;
  }
  const ids = new Set<string>();
  return (
    elements.every((element: unknown) => {
      if (
        !isRecord(element) ||
        typeof element.id !== "string" ||
        !element.id ||
        ids.has(element.id) ||
        typeof element.type !== "string" ||
        !elementTypes.has(element.type) ||
        element.isDeleted !== false ||
        !Array.isArray(element.groupIds) ||
        !element.groupIds.every((id: unknown) => typeof id === "string") ||
        !(
          element.boundElements === null ||
          (Array.isArray(element.boundElements) &&
            element.boundElements.every(
              (binding: unknown) =>
                isRecord(binding) &&
                typeof binding.id === "string" &&
                (binding.type === "text" || binding.type === "arrow"),
            ))
        ) ||
        (["line", "arrow", "freedraw"].includes(element.type) &&
          (!Array.isArray(element.points) || !element.points.every(isPoint))) ||
        (element.type === "text" && typeof element.text !== "string") ||
        (element.type === "image" &&
          !(
            element.fileId === null ||
            (typeof element.fileId === "string" &&
              Object.prototype.hasOwnProperty.call(files, element.fileId))
          )) ||
        ![
          element.x,
          element.y,
          element.width,
          element.height,
          element.angle,
        ].every(
          (number) => typeof number === "number" && Number.isFinite(number),
        )
      ) {
        return false;
      }
      ids.add(element.id);
      return true;
    }) &&
    Object.entries(files).every(
      ([id, file]) =>
        isRecord(file) &&
        file.id === id &&
        typeof file.mimeType === "string" &&
        /^image\/[a-z0-9.+-]+$/i.test(file.mimeType) &&
        typeof file.dataURL === "string" &&
        file.dataURL.startsWith(`data:${file.mimeType};base64,`) &&
        typeof file.created === "number" &&
        Number.isFinite(file.created),
    )
  );
};

export const readSnapshots = (
  value: unknown,
  diagramId: string,
): Snapshot[] => {
  const ids = new Set<string>();
  return (Array.isArray(value) ? value : [])
    .filter((entry): entry is Snapshot => {
      if (!isSnapshot(entry, diagramId) || ids.has(entry.id)) {
        return false;
      }
      ids.add(entry.id);
      return true;
    })
    .sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
};

export const snapshotLabel = (version: Snapshot) =>
  version.name || `Version · ${new Date(version.createdAt).toLocaleString()}`;

export const captureScene = (editor: SnapshotEditor): SnapshotScene => {
  const elements = editor.getSceneElements();
  const { name, viewBackgroundColor } = editor.getAppState();
  const files = editor.getFiles();
  const referencedFiles = Object.fromEntries(
    elements.flatMap((element) => {
      if (element.type !== "image" || !element.fileId) {
        return [];
      }
      const file = files[element.fileId];
      if (!file) {
        throw new Error(
          "An image is unavailable. Wait for it to load or remove it before saving.",
        );
      }
      return [[element.fileId, file]];
    }),
  );
  return JSON.parse(
    JSON.stringify({
      elements,
      appState: { name, viewBackgroundColor },
      files: referencedFiles,
    }),
  );
};

export const createSnapshot = (
  diagramId: string,
  scene: SnapshotScene,
  name: string,
  summary: string,
  createdAt = Date.now(),
): Snapshot => {
  const version = {
    schema: 1,
    id: randomId(),
    diagramId,
    createdAt,
    name: name.trim(),
    summary,
    scene: JSON.parse(JSON.stringify(scene)),
  };
  if (!isSnapshot(version, diagramId)) {
    throw new Error("This drawing could not be saved as a version.");
  }
  return version;
};

export const prepareRestore = (scene: SnapshotScene, disableEmbeds = true) => {
  const copy: SnapshotScene = JSON.parse(JSON.stringify(scene));
  const elements = restoreElements(copy.elements, null, {
    repairBindings: true,
  }).map((element) => {
    if (disableEmbeds && element.type === "iframe") {
      return {
        ...element,
        customData: {
          ...element.customData,
          generationData: {
            status: "error" as const,
            code: "ERR_NO_GENERATION_DATA",
            message:
              "Generated content was omitted from this restored version.",
          },
        },
      };
    }
    if (disableEmbeds && element.type === "embeddable") {
      return { ...element, link: null };
    }
    return element;
  });
  if (elements.length !== copy.elements.length) {
    throw new Error("This version contains damaged elements.");
  }
  const { name, viewBackgroundColor } = copy.appState;
  return {
    elements: getNonDeletedElements(elements),
    appState: { name, viewBackgroundColor },
    files: copy.files,
  };
};

export const applyRestore = (
  editor: SnapshotEditor,
  scene: ReturnType<typeof prepareRestore>,
) => {
  const currentFiles = editor.getFiles();
  const remapped = new Map<FileId, FileId>();
  const files = Object.values(scene.files).map((file) => {
    if (
      !currentFiles[file.id] ||
      currentFiles[file.id].dataURL === file.dataURL
    ) {
      return file;
    }
    const id = randomId() as FileId;
    remapped.set(file.id, id);
    return { ...file, id };
  });
  const currentElements = editor.getSceneElementsMapIncludingDeleted();
  const elements = scene.elements.map((element) => {
    const fileId =
      element.type === "image" &&
      element.fileId &&
      remapped.get(element.fileId);
    const next = fileId
      ? { ...element, fileId, status: "pending" as const }
      : { ...element };
    const current = currentElements.get(element.id);
    // Store compares version nonces to capture incremental undo changes.
    return current
      ? bumpVersion(next, Math.max(current.version, next.version))
      : next;
  });
  const bounds = elements.length ? getCommonBounds(elements) : null;
  // Add files before updating the scene so autosave can persist the images.
  if (files.length) {
    editor.addFiles(files);
  }
  editor.updateScene({
    elements,
    appState: {
      ...scene.appState,
      selectedElementIds: {},
      selectedGroupIds: {},
      activeEmbeddable: null,
      editingGroupId: null,
    },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  if (bounds) {
    editor.setViewport({
      target: bounds,
      fit: "scale-down",
    });
  }
};
