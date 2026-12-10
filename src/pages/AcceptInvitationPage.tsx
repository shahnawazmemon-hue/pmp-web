import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useApi } from "../api/ApiProvider";
import type { Membership } from "../api/types";
import { ErrorBox } from "../components/ui";

/**
 * Where the invitation email's link lands (/invitations/accept?token=…), once signed in with the
 * address it was sent to. Shown before any organization is chosen: the person may have none yet.
 */
export function AcceptInvitationPage() {
  const api = useApi();
  const client = useQueryClient();
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const [state, setState] = useState<{ joined?: Membership; error?: unknown }>({});
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current || !token) return;
    sent.current = true;     // once, even when React runs effects twice in development
    api
      .post<Membership>("/v1/invitations/accept", { token })
      .then((joined) => {
        setState({ joined });
        void client.invalidateQueries({ queryKey: ["me", "organizations"] });
      })
      .catch((error: unknown) => setState({ error }));
  }, [api, client, token]);

  return (
    <div className="center-card">
      <h1>Invitation</h1>
      {!token && <p className="muted">This link has no invitation in it. Open the link from the email again.</p>}
      {token && !state.joined && !state.error && <p role="status">Joining…</p>}
      {state.joined && (
        <>
          <p>You joined {state.joined.orgName}.</p>
          <a className="button primary" href="/">
            Continue
          </a>
        </>
      )}
      {state.error !== undefined && (
        <>
          <ErrorBox error={state.error} />
          <p className="muted small">
            An invitation works once, for the email address it was sent to, for 7 days. Signed in with another
            address? Sign out and in again with that one.
          </p>
          <a className="button" href="/">
            Continue
          </a>
        </>
      )}
    </div>
  );
}
