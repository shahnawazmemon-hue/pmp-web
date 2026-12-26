import { useState } from "react";
import { useApi } from "../api/ApiProvider";
import { ErrorBox, saveFile } from "../components/ui";

/** A report as a file: CSV for a spreadsheet, PDF to print or send. */
export function Downloads({ path, query }: { path: string; query: Record<string, string | undefined> }) {
  const api = useApi();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const get = async (format: "csv" | "pdf") => {
    setBusy(true);
    setError(null);
    try {
      const { blob, filename } = await api.download(`/v1/reports/${path}`, { ...query, format });
      saveFile(blob, filename);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="downloads">
      <button className="button small" disabled={busy} onClick={() => void get("csv")}>
        CSV
      </button>
      <button className="button small" disabled={busy} onClick={() => void get("pdf")}>
        PDF
      </button>
      {error !== null && <ErrorBox error={error} />}
    </span>
  );
}
