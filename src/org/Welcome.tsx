import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "../api/ApiProvider";
import type { Intent, Membership } from "../api/types";
import { ErrorBox, Loading } from "../components/ui";
import { StartOrganization } from "./StartOrganization";

const CHOICES: Array<{ intent: Intent; title: string; what: string }> = [
  { intent: "MANAGER", title: "I manage rentals", what: "A landlord or property manager: your properties, leases, rent and repairs." },
  { intent: "TENANT", title: "I rent a home", what: "Pay rent, report repairs and follow them." },
  { intent: "HOMEOWNER", title: "I own the home I live in", what: "Track its bills and taxes, and find repair pros." },
  { intent: "OWNER", title: "I own a property someone manages", what: "See how your property is doing." },
  { intent: "PROSPECT", title: "I'm looking for a home", what: "Browse homes for rent and apply." },
  { intent: "PROVIDER", title: "I do repairs", what: "Get repair jobs near you from property managers." },
];

/**
 * Someone signed in who belongs to no organization yet: asked once what brings them here, then set up
 * for it. Anyone a landlord invited by their (verified) email address has already been connected.
 */
export function Welcome({ onCreated }: { onCreated: (orgId: string) => void }) {
  const api = useApi();
  const client = useQueryClient();
  const profile = useQuery({
    queryKey: ["me", "profile"],
    queryFn: () => api.get<{ intent?: Intent }>("/v1/me/profile", undefined, { org: false }),
  });
  const save = useMutation({
    mutationFn: (intent: Intent) => api.put<{ intent: Intent }>("/v1/me/profile", { intent }),
    onSuccess: (p) => client.setQueryData(["me", "profile"], p),
  });
  const intent = save.data?.intent ?? profile.data?.intent;

  if (profile.isPending) return <Loading what="your account" />;
  return (
    <div className="center-card welcome">
      <h1>Welcome</h1>
      {!intent && (
        <>
          <p className="muted">What brings you here?</p>
          <div className="choices">
            {CHOICES.map((c) => (
              <button key={c.intent} className="choice" disabled={save.isPending} onClick={() => save.mutate(c.intent)}>
                <strong>{c.title}</strong>
                <span className="muted small">{c.what}</span>
              </button>
            ))}
          </div>
          {save.isError && <ErrorBox error={save.error} />}
        </>
      )}
      {intent === "MANAGER" && (
        <>
          <p className="muted">Start your organization: your company, or just your own properties.</p>
          <StartOrganization onCreated={onCreated} />
        </>
      )}
      {intent === "HOMEOWNER" && (
        <>
          <p className="muted">Set up your household: your house, its bills and taxes, and repairs.</p>
          <StartOrganization household onCreated={onCreated} />
        </>
      )}
      {(intent === "TENANT" || intent === "OWNER") && (
        <>
          <p className="muted">
            {intent === "TENANT" ? "Your landlord connects you to your home." : "Your property manager connects you to your property."}{" "}
            If they invited your email address, you're connected as soon as it's verified: refresh this page. Or enter the
            code they gave you.
          </p>
          <JoinWithCode onJoined={onCreated} />
          {intent === "TENANT" && <p className="muted small">Rent and repairs are easiest in the iPhone app.</p>}
        </>
      )}
      {intent === "PROSPECT" && (
        <p>
          <a className="button primary" href="/homes">Browse homes for rent</a>
        </p>
      )}
      {intent === "PROVIDER" && (
        <p className="muted">
          Sign up in the iPhone app: <strong>Account → Work as a repair provider</strong>. The platform checks your licence and
          insurance, then you go online for jobs near you.
        </p>
      )}
      {intent && (
        <button
          className="link small"
          onClick={() => {
            save.reset();
            client.setQueryData(["me", "profile"], {});
          }}
        >
          Something else?
        </button>
      )}
    </div>
  );
}

/** A code from a landlord or manager ("K7MQ-4XRP"), once. */
export function JoinWithCode({ onJoined }: { onJoined: (orgId: string) => void }) {
  const api = useApi();
  const client = useQueryClient();
  const [code, setCode] = useState("");
  const join = useMutation({
    mutationFn: (typed: string) => api.post<Membership>("/v1/invitations/accept-code", { code: typed }),
    onSuccess: async (m) => {
      await client.invalidateQueries({ queryKey: ["me", "organizations"] });
      onJoined(m.orgId);
    },
  });
  return (
    <form
      className="start-org"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.trim()) join.mutate(code.trim());
      }}
    >
      <label className="field">
        <span>Join code</span>
        <input value={code} maxLength={12} placeholder="K7MQ-4XRP" autoCapitalize="characters" autoComplete="off"
          onChange={(e) => setCode(e.target.value)} />
      </label>
      {join.isError && <ErrorBox error={join.error} />}
      <div className="actions">
        <button className="button primary" type="submit" disabled={join.isPending || !code.trim()}>
          {join.isPending ? "Joining…" : "Join"}
        </button>
      </div>
    </form>
  );
}
