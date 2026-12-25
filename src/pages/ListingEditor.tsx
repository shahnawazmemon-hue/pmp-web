import { PhotoCoach } from "./PhotoCoach";
import { useEffect, useState } from "react";
import { useDocuments, useDownloadLink, useUpload } from "../api/queries";
import { useAssistant, usePickCover, useWriteAdvert } from "../api/assistant";
import { useCheckWording } from "../api/aiTools";
import { WordingFindings } from "../components/WordingCheck";
import {
  AMENITIES,
  PROPERTY_TYPES,
  UTILITIES,
  useListingExtras,
  useSaveGallery,
  useSaveListingDetails,
  useSetPropertyType,
  useUnitAdvert,
  type GalleryItem,
  type ListingDetails,
  type MediaKind,
  type Pets,
} from "../api/listings";
import type { DocumentView, Property, Unit } from "../api/types";
import { Empty, ErrorBox, Loading } from "../components/ui";
import { date, label, money } from "../lib/format";

const ACCEPT: Record<MediaKind, string> = {
  PHOTO: "image/jpeg,image/png,image/heic,image/heif,image/webp",
  VIDEO: "video/mp4,video/quicktime",
  FLOOR_PLAN: "application/pdf,image/jpeg,image/png,image/webp",
};

/**
 * What the public search shows of this property: its type, which units are listed, its amenities and
 * policies, and its gallery. Only people who can edit the property see the controls.
 */
export function ListingEditor({ property, units, canEdit }: { property: Property; units: Unit[]; canEdit: boolean }) {
  return (
    <section className="panel listing-editor">
      <h2>Public listing</h2>
      <p className="muted small">
        Listed units appear on the public homes site, where anyone can search, ask for a tour and apply.
      </p>
      <TypeAndUnits property={property} units={units} canEdit={canEdit} />
      <Details propertyId={property.id} canEdit={canEdit} />
      <Gallery propertyId={property.id} units={units} canEdit={canEdit} />
    </section>
  );
}

