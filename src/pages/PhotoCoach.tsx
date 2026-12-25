import { useCoachPhotos } from "../api/batch6";
import { ErrorBox } from "../components/ui";

/** What would make the listing's photos better; the order can be applied to the gallery, which the manager then saves. */
export function PhotoCoach({
  propertyId,
  names,
  blocked,
  onOrder,
}: {
  propertyId: string;
  /** File names by document id. */
  names: Map<string, string>;
  /** The gallery has unsaved changes: coaching looks at the saved one. */
  blocked: boolean;
  onOrder: (order: string[]) => void;
}) {
  const coach = useCoachPhotos(propertyId);
  const c = coach.data;
  const toFix = c?.photos.filter((p) => p.issues.length > 0) ?? [];
  return (
    <div className="stack">
      <div className="row">
        <button
          type="button"
          className="button small"
          disabled={coach.isPending || blocked}
          title={blocked ? "Save the gallery first" : undefined}
          onClick={() => coach.mutate()}
        >
          {coach.isPending ? "Looking at the photos…" : "Coach me on these photos"}
        </button>
      </div>
      {coach.error && <ErrorBox error={coach.error} />}
      {c && (
        <div className="stack small" role="status">
          {c.missing.length > 0 && (
            <p>
              <strong>No photo of:</strong> {c.missing.join(", ")}
            </p>
          )}
          {toFix.length === 0 ? (
            <p>The photos look good.</p>
          ) : (
            <ul>
              {toFix.map((p) => (
                <li key={p.documentId}>
                  <strong>{names.get(p.documentId) ?? "Photo"}</strong> ({p.room}): {p.issues.join("; ")}
                  {p.tip && <div className="muted">{p.tip}</div>}
                </li>
              ))}
            </ul>
          )}
          {c.leftOut > 0 && <p className="muted">{c.leftOut} more weren't looked at.</p>}
          {c.order.length > 1 && (
            <div className="row">
              <button type="button" className="button small" disabled={blocked} onClick={() => onOrder(c.order)}>
                Use the suggested order
              </button>
              <span className="muted">Then save the gallery to keep it.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
