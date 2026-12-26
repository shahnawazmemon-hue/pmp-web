import { useEffect, useRef, useState } from "react";
import { useReadBillParts, useSaveCost, type HouseCost } from "../api/house";
import { ErrorBox } from "../components/ui";
import { BillParts, blankParts, partsTotal, readingSaid, savedParts, toRows, type PartRow } from "./BillParts";

/** The parts of a combined bill already saved: read from its own receipt when there are none yet, checked, then saved. */
export function SavedParts({ cost, canRead, onDone }: { cost: HouseCost; canRead: boolean; onDone: () => void }) {
  const read = useReadBillParts();
  const save = useSaveCost();
  const [rows, setRows] = useState<PartRow[]>(() => (cost.parts?.length ? toRows(cost.parts) : blankParts()));
  const total = cost.amount.amount;
  const document = canRead ? cost.documentId : undefined;

  const fill = (id: string) => read.mutate(id, { onSuccess: (found) => found.parts.length > 0 && setRows(toRows(found.parts)) });
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !document || cost.parts?.length) return;
    asked.current = true;
    fill(document);
  });

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          {
            id: cost.id,
            input: {
              category: cost.category, payee: cost.payee, description: cost.description, amount: total, currency: cost.amount.currency,
              billDate: cost.billDate, dueOn: cost.dueOn, paidOn: cost.paidOn, periodStart: cost.periodStart, periodEnd: cost.periodEnd,
              taxTag: cost.taxTag, taxAmount: cost.taxAmount, documentId: cost.documentId, parts: savedParts(rows),
            },
          },
          { onSuccess: onDone },
        );
      }}
    >
      <BillParts
        rows={rows}
        onChange={setRows}
        total={total}
        reader={document ? { busy: read.isPending, onFill: () => fill(document), error: read.error ?? undefined, said: read.data && readingSaid(read.data) } : undefined}
      />
      {save.isError && <ErrorBox error={save.error} />}
      <div className="row">
        <button className="button small primary" disabled={save.isPending || read.isPending || partsTotal(rows) > total}>
          {save.isPending ? "Saving…" : "Save the lines"}
        </button>
        <button type="button" className="button small" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
