import { NavLink, Outlet } from "react-router";
import { useAuth } from "react-oidc-context";
import { useOrg } from "../org/OrgProvider";
import { label } from "../lib/format";
import { useUnread } from "../api/inbox";
import { BellIcon, Brand } from "./Brand";

export function Layout() {
  const auth = useAuth();
  const { org, memberships, switchTo, isStaff } = useOrg();
  const profile = auth.user?.profile;
  const unread = useUnread().data ?? 0;
  const name = profile?.name ?? profile?.preferred_username ?? profile?.email ?? "Signed in";

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Main">
          {isStaff && (
            <>
              <NavLink to="/" end>
                Dashboard
              </NavLink>
              <NavLink to="/portfolio">Portfolio</NavLink>
              <NavLink to="/leases">Leases</NavLink>
              <NavLink to="/tour-requests">Prospects</NavLink>
              <NavLink to="/maintenance">Maintenance</NavLink>
              <NavLink to="/vendors">Vendors</NavLink>
              <NavLink to="/bills">Vendor bills</NavLink>
              <NavLink to="/team">Team</NavLink>
            </>
          )}
          <NavLink to="/reports">Reports</NavLink>
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          {memberships.length > 1 ? (
            <label className="org-switch">
              <span className="sr-only">Organization</span>
              <select value={org.orgId} onChange={(e) => switchTo(e.target.value)}>
                {memberships.map((m) => (
                  <option key={m.orgId} value={m.orgId}>
                    {m.orgName}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="org-name">{org.orgName}</span>
          )}
          <span className="muted role">{label(org.role)}</span>
          <span className="spacer" />
          <NavLink to="/inbox" className="bell" aria-label={unread ? `Inbox, ${unread} unread` : "Inbox"}>
            <BellIcon />
            {unread > 0 && <span className="count">{unread > 99 ? "99+" : unread}</span>}
          </NavLink>
          <span className="user">{name}</span>
          <button
            className="button small"
            onClick={() => void auth.signoutRedirect({ post_logout_redirect_uri: window.location.origin + "/" })}
          >
            Sign out
          </button>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
