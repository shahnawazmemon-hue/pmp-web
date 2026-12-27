import type { ReactNode } from "react";
import { Link } from "react-router";
import { useHome, type Home, type HomeItem, type HomeRole } from "../api/home";
import { Empty, ErrorBox, Loading, PageHeader, Stat, StatusBadge } from "../components/ui";
import { date, money, moneyByCurrency, today } from "../lib/format";
import { RecentAnalyses } from "./RepairAnalysisPanel";
import { StaffDashboard } from "./StaffDashboard";

const TITLES: Record<HomeRole, string> = {
  HOMEOWNER: "Your house",
  STAFF: "Your organization",
  OWNER: "Your properties",
  TENANT: "Your home",
  VENDOR: "Your jobs",
  PROVIDER: "Your marketplace work",
  REVIEWER: "Marketplace review",
  APPLICANT: "Your applications",
  NEWCOMER: "Getting started",
};

/**
 * Everyone's home page: a section for each way they use the platform, the main one first. Staff see the
 * organization; owners their properties; tenants their home; vendors and providers their jobs and
 * money; the platform's reviewers the providers waiting; applicants their applications.
 */
export function HomePage({ withoutOrganization = false }: { withoutOrganization?: boolean }) {
  const home = useHome();
  return (
    <>
      <PageHeader
        title={home.data?.organization?.name ? `Home · ${home.data.organization.name}` : "Home"}
        subtitle={`Today, ${date(today())}`}
      />
      {home.isPending && <Loading what="your home page" />}
      {home.isError && <ErrorBox error={home.error} onRetry={() => void home.refetch()} />}
      {home.data && <Sections home={home.data} withoutOrganization={withoutOrganization} />}
    </>
  );
}

export function Sections({ home, withoutOrganization }: { home: Home; withoutOrganization: boolean }) {
  const several = home.roles.length > 1;
  return (
    <div className="stack">
      {home.roles.map((role) => (
        <section key={role} aria-label={TITLES[role]} className="home-section">
          {several && <h2 className="home-title">{TITLES[role]}</h2>}
          {role === "HOMEOWNER" && home.homeowner && <Homeowner home={home} />}
          {role === "STAFF" && home.staff && <Staff home={home} />}
          {role === "OWNER" && home.owner && <Owner home={home} />}
          {role === "TENANT" && home.tenant && <Tenant home={home} />}
          {role === "VENDOR" && home.vendor && <Vendor home={home} />}
          {role === "PROVIDER" && home.provider && <Provider home={home} />}
          {role === "REVIEWER" && home.reviewer && <Reviewer home={home} withoutOrganization={withoutOrganization} />}
          {role === "APPLICANT" && home.applicant && (
            <Applicant items={home.applicant.applications} screenings={home.applicant.screenings ?? []} />
          )}
          {role === "NEWCOMER" && <Newcomer />}
        </section>
      ))}
      {home.unavailable.length > 0 && (
        <p className="muted small" role="status">
          Some of your page couldn't be loaded just now ({home.unavailable.map((r) => TITLES[r as HomeRole] ?? r).join(", ")}).
          Refresh to try again.
        </p>
      )}
    </div>
  );
}

// ---- a homeowner's own house ----

