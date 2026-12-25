import { ExplainBill } from "./ExplainBill";
import { MyHomeGuide } from "./WelcomeGuide";
import { Link, useParams } from "react-router";
import { MakeReadyPanel } from "./MakeReadyPanel";
import { RiskBadge } from "./RiskPage";
import { LeaseActions } from "./LeaseActions";
import { useWaiveFee } from "../api/leaseLife";
import { useSignLease } from "../api/edits";
import { useOrg } from "../org/OrgProvider";
import { useCharges, useLease, useLeaseBalance, usePayments } from "../api/queries";
import { Empty, ErrorBox, Loading, PageHeader, Stat, StatusBadge } from "../components/ui";
import { date, dateTime, label, money } from "../lib/format";
import { NoticesPanel } from "./Notices";
import { SignedLeasePanel } from "./SignedLease";
import { InspectionsPanel } from "./Inspections";
import { AskAboutHome } from "./AskAboutHome";
import { DepositPanel } from "./DepositPanel";
import { PaymentPlanPanel } from "./PaymentPlanPanel";
import { NoticeDrafter } from "./NoticeDrafter";

export function LeasePage() {
  const { leaseId = "" } = useParams();
  const lease = useLease(leaseId);
  const balance = useLeaseBalance(leaseId);
  const charges = useCharges(leaseId);
  const payments = usePayments(leaseId);
  const sign = useSignLease(leaseId);
  const { canManage, isStaff } = useOrg();
  const waive = useWaiveFee(leaseId);

  if (lease.isPending) return <Loading what="the lease" />;
  if (lease.isError) return <ErrorBox error={lease.error} />;
  const l = lease.data;
  const tenants = l.parties.filter((p) => p.role === "PRIMARY" || p.role === "CO_TENANT");

  return (
    <>
      <PageHeader
        title={tenants.map((t) => t.email ?? t.subject).join(", ") || "Lease"}
        subtitle={
          <>
            <StatusBadge status={l.status} /> <RiskBadge type="LEASE" id={l.id} /> {date(l.startDate)} to {date(l.endedOn ?? l.endDate)} ·{" "}
            <Link to={`/properties/${l.propertyId}`}>Property</Link>
          </>
        }
      />
      {l.status === "DRAFT" && (
        <div className="notice warn" role="status">
          <span>
            A draft: nothing is charged yet. Signing makes it active, charges the deposit now and rent from{" "}
            {date(l.startDate)}, and lets the tenants see it.
          </span>
          {canManage && (
            <button
              className="button primary"
              disabled={sign.isPending}
              onClick={() => {
                if (window.confirm("Sign this lease? It cannot go back to a draft.")) sign.mutate();
              }}
            >
              {sign.isPending ? "Signing…" : "Sign lease"}
            </button>
          )}
        </div>
      )}
      {sign.isError && <ErrorBox error={sign.error} />}
      <section className="stats">
        <Stat label="Rent" value={money(l.monthlyRent.amount, l.monthlyRent.currency)} hint={`Due on day ${l.dueDay}`} />
        <Stat label="Deposit" value={money(l.securityDeposit.amount, l.securityDeposit.currency)} />
        <Stat
          label="Owed now"
          value={balance.data ? money(balance.data.amountDue.amount, balance.data.amountDue.currency) : "…"}
          hint={
            balance.data && balance.data.unappliedCredit.amount > 0
              ? `${money(balance.data.unappliedCredit.amount, balance.data.unappliedCredit.currency)} credit`
              : undefined
          }
        />
        {l.moveOutDate && <Stat label="Moving out" value={date(l.moveOutDate)} />}
      </section>

      <section className="panel">
        <h2>People on the lease</h2>
        <table>
          <tbody>
            {l.parties.map((p) => (
              <tr key={p.subject + p.role}>
                <td>{p.email ?? "—"}</td>
                <td>{label(p.role)}</td>
                <td className="mono muted">{p.subject}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Charges</h2>
        {charges.isError && <ErrorBox error={charges.error} />}
        {charges.data && charges.data.length === 0 && <Empty>No charges yet.</Empty>}
        {charges.data && charges.data.length > 0 && <ExplainBill leaseId={leaseId} />}
        {charges.data && charges.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>What</th>
                <th>Period</th>
                <th>Due</th>
                <th className="num">Amount</th>
                <th className="num">Paid</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {charges.data.map((c) => (
                <tr key={c.id}>
                  <td>{label(c.kind)}</td>
                  <td>
                    {date(c.periodStart)} – {date(c.periodEnd)}
                  </td>
                  <td>{date(c.dueDate)}</td>
                  <td className="num">{money(c.amount.amount, c.amount.currency)}</td>
                  <td className="num">{money(c.amountPaid.amount, c.amountPaid.currency)}</td>
                  <td>
                    <StatusBadge status={c.status} />{" "}
                    {canManage && c.kind === "LATE_FEE" && c.status === "OPEN" && (
                      <button
                        className="button small"
                        disabled={waive.isPending}
                        onClick={() => {
                          const reason = window.prompt("Why is this fee waived? It is kept with the charge.")?.trim();
                          if (reason) waive.mutate({ chargeId: c.id, reason: reason.slice(0, 500) });
                        }}
                      >
                        Waive
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {waive.isError && <ErrorBox error={waive.error} />}
      </section>

      <section className="panel">
        <h2>Payments</h2>
        {payments.isError && <ErrorBox error={payments.error} />}
        {payments.data && payments.data.length === 0 && <Empty>No payments yet.</Empty>}
        {payments.data && payments.data.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>How</th>
                <th className="num">Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {payments.data.map((p) => (
                <tr key={p.id}>
                  <td>{dateTime(p.createdAt)}</td>
                  <td>
                    {p.rail}
                    {p.autopay ? " (autopay)" : ""}
                  </td>
                  <td className="num">{money(p.amount.amount, p.amount.currency)}</td>
                  <td>
                    <StatusBadge status={p.status} />
                    {p.failureCode && <span className="muted"> {p.failureCode}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {l.status === "ACTIVE" && (canManage || !isStaff) && <LeaseActions key={`${l.id}-${l.moveOutDate}`} lease={l} canManage={canManage} />}

      <SignedLeasePanel leaseId={leaseId} parties={l.parties} canManage={canManage} />

      {l.status !== "DRAFT" && <InspectionsPanel leaseId={leaseId} canManage={canManage} />}

      {canManage && (l.status === "ENDED" || !!l.moveOutDate) && (
        <>
          <DepositPanel leaseId={leaseId} currency={l.monthlyRent.currency} />
          <MakeReadyPanel leaseId={leaseId} />
        </>
      )}

      {l.status === "ACTIVE" && (
        <PaymentPlanPanel leaseId={leaseId} currency={l.monthlyRent.currency} canManage={canManage} isTenant={!isStaff} />
      )}

      {canManage && l.status === "ACTIVE" && (
        <section className="panel stack" aria-labelledby="notice-draft-title">
          <h2 id="notice-draft-title">Draft a notice</h2>
          <NoticeDrafter leaseId={leaseId} />
        </section>
      )}

      {!isStaff && l.status === "ACTIVE" && <MyHomeGuide leaseId={leaseId} />}
      {!isStaff && l.status === "ACTIVE" && <AskAboutHome leaseId={leaseId} propertyId={l.propertyId} unitId={l.unitId ?? undefined} />}

      {canManage && <NoticesPanel target={{ leaseId }} canSend={l.status !== "ENDED"} />}
    </>
  );
}
