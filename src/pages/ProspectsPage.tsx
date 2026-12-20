import { useState } from "react";
import { RiskBadge } from "./RiskPage";
import { Link, NavLink, Navigate, useParams, useSearchParams } from "react-router";
import {
  useApplications,
  useDecide,
  useTours,
  useUpdateTour,
  type ApplicationStatus,
  type ApplicationView,
  type TourStatus,
  type TourView,
} from "../api/listings";
import { Empty, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/ui";
import { useOrg } from "../org/OrgProvider";
import { date, dateTime, money } from "../lib/format";
import { ApplicantSummaryPanel } from "./ApplicantSummaryPanel";
import { ScreeningPanel, ScreeningSettingsPanel } from "./ScreeningPanel";

/** People who found a home on the public site: tour requests and rental applications. */
export function ProspectsPage({ tab }: { tab: "tours" | "applications" }) {
  return (
    <>
      <PageHeader title="Prospects" subtitle="Tour requests and applications from the public homes site" />
      <nav className="tabs" aria-label="Prospects">
        <NavLink to="/tour-requests">Tour requests</NavLink>
        <NavLink to="/applications">Applications</NavLink>
      </nav>
      {tab === "tours" ? <Tours /> : <Applications />}
    </>
  );
}

/** A link from a notification: open the list with that one expanded. */
export function ProspectLink({ tab }: { tab: "tours" | "applications" }) {
  const { id = "" } = useParams();
  return <Navigate to={`/${tab === "tours" ? "tour-requests" : "applications"}?open=${id}`} replace />;
}

function useOpen(): [string | null, (id: string | null) => void] {
  const [params, setParams] = useSearchParams();
  return [
    params.get("open"),
    (id) => {
      const next = new URLSearchParams(params);
      if (id) next.set("open", id);
      else next.delete("open");
      setParams(next, { replace: true });
    },
  ];
}

const TOUR_STATUSES: TourStatus[] = ["NEW", "SCHEDULED", "DONE", "DECLINED"];

function Tours() {
  const [status, setStatus] = useState<TourStatus | "">("NEW");
  const tours = useTours(status || undefined);
  const update = useUpdateTour();
  const [open, setOpen] = useOpen();

  return (
    <section className="panel">
      <div className="row">
        <label>
          Show{" "}
          <select value={status} onChange={(e) => setStatus(e.target.value as TourStatus | "")}>
            <option value="">All</option>
            {TOUR_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "NEW" ? "New" : s === "SCHEDULED" ? "Scheduled" : s === "DONE" ? "Done" : "Declined"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {tours.isPending && <Loading what="tour requests" />}
      {tours.isError && <ErrorBox error={tours.error} />}
      {update.isError && <ErrorBox error={update.error} />}
      {tours.data && tours.data.length === 0 && <Empty>No tour requests{status ? " here" : ""}.</Empty>}
      {tours.data && tours.data.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Home</th>
              <th>From</th>
              <th>When suits them</th>
              <th>Received</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tours.data.map((t) => (
              <TourRow
                key={t.id}
                tour={t}
                open={open === t.id}
                onToggle={() => setOpen(open === t.id ? null : t.id)}
                onStatus={(s) => update.mutate({ id: t.id, status: s })}
                busy={update.isPending}
              />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function TourRow({
  tour: t,
  open,
  onToggle,
  onStatus,
  busy,
}: {
  tour: TourView;
  open: boolean;
  onToggle: () => void;
  onStatus: (s: TourStatus) => void;
  busy: boolean;
}) {
  return (
    <>
      <tr>
        <td>
          <Link to={`/properties/${t.propertyId}`}>{t.listingTitle}</Link>
        </td>
        <td>
          <button className="link-like" onClick={onToggle} aria-expanded={open}>
            {t.name}
          </button>
        </td>
        <td>{t.preferredTimes ?? <span className="muted">—</span>}</td>
        <td>{dateTime(t.createdAt)}</td>
        <td>
          <StatusBadge status={t.status} />
        </td>
        <td className="actions-cell">
          {t.status === "NEW" && (
            <button className="button small" disabled={busy} onClick={() => onStatus("SCHEDULED")}>
              Scheduled
            </button>
          )}
          {(t.status === "NEW" || t.status === "SCHEDULED") && (
            <>
              <button className="button small" disabled={busy} onClick={() => onStatus("DONE")}>
                Done
              </button>
              <button className="button small" disabled={busy} onClick={() => onStatus("DECLINED")}>
                Decline
              </button>
            </>
          )}
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6}>
            <dl className="prospect-detail">
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${t.email}`}>{t.email}</a>
              </dd>
              {t.phone && (
                <>
                  <dt>Phone</dt>
                  <dd>
                    <a href={`tel:${t.phone}`}>{t.phone}</a>
                  </dd>
                </>
              )}
              {t.message && (
                <>
                  <dt>Message</dt>
                  <dd>{t.message}</dd>
                </>
              )}
              <dt>Public page</dt>
              <dd>
                <a href={`/homes/${t.unitId}`} target="_blank" rel="noreferrer">
                  Open ↗
                </a>
              </dd>
            </dl>
          </td>
        </tr>
      )}
    </>
  );
}

const APPLICATION_STATUSES: ApplicationStatus[] = ["SUBMITTED", "REVIEWING", "APPROVED", "DECLINED", "WITHDRAWN"];

function Applications() {
  const { canManage } = useOrg();
  const [status, setStatus] = useState<ApplicationStatus | "">("");
  const applications = useApplications(status || undefined);
  const decide = useDecide();
  const [open, setOpen] = useOpen();

  return (
    <section className="panel">
      <div className="row">
        <label>
          Show{" "}
          <select value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus | "")}>
            <option value="">All</option>
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        {!canManage && <span className="muted small">Only managers can approve or decline.</span>}
      </div>
      <ScreeningSettingsPanel canManage={canManage} />
      {applications.isPending && <Loading what="applications" />}
      {applications.isError && <ErrorBox error={applications.error} />}
      {decide.isError && <ErrorBox error={decide.error} />}
      {applications.data && applications.data.length === 0 && <Empty>No applications{status ? " here" : ""}.</Empty>}
      {applications.data && applications.data.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Home</th>
              <th>Applicant</th>
              <th>Move in</th>
              <th className="num">Monthly income</th>
              <th>Received</th>
              <th>Status</th>
              {canManage && <th />}
            </tr>
          </thead>
          <tbody>
            {applications.data.map((a) => (
              <ApplicationRow
                key={a.id}
                application={a}
                open={open === a.id}
                onToggle={() => setOpen(open === a.id ? null : a.id)}
                canDecide={canManage}
                busy={decide.isPending}
                onDecide={(s) => decide.mutate({ id: a.id, status: s })}
              />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ApplicationRow({
  application: a,
  open,
  onToggle,
  canDecide,
  busy,
  onDecide,
}: {
  application: ApplicationView;
  open: boolean;
  onToggle: () => void;
  canDecide: boolean;
  busy: boolean;
  onDecide: (s: ApplicationStatus) => void;
}) {
  const live = a.status === "SUBMITTED" || a.status === "REVIEWING";
  return (
    <>
      <tr>
        <td>
          <Link to={`/properties/${a.propertyId}`}>{a.listingTitle}</Link>
        </td>
        <td>
          <button className="link-like" onClick={onToggle} aria-expanded={open}>
            {a.name}
          </button>{" "}
          {open && <RiskBadge type="APPLICATION" id={a.id} />}
        </td>
        <td>{a.moveIn ? date(a.moveIn) : "—"}</td>
        <td className="num">{a.monthlyIncome == null ? "—" : money(a.monthlyIncome, a.currency)}</td>
        <td>{dateTime(a.createdAt)}</td>
        <td>
          <StatusBadge status={a.status} />
        </td>
        {canDecide && (
          <td className="actions-cell">
            {a.status === "SUBMITTED" && (
              <button className="button small" disabled={busy} onClick={() => onDecide("REVIEWING")}>
                Review
              </button>
            )}
            {live && (
              <>
                <button className="button small primary" disabled={busy} onClick={() => onDecide("APPROVED")}>
                  Approve
                </button>
                <button className="button small" disabled={busy} onClick={() => onDecide("DECLINED")}>
                  Decline
                </button>
              </>
            )}
            {a.status === "APPROVED" && (
              <Link className="button small" to={`/leases/new?propertyId=${a.propertyId}&unitId=${a.unitId}`}>
                Draft a lease
              </Link>
            )}
          </td>
        )}
      </tr>
      {open && (
        <tr>
          <td colSpan={canDecide ? 7 : 6}>
            <dl className="prospect-detail">
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${a.email}`}>{a.email}</a>
              </dd>
              {a.phone && (
                <>
                  <dt>Phone</dt>
                  <dd>{a.phone}</dd>
                </>
              )}
              {a.occupants != null && (
                <>
                  <dt>People</dt>
                  <dd>{a.occupants}</dd>
                </>
              )}
              {a.pets && (
                <>
                  <dt>Pets</dt>
                  <dd>{a.pets}</dd>
                </>
              )}
              {a.employer && (
                <>
                  <dt>Employer</dt>
                  <dd>{a.employer}</dd>
                </>
              )}
              {a.currentAddress && (
                <>
                  <dt>Lives at</dt>
                  <dd>{a.currentAddress}</dd>
                </>
              )}
              {a.message && (
                <>
                  <dt>Message</dt>
                  <dd>{a.message}</dd>
                </>
              )}
              {a.decidedAt && (
                <>
                  <dt>Decided</dt>
                  <dd>{dateTime(a.decidedAt)}</dd>
                </>
              )}
            </dl>
            {live && <ApplicantSummaryPanel applicationId={a.id} />}
            <ScreeningPanel applicationId={a.id} live={live} canManage={canDecide} />
          </td>
        </tr>
      )}
    </>
  );
}
