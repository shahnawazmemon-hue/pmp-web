import { useDocuments, useDownloadLink, useUpload } from "../api/queries";
import { ErrorBox } from "../components/ui";
import { dateTime } from "../lib/format";

/** The property's house rules. The tenant assistant answers tenants' questions from the newest copy. */
export function HouseRulesPanel({ propertyId, canManage }: { propertyId: string; canManage: boolean }) {
  const docs = useDocuments("PROPERTY", propertyId);
  const upload = useUpload("PROPERTY", propertyId, "HOUSE_RULES");
  const rules = (docs.data ?? [])
    .filter((d) => d.kind === "HOUSE_RULES" && d.status !== "REJECTED" && d.status !== "EXPIRED")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return (
    <section className="panel stack" aria-labelledby="rules-title">
      <div className="row">
        <h2 id="rules-title">House rules</h2>
        {canManage && (
          <label className="button small">
            {upload.isPending ? "Uploading…" : rules ? "Upload a new copy" : "Upload house rules"}
            <input
              type="file"
              hidden
              accept="application/pdf,image/jpeg,image/png"
              aria-label="House rules file"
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
      <p className="muted small">Quiet hours, parking, trash days, guests: the tenant assistant answers from these.</p>
      {rules ? (
        <p>
          <RulesLink id={rules.id} name={rules.fileName} ready={rules.status === "AVAILABLE"} />{" "}
          <span className="muted small">{dateTime(rules.createdAt)}</span>
        </p>
      ) : (
        <p className="muted small">None yet.</p>
      )}
      {(upload.isError || docs.isError) && <ErrorBox error={upload.error ?? docs.error} />}
    </section>
  );
}

function RulesLink({ id, name, ready }: { id: string; name: string; ready: boolean }) {
  const link = useDownloadLink(id, undefined, ready);
  if (!ready) return <span>{name} (being checked)</span>;
  return link.data ? (
    <a href={link.data.url} target="_blank" rel="noreferrer">
      {name}
    </a>
  ) : (
    <span>{name}</span>
  );
}
