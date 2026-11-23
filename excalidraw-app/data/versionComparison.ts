import type { SnapshotScene } from "./versionSnapshots";

export const changeLabels = {
  added: "Added",
  removed: "Removed",
  moved: "Moved",
  resized: "Resized",
  text: "Text",
  style: "Style",
  relationships: "Relationships",
  order: "Stacking order",
  other: "Other",
} as const;

type ChangeKind = keyof typeof changeLabels;

export type ElementChange = {
  id: string;
  label: string;
  kinds: ChangeKind[];
};

const fields = {
  moved: ["x", "y"],
  resized: ["width", "height"],
  text: ["text", "originalText"],
  style: [
    "strokeColor",
    "backgroundColor",
    "fillStyle",
    "strokeWidth",
    "strokeStyle",
    "roundness",
    "roughness",
    "opacity",
    "fontFamily",
    "fontSize",
    "textAlign",
    "verticalAlign",
    "lineHeight",
    "startArrowhead",
    "endArrowhead",
  ],
  relationships: [
    "groupIds",
    "frameId",
    "boundElements",
    "containerId",
    "startBinding",
    "endBinding",
  ],
} as const;

const excluded = new Set([
  "id",
  "version",
  "versionNonce",
  "index",
  "updated",
  "created",
  "isDeleted",
  "status",
  "fileId",
  "customData",
  ...Object.values(fields).flat(),
]);

const equal = (a: unknown, b: unknown): boolean => {
  if (a === b) {
    return true;
  }
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  ) {
    return false;
  }
  const first = a as Record<string, unknown>;
  const second = b as Record<string, unknown>;
  const keys = Object.keys(first);
  return (
    keys.length === Object.keys(second).length &&
    keys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(second, key) &&
        equal(first[key], second[key]),
    )
  );
};

export const compareScenes = (older: SnapshotScene, newer: SnapshotScene) => {
  const before = new Map(
    older.elements.map((element) => [element.id, element]),
  );
  const after = new Map(newer.elements.map((element) => [element.id, element]));
  const oldOrder = older.elements.filter(({ id }) => after.has(id));
  const ranks = new Map(oldOrder.map(({ id }, index) => [id, index]));
  const newOrder = newer.elements.filter(({ id }) => before.has(id));
  const reordered = new Set<string>();
  // An ID has changed its relative order if it crosses any common ID.
  let greatestEarlierRank = -1;
  for (const { id } of newOrder) {
    const rank = ranks.get(id)!;
    if (rank < greatestEarlierRank) {
      reordered.add(id);
    }
    greatestEarlierRank = Math.max(greatestEarlierRank, rank);
  }
  let smallestLaterRank = newOrder.length;
  for (let index = newOrder.length - 1; index >= 0; index--) {
    const { id } = newOrder[index];
    const rank = ranks.get(id)!;
    if (rank > smallestLaterRank) {
      reordered.add(id);
    }
    smallestLaterRank = Math.min(smallestLaterRank, rank);
  }
  const changes: ElementChange[] = [];
  for (const element of newer.elements) {
    const prior = before.get(element.id);
    const kinds: ChangeKind[] = [];
    if (!prior) {
      kinds.push("added");
    } else {
      const a: Record<string, unknown> = { ...prior };
      const b: Record<string, unknown> = { ...element };
      for (const kind of Object.keys(fields) as (keyof typeof fields)[]) {
        if (fields[kind].some((key) => !equal(a[key], b[key]))) {
          kinds.push(kind);
        }
      }
      if (reordered.has(element.id)) {
        kinds.push("order");
      }
      if (
        [...new Set([...Object.keys(a), ...Object.keys(b)])].some(
          (key) => !excluded.has(key) && !equal(a[key], b[key]),
        ) ||
        (prior.type === "image" &&
          element.type === "image" &&
          (prior.fileId ? older.files[prior.fileId]?.dataURL : undefined) !==
            (element.fileId ? newer.files[element.fileId]?.dataURL : undefined))
      ) {
        kinds.push("other");
      }
    }
    if (kinds.length) {
      changes.push({ id: element.id, label: element.type, kinds });
    }
  }

  for (const { id, type } of older.elements) {
    if (!after.has(id)) {
      changes.push({ id, label: type, kinds: ["removed"] });
    }
  }
  const counts = Object.fromEntries(
    (Object.keys(changeLabels) as ChangeKind[]).map((kind) => [
      kind,
      changes.filter((change) => change.kinds.includes(kind)).length,
    ]),
  ) as Record<ChangeKind, number>;
  const settingsChanged = !equal(older.appState, newer.appState);
  const modified = changes.length - counts.added - counts.removed;
  const summary =
    changes.length || settingsChanged
      ? `${counts.added} added, ${
          counts.removed
        } removed, ${modified} modified${
          settingsChanged ? ", drawing settings changed" : ""
        }`
      : "No drawing changes";
  return { changes, counts, settingsChanged, summary };
};
