import { useState } from "react";
import { useDocuments, useDownloadLink, useRate, useRating, useUpload } from "../api/queries";
import type { DocumentView, WorkOrder } from "../api/types";
import { Empty, ErrorBox } from "../components/ui";
import { dateTime } from "../lib/format";

const IMAGE_TYPES = "image/jpeg,image/png,image/heic,image/heif,image/webp";

/** The photos on a service request; staff can add more. */
export function RequestPhotos({ requestId, canAdd }: { requestId: string; canAdd: boolean }) {
  const documents = useDocuments("SERVICE_REQUEST", requestId);
  const upload = useUpload("SERVICE_REQUEST", requestId, "PHOTO");
  const photos = (documents.data ?? []).filter(
    (d) => d.kind === "PHOTO" && (d.status === "AVAILABLE" || d.status === "PROCESSING"),
  );

  return (
    <section className="panel">
      <h2>Photos</h2>
      {documents.isError && <ErrorBox error={documents.error} />}
      {upload.isError && <ErrorBox error={upload.error} />}
      {documents.data && photos.length === 0 && <Empty>No photos.</Empty>}
      {photos.length > 0 && (
        <div className="photos">
          {photos.map((p) => (
            <Photo key={p.id} photo={p} />
          ))}
        </div>
      )}
      {canAdd && (
        <label className="button small">
          {upload.isPending ? "Uploading…" : "Add photos"}
          <input
            type="file"
            accept={IMAGE_TYPES}
            multiple
            hidden
            disabled={upload.isPending}
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              for (const file of files) await upload.mutateAsync(file).catch(() => undefined);
            }}
          />
        </label>
      )}
    </section>
  );
}

function Photo({ photo }: { photo: DocumentView }) {
  const ready = photo.status === "AVAILABLE";
  const thumb = useDownloadLink(photo.id, "thumb", ready);
  const full = useDownloadLink(photo.id, "display", ready);
  if (!ready) {
    return (
      <div className="photo placeholder" title={photo.fileName}>
        <span className="muted small">Checking…</span>
      </div>
    );
  }
  if (!thumb.data) return <div className="photo placeholder" aria-label={photo.fileName} />;
  return (
    <a
      className="photo"
      href={full.data?.url ?? thumb.data.url}
      target="_blank"
      rel="noreferrer"
      title={`${photo.fileName} · ${dateTime(photo.createdAt)}`}
    >
      <img src={thumb.data.url} alt={photo.fileName} loading="lazy" />
    </a>
  );
}

export function Stars({ value }: { value: number }) {
  return (
    <span className="stars" aria-label={`${value} of 5 stars`}>
      {"★".repeat(value)}
      <span className="muted">{"★".repeat(5 - value)}</span>
    </span>
  );
}

/** A completed job's rating; managers can rate one nobody has rated. */
export function JobRating({ order, canRate }: { order: WorkOrder; canRate: boolean }) {
  const done = order.status === "COMPLETED";
  const rating = useRating(order.id, done);
  const rate = useRate(order.id);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");

  if (!done || rating.isPending) return null;
  if (rating.isError) return <ErrorBox error={rating.error} />;
  if (rating.data) {
    return (
      <div className="small">
        <Stars value={rating.data.stars} />
        {rating.data.comment && <div className="muted">“{rating.data.comment}”</div>}
      </div>
    );
  }
  if (!canRate) return <div className="muted small">Not rated yet</div>;
  return (
    <form
      className="rate"
      onSubmit={(e) => {
        e.preventDefault();
        if (stars > 0) rate.mutate({ stars, comment });
      }}
    >
      <span role="radiogroup" aria-label="Stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={stars === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className={`star ${n <= stars ? "on" : ""}`}
            onClick={() => setStars(n)}
          >
            ★
          </button>
        ))}
      </span>
      <input placeholder="Comment (optional)" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
      <button className="button small primary" disabled={stars === 0 || rate.isPending}>
        Rate
      </button>
      {rate.isError && <ErrorBox error={rate.error} />}
    </form>
  );
}
