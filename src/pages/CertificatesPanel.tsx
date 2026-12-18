import { useAssistant } from "../api/assistant";
import {
  useCheckCertificate,
  useOpenCertificate,
  useProviderCertificates,
  type FieldResult,
} from "../api/marketplace";
import { Empty, ErrorBox, Loading } from "../components/ui";
import { date, dateTime } from "../lib/format";

const RESULT: Record<FieldResult, { text: string; tone: string }> = {
  MATCH: { text: "Matches", tone: "good" },
  DIFFERENT: { text: "Different", tone: "bad" },
  NOT_FOUND: { text: "Not on it", tone: "warn" },
};

/**
 * The licence and insurance certificates a provider uploaded. The reviewer opens them, and can have the
 * assistant read one and set it against what the provider entered. The reviewer decides.
 */
export function CertificatesPanel({ providerId }: { providerId: string }) {
  const certificates = useProviderCertificates(providerId);
  const open = useOpenCertificate(providerId);
  const assistant = useAssistant();
  const check = useCheckCertificate(providerId);
  const c = check.data;

  return (
    <section className="stack" aria-labelledby="certs-title">
      <h3 id="certs-title">Certificates</h3>
      {certificates.isPending && <Loading />}
      {certificates.isError && <ErrorBox error={certificates.error} />}
      {certificates.data?.length === 0 && <Empty>The provider hasn't uploaded a licence or insurance certificate yet.</Empty>}
      {certificates.data && certificates.data.length > 0 && (
        <ul className="plain stack">
          {certificates.data.map((cert) => (
            <li key={cert.documentId} className="row small">
              <span>
                <strong>{cert.kind === "LICENSE" ? "Licence" : "Insurance"}</strong> · {cert.fileName} ·{" "}
                <span className="muted">{dateTime(cert.addedAt)}</span>
              </span>
              {cert.status === "AVAILABLE" ? (
                <span className="actions">
                  <button type="button" className="button small" onClick={() => open.mutate(cert.documentId)}>
                    Open
                  </button>
                  {assistant.data?.enabled && (
                    <button type="button" className="button small" disabled={check.isPending}
                      onClick={() => check.mutate(cert.documentId)}>
                      {check.isPending && check.variables === cert.documentId ? "Reading…" : "Check against the details"}
                    </button>
                  )}
                </span>
              ) : (
                <span className="muted">{cert.status === "PROCESSING" ? "Being checked…" : "Rejected"}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {open.isError && <ErrorBox error={open.error} />}
      {check.isError && <ErrorBox error={check.error} />}
      {c && (
        <div className="stack" role="status">
          <table className="table small">
            <thead>
              <tr>
                <th>{c.kind === "LICENSE" ? "Licence" : "Insurance"}</th>
                <th>Entered</th>
                <th>On the certificate</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {c.fields.map((f) => (
                <tr key={f.label}>
                  <td>{f.label}</td>
                  <td className="mono">{f.stated ?? "—"}</td>
                  <td className="mono">{f.read ?? "—"}</td>
                  <td>{f.stated !== undefined && <span className={`badge ${RESULT[f.result].tone}`}>{RESULT[f.result].text}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {c.expired && c.expiresOn && <p className="owed small">Expired on {date(c.expiresOn)}.</p>}
          {c.notes.length > 0 && (
            <ul className="small">
              {c.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <p className="muted small">The assistant's reading, to help you check. It can be wrong; look at the certificate yourself.</p>
        </div>
      )}
    </section>
  );
}
