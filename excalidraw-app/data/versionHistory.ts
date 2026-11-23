import { createStore, get, update } from "idb-keyval";

import { compareScenes } from "./versionComparison";
import {
  applyRestore,
  captureScene,
  createSnapshot,
  isHistoryId,
  prepareRestore,
  readSnapshots,
  snapshotLabel,
} from "./versionSnapshots";

import type { Snapshot, SnapshotEditor } from "./versionSnapshots";

export type HistoryStorage = {
  read: (id: string) => Promise<unknown>;
  update: (
    id: string,
    transform: (previous: unknown) => unknown,
  ) => Promise<void>;
};

const createHistoryStorage = (): HistoryStorage => {
  let store: ReturnType<typeof createStore>;
  const getStore = () =>
    (store ??= createStore("excalidraw-version-history", "diagrams"));
  return {
    read: (id) => get(id, getStore()),
    update: (id, transform) => update(id, transform, getStore()),
  };
};

export class VersionHistory {
  constructor(
    private readonly diagramId: string,
    private readonly storage: HistoryStorage = createHistoryStorage(),
  ) {
    if (!isHistoryId(diagramId)) {
      throw new Error("Invalid drawing ID.");
    }
  }

  async list() {
    return readSnapshots(
      await this.storage.read(this.diagramId),
      this.diagramId,
    );
  }

  async get(id: string) {
    return (await this.list()).find((version) => version.id === id);
  }

  private async change(transform: (versions: Snapshot[]) => Snapshot[]) {
    let result: Snapshot[] = [];
    await this.storage.update(this.diagramId, (previous) => {
      // Keep records from unsupported schemas intact during mutations.
      const versions = readSnapshots(previous, this.diagramId);
      const unsupported = Array.isArray(previous)
        ? previous.filter(
            (entry) =>
              entry &&
              typeof entry === "object" &&
              Number.isInteger(entry.schema) &&
              entry.schema > 1 &&
              entry.diagramId === this.diagramId &&
              isHistoryId(entry.id),
          )
        : [];
      result = readSnapshots(transform(versions), this.diagramId);
      return [...result, ...unsupported];
    });
    return result;
  }

  append(entries: readonly Snapshot[], restoredId?: string) {
    return this.change((versions) => {
      if (
        restoredId &&
        !versions.some((version) => version.id === restoredId)
      ) {
        throw new Error("That version was deleted in another tab.");
      }
      const combined = [...versions, ...entries];
      if (readSnapshots(combined, this.diagramId).length !== combined.length) {
        throw new Error("The new versions are invalid or have duplicate IDs.");
      }
      return combined;
    });
  }

  async restore(
    version: Snapshot,
    editor: SnapshotEditor,
    isCurrent: () => boolean,
  ) {
    if (version.diagramId !== this.diagramId || !isCurrent()) {
      throw new Error("That version belongs to a different drawing.");
    }
    const target = prepareRestore(version.scene);
    const current = captureScene(editor);
    const timestamp = Date.now();
    const backup = createSnapshot(
      this.diagramId,
      current,
      "Before restore",
      "Drawing before restoration",
      timestamp,
    );
    const restored = createSnapshot(
      this.diagramId,
      target,
      "",
      `Restored ${snapshotLabel(version)}. ${
        compareScenes(current, target).summary
      }`,
      timestamp + 1,
    );
    const updated = await this.append([backup, restored], version.id);
    try {
      if (!isCurrent()) {
        throw new Error(
          "The active drawing changed before restoration could finish.",
        );
      }
      const drift = compareScenes(current, captureScene(editor));
      if (drift.changes.length || drift.settingsChanged) {
        throw new Error(
          "The active drawing changed before restoration could finish.",
        );
      }
    } catch (error) {
      await this.discard([backup.id, restored.id]);
      throw error;
    }
    try {
      applyRestore(editor, target);
    } catch (error) {
      // The editor may already have applied part of the scene.
      // Keep the outgoing drawing recoverable if an editor operation fails.
      await this.discard([restored.id]);
      throw error;
    }
    return { updated, restored };
  }

  rename(id: string, name: string) {
    return this.change((versions) => {
      if (!versions.some((version) => version.id === id)) {
        throw new Error("That version was deleted in another tab.");
      }
      return versions.map((version) =>
        version.id === id ? { ...version, name: name.trim() } : version,
      );
    });
  }

  remove(id: string) {
    return this.discard([id]);
  }

  private discard(ids: readonly string[]) {
    return this.change((versions) =>
      versions.filter((version) => !ids.includes(version.id)),
    );
  }
}
