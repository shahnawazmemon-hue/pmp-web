import { useContext, type ReactNode } from "react";
import { AuthContext } from "react-oidc-context";
import { Link } from "react-router";
import { ApiError, RECENT_SIGN_IN, TWO_STEP } from "../api/client";
import { currentPath } from "../auth/AuthGate";
import { label } from "../lib/format";

export function Loading({ what }: { what?: string }) {
  return (
    <div className="loading" role="status">
      Loading{what ? ` ${what}` : ""}…
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (error instanceof ApiError && error.code === RECENT_SIGN_IN) return <SignInAgain message={error.message} />;
  if (error instanceof ApiError && error.code === TWO_STEP) {
    return <SignInAgain message={error.message} acrValues={error.acrValues} label="Sign in with two steps" />;
  }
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
  NEW: "warn",
  SUBMITTED: "warn",
  VERIFIED: "good",
  SUSPENDED: "bad",
  REVIEWING: "info",
  SCHEDULED: "info",
  DONE: "good",
  WITHDRAWN: "neutral",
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
  AWAITING_APPLICANT: "warn",
  PAYMENT_FAILED: "bad",
  ORDERED: "info",
  COMPLETE: "good",
  EXPIRED: "neutral",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${TONES[status] ?? "neutral"}`}>{label(status)}</span>;
}

/** A number with its label; with {@code to}, the whole tile links to where the number comes from. */
export function Stat({ label: title, value, hint, to }: { label: string; value: ReactNode; hint?: ReactNode; to?: string }) {
  const body = (
    <>
      <div className="stat-label">{title}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint muted">{hint}</div>}
    </>
  );
  if (to === undefined) return <div className="stat">{body}</div>;
  // Outside the console's router (someone in no organization), a plain link
  return to.startsWith("/homes") || to.startsWith("#") ? (
    <a className="stat stat-link" href={to}>{body}</a>
  ) : (
    <Link className="stat stat-link" to={to}>{body}</Link>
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

/**
 * Paying, payouts and role changes need a sign-in from the last few minutes. This signs the person
 * in again (the password, and their second step if they set one up), then brings them back here to
 * do it again.
 */
/**
 * Signs the person in again for an action: their password again, or (acrValues "mfa", asked of admins
 * and managers) with a code from an authenticator app too, which Keycloak first helps them add.
 */
export function SignInAgain({ message, acrValues, label = "Sign in again" }: { message: string; acrValues?: string; label?: string }) {
  const auth = useContext(AuthContext);
  return (
    <div className="notice warn" role="alert">
      <span>{message}</span>
      {auth && (
        <button
          className="button small primary"
          onClick={() =>
            void auth.signinRedirect({
              prompt: "login",
              ...(acrValues ? { acr_values: acrValues } : {}),
              state: { returnTo: currentPath() },
            })
          }
        >
          {label}
        </button>
      )}
    </div>
  );
}

