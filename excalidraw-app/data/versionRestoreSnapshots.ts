import { compareScenes } from "./versionComparison";
import {
  captureScene,
  createSnapshot,
  prepareRestore,
  snapshotLabel,
} from "./versionSnapshots";

import type { Snapshot, SnapshotEditor } from "./versionSnapshots";

export const prepareRestorationSnapshots = (
  version: Snapshot,
  editor: SnapshotEditor,
) => {
  const target = prepareRestore(version.scene);
  const current = captureScene(editor);
  const timestamp = Date.now();
  const backup = createSnapshot(
    version.diagramId,
    current,
    "Before restore",
    "Drawing before restoration",
    timestamp,
  );
  const restored = createSnapshot(
    version.diagramId,
    target,
    "",
    `Restored ${snapshotLabel(version)}. ${
      compareScenes(current, target).summary
    }`,
    timestamp + 1,
  );
  return { target, current, backup, restored };
};
