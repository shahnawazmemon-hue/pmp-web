import { useState } from "react";
import { useAssistant } from "../api/assistant";
import { useDocuments, useUpload } from "../api/queries";
import { useReviewLease, type LeaseVerdict } from "../api/batch6";
import { ErrorBox } from "../components/ui";

const TONE: Record<LeaseVerdict, { label: string; tone: string }> = {
  UNUSUAL: { label: "Unusual", tone: "bad" },
  MISSING: { label: "Missing", tone: "warn" },
  DIFFERENT: { label: "Differs from yours", tone: "warn" },
  NOT_CHECKED: { label: "Not checked", tone: "" },
  OK: { label: "Covered", tone: "good" },
};

/** A lease written elsewhere, read for what's missing or unusual, against your own lease if you add it. */
export function LeaseReviewPanel({ propertyId }: { propertyId: string }) {
  const assistant = useAssistant();
  const docs = useDocuments("PROPERTY", propertyId);
  const upload = useUpload("PROPERTY", propertyId, "LEASE_AGREEMENT");
  const review = useReviewLease();
  const [lease, setLease] = useState("");
  const [template, setTemplate] = useState("");
  if (!assistant.data?.enabled) return null;
  const files = (docs.data ?? []).filter((d) => d.kind === "LEASE_AGREEMENT" && d.status === "AVAILABLE");
  const checking = (docs.data ?? []).some((d) => d.kind === "LEASE_AGREEMENT" && d.status === "PROCESSING");
  const r = review.data;
  const pick = (label: string, value: string, set: (v: string) => void, other: string, none: string) => (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{none}</option>
        {files
          .filter((f) => f.id !== other)
          .map((f) => (
            <option key={f.id} value={f.id}>
              {f.fileName}
            </option>
          ))}
      </select>
    </label>
  );
  return (
    <section className="panel stack" aria-labelledby="review-title">
      <h2 id="review-title">Review a lease from outside</h2>
      <p className="muted small">
        For a lease you didn't write: what's missing or unusual. Add your own lease too and it points out where they differ.
      </p>
      <div className="row wrap">
        <label className="button small">
          {upload.isPending ? "Uploading…" : "Upload a lease"}
          <input
            type="file"
            hidden
            accept="application/pdf,image/jpeg,image/png"
            aria-label="Lease file to review"
            disabled={upload.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) upload.mutate(file);
            }}
          />
        </label>
        {checking && <span className="muted small">Checking the file…</span>}
      </div>
      {upload.error && <ErrorBox error={upload.error} />}
      {files.length > 0 && (
        <div className="row wrap">
          {pick("Lease to review", lease, setLease, template, "Choose")}
          {pick("Compare with your own lease", template, setTemplate, lease, "Don't compare")}
          <button
            className="button primary small"
            disabled={!lease || review.isPending}
            onClick={() => review.mutate({ documentId: lease, templateDocumentId: template || undefined })}
          >
            {review.isPending ? "Reading…" : "Review it"}
          </button>
        </div>
      )}
      {review.error && <ErrorBox error={review.error} />}
      {r && (
        <>
          <p>
            <strong>{r.toLookAt}</strong> of {r.findings.length} topics to look at.
          </p>
          <table>
            <tbody>
              {r.findings.map((f) => (
                <tr key={f.topic}>
                  <td>
                    <span className={`badge ${TONE[f.verdict].tone}`}>{TONE[f.verdict].label}</span>
                  </td>
                  <td>
                    {f.label}
                    {f.note && <div className="small">{f.note}</div>}
                    {f.quote && <div className="muted small">“{f.quote}”</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="muted small">
            {r.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
