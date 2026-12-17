import { useState } from "react";
import { useAuth } from "react-oidc-context";
import { useChangeRole, useInvitations, useInvite, useMembers, useRemoveMember, useRevokeInvitation } from "../api/edits";
import type { Role, InvitePurpose } from "../api/types";
import { useOrg } from "../org/OrgProvider";
import { Empty, ErrorBox, Loading, PageHeader } from "../components/ui";
import { Field } from "../components/form";
import { date, label } from "../lib/format";

const ROLES: Array<{ role: Role; what: string }> = [
  { role: "MEMBER", what: "Tenants, owners and vendors: their own leases, repairs and jobs" },
  { role: "STAFF", what: "Sees the whole organization, handles repairs" },
  { role: "MANAGER", what: "Also adds and changes properties, leases and vendors, approves and pays bills" },
  { role: "ADMIN", what: "Also manages the team and its roles" },
];

/**
 * Who is in the organization and who is invited. The team joins by an email link; tenants and owners
 * join as members by email (by themselves, once they sign in with it), by the link, or by a code.
 */
export function TeamPage() {
  const { canManage, org } = useOrg();
  const me = useAuth().user?.profile.sub;
  const isAdmin = org.role === "ADMIN";
  const members = useMembers();
  const invitations = useInvitations(canManage);
  const invite = useInvite();
  const revoke = useRevokeInvitation();
  const changeRole = useChangeRole();
  const remove = useRemoveMember();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("STAFF");
  const [purpose, setPurpose] = useState<InvitePurpose>("TENANT");
  const [issued, setIssued] = useState<{ email?: string; code?: string } | null>(null);
  const team = purpose === "TEAM";

  return (
    <>
      <PageHeader title="Team" subtitle="Everyone in the organization, and who is invited to join." />

      {canManage && (
        <form
          className="panel stack form"
          onSubmit={(e) => {
            e.preventDefault();
            invite.mutate(
              { email, role, purpose },
              {
                onSuccess: (sent) => {
                  setIssued({ email: sent.invitation?.email ?? (email.trim() || undefined), code: sent.code });
                  setEmail("");
                },
              },
            );
          }}
        >
          <h2>Invite someone</h2>
          <div className="row">
            <Field label="Who">
              <select value={purpose} onChange={(e) => { setPurpose(e.target.value as InvitePurpose); setIssued(null); }}>
                <option value="TENANT">A tenant</option>
                <option value="OWNER">A property owner</option>
                <option value="TEAM">Someone on your team</option>
              </select>
            </Field>
            <Field label={team ? "Email" : "Email (optional)"}
              hint={team ? undefined : "With it, they are connected as soon as they sign up. Without it, give them the code."}>
              <input type="email" required={team} maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            {team && (
              <Field label="Joins as" hint={ROLES.find((r) => r.role === role)?.what}>
                <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  {/* Managers bring in staff and members; only admins hand out management rights */}
                  {ROLES.filter((r) => isAdmin || r.role === "MEMBER" || r.role === "STAFF").map((r) => (
                    <option key={r.role} value={r.role}>
                      {label(r.role)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <button className="button primary" disabled={invite.isPending || (team && !email.trim())}>
              {team || email.trim() ? "Send invitation" : "Get a code"}
            </button>
          </div>
          {issued && !invite.isError && (
            <div className="invite-result" role="status">
              {issued.code && (
                <p>
                  Join code: <strong className="join-code">{issued.code}</strong>
                  <span className="muted small"> · they enter it in the app after signing up; it works once, for 7 days</span>
                </p>
              )}
              {issued.email && (
                <p className="muted small">
                  Sent to {issued.email}.{" "}
                  {team
                    ? "They sign in (or create an account) with that address and open the link; it lasts 7 days."
                    : "When they sign up with that address, they're connected by themselves."}
                </p>
              )}
            </div>
          )}
          {invite.isError && <ErrorBox error={invite.error} />}
        </form>
      )}

      {canManage && (
        <section className="panel">
          <h2>Invited</h2>
          {invitations.isPending && <Loading what="invitations" />}
          {invitations.isError && <ErrorBox error={invitations.error} />}
          {revoke.isError && <ErrorBox error={revoke.error} />}
          {invitations.data && invitations.data.length === 0 && <Empty>No open invitations.</Empty>}
          {invitations.data && invitations.data.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>For</th>
                  <th>Joins as</th>
                  <th>Sent</th>
                  <th>Expires</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {invitations.data.map((i) => (
                  <tr key={i.id}>
                    <td>{i.email ?? <span className="muted">Code only</span>}</td>
                    <td>{i.purpose === "TENANT" ? "Tenant" : i.purpose === "OWNER" ? "Owner" : "Team"}</td>
                    <td>{label(i.role)}</td>
                    <td>{date(i.createdAt.slice(0, 10))}</td>
                    <td>{date(i.expiresAt.slice(0, 10))}</td>
                    <td className="actions-cell">
                      <button className="button small" disabled={revoke.isPending} onClick={() => revoke.mutate(i.id)}>
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      <section className="panel">
        <h2>Members</h2>
        {members.isPending && <Loading what="the team" />}
        {members.isError && <ErrorBox error={members.error} />}
        {changeRole.isError && <ErrorBox error={changeRole.error} />}
        {remove.isError && <ErrorBox error={remove.error} />}
        {members.data && (
          <table>
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>Joined</th>
                {canManage && <th />}
              </tr>
            </thead>
            <tbody>
              {[...members.data]
                .sort((a, b) => (a.email ?? a.subject).localeCompare(b.email ?? b.subject))
                .map((m) => (
                  <tr key={m.subject}>
                    <td>
                      {m.email ?? <span className="mono">{m.subject}</span>}
                      {m.subject === me && <span className="muted"> (you)</span>}
                    </td>
                    <td>
                      {isAdmin && m.subject !== me ? (
                        <select
                          aria-label={`Role of ${m.email ?? m.subject}`}
                          value={m.role}
                          disabled={changeRole.isPending}
                          onChange={(e) => changeRole.mutate({ subject: m.subject, role: e.target.value as Role })}
                        >
                          {ROLES.map((r) => (
                            <option key={r.role} value={r.role}>
                              {label(r.role)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        label(m.role)
                      )}
                    </td>
                    <td>{date(m.joinedAt.slice(0, 10))}</td>
                    {canManage && (
                      <td className="actions-cell">
                        {/* Admins remove anyone; managers remove staff and members */}
                        {m.subject !== me && (isAdmin || m.role === "MEMBER" || m.role === "STAFF") && (
                          <button
                            className="button small"
                            disabled={remove.isPending}
                            onClick={() => {
                              if (window.confirm(`Remove ${m.email ?? m.subject}? They lose access at once.`)) remove.mutate(m.subject);
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
