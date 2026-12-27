import type { PropertyLine } from "../api/ownerPayouts";
import { money } from "../lib/format";

const usd = (v: number) => money(v, "USD");

/** How a property's money became its owners' part, line by line. Lines at zero are left out, except the rent. */
export function PropertyLines({ line: l, who }: { line: PropertyLine; who: (owner: string) => string }) {
  const rows: [string, number][] = [
    ["Kept from before", l.keptBefore],
    ["Changes to earlier days", l.collectedEarlier],
    ["Repairs paid", -l.repairs],
    ["Changes to earlier repairs", -l.repairsEarlier],
    ["Management fee", -l.fee],
    ...l.notes.map((n): [string, number] => [n.note, n.amount]),
    [l.keptAfter < 0 ? "Still to recover from later rent" : "Kept back for repairs", -l.keptAfter],
  ];
  return (
    <table className="ledger">
      <tbody>
        <tr>
          <td>Rent and other money collected</td>
          <td className="num">{usd(l.collected)}</td>
        </tr>
        {rows
          .filter(([, v]) => v !== 0)
          .map(([name, v], i) => (
            <tr key={`${i}-${name}`}>
              <td>{name}</td>
              <td className="num">{usd(v)}</td>
            </tr>
          ))}
      </tbody>
      <tfoot>
        <tr>
          <td>To the owners</td>
          <td className="num">{usd(l.toOwners)}</td>
        </tr>
        {l.shares.map((s) => (
          <tr key={s.owner}>
            <td>
              {who(s.owner)}, {s.percent}%
            </td>
            <td className="num">{usd(s.amount)}</td>
          </tr>
        ))}
      </tfoot>
    </table>
  );
}
