import { useState } from "react";
import { useAssistant } from "../api/assistant";
import {
  useAddInspectionPhotos,
  useCompareInspections,
  useCompleteInspection,
  useInspections,
  useRemoveInspectionPhoto,
  type Inspection,
  type InspectionKind,
  type InspectionPhoto,
  type RoomVerdict,
} from "../api/inspections";
import { useDownloadLink } from "../api/queries";
import { ErrorBox, Loading } from "../components/ui";
import { dateTime } from "../lib/format";

const ROOMS = ["Kitchen", "Living room", "Bedroom 1", "Bedroom 2", "Bathroom", "Hallway", "Outside"];
const TITLE: Record<InspectionKind, string> = { MOVE_IN: "Move-in", MOVE_OUT: "Move-out" };
const VERDICT: Record<RoomVerdict, { text: string; tone: string }> = {
  NO_CHANGE: { text: "No change", tone: "good" },
  WEAR: { text: "Ordinary wear", tone: "neutral" },
  DAMAGE: { text: "Looks like damage", tone: "bad" },
  UNCLEAR: { text: "Can't tell", tone: "warn" },
  ONLY_MOVE_IN: { text: "No move-out photos", tone: "warn" },
  ONLY_MOVE_OUT: { text: "No move-in photos", tone: "warn" },
};

/**
 * Photos of each room at move-in and move-out, taken by the tenants or the manager. Once both have
 * photos, the assistant compares them room by room to help settle the deposit; it never names amounts.
 */
export function InspectionsPanel({ leaseId, canManage }: { leaseId: string; canManage: boolean }) {
  const inspections = useInspections(leaseId);
  const assistant = useAssistant();
  const compare = useCompareInspections(leaseId);
  const byKind = (k: InspectionKind) => inspections.data?.find((i) => i.kind === k);
  const both = !!byKind("MOVE_IN")?.photos.length && !!byKind("MOVE_OUT")?.photos.length;

  return (
    <section className="panel stack" aria-labelledby="inspections-title">
      <h2 id="inspections-title">Inspections</h2>
      <p className="muted small">Photos of each room when the tenants move in and when they move out. Tenants can add them in the app too.</p>
      {inspections.isPending && <Loading what="inspections" />}
      {inspections.isError && <ErrorBox error={inspections.error} />}
      {inspections.data && (
        <div className="inspections">
          {(["MOVE_IN", "MOVE_OUT"] as const).map((k) => (
            <InspectionColumn key={k} leaseId={leaseId} kind={k} inspection={byKind(k)} canManage={canManage} />
          ))}
        </div>
      )}

      {canManage && assistant.data?.enabled && both && (
        <div className="stack">
          <div className="row">
            <button className="button" disabled={compare.isPending} onClick={() => compare.mutate()}>
              {compare.isPending ? "Comparing the rooms…" : compare.data ? "Compare again" : "Compare move-in and move-out"}
            </button>
            <span className="muted small">Room by room, from the photos. It never suggests amounts; you settle the deposit.</span>
          </div>
          {compare.isError && <ErrorBox error={compare.error} />}
          {compare.data && (
            <ul className="comparison" role="status">
              {compare.data.rooms.map((r) => (
                <li key={r.room}>
                  <strong>{r.room}</strong> <span className={`badge ${VERDICT[r.verdict].tone}`}>{VERDICT[r.verdict].text}</span>
                  <ul className="small">
                    {r.findings.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
          {compare.data && (
            <p className="muted small">
              Ordinary wear is not damage. Look at the photos yourself before deducting anything from the deposit.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function InspectionColumn({ leaseId, kind, inspection, canManage }: {
  leaseId: string;
  kind: InspectionKind;
  inspection?: Inspection;
  canManage: boolean;
}) {
  const add = useAddInspectionPhotos(leaseId, kind);
  const remove = useRemoveInspectionPhoto(leaseId, kind);
  const complete = useCompleteInspection(leaseId, kind);
  const [room, setRoom] = useState(ROOMS[0]!);
  const [note, setNote] = useState("");
  const done = !!inspection?.completedAt;
  const rooms = new Map<string, InspectionPhoto[]>();
  for (const p of inspection?.photos ?? []) rooms.set(p.room, [...(rooms.get(p.room) ?? []), p]);

  return (
    <div className="stack inspection">
      <h3>
        {TITLE[kind]}{" "}
        {done ? (
          <span className="badge good">Completed {dateTime(inspection!.completedAt!)}</span>
        ) : inspection ? (
          <span className="badge neutral">In progress</span>
        ) : (
          <span className="muted small">Not started</span>
        )}
      </h3>
      {[...rooms].map(([name, photos]) => (
        <div key={name}>
          <strong className="small">{name}</strong>
          <div className="thumbs">
            {photos.map((p) => (
              <Thumb key={p.documentId} photo={p} onRemove={!done && canManage ? () => remove.mutate(p.documentId) : undefined} />
            ))}
          </div>
        </div>
      ))}
      {!done && canManage && (
        <div className="stack">
          <div className="row">
            <label>
              Room{" "}
              <input list="inspection-rooms" value={room} maxLength={60} onChange={(e) => setRoom(e.target.value)} aria-label={`${TITLE[kind]} room`} />
            </label>
            <datalist id="inspection-rooms">
              {ROOMS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
            <input placeholder="Note (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} aria-label={`${TITLE[kind]} note`} />
            <label className="button small">
              {add.isPending ? "Adding…" : "Add photos"}
              <input
                type="file"
                hidden
                multiple
                accept="image/jpeg,image/png,image/heic"
                aria-label={`${TITLE[kind]} photos`}
                disabled={add.isPending || !room.trim()}
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  e.target.value = "";
                  if (files.length) add.mutate({ files, room, note }, { onSuccess: () => setNote("") });
                }}
              />
            </label>
          </div>
          {inspection && inspection.photos.length > 0 && (
            <button className="button small" disabled={complete.isPending} onClick={() => complete.mutate()}>
              Complete the {TITLE[kind].toLowerCase()} inspection
            </button>
          )}
        </div>
      )}
      {add.isError && <ErrorBox error={add.error} />}
      {remove.isError && <ErrorBox error={remove.error} />}
      {complete.isError && <ErrorBox error={complete.error} />}
    </div>
  );
}

function Thumb({ photo, onRemove }: { photo: InspectionPhoto; onRemove?: () => void }) {
  const thumb = useDownloadLink(photo.documentId, "thumb");
  const full = useDownloadLink(photo.documentId, "display");
  return (
    <figure className="thumb">
      {thumb.data ? (
        <a href={full.data?.url ?? thumb.data.url} target="_blank" rel="noreferrer">
          <img src={thumb.data.url} alt={`${photo.room}${photo.note ? `: ${photo.note}` : ""}`} />
        </a>
      ) : (
        <div className="thumb-placeholder" aria-label="Being checked" />
      )}
      {photo.note && <figcaption className="small">{photo.note}</figcaption>}
      {onRemove && (
        <button className="link-like small" onClick={onRemove}>
          Remove
        </button>
      )}
    </figure>
  );
}
