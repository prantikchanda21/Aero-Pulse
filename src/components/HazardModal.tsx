import { useEffect, useRef, useState } from 'react';
import { HAZARD, HAZARD_KINDS } from '../config/constants';
import type { Coord, HazardKind } from '../types/airQuality';
import { sanitize } from '../utils/security';

interface HazardModalProps {
  point: Coord;
  onClose: () => void;
  /** Returns an error message, or an empty string on success. */
  onSave: (kind: HazardKind, note: string) => string;
}

/**
 * Native `<dialog>` form for reporting a local hazard. Using the native modal
 * gives focus trapping, Escape-to-close and an inert background for free.
 */
export default function HazardModal({ point, onClose, onSave }: HazardModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<HazardKind>(HAZARD_KINDS[0]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      opener?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="hazard-title"
      aria-describedby="hazard-desc"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const message = onSave(kind, sanitize(note, HAZARD.NOTE_MAX_LENGTH));
          if (message) setError(message);
          else onClose();
        }}
      >
        <h2 id="hazard-title">Report local hazard</h2>
        <p id="hazard-desc">
          Location {point[0].toFixed(4)}, {point[1].toFixed(4)}
        </p>

        <label htmlFor="hazard-kind">Category</label>
        <select id="hazard-kind" value={kind} onChange={(e) => setKind(e.target.value as HazardKind)}>
          {HAZARD_KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>

        <label htmlFor="hazard-note">Note (optional)</label>
        <textarea
          id="hazard-note"
          maxLength={HAZARD.NOTE_MAX_LENGTH}
          aria-describedby="hazard-note-hint"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <small id="hazard-note-hint">
          {note.length}/{HAZARD.NOTE_MAX_LENGTH} · Unverified report · stored on this device for 24 hours.
        </small>

        <p role="alert">{error}</p>
        <div className="inline">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" type="submit">
            Submit report
          </button>
        </div>
      </form>
    </dialog>
  );
}