function TypeAndUnits({ property, units, canEdit }: { property: Property; units: Unit[]; canEdit: boolean }) {
  const setType = useSetPropertyType(property, units);
  const advert = useUnitAdvert(property.id);
  const [editing, setEditing] = useState<string | null>(null);
  const type = property.listing?.type ?? null;

  return (
    <>
      <h3>Type and units</h3>
      <div className="row">
        <label className="field-inline">
          Property type{" "}
          <select
            value={type ?? ""}
            disabled={!canEdit || setType.isPending}
            onChange={(e) => setType.mutate(e.target.value || null)}
          >
            <option value="">Not set</option>
            {PROPERTY_TYPES.map((t) => (
              <option key={t} value={t}>
                {label(t)}
              </option>
            ))}
          </select>
        </label>
        {!type && <span className="muted small">Set a type before listing a unit.</span>}
      </div>
      {setType.isError && <ErrorBox error={setType.error} />}
      {advert.isError && <ErrorBox error={advert.error} />}
      <table>
        <thead>
          <tr>
            <th>Unit</th>
            <th className="num">Rent</th>
            <th>Available</th>
            <th>Public</th>
            {canEdit && <th />}
          </tr>
        </thead>
        <tbody>
          {units.map((u) =>
            editing === u.id ? (
              <tr key={u.id}>
                <td colSpan={canEdit ? 5 : 4}>
                  <AdvertForm
                    propertyId={property.id}
                    unit={u}
                    saving={advert.isPending}
                    onCancel={() => setEditing(null)}
                    onSave={(a) => advert.mutate({ unitId: u.id, advert: a }, { onSuccess: () => setEditing(null) })}
                  />
                </td>
              </tr>
            ) : (
              <tr key={u.id}>
                <td>{u.label}</td>
                <td className="num">{u.marketRent == null ? <span className="muted">Not set</span> : money(u.marketRent, u.currency)}</td>
                <td>{u.availableFrom ? date(u.availableFrom) : "Now"}</td>
                <td>
                  {u.listed ? (
                    <a href={`/homes/${u.id}`} target="_blank" rel="noreferrer">
                      Listed ↗
                    </a>
                  ) : u.offline ? (
                    <span className="muted">Offline</span>
                  ) : (
                    <span className="muted">Not listed</span>
                  )}
                </td>
                {canEdit && (
                  <td className="actions-cell">
                    <button
                      className="button small"
                      disabled={advert.isPending || u.offline || (!u.listed && (!type || u.marketRent == null))}
                      title={
                        u.offline ? "The unit is offline" : !type ? "Set the property type first" : u.marketRent == null ? "Set the unit's market rent first" : undefined
                      }
                      onClick={() =>
                        advert.mutate({
                          unitId: u.id,
                          advert: { listed: !u.listed, availableFrom: u.availableFrom, description: u.description },
                        })
                      }
                    >
                      {u.listed ? "Unlist" : "List"}
                    </button>
                    <button className="button small" onClick={() => setEditing(u.id)}>
                      Advert
                    </button>
                  </td>
                )}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </>
  );
}

function AdvertForm({
  propertyId,
  unit,
  saving,
  onSave,
  onCancel,
}: {
  propertyId: string;
  unit: Unit;
  saving: boolean;
  onSave: (a: { listed: boolean; availableFrom: string | null; description: string | null }) => void;
  onCancel: () => void;
}) {
  const [availableFrom, setAvailableFrom] = useState(unit.availableFrom ?? "");
  const [description, setDescription] = useState(unit.description ?? "");
  const [ask, setAsk] = useState("");
  const assistant = useAssistant();
  const write = useWriteAdvert(propertyId, unit.id);
  const wording = useCheckWording("LISTING");
  // Saving checks the wording first; with problems found, a second Save goes ahead anyway
  const [checkedText, setCheckedText] = useState<string>();
  const draft = write.data;
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const text = description.trim();
        if (text && text !== (unit.description ?? "").trim() && checkedText !== text) {
          setCheckedText(text);
          wording.mutate(text, {
            onSuccess: (c) => {
              if (c.findings.length === 0) onSave({ listed: unit.listed, availableFrom: availableFrom || null, description: text });
            },
            onError: () => onSave({ listed: unit.listed, availableFrom: availableFrom || null, description: text }),
          });
          return;
        }
        onSave({ listed: unit.listed, availableFrom: availableFrom || null, description: text || null });
      }}
    >
      <strong>Advert for {unit.label}</strong>
      <label>
        Available from{" "}
        <input type="date" value={availableFrom} onChange={(e) => setAvailableFrom(e.target.value)} />
      </label>
      <label className="stack">
        Description
        <textarea
          rows={4}
          maxLength={5000}
          value={description}
          placeholder="What makes this home good to live in"
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      {assistant.data?.enabled && (
        <div className="panel stack assist">
          <div className="row">
            <input
              aria-label="What to change"
              placeholder="Anything to mention or change? (optional)"
              maxLength={300}
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
            />
            <button
              type="button"
              className="button small"
              disabled={write.isPending}
              onClick={() => write.mutate(ask, { onSuccess: (d) => setDescription(d.description) })}
            >
              {write.isPending ? "Writing…" : description.trim() ? "Rewrite with the assistant" : "Write with the assistant"}
            </button>
          </div>
          <p className="muted small">Written from the listing's facts and photos. Read it before you save: you publish it.</p>
          {write.isError && <ErrorBox error={write.error} />}
          {draft && (
            <div className="stack small" role="status">
              {draft.flagged.length > 0 && (
                <p className="owed">
                  Check these words: adverts must describe the home, not who should live there ({draft.flagged.join(", ")}).
                </p>
              )}
              {draft.highlights.length > 0 && <p>Highlights: {draft.highlights.join(" · ")}</p>}
              {draft.notes.length > 0 && <p className="muted">Would help: {draft.notes.join(" ")}</p>}
            </div>
          )}
        </div>
      )}
      {wording.data && checkedText === description.trim() && <WordingFindings check={wording.data} />}
      <div className="row">
        <button className="button primary small" disabled={saving || wording.isPending}>
          {wording.isPending
            ? "Checking wording…"
            : wording.data?.findings.length && checkedText === description.trim()
              ? "Save anyway"
              : "Save advert"}
        </button>
        <button type="button" className="button small" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Details({ propertyId, canEdit }: { propertyId: string; canEdit: boolean }) {
  const extras = useListingExtras(propertyId);
  const save = useSaveListingDetails(propertyId);
  const [draft, setDraft] = useState<ListingDetails | null>(null);
  if (extras.isPending) return <Loading />;
  if (extras.isError) return <ErrorBox error={extras.error} />;
  const d = extras.data.details;

  if (!draft) {
    return (
      <>
        <h3>
          Amenities and policies
          {canEdit && (
            <button className="button small" onClick={() => setDraft({ ...d })}>
              Edit
            </button>
          )}
        </h3>
        {d.amenities.length ? (
          <p>{d.amenities.map(label).join(" · ")}</p>
        ) : (
          <Empty>No amenities set.</Empty>
        )}
        <p className="small">
          Pets: {petsText(d.pets)} · Smoking: {d.smokingAllowed ? "allowed" : "not allowed"} · Utilities included:{" "}
          {d.utilitiesIncluded.length ? d.utilitiesIncluded.map(label).join(", ") : "none"}
        </p>
      </>
    );
  }
  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(draft, { onSuccess: () => setDraft(null) });
      }}
    >
      <h3>Amenities and policies</h3>
      <fieldset className="checks">
        <legend>Amenities</legend>
        {AMENITIES.map((a) => (
          <label key={a}>
            <input
              type="checkbox"
              checked={draft.amenities.includes(a)}
              onChange={() => setDraft({ ...draft, amenities: toggle(draft.amenities, a) })}
            />{" "}
            {label(a)}
          </label>
        ))}
      </fieldset>
      <fieldset className="checks">
        <legend>Utilities included in the rent</legend>
        {UTILITIES.map((u) => (
          <label key={u}>
            <input
              type="checkbox"
              checked={draft.utilitiesIncluded.includes(u)}
              onChange={() => setDraft({ ...draft, utilitiesIncluded: toggle(draft.utilitiesIncluded, u) })}
            />{" "}
            {label(u)}
          </label>
        ))}
      </fieldset>
      <div className="row">
        <label>
          Pets{" "}
          <select value={draft.pets} onChange={(e) => setDraft({ ...draft, pets: e.target.value as Pets })}>
            {(["NONE", "CATS", "DOGS", "CATS_AND_DOGS"] as const).map((p) => (
              <option key={p} value={p}>
                {petsText(p)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={draft.smokingAllowed}
            onChange={(e) => setDraft({ ...draft, smokingAllowed: e.target.checked })}
          />{" "}
          Smoking allowed
        </label>
      </div>
      {save.isError && <ErrorBox error={save.error} />}
      <div className="row">
        <button className="button primary small" disabled={save.isPending}>
          Save
        </button>
        <button type="button" className="button small" onClick={() => setDraft(null)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function petsText(p: Pets): string {
  return { NONE: "No pets", CATS: "Cats allowed", DOGS: "Dogs allowed", CATS_AND_DOGS: "Cats and dogs allowed" }[p];
}

/**
 * The gallery: files are uploaded to the property first (scanned, photos resized), then arranged
 * here. Saving sends the whole gallery in its order.
 */
function Gallery({ propertyId, units, canEdit }: { propertyId: string; units: Unit[]; canEdit: boolean }) {
  const extras = useListingExtras(propertyId);
  const documents = useDocuments("PROPERTY", propertyId);
  const save = useSaveGallery(propertyId);
  const assistant = useAssistant();
  const cover = usePickCover(propertyId);
  const uploads = {
    PHOTO: useUpload("PROPERTY", propertyId, "PHOTO"),
    VIDEO: useUpload("PROPERTY", propertyId, "VIDEO"),
    FLOOR_PLAN: useUpload("PROPERTY", propertyId, "FLOOR_PLAN"),
  };
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  // Files uploaded here join the gallery once they are ready
  const [pending, setPending] = useState<string[]>([]);

  const saved = extras.data?.media;
  useEffect(() => {
    if (saved && items === null) setItems(saved);
  }, [saved, items]);

  const docs = new Map((documents.data ?? []).map((d) => [d.id, d]));
  useEffect(() => {
    if (!items || pending.length === 0) return;
    const ready = pending.filter((id) => docs.get(id)?.status === "AVAILABLE");
    const failed = pending.filter((id) => ["REJECTED", "EXPIRED"].includes(docs.get(id)?.status ?? ""));
    if (ready.length === 0 && failed.length === 0) return;
    setItems([
      ...items,
      ...ready.map((id) => ({ documentId: id, unitId: null, kind: kindOf(docs.get(id)!), caption: null })),
    ]);
    setPending(pending.filter((id) => !ready.includes(id) && !failed.includes(id)));
  }, [documents.data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (extras.isPending || !items) return <Loading what="the gallery" />;
  if (extras.isError) return <ErrorBox error={extras.error} />;

  const dirty = JSON.stringify(items) !== JSON.stringify(saved ?? []);
  const unused = (documents.data ?? []).filter(
    (d) =>
      ["PHOTO", "VIDEO", "FLOOR_PLAN"].includes(d.kind) &&
      d.status === "AVAILABLE" &&
      !items.some((i) => i.documentId === d.id) &&
      !pending.includes(d.id),
  );
  const move = (i: number, by: number) => {
    const next = [...items];
    const [it] = next.splice(i, 1);
    next.splice(i + by, 0, it!);
    setItems(next);
  };
  const busy = Object.values(uploads).some((u) => u.isPending);
  const photos = items.filter((i) => i.kind === "PHOTO").length;
  /** The suggested cover first; empty captions filled in. The manager still saves. */
  const suggestCover = () =>
    cover.mutate(undefined, {
      onSuccess: (pick) => {
        const caption = new Map(pick.captions.map((c) => [c.documentId, c.caption]));
        const withCaptions = items.map((it) => (it.caption?.trim() ? it : { ...it, caption: caption.get(it.documentId) ?? it.caption }));
        const chosen = withCaptions.find((it) => it.documentId === pick.documentId);
        setItems(chosen ? [chosen, ...withCaptions.filter((it) => it !== chosen)] : withCaptions);
      },
    });
  const uploadError = Object.values(uploads).find((u) => u.isError)?.error;

  return (
    <>
      <h3>Photos, videos and floor plans</h3>
      <p className="muted small">The first photo is the cover in search results. Up to 60 items.</p>
      {canEdit && assistant.data?.enabled && photos >= 2 && (
        <div className="row">
          <button
            type="button"
            className="button small"
            disabled={cover.isPending || dirty}
            title={dirty ? "Save the gallery first" : undefined}
            onClick={suggestCover}
          >
            {cover.isPending ? "Looking at the photos…" : "Suggest a cover and captions"}
          </button>
          {cover.data && !cover.isPending && (
            <span className="muted small" role="status">
              Cover suggested{cover.data.reason ? `: ${cover.data.reason}` : ""} Save the gallery to keep it.
            </span>
          )}
        </div>
      )}
      {cover.isError && <ErrorBox error={cover.error} />}
      {canEdit && assistant.data?.enabled && photos >= 1 && (
        <PhotoCoach
          propertyId={propertyId}
          names={new Map([...docs].map(([id, d]) => [id, d.fileName]))}
          blocked={dirty}
          onOrder={(order) => {
            // The photos in the suggested order, in the places photos had; videos and plans stay where they are
            const rank = new Map(order.map((id, i) => [id, i]));
            const sorted = items
              .filter((it) => it.kind === "PHOTO")
              .sort((a, b) => (rank.get(a.documentId) ?? order.length) - (rank.get(b.documentId) ?? order.length));
            setItems(items.map((it) => (it.kind === "PHOTO" ? sorted.shift()! : it)));
          }}
        />
      )}
      {items.length === 0 && <Empty>Nothing in the gallery yet.</Empty>}
      <ol className="gallery-editor">
        {items.map((item, i) => (
          <li key={item.documentId}>
            <Thumb doc={docs.get(item.documentId)} kind={item.kind} />
            <div className="stack">
              <span className="muted small">
                {label(item.kind)}
                {i === 0 && item.kind === "PHOTO" && " · cover"}
              </span>
              {canEdit ? (
                <>
                  <input
                    aria-label={`Caption ${i + 1}`}
                    placeholder="Caption"
                    maxLength={200}
                    value={item.caption ?? ""}
                    onChange={(e) => setItems(items.map((it, j) => (j === i ? { ...it, caption: e.target.value } : it)))}
                  />
                  {units.length > 1 && (
                    <select
                      aria-label={`Shown with ${i + 1}`}
                      value={item.unitId ?? ""}
                      onChange={(e) =>
                        setItems(items.map((it, j) => (j === i ? { ...it, unitId: e.target.value || null } : it)))
                      }
                    >
                      <option value="">Every unit</option>
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          Only {u.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="row">
                    <button type="button" className="button small" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move earlier">
                      ↑
                    </button>
                    <button
                      type="button"
                      className="button small"
                      disabled={i === items.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label="Move later"
                    >
                      ↓
                    </button>
                    <button type="button" className="button small" onClick={() => setItems(items.filter((_, j) => j !== i))}>
                      Remove
                    </button>
                  </div>
                </>
              ) : (
                item.caption && <span>{item.caption}</span>
              )}
            </div>
          </li>
        ))}
      </ol>
      {pending.length > 0 && <p className="muted small">Checking {pending.length} upload{pending.length > 1 ? "s" : ""}…</p>}
      {canEdit && (
        <>
          {unused.length > 0 && (
            <p className="small">
              Uploaded but not shown:{" "}
              {unused.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="button small"
                  onClick={() => setItems([...items, { documentId: d.id, unitId: null, kind: kindOf(d), caption: null }])}
                >
                  + {d.fileName}
                </button>
              ))}
            </p>
          )}
          <div className="row">
            {(Object.keys(uploads) as MediaKind[]).map((kind) => (
              <label key={kind} className="button small">
                Add {kind === "PHOTO" ? "photos" : kind === "VIDEO" ? "a video" : "a floor plan"}
                <input
                  type="file"
                  hidden
                  accept={ACCEPT[kind]}
                  multiple={kind === "PHOTO"}
                  disabled={busy}
                  onChange={async (e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    for (const file of files) {
                      const doc = await uploads[kind].mutateAsync(file).catch(() => undefined);
                      if (doc) setPending((p) => [...p, doc.id]);
                    }
                  }}
                />
              </label>
            ))}
            {busy && <span className="muted small">Uploading…</span>}
          </div>
          {uploadError && <ErrorBox error={uploadError} />}
          {save.isError && <ErrorBox error={save.error} />}
          {dirty && (
            <div className="row">
              <button className="button primary small" disabled={save.isPending} onClick={() => save.mutate(items, { onSuccess: (x) => setItems(x.media) })}>
                {save.isPending ? "Saving…" : "Save gallery"}
              </button>
              <button className="button small" onClick={() => setItems(saved ?? [])}>
                Undo changes
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function kindOf(d: DocumentView): MediaKind {
  return d.kind === "VIDEO" ? "VIDEO" : d.kind === "FLOOR_PLAN" ? "FLOOR_PLAN" : "PHOTO";
}

function Thumb({ doc, kind }: { doc: DocumentView | undefined; kind: MediaKind }) {
  // A photo, or a video with a still from it
  const image = !!doc && doc.status === "AVAILABLE" && (doc.contentType.startsWith("image/") || doc.renditions.includes("thumb"));
  const link = useDownloadLink(doc?.id ?? "", "thumb", image);
  if (image && link.data) {
    return (
      <span className="thumb-wrap">
        <img className="thumb" src={link.data.url} alt={doc.fileName} loading="lazy" />
        {kind === "VIDEO" && <span className="play" aria-hidden="true">▶</span>}
      </span>
    );
  }
  return <div className="thumb placeholder">{kind === "VIDEO" ? "▶ Video" : kind === "FLOOR_PLAN" ? "Floor plan" : "Photo"}</div>;
}
