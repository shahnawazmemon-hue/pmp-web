import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { label } from "../lib/format";

export function Loading({ what }: { what?: string }) {
  return (
    <div className="loading" role="status">
      Loading{what ? ` ${what}` : ""}…
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  const forbidden = error instanceof ApiError && error.status === 403;
  return (
    <div className={`notice ${forbidden ? "warn" : "error"}`} role="alert">
      <span>{message}</span>
      {onRetry && !forbidden && (
        <button className="button small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </header>
  );
}

const TONES: Record<string, string> = {
  OCCUPIED: "good",
  ACTIVE: "good",
  PAID: "good",
  SETTLED: "good",
  APPROVED: "info",
  ASSIGNED: "info",
  ACCEPTED: "info",
  IN_PROGRESS: "info",
  OFFERED: "warn",
  COMPLETED: "good",
  DECLINED: "neutral",
  LAPSED: "neutral",
  CANCELLED: "neutral",
  PAYING: "info",
  PROCESSING: "info",
  NOTICE: "warn",
  PENDING_APPROVAL: "warn",
  PARTIALLY_PAID: "warn",
  OPEN: "warn",
  DRAFT: "neutral",
  VACANT: "neutral",
  WAIVED: "neutral",
  ENDED: "neutral",
  OFFLINE: "neutral",
  REJECTED: "bad",
  FAILED: "bad",
  RETURNED: "bad",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${TONES[status] ?? "neutral"}`}>{label(status)}</span>;
}

export function Stat({ label: title, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="stat">
      <div className="stat-label">{title}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint muted">{hint}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty muted">{children}</p>;
}

/** Saves a file the API generated, under the name it suggested. */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
