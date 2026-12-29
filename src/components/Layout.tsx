import { useEffect, useState } from "react";
import { LanguagePicker } from "./Translatable";
import { useRiskCounts } from "../api/risk";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth } from "react-oidc-context";
import { useOrg } from "../org/OrgProvider";
import { label } from "../lib/format";
import { useUnread } from "../api/inbox";
import { useMarketplaceAdmin } from "../api/marketplace";
import { BellIcon, Brand } from "./Brand";
import { Icon, type IconName } from "./Icons";

interface Item {
  to: string;
  name: string;
  icon: IconName;
  end?: boolean;
  staff?: boolean;
  /** Managers and admins only. */
  manage?: boolean;
  /** Only for the platform's reviewers of marketplace providers. */
  platform?: boolean;
}

const NEW_ORG = "__new";

/** The menu, in the groups people think in. */
const GROUPS: { title?: string; items: Item[] }[] = [
  { items: [{ to: "/", name: "Home", icon: "overview", end: true }, { to: "/inbox", name: "Inbox", icon: "inbox" }] },
  {
    title: "Portfolio",
    items: [
      { to: "/portfolio", name: "Properties", icon: "properties", staff: true },
      { to: "/owner-payouts", name: "Owner payouts", icon: "bills", manage: true },
    ],
  },
  {
    title: "Operations",
    items: [
      { to: "/leases", name: "Leases", icon: "leases", staff: true },
      { to: "/tour-requests", name: "Prospects", icon: "prospects", staff: true },
      { to: "/maintenance", name: "Maintenance", icon: "maintenance", staff: true },
      { to: "/collections", name: "Late rent", icon: "bills", staff: true },
      { to: "/deadlines", name: "Deadlines", icon: "leases", staff: true },
      { to: "/insights", name: "Repeat repairs", icon: "maintenance", staff: true },
      { to: "/search-files", name: "Search files", icon: "reports", staff: true },
      { to: "/risk", name: "Fraud review", icon: "risk", staff: true },
    ],
  },
  {
    title: "Vendors",
    items: [
      { to: "/vendors", name: "Vendors", icon: "vendors", staff: true },
      { to: "/bills", name: "Vendor bills", icon: "bills", staff: true },
      { to: "/bank-statement", name: "Bank statement", icon: "reports", staff: true },
      { to: "/providers", name: "Providers", icon: "providers", platform: true },
      { to: "/verification-review", name: "Verification review", icon: "risk", platform: true },
    ],
  },
  {
    title: "Organization",
    items: [
      { to: "/team", name: "Team", icon: "team", staff: true },
      { to: "/verification", name: "Verification", icon: "risk", staff: true },
      { to: "/reports", name: "Reports", icon: "reports" },
    ],
  },
];

/** A homeowner's own house: no leases, tenants or prospects. */
const HOUSE_GROUPS: { title?: string; items: Item[] }[] = [
  { items: [{ to: "/", name: "Home", icon: "overview", end: true }, { to: "/inbox", name: "Inbox", icon: "inbox" }] },
  {
    title: "My house",
    items: [
      { to: "/house/costs", name: "Costs and bills", icon: "bills" },
      { to: "/house/tax", name: "Tax year", icon: "reports" },
      { to: "/bank-statement", name: "Bank statement", icon: "reports", staff: true },
      { to: "/search-files", name: "Search files", icon: "reports", staff: true },
      { to: "/maintenance", name: "Repairs", icon: "maintenance", staff: true },
      { to: "/house/pros", name: "Repair pros", icon: "vendors" },
      { to: "/bills", name: "Repair bills", icon: "bills", staff: true },
      { to: "/team", name: "Household", icon: "team", staff: true },
      { to: "/verification", name: "Verification", icon: "risk", staff: true },
    ],
  },
];

/** Where a page sits, for the path in the top bar: the first part of its address. */
const PLACES: Record<string, [string, string]> = {
  "": ["", "Home"],
  inbox: ["", "Inbox"],
  portfolio: ["Portfolio", "Properties"],
  properties: ["Portfolio", "Properties"],
  "owner-payouts": ["Portfolio", "Owner payouts"],
  "my-properties": ["", "My property income"],
  leases: ["Operations", "Leases"],
  "tour-requests": ["Operations", "Prospects"],
  applications: ["Operations", "Prospects"],
  risk: ["Operations", "Fraud review"],
  maintenance: ["Operations", "Maintenance"],
  "service-requests": ["Operations", "Maintenance"],
  "work-orders": ["Operations", "Maintenance"],
  vendors: ["Vendors", "Vendors"],
  bills: ["Vendors", "Vendor bills"],
  "bank-statement": ["Vendors", "Bank statement"],
  providers: ["Vendors", "Providers"],
  team: ["Organization", "Team"],
  organizations: ["Organization", "New organization"],
  reports: ["Organization", "Reports"],
  house: ["My house", ""],
};

