import { Fragment, useState } from "react";
import {
  useChoosePayoutAccount,
  useFinishPayoutSetup,
  useMyOwnerAccount,
  useMyStatement,
  usePayoutAccount,
  useStartPayoutSetup,
} from "../api/ownerPayouts";
import { Empty, ErrorBox, Loading, PageHeader, Stat, StatusBadge } from "../components/ui";
import { date, money } from "../lib/format";
import { Downloads } from "./Downloads";
import { PropertyLines } from "./PropertyLines";

const usd = (v: number) => money(v, "USD");

/** An owner's own account: what they are owed, where it is paid to, and how each statement adds up. */
export function MyPropertiesPage() {
  const account = useMyOwnerAccount();
  const a = account.data;
  return (
    <>
      <PageHeader title="My property income" subtitle="Your share of the rent, less repairs and the manager's fee." />
      {account.isPending && <Loading what="your account" />}
      {account.isError && <ErrorBox error={account.error} onRetry={() => void account.refetch()} />}
      {a && (
        <>
          <section className="stats">
            <Stat label="Owed to you" value={usd(a.balance)} hint="On approved statements, not paid yet" />
            <Stat label="On its way" value={usd(a.paying)} />
          </section>
          <PayoutAccount />
          <section className="panel stack" aria-labelledby="statements-title">
            <h2 id="statements-title">Statements</h2>
            {a.statements.length === 0 && <Empty>None yet. Your manager approves them, usually each month, and you get a message.</Empty>}
            {a.statements.length > 0 && <Statements statements={a.statements} />}
          </section>
          {a.payments.length > 0 && (
            <section className="panel stack" aria-labelledby="payments-title">
              <h2 id="payments-title">Payments to you</h2>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {a.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{date(p.paidOn ?? p.createdAt)}</td>
                      <td>
                        <StatusBadge status={p.status} /> {p.method === "CHECK" && <span className="muted small">Check {p.reference}</span>}
                      </td>
                      <td className="num">{usd(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </>
  );
}

function Statements({ statements }: { statements: { runId: string; from: string; through: string; amount: number }[] }) {
  const [open, setOpen] = useState<string>();
  const statement = useMyStatement(open);
  return (
    <table>
      <thead>
        <tr>
          <th>Days</th>
          <th className="num">Yours</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {statements.map((s) => (
          <Fragment key={s.runId}>
            <tr>
              <td>
                {date(s.from)} to {date(s.through)}
              </td>
              <td className="num">{usd(s.amount)}</td>
              <td className="actions-cell">
                <button className="button small" aria-expanded={open === s.runId} onClick={() => setOpen(open === s.runId ? undefined : s.runId)}>
                  How it adds up
                </button>
                <Downloads path="owner-payout-statement" query={{ runId: s.runId }} />
              </td>
            </tr>
            {open === s.runId && (
              <tr className="subrow">
                <td colSpan={3}>
                  {statement.isPending && <Loading what="the statement" />}
                  {statement.isError && <ErrorBox error={statement.error} />}
                  {statement.data?.properties.map((p) => (
                    <div key={p.propertyId}>
                      <h3>{p.address}</h3>
                      <PropertyLines line={p} who={() => "Yours"} />
                    </div>
                  ))}
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

/** Where payouts go. Bank details are typed on the payment provider's page, never here. */
function PayoutAccount() {
  const bank = usePayoutAccount();
  const choose = useChoosePayoutAccount();
  const start = useStartPayoutSetup();
  const finish = useFinishPayoutSetup();
  if (bank.isPending) return null;
  if (bank.isError) return <ErrorBox error={bank.error} onRetry={() => void bank.refetch()} />;
  const { accounts, chosen } = bank.data;
  const failed = [choose, start, finish].find((m) => m.isError);
  // Real provider: its page is open in another tab, and this one waits
  const waiting = start.data && start.data.provider !== "fake" && !finish.isSuccess ? start.data : undefined;
  return (
    <section className="panel stack" aria-labelledby="bank-title">
      <h2 id="bank-title">Where you're paid</h2>
      {chosen ? <p>{chosen.label}</p> : <p className="notice warn">Choose a bank account, so money owed to you can be sent.</p>}
      {accounts.filter((m) => m.id !== chosen?.id).map((m) => (
        <div key={m.id} className="row">
          <span>{m.label}</span>
          <button className="button small" disabled={choose.isPending} onClick={() => choose.mutate(m.id)}>
            Use this one
          </button>
        </div>
      ))}
      {failed && <ErrorBox error={failed.error} />}
      {waiting ? (
        <div className="stack">
          <p>
            <a href={waiting.url ?? "#"} target="_blank" rel="noreferrer">
              Open the payment provider's page
            </a>{" "}
            and add your bank account there. Then come back here.
          </p>
          <div className="row">
            <button className="button small primary" disabled={finish.isPending} onClick={() => finish.mutate(waiting)}>
              {finish.isPending ? "Checking…" : "I've finished there"}
            </button>
          </div>
        </div>
      ) : (
        <div className="row">
          <button
            className="button small"
            disabled={start.isPending || finish.isPending}
            onClick={() => start.mutate(undefined, { onSuccess: (s) => s.provider === "fake" && finish.mutate(s) })}
          >
            {start.isPending || finish.isPending ? "Working…" : chosen ? "Add another bank account" : "Add a bank account"}
          </button>
        </div>
      )}
    </section>
  );
}