function Homeowner({ home }: { home: Home }) {
  const h = home.homeowner!;
  if (!h.houseId) {
    return (
      <section className="panel">
        <h3>Add your house</h3>
        <p className="muted">Its address lets repair pros nearby find it, and keeps its bills and receipts together.</p>
        <Link className="button primary" to="/properties/new">
          Add my house
        </Link>
      </section>
    );
  }
  return (
    <>
      <section className="stats">
        <Stat label="Spent this month" value={money(h.thisMonth, h.currency)} to="/house/costs" />
        <Stat label="This year" value={money(h.thisYear, h.currency)} hint={`Utilities ${money(h.utilitiesThisYear, h.currency)}`} to="/house/costs" />
        <Stat label="Unpaid bills" value={h.unpaid} to="/house/costs" />
        <Stat label="Open repairs" value={h.openRepairs} to="/maintenance" />
      </section>
      <p className="muted small">
        {h.address} · <Link to={`/properties/${h.houseId}`}>House details</Link> · <Link to="/house/pros">Repair pros</Link> ·{" "}
        <Link to="/house/tax">Tax year</Link>
      </p>
      <Panel title="Due soon">
        <Items items={h.dueSoon} empty="Nothing due in the next 30 days." link={() => "/house/costs"} />
      </Panel>
      {h.toApprove.length > 0 && (
        <Panel title="Waiting for you">
          <Items items={h.toApprove.map((i) => (i.kind === "REPAIR" ? { ...i, status: "CHOOSE_A_PRO" } : i))} empty="" link={(i) => (i.kind === "BILL" ? "/bills" : `/maintenance/${i.id}`)} />
        </Panel>
      )}
      <RecentAnalyses />
    </>
  );
}

// ---- staff ----

function Staff({ home }: { home: Home }) {
  const s = home.staff!;
  return (
    <>
      <section className="stats">
        <Stat label="Open repairs" value={s.openRepairs} hint={s.emergencies > 0 ? `${s.emergencies} emergency` : "No emergencies"}
          to="/maintenance?tab=all" />
        <Stat label="Repairs to approve" value={s.repairsAwaiting} to="/maintenance?tab=approval" />
        <Stat label="Leases ending (90 days)" value={s.leasesEnding} to="/leases?status=ACTIVE" />
        <Stat label="Early warnings" value={s.warnings} to="#warnings" />
        {s.riskOpen !== undefined && (
          <Stat label="Possible fraud" value={s.riskOpen} to="/risk"
            hint={(s.riskHigh ?? 0) > 0 ? `${s.riskHigh} high risk` : "To review"} />
        )}
      </section>
      {(s.riskFlags?.length ?? 0) > 0 && (
        <Panel title="Possible fraud to review" more={<Link to="/risk" className="small-link">Fraud review</Link>}>
          <Items items={s.riskFlags!} empty="" link={() => "/risk"} />
        </Panel>
      )}
      <StaffDashboard />
      <RecentAnalyses />
      <div className="two-columns">
        <Panel title="Repairs waiting for approval" more={<Link to="/maintenance?tab=approval" className="small-link">All repairs</Link>}>
          <Items items={s.repairsToApprove} empty="Nothing waiting for approval." link={(i) => `/maintenance/${i.id}`} />
        </Panel>
        <Panel title="Leases ending soon" more={<Link to="/leases" className="small-link">All leases</Link>}>
          <Items items={s.endingSoon} empty="No lease ends in the next 90 days." link={(i) => `/leases/${i.id}`} />
        </Panel>
      </div>
      {s.billsToApprove.length > 0 && (
        <Panel title="Bills waiting for approval" more={<Link to="/bills?status=PENDING_APPROVAL" className="small-link">All bills</Link>}>
          <Items items={s.billsToApprove} empty="" link={() => "/bills?status=PENDING_APPROVAL"} />
        </Panel>
      )}
    </>
  );
}

// ---- owner ----