export function Layout() {
  const auth = useAuth();
  const { org, memberships, switchTo, isStaff, canManage } = useOrg();
  const profile = auth.user?.profile;
  const unread = useUnread().data ?? 0;
  const risk = useRiskCounts(isStaff).data;
  const name = profile?.name ?? profile?.preferred_username ?? profile?.email ?? "Signed in";
  const initials = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [location.pathname]);

  const first = location.pathname.split("/")[1] ?? "";
  const [section, page] = PLACES[first] ?? ["", ""];
  const deeper = location.pathname.split("/").filter(Boolean).length > 1;
  const reviewer = useMarketplaceAdmin().data === true;
  const visible = (i: Item) => (i.platform ? reviewer : i.manage ? canManage : isStaff || !i.staff);
  const household = org.kind === "HOUSEHOLD";

  return (
    <div className={menuOpen ? "shell menu-open" : "shell"}>
      <aside className="sidebar" aria-label="Menu">
        <Brand />
        <label className="org-switch">
          <span className="sr-only">Organization</span>
          <select
            value={org.orgId}
            onChange={(e) => (e.target.value === NEW_ORG ? navigate("/organizations/new") : switchTo(e.target.value))}
          >
            {memberships.map((m) => (
              <option key={m.orgId} value={m.orgId}>
                {m.orgName}
              </option>
            ))}
            <option value={NEW_ORG}>+ New organization…</option>
          </select>
        </label>
        <nav aria-label="Main">
          {(household ? HOUSE_GROUPS : GROUPS).map((g) => {
            const items = g.items.filter(visible);
            if (items.length === 0) return null;
            return (
              <div className="nav-group" key={g.title ?? "top"}>
                {g.title && <div className="nav-group-title">{g.title}</div>}
                {items.map((i) => (
                  <NavLink key={i.to} to={i.to} end={i.end}>
                    <Icon name={i.icon} />
                    {i.name}
                    {i.to === "/inbox" && unread > 0 && <span className="count">{unread > 99 ? "99+" : unread}</span>}
                    {i.to === "/risk" && (risk?.open ?? 0) > 0 && <span className="count">{risk!.open}</span>}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <span className="avatar" aria-hidden>
            {initials || "?"}
          </span>
          <span className="who">
            <strong>{name}</strong>
            <span className="muted">{label(org.role)}</span>
          </span>
          <LanguagePicker />
          <button
            className="button small"
            aria-label="Sign out"
            title="Sign out"
            onClick={() => void auth.signoutRedirect({ post_logout_redirect_uri: window.location.origin + "/" })}
          >
            <Icon name="signout" size={16} />
          </button>
        </div>
      </aside>
      <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden />
      <div className="main">
        <header className="topbar">
          <nav className="crumbs" aria-label="You are here">
            <button className="button small menu-button" aria-label="Open the menu" onClick={() => setMenuOpen(true)}>
              <Icon name="menu" />
            </button>
            {section && (
              <>
                <span>{section}</span>
                <span className="sep">/</span>
              </>
            )}
            {deeper && page ? (
              <NavLink to={`/${first === "properties" ? "portfolio" : first}`}>{page}</NavLink>
            ) : (
              <span className="here">{page}</span>
            )}
          </nav>
          <span className="spacer" />
          <NavLink to="/inbox" className="bell" aria-label={unread ? `Inbox, ${unread} unread` : "Inbox"}>
            <BellIcon />
            {unread > 0 && <span className="count">{unread > 99 ? "99+" : unread}</span>}
          </NavLink>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
      {isStaff && (
        <nav className="bottom-nav" aria-label="Sections">
          <NavLink to="/" end>
            <Icon name="overview" size={22} />
            Home
          </NavLink>
          <NavLink to="/portfolio">
            <Icon name="properties" size={22} />
            Properties
          </NavLink>
          <NavLink to="/maintenance">
            <Icon name="maintenance" size={22} />
            Repairs
          </NavLink>
          <NavLink to="/tour-requests">
            <Icon name="prospects" size={22} />
            Prospects
          </NavLink>
          <button onClick={() => setMenuOpen(true)}>
            <Icon name="menu" size={22} />
            More
          </button>
        </nav>
      )}
    </div>
  );
}
