import { useState } from "react";
import { useAuth } from "react-oidc-context";
import { useChangeRole, useInvitations, useInvite, useMembers, useRemoveMember, useRevokeInvitation } from "../api/edits";
import type { Role } from "../api/types";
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
 * Who is in the organization and who is invited. People join only by invitation: an email with a
 * link that works once, for that address. Tenants and vendors join as members.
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
  const [role, setRole] = useState<Role>("MEMBER");
  const [sentTo, setSentTo] = useState<string | null>(null);

  return (
    <>
      <PageHeader title="Team" subtitle="Everyone in the organization, and who is invited to join." />

      {canManage && (
        <form
          className="panel stack form"
          onSubmit={(e) => {
            e.preventDefault();
            invite.mutate(
              { email, role },
              {
                onSuccess: () => {
                  setSentTo(email.trim());
                  setEmail("");
                },
              },
            );
          }}
        >
          <h2>Invite someone</h2>
          <div className="row">
            <Field label="Email">
              <input type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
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
            <button className="button primary" disabled={invite.isPending || !email.trim()}>
              Send invitation
            </button>
          </div>
          {sentTo && !invite.isError && (
            <p className="muted small" role="status">
              Sent to {sentTo}. They sign in (or create an account) with that address and open the link; it lasts 7 days.
            </p>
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
                  <th>Joins as</th>
                  <th>Sent</th>
                  <th>Expires</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {invitations.data.map((i) => (
                  <tr key={i.id}>
                    <td>{i.email}</td>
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
