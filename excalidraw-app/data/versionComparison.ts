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
type ModificationKind = Exclude<ChangeKind, "added" | "removed">;
type ComparisonElement = SnapshotScene["elements"][number] &
  Record<string, unknown>;

interface ComparisonStrategy {
  kind: ModificationKind;
  hasChanged: (before: ComparisonElement, after: ComparisonElement) => boolean;
}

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

const fieldStrategies = (Object.keys(fields) as (keyof typeof fields)[]).map(
  (kind): ComparisonStrategy => ({
    kind,
    hasChanged: (before, after) =>
      fields[kind].some((key) => !equal(before[key], after[key])),
  }),
);

const createOrderStrategy = (
  oldOrder: SnapshotScene["elements"],
  newOrder: SnapshotScene["elements"],
): ComparisonStrategy => {
  const ranks = new Map(oldOrder.map(({ id }, index) => [id, index]));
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
  return { kind: "order", hasChanged: (_, after) => reordered.has(after.id) };
};

const createOtherStrategy = (
  older: SnapshotScene,
  newer: SnapshotScene,
): ComparisonStrategy => ({
  kind: "other",
  hasChanged: (before, after) =>
    [...new Set([...Object.keys(before), ...Object.keys(after)])].some(
      (key) => !excluded.has(key) && !equal(before[key], after[key]),
    ) ||
    (before.type === "image" &&
      after.type === "image" &&
      (before.fileId ? older.files[before.fileId]?.dataURL : undefined) !==
        (after.fileId ? newer.files[after.fileId]?.dataURL : undefined)),
});

export const compareScenes = (older: SnapshotScene, newer: SnapshotScene) => {
  const before = new Map(
    older.elements.map((element) => [element.id, element]),
  );
  const after = new Map(newer.elements.map((element) => [element.id, element]));
  const strategies = [
    ...fieldStrategies,
    createOrderStrategy(
      older.elements.filter(({ id }) => after.has(id)),
      newer.elements.filter(({ id }) => before.has(id)),
    ),
    createOtherStrategy(older, newer),
  ];
  const changes: ElementChange[] = [];
  for (const element of newer.elements) {
    const prior = before.get(element.id);
    const kinds: ChangeKind[] = [];
    if (!prior) {
      kinds.push("added");
    } else {
      const a = { ...prior };
      const b = { ...element };
      for (const strategy of strategies) {
        if (strategy.hasChanged(a, b)) {
          kinds.push(strategy.kind);
        }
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
