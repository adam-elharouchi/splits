import { useState } from "react";
import { formatDate } from "../lib/format";
import type { SavedPoster } from "../lib/library";

type Props = {
  items: SavedPoster[];
  activeId: string | null;
  canSave: boolean;
  busy: boolean;
  status: string | null;
  onSave: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
};

/** "My posters": saved in this browser only. */
export function LibraryPanel({
  items,
  activeId,
  canSave,
  busy,
  status,
  onSave,
  onOpen,
  onDelete,
}: Props) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  return (
    <section className="field library" aria-label="My posters">
      <div className="field__head">
        <h2 className="label">My posters</h2>
        <span className="label">This browser only</span>
      </div>
      {canSave && (
        <button type="button" className="btn" onClick={onSave} disabled={busy}>
          {activeId ? "Update saved poster" : "Save to My posters"}
        </button>
      )}
      {status && (
        <p className="status" role="status">
          {status}
        </p>
      )}
      {items.length === 0 ? (
        <p className="status">Saved posters appear here.</p>
      ) : (
        <ul className="shelf">
          {items.map((item) => (
            <li
              key={item.id}
              className={item.id === activeId ? "shelf__item is-active" : "shelf__item"}
            >
              {item.thumb ? (
                <img className="shelf__thumb" src={item.thumb} alt="" width={48} height={64} />
              ) : (
                <span className="shelf__thumb shelf__thumb--empty" aria-hidden="true" />
              )}
              <span className="shelf__meta">
                <span className="shelf__title">{item.title}</span>
                <span className="label">
                  {`${item.style} · saved ${formatDate(new Date(item.savedAt))}`}
                </span>
              </span>
              <span className="shelf__actions">
                {confirmId === item.id ? (
                  <>
                    <span className="label">Delete?</span>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => {
                        setConfirmId(null);
                        onDelete(item.id);
                      }}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      className="link-button link-button--quiet"
                      onClick={() => setConfirmId(null)}
                    >
                      No
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => onOpen(item.id)}
                      aria-label={`Open ${item.title}`}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="link-button link-button--quiet"
                      onClick={() => setConfirmId(item.id)}
                      aria-label={`Delete ${item.title}`}
                    >
                      Delete
                    </button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
