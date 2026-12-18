import { useDocuments, useDownloadLink, useUpload } from "../api/queries";
import type { DocumentView, Party } from "../api/types";
import { Empty, ErrorBox } from "../components/ui";
import { dateTime } from "../lib/format";

/**
 * The signed agreement kept with the lease. Tenants see it in the app, and the assistant answers their
 * questions from it; files the tenants uploaded themselves are not treated as the lease.
 */
export function SignedLeasePanel({ leaseId, parties, canManage }: { leaseId: string; parties: Party[]; canManage: boolean }) {
  const docs = useDocuments("LEASE", leaseId);
  const upload = useUpload("LEASE", leaseId, "LEASE_AGREEMENT");
  const onLease = new Set(parties.map((p) => p.subject));
  const signed = (docs.data ?? [])
    .filter((d) => d.kind === "LEASE_AGREEMENT" && d.status !== "REJECTED" && d.status !== "EXPIRED" && !onLease.has(d.uploadedBy))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <section className="panel stack" aria-labelledby="signed-title">
      <div className="row">
        <h2 id="signed-title">Signed lease</h2>
        {canManage && (
          <label className="button small">
            {upload.isPending ? "Uploading…" : signed.length ? "Upload a new copy" : "Upload the signed lease"}
            <input
              type="file"
              hidden
              accept="application/pdf,image/jpeg,image/png"
              aria-label="Signed lease file"
              disabled={upload.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) upload.mutate(file);
              }}
            />
          </label>
        )}
      </div>
      <p className="muted small">Tenants can open it in the app, and the assistant answers their questions from the newest copy.</p>
      {upload.isError && <ErrorBox error={upload.error} />}
      {docs.isError && <ErrorBox error={docs.error} />}
      {docs.data && signed.length === 0 && <Empty>No signed lease attached yet.</Empty>}
      {signed.length > 0 && (
        <ul>
          {signed.map((d, i) => (
            <li key={d.id}>
              <SignedCopy doc={d} newest={i === 0} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SignedCopy({ doc, newest }: { doc: DocumentView; newest: boolean }) {
  const ready = doc.status === "AVAILABLE";
  const link = useDownloadLink(doc.id, undefined, ready);
  return (
    <span>
      {ready && link.data ? (
        <a href={link.data.url} target="_blank" rel="noreferrer">
          {doc.fileName}
        </a>
      ) : (
        doc.fileName
      )}{" "}
      <span className="muted small">
        {dateTime(doc.createdAt)}
        {newest && " · the one in use"}
        {!ready && " · being checked…"}
      </span>
    </span>
  );
}
