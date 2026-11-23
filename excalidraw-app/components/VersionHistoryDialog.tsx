import { useEffect, useMemo, useState } from "react";

import { Dialog } from "@excalidraw/excalidraw/components/Dialog";

import type { Bounds } from "@excalidraw/common";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { changeLabels, compareScenes } from "../data/versionComparison";
import { VersionHistory } from "../data/versionHistory";
import {
  captureScene,
  createSnapshot,
  snapshotLabel,
} from "../data/versionSnapshots";

import { previewBounds, VersionPreview } from "./VersionPreview";

import "./VersionHistoryDialog.scss";

import type { Snapshot } from "../data/versionSnapshots";
import type { ElementChange } from "../data/versionComparison";
import type { SyntheticEvent } from "react";

const noChanges: readonly ElementChange[] = [];
const keepInsideDialog = (event: SyntheticEvent) => event.stopPropagation();

const VersionComparison = ({
  older,
  newer,
}: {
  older: Snapshot;
  newer: Snapshot;
}) => {
  const [selected, setSelected] = useState("");
  const result = useMemo(
    () => compareScenes(older.scene, newer.scene),
    [older, newer],
  );
  const bounds = useMemo<Bounds>(() => {
    const [a, b, c, d] = previewBounds(older.scene);
    const [x, y, right, bottom] = previewBounds(newer.scene);
    if (!older.scene.elements.length) {
      return [x, y, right, bottom];
    }
    if (!newer.scene.elements.length) {
      return [a, b, c, d];
    }
    return [
      Math.min(a, x),
      Math.min(b, y),
      Math.max(c, right),
      Math.max(d, bottom),
    ];
  }, [older, newer]);
  return (
    <>
      <p role="status">{result.summary}</p>
      {!!result.changes.length && (
        <label>
          Inspect changed element
          <select
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
          >
            <option value="">Show all changes</option>
            {result.changes.map((change) => (
              <option key={change.id} value={change.id}>
                {change.label} ({change.id}) ·{" "}
                {change.kinds.map((kind) => changeLabels[kind]).join(", ")}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="version-history__legend">
        <span data-change="added">Added</span>
        <span data-change="removed">Removed</span>
        <span data-change="modified">Modified</span>
        <span data-change="moved">Moved</span>
      </div>
      <div className="version-history__comparison">
        <VersionPreview
          title={`Older · ${snapshotLabel(older)}`}
          scene={older.scene}
          bounds={bounds}
          changes={result.changes}
          selected={selected}
        />
        <VersionPreview
          title={`Newer · ${snapshotLabel(newer)}`}
          scene={newer.scene}
          bounds={bounds}
          changes={result.changes}
          selected={selected}
        />
      </div>
    </>
  );
};

const SinglePreview = ({ version }: { version: Snapshot }) => {
  const bounds = useMemo(() => previewBounds(version.scene), [version]);
  return (
    <VersionPreview
      title={snapshotLabel(version)}
      scene={version.scene}
      bounds={bounds}
      changes={noChanges}
    />
  );
};

export const VersionHistoryDialog = ({
  diagramId,
  editor,
  isCurrent,
  onClose,
}: {
  diagramId: string;
  editor: ExcalidrawImperativeAPI;
  isCurrent: () => boolean;
  onClose: () => void;
}) => {
  const history = useMemo(() => new VersionHistory(diagramId), [diagramId]);
  const [versions, setVersions] = useState<Snapshot[] | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [rename, setRename] = useState<string | null>(null);
  const [olderId, setOlderId] = useState("");
  const [newerId, setNewerId] = useState("");
  const [comparing, setComparing] = useState(false);
  const [confirmation, setConfirmation] = useState<"restore" | "delete" | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    history.list().then(
      (entries) => {
        if (active) {
          setVersions(entries);
        }
      },
      () => {
        if (active) {
          setError(
            "Version history could not be loaded. Check browser storage and reopen the dialog.",
          );
        }
      },
    );
    return () => {
      active = false;
    };
  }, [history]);

  const selected =
    versions?.find(({ id }) => id === selectedId) ?? versions?.[0];
  const older = versions?.find(({ id }) => id === olderId) ?? versions?.[1];
  const newer = versions?.find(({ id }) => id === newerId) ?? versions?.[0];

  const optionLabel = (version: Snapshot) => {
    const label = snapshotLabel(version);
    const duplicate = versions?.some(
      (entry) => entry.id !== version.id && snapshotLabel(entry) === label,
    );
    return duplicate
      ? `${label} (${new Date(
          version.createdAt,
        ).toLocaleTimeString()} · ${version.id.slice(-6)})`
      : label;
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (!isCurrent()) {
        throw new Error(
          "The drawing is changing. Reopen version history when it finishes.",
        );
      }
      await action();
    } catch (failure) {
      setError(
        failure instanceof Error &&
          ![
            "QuotaExceededError",
            "InvalidStateError",
            "AbortError",
            "UnknownError",
            "SecurityError",
          ].includes(failure.name)
          ? failure.message
          : "Version history could not be saved. Check browser storage and available space.",
      );
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const scene = captureScene(editor);
      const previous = versions?.[0];
      const version = createSnapshot(
        diagramId,
        scene,
        name,
        previous
          ? compareScenes(previous.scene, scene).summary
          : "First saved version",
      );
      setVersions(await history.append([version]));
      setSelectedId(version.id);
      setName("");
      setMessage("Version saved.");
    });

  const confirm = () =>
    run(async () => {
      if (!selected) {
        return;
      }
      if (confirmation === "delete") {
        setVersions(await history.remove(selected.id));
        setMessage("Version deleted.");
      } else {
        const { updated, restored } = await history.restore(
          selected,
          editor,
          isCurrent,
        );
        editor.setToast({ message: "Version restored." });
        setVersions(updated);
        setSelectedId(restored.id);
        setMessage("Version restored.");
      }
      setConfirmation(null);
    });

  return (
    <Dialog
      title="Version history"
      size="wide"
      onCloseRequest={() => {
        if (!busy) {
          onClose();
        }
      }}
    >
      <div
        className="version-history"
        role="presentation"
        onKeyDown={(event) => {
          if (event.key !== "Escape") {
            keepInsideDialog(event);
          }
        }}
        onKeyUp={keepInsideDialog}
        onPaste={keepInsideDialog}
        onCut={keepInsideDialog}
        onCopy={keepInsideDialog}
      >
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        {!versions && !error && <p role="status">Loading saved versions…</p>}
        <fieldset disabled={busy || !versions}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <label>
              Version name (optional)
              <input
                value={name}
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button type="submit">Save version</button>
          </form>
          {versions?.length === 0 && <p>No saved versions yet.</p>}
          {selected && versions && (
            <>
              <button
                type="button"
                disabled={versions.length < 2}
                onClick={() => {
                  setComparing(!comparing);
                  setConfirmation(null);
                  setRename(null);
                }}
              >
                {comparing ? "Exit comparison" : "Compare versions"}
              </button>
              {comparing ? (
                <>
                  <div className="version-history__selectors">
                    <label>
                      Older version
                      <select
                        value={older?.id ?? ""}
                        onChange={(event) => setOlderId(event.target.value)}
                      >
                        {versions.map((version) => (
                          <option key={version.id} value={version.id}>
                            {optionLabel(version)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Newer version
                      <select
                        value={newer?.id ?? ""}
                        onChange={(event) => setNewerId(event.target.value)}
                      >
                        {versions.map((version) => (
                          <option key={version.id} value={version.id}>
                            {optionLabel(version)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {older && newer && older.id !== newer.id ? (
                    <VersionComparison
                      key={`${older.id}:${newer.id}`}
                      older={older}
                      newer={newer}
                    />
                  ) : (
                    <p>Select two different versions.</p>
                  )}
                </>
              ) : (
                <>
                  <label>
                    Saved versions
                    <select
                      value={selected.id}
                      onChange={(event) => {
                        setSelectedId(event.target.value);
                        setRename(null);
                        setConfirmation(null);
                      }}
                    >
                      {versions.map((version) => (
                        <option key={version.id} value={version.id}>
                          {optionLabel(version)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    <time dateTime={new Date(selected.createdAt).toISOString()}>
                      {new Date(selected.createdAt).toLocaleString()}
                    </time>{" "}
                    · {selected.summary}
                  </p>
                  <div className="version-history__selectors">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmation(null);
                        setRename(selected.name);
                      }}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRename(null);
                        setConfirmation("restore");
                      }}
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRename(null);
                        setConfirmation("delete");
                      }}
                    >
                      Delete
                    </button>
                  </div>
                  {rename !== null && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        void run(async () => {
                          setVersions(
                            await history.rename(selected.id, rename),
                          );
                          setRename(null);
                          setMessage("Version renamed.");
                        });
                      }}
                    >
                      <label>
                        New version name
                        <input
                          value={rename}
                          maxLength={120}
                          onChange={(event) => setRename(event.target.value)}
                        />
                      </label>
                      <button type="submit">Save name</button>
                      <button type="button" onClick={() => setRename(null)}>
                        Cancel
                      </button>
                    </form>
                  )}
                  {confirmation && (
                    <div role="group" aria-label="Confirm version action">
                      <p>
                        {confirmation === "restore"
                          ? "Restore this version? Your current drawing will be saved in history first."
                          : "Permanently delete this saved version?"}
                      </p>
                      <button type="button" onClick={() => void confirm()}>
                        {confirmation === "restore"
                          ? "Confirm restore"
                          : "Confirm deletion"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmation(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                  <SinglePreview version={selected} />
                </>
              )}
            </>
          )}
        </fieldset>
        <button type="button" disabled={busy} onClick={onClose}>
          Close history
        </button>
      </div>
    </Dialog>
  );
};