function Owner({ home }: { home: Home }) {
  const o = home.owner!;
  return (
    <>
      <section className="stats">
        {o.payoutBalance && (
          <Stat label="Owed to you" value={money(o.payoutBalance.amount, o.payoutBalance.currency)}
            hint={o.payoutAccount ? "Statements and payments" : "Choose where to be paid"} to="/my-properties" />
        )}
        <Stat label="Your share this month" value={money(o.monthNet?.amount, o.currency)}
          hint={`${money(o.month?.amount, o.currency)} in, ${money(o.monthExpenses?.amount, o.currency)} out`} to="/reports" />
        <Stat label="Year to date" value={money(o.yearNet?.amount, o.currency)}
          hint={`${money(o.yearCollected?.amount, o.currency)} collected`} to="/reports" />
        <Stat label="Occupancy" value={`${o.occupancyPercent ?? 0}%`}
          hint={`${o.occupied} of ${o.units} units · ${o.properties} ${o.properties === 1 ? "property" : "properties"}`} />
        <Stat label="Repairs this year" value={money(o.repairCostsThisYear?.amount, o.currency)}
          hint={`${o.openRepairs.length} open now`} to="/reports" />
      </section>
      <div className="two-columns">
        <Panel title="Leases ending soon">
          <Items items={o.leasesEnding} empty="No lease ends in the next 90 days." />
        </Panel>
        <Panel title="Open repairs">
          <Items items={o.openRepairs} empty="No repairs open on your properties." link={(i) => `/maintenance/${i.id}`} />
        </Panel>
      </div>
      <RecentAnalyses />
      <Panel title="Monthly letters" more={<Link to="/my-properties" className="small-link">Statements and payments</Link>}>
        {o.letters.length === 0 ? (
          <Empty>Your property manager's monthly letters will appear here.</Empty>
        ) : (
          <ul className="plain stack">
            {o.letters.map((l) => (
              <li key={l.id}>
                <details>
                  <summary>
                    <strong>{l.title}</strong> <span className="muted small">{date(l.date)}</span>
                    {l.status === "UNREAD" && <span className="badge warn">New</span>}
                  </summary>
                  <p className="pre">{l.detail}</p>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

// ---- tenant ----

function Tenant({ home }: { home: Home }) {
  const t = home.tenant!;
  return (
    <>
      {t.homes.map((h) => (
        <section className="stats" key={h.leaseId} aria-label={[h.address, h.unit].filter(Boolean).join(", ")}>
          <Stat label="Home" value={h.unit ?? "—"} hint={h.address} />
          <Stat label="You owe" value={money(h.owed?.amount ?? 0, h.owed?.currency)}
            hint={h.credit && h.credit.amount > 0 ? `${money(h.credit.amount, h.credit.currency)} credit` : h.autopay ? "Autopay is on" : "Autopay is off"} />
          <Stat label={h.nextCharge?.status === "LATE" ? "Overdue since" : "Next due"}
            value={h.nextCharge ? date(h.nextCharge.date) : "Nothing due"}
            hint={h.nextCharge && `${label(h.nextCharge.title)} · ${money(h.nextCharge.amount?.amount, h.nextCharge.amount?.currency)}`} />
          <Stat label={h.moveOut ? "Moving out" : "Lease ends"} value={date(h.moveOut ?? h.leaseEnds)} />
        </section>
      ))}
      <Panel title="Your repair requests">
        <Items items={t.openRequests} empty="No repairs open." />
      </Panel>
      <p className="muted small">Pay rent, set up autopay and report a repair with photos in the iPhone app.</p>
    </>
  );
}

// ---- vendor ----

function Vendor({ home }: { home: Home }) {
  const v = home.vendor!;
  return (
    <>
      <section className="stats">
        <Stat label="Jobs offered to you" value={v.offered} hint={v.names.join(", ")} />
        <Stat label="Jobs under way" value={v.activeJobs.length} hint={`${v.jobsDoneThisYear} done this year`} />
        <Stat label="Bills not yet paid" value={moneyByCurrency(v.billedUnpaid)} hint={`${v.billsUnpaid} ${v.billsUnpaid === 1 ? "bill" : "bills"}`} />
        <Stat label="Payouts on the way" value={moneyByCurrency(v.payoutsOnTheWay)} />
      </section>
      <Panel title="Jobs under way">
        <Items items={v.activeJobs} empty="No jobs under way." />
      </Panel>
      <p className="muted small">Accept jobs, check in on site and send your invoice from the iPhone app.</p>
    </>
  );
}

// ---- provider ----

const PROVIDER_STATUS: Record<string, string> = {
  SUBMITTED: "Waiting for the platform's review",
  VERIFIED: "Verified",
  REJECTED: "Not approved",
  SUSPENDED: "Paused",
};

function Provider({ home }: { home: Home }) {
  const p = home.provider!;
  const soon = (d?: string) => d !== undefined && d <= addDays(today(), 30);
  return (
    <>
      <section className="stats">
        <Stat label={p.businessName} value={PROVIDER_STATUS[p.status] ?? p.status}
          hint={p.status === "VERIFIED" ? (p.available ? "Online for jobs" : "Offline") : p.reviewNote} />
        <Stat label="Jobs" value={`${p.offered} offered · ${p.activeJobs.length} under way`} hint={`${p.jobsDoneThisYear} done this year`} />
        <Stat label="Received this year" value={moneyByCurrency(p.receivedThisYear)} hint={`Platform fees ${moneyByCurrency(p.feesThisYear)}`} />
        <Stat label="On the way" value={moneyByCurrency(p.onTheWay)} />
      </section>
      {(soon(p.licenceExpires) || soon(p.insuranceExpires)) && (
        <p className="owed" role="alert">
          {soon(p.licenceExpires) && `Your licence expires ${date(p.licenceExpires)}. `}
          {soon(p.insuranceExpires) && `Your insurance expires ${date(p.insuranceExpires)}. `}
          Upload the new certificate in the iPhone app.
        </p>
      )}
      <Panel title="Jobs under way">
        <Items items={p.activeJobs} empty="No jobs under way." />
      </Panel>
    </>
  );
}

// ---- reviewer ----

function Reviewer({ home, withoutOrganization }: { home: Home; withoutOrganization: boolean }) {
  const r = home.reviewer!;
  return (
    <section className="stats">
      <Stat label="Providers waiting for review" value={r.waiting}
        hint={withoutOrganization ? "Review them in an organization's console" : "Review them"}
        to={withoutOrganization ? undefined : "/providers"} />
      <Stat label="Verified providers" value={r.verified} to={withoutOrganization ? undefined : "/providers"} />
      <Stat label="Platform fees this month" value={moneyByCurrency(r.feesThisMonth)} hint={`${r.payoutsThisMonth} payouts`}
        to={withoutOrganization ? undefined : "/providers#fees"} />
    </section>
  );
}

// ---- applicant, newcomer ----

function Applicant({ items, screenings }: { items: HomeItem[]; screenings: HomeItem[] }) {
  return (
    <>
      {screenings.length > 0 && (
        <Panel title="Waiting for you: screening">
          <Items items={screenings} empty="" href={(i) => `/homes/screenings/${i.id}`} />
        </Panel>
      )}
      <Panel title="Homes you applied for" more={<a href="/homes" className="small-link">Browse homes</a>}>
      <Items items={items} empty="No applications yet." href={() => "/homes/applications"} />
    </Panel>
    </>
  );
}

function Newcomer() {
  return (
    <Panel title="Nothing here yet">
      <p className="muted">
        When your landlord, property manager or a company you work for connects you, your home, properties or jobs show here.
      </p>
      <p>
        <a className="button" href="/homes">Browse homes for rent</a>
      </p>
    </Panel>
  );
}

// ---- pieces ----

function Panel({ title, more, children }: { title: string; more?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <h3>
        {title} {more}
      </h3>
      {children}
    </section>
  );
}

/** @param link a console page for a line; {@code href} a page outside the console (the public site) */
function Items({ items, empty, link, href }: {
  items: HomeItem[];
  empty: string;
  link?: (i: HomeItem) => string;
  href?: (i: HomeItem) => string;
}) {
  if (items.length === 0) return empty ? <Empty>{empty}</Empty> : null;
  return (
    <table>
      <tbody>
        {items.map((i, n) => (
          <tr key={i.id ?? n}>
            <td>
              {link && i.id ? <Link to={link(i)}>{i.title}</Link> : href ? <a href={href(i)}>{i.title}</a> : i.title}
              {i.detail && <div className="muted small">{i.detail}</div>}
            </td>
            <td className="num">{i.amount ? money(i.amount.amount, i.amount.currency) : ""}</td>
            <td>{i.date ? date(i.date) : ""}</td>
            <td>{i.status && <StatusBadge status={i.status} />}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function label(constant: string): string {
  return constant.charAt(0) + constant.slice(1).toLowerCase().replaceAll("_", " ");
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
