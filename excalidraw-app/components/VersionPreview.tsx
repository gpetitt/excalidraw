import { useEffect, useRef, useState } from "react";

import { arrayToMap } from "@excalidraw/common";
import { getCommonBounds, getElementBounds } from "@excalidraw/element/bounds";
import { getRootElements } from "@excalidraw/element/frame";
import { restoreAppState } from "@excalidraw/excalidraw/data/restore";

import { exportToCanvas } from "@excalidraw/excalidraw/scene/export";

import type { Bounds } from "@excalidraw/common";

import { prepareRestore } from "../data/versionSnapshots";

import type { SnapshotScene } from "../data/versionSnapshots";
import type { ElementChange } from "../data/versionComparison";

export const previewBounds = (scene: SnapshotScene): Bounds => {
  try {
    const bounds = getCommonBounds(getRootElements(scene.elements));
    return bounds.every(Number.isFinite) ? bounds : [0, 0, 0, 0];
  } catch {
    return [0, 0, 0, 0];
  }
};

const padding = 18;

const renderPreview = async (
  ownerDocument: Document,
  scene: SnapshotScene,
  bounds: Bounds,
  changes: readonly ElementChange[],
  selected: string,
) => {
  const [x, y, right, bottom] = bounds;
  const scale = Math.min(1, 800 / Math.max(right - x, bottom - y, 1));
  const prepared = prepareRestore(scene, false);
  const [left, top] = previewBounds(prepared);
  const canvas = ownerDocument.createElement("canvas");
  canvas.width = Math.ceil((right - x) * scale) + padding * 2;
  canvas.height = Math.ceil((bottom - y) * scale) + padding * 2;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas unavailable.");
  }
  context.fillStyle = scene.appState.viewBackgroundColor;
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (!scene.elements.length) {
    return canvas;
  }

  const appState = restoreAppState(prepared.appState, null);
  const drawing = await exportToCanvas(
    prepared.elements,
    {
      ...appState,
      width: 0,
      height: 0,
      offsetLeft: 0,
      offsetTop: 0,
      frameRendering: { ...appState.frameRendering, name: false },
    },
    scene.files,
    {
      exportBackground: false,
      exportPadding: padding / scale,
      viewBackgroundColor: scene.appState.viewBackgroundColor,
    },
    (width, height) => {
      const target = ownerDocument.createElement("canvas");
      target.width = Math.max(1, Math.ceil(width * scale));
      target.height = Math.max(1, Math.ceil(height * scale));
      return { canvas: target, scale };
    },
  );
  context.drawImage(drawing, (left - x) * scale, (top - y) * scale);
  const elements = arrayToMap(prepared.elements);
  for (const { id, kinds } of changes) {
    const element = elements.get(id);
    if (!element) {
      continue;
    }
    const [x1, y1, x2, y2] = getElementBounds(element, elements);
    const box = [
      (x1 - x) * scale + padding - 4,
      (y1 - y) * scale + padding - 4,
      (x2 - x1) * scale + 8,
      (y2 - y1) * scale + 8,
    ] as const;
    context.lineWidth = id === selected ? 5 : 3;
    context.strokeStyle = kinds.includes("added")
      ? "#15803d"
      : kinds.includes("removed")
      ? "#dc2626"
      : "#d97706";
    context.strokeRect(...box);
    if (kinds.includes("moved")) {
      context.strokeStyle = "#2563eb";
      context.lineWidth = 2;
      context.setLineDash([5, 3]);
      context.strokeRect(box[0] - 3, box[1] - 3, box[2] + 6, box[3] + 6);
      context.setLineDash([]);
    }
  }
  return canvas;
};

export const VersionPreview = ({
  title,
  scene,
  bounds,
  changes,
  selected = "",
}: {
  title: string;
  scene: SnapshotScene;
  bounds: Bounds;
  changes: readonly ElementChange[];
  selected?: string;
}) => {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const node = host.current;
    if (!node) {
      return;
    }
    let active = true;
    node.replaceChildren();
    setStatus(scene.elements.length ? "Rendering preview…" : "Empty drawing");
    renderPreview(node.ownerDocument, scene, bounds, changes, selected).then(
      (canvas) => {
        if (active) {
          node.replaceChildren(canvas);
          setStatus(scene.elements.length ? "" : "Empty drawing");
        }
      },
      () => {
        if (active) {
          setStatus("This drawing could not be previewed.");
        }
      },
    );
    return () => {
      active = false;
    };
  }, [scene, bounds, changes, selected]);

  return (
    <figure>
      <figcaption>{title}</figcaption>
      <div ref={host} role="img" aria-label={`Drawing preview for ${title}`} />
      {status && <p role="status">{status}</p>}
    </figure>
  );
};
