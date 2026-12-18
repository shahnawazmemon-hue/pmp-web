import { useRef } from "react";
import { useAssistant, useReadLease, type LeaseDraft } from "../api/assistant";
import { ErrorBox } from "../components/ui";

/**
 * "Fill from a signed lease": the PDF or photo is kept with the property, the assistant reads it, and
 * the form is filled for the manager to check. Nothing is saved until they press Save draft.
 */
export function FillFromLease({
  propertyId,
  onDraft,
  wait,
}: {
  propertyId: string;
  /** The draft, and the file it was read from (to keep with the lease once it is saved). */
  onDraft: (draft: LeaseDraft, file: File) => void;
  wait?: number;
}) {
  const assistant = useAssistant();
  const read = useReadLease(propertyId, wait);
  const input = useRef<HTMLInputElement>(null);
  if (!assistant.data?.enabled || !propertyId) return null;
  const result = read.data;

  return (
    <div className="panel stack assist">
      <div className="row">
        <div>
          <strong>Have a signed lease?</strong>
          <p className="muted small">The assistant reads it and fills in the form; you check everything before saving.</p>
        </div>
        <input
          ref={input}
          hidden
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          aria-label="Signed lease file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) read.mutate(file, { onSuccess: ({ draft }) => onDraft(draft, file) });
          }}
        />
        <button type="button" className="button" disabled={read.isPending} onClick={() => input.current?.click()}>
          {read.isPending ? "Reading…" : "Fill from a signed lease"}
        </button>
      </div>
      {read.isError && <ErrorBox error={read.error} />}
      {result && (
        <div className="stack small" role="status">
          <p>
            Filled from <strong>{result.fileName}</strong>. Check every field before saving.
          </p>
          {result.draft.notes.length > 0 && (
            <ul className="owed">
              {result.draft.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          {result.draft.terms.length > 0 && (
            <p className="muted">Key terms: {result.draft.terms.join(" · ")}</p>
          )}
        </div>
      )}
    </div>
  );
}
