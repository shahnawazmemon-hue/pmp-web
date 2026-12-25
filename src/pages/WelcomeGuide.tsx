import { useEffect, useState } from "react";
import { useDraftGuide, useLeaseGuide, useSaveGuide, useWelcomeGuide, type GuideSection } from "../api/batch6";
import { ErrorBox } from "../components/ui";
import { date } from "../lib/format";
import type { Unit } from "../api/types";

/** The guide a tenant gets when they move in: drafted from what's on record, checked and published here. */
export function WelcomeGuidePanel({ propertyId, units }: { propertyId: string; units: Unit[] }) {
  const [unitId, setUnitId] = useState("");
  return (
    <section className="panel stack" aria-labelledby="guide-title">
      <div className="row">
        <h2 id="guide-title">Welcome guide</h2>
        {units.length > 1 && (
          <select aria-label="Guide for" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">The whole property</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                Only {u.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="muted small">
        How things work here, for tenants. Drafted from the equipment list, the house rules, what's nearby and your notes; tenants see
        it once you publish it. Leave out door codes and passwords.
      </p>
      <Editor key={unitId} propertyId={propertyId} unitId={unitId} />
    </section>
  );
}

function Editor({ propertyId, unitId }: { propertyId: string; unitId: string }) {
  const guide = useWelcomeGuide(propertyId, unitId);
  const draft = useDraftGuide(propertyId);
  const save = useSaveGuide(propertyId);
  const [sections, setSections] = useState<GuideSection[]>();
  const [notes, setNotes] = useState("");
  const saved = guide.data;
  useEffect(() => {
    if (saved && sections === undefined) setSections(saved.sections);
  }, [saved, sections]);
  if (guide.isPending) return <p className="muted small">Loading…</p>;
  if (guide.isError) return <ErrorBox error={guide.error} />;

  const list = sections ?? [];
  const set = (i: number, patch: Partial<GuideSection>) => setSections(list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const ready = list.length > 0 && list.every((s) => s.heading.trim() && s.text.trim());
  const store = (publish: boolean) =>
    save.mutate({ unitId: unitId || undefined, sections: list, publish }, { onSuccess: (g) => setSections(g.sections) });
  return (
    <div className="stack">
      <p className="small">
        {!saved ? "No guide yet." : saved.published ? `Published ${date(saved.publishedAt)}.` : "Saved, not published: tenants can't see it."}
      </p>
      <label>
        Notes for the draft (optional)
        <textarea
          rows={2}
          maxLength={3000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Water shut-off is under the kitchen sink. Trash goes out Tuesday night."
        />
      </label>
      <div className="row">
        <button
          className="button small"
          disabled={draft.isPending}
          onClick={() =>
            draft.mutate({ unitId: unitId || undefined, notes: notes.trim() || undefined }, { onSuccess: (d) => setSections(d.sections) })
          }
        >
          {draft.isPending ? "Drafting…" : list.length ? "Draft again (replaces the text below)" : "Draft a guide"}
        </button>
      </div>
      {draft.error && <ErrorBox error={draft.error} />}
      {draft.data && draft.data.missing.length > 0 && (
        <div className="notice warn small">
          <strong>New tenants will ask, and it isn't on record:</strong>
          <ul>
            {draft.data.missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {list.map((s, i) => (
        <div key={i} className="stack">
          <div className="row">
            <input aria-label={`Heading ${i + 1}`} maxLength={100} value={s.heading} onChange={(e) => set(i, { heading: e.target.value })} />
            <button className="button small" onClick={() => setSections(list.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
          <textarea aria-label={`Text ${i + 1}`} rows={4} maxLength={3000} value={s.text} onChange={(e) => set(i, { text: e.target.value })} />
        </div>
      ))}
      <div className="row">
        <button className="button small" disabled={list.length >= 15} onClick={() => setSections([...list, { heading: "", text: "" }])}>
          Add a section
        </button>
        {list.length > 0 && (
          <>
            <button className="button small" disabled={!ready || save.isPending} onClick={() => store(false)}>
              {saved?.published ? "Save and unpublish" : "Save without publishing"}
            </button>
            <button className="button primary small" disabled={!ready || save.isPending} onClick={() => store(true)}>
              {saved?.published ? "Publish changes" : "Publish to tenants"}
            </button>
          </>
        )}
      </div>
      {save.error && <ErrorBox error={save.error} />}
      {save.isSuccess && <p className="small">{save.data.published ? "Published." : "Saved."}</p>}
    </div>
  );
}

/** The tenant's copy, on their lease. Nothing shows until the manager publishes one. */
export function MyHomeGuide({ leaseId }: { leaseId: string }) {
  const guide = useLeaseGuide(leaseId).data;
  if (!guide) return null;
  return (
    <section className="panel stack" aria-labelledby="my-guide-title">
      <h2 id="my-guide-title">Your home's guide</h2>
      {guide.sections.map((s) => (
        <div key={s.heading}>
          <h3>{s.heading}</h3>
          <p style={{ whiteSpace: "pre-line" }}>{s.text}</p>
        </div>
      ))}
    </section>
  );
}
