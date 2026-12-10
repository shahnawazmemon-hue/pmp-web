import type { ReactNode } from "react";
import { useMembers } from "../api/edits";
import type { Member } from "../api/types";

/** A labelled control, with an optional hint under it. */
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** Up to 15 digits and 2 decimals, as the API takes money. */
export const MONEY = /^\d{1,15}(\.\d{1,2})?$/;

/** A number from a text input, or undefined when blank or not a number. */
export function numberOrUndefined(text: string): number | undefined {
  if (text.trim() === "") return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : undefined;
}

/** Every IANA time zone the browser knows, this browser's first. */
export function timeZones(): string[] {
  const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [own];
  return [own, ...all.filter((z) => z !== own)];
}

/** A link that finds an address on OpenStreetMap, where right-click "Show address" gives its coordinates. */
export function MapLink({ address }: { address: string }) {
  if (!address.trim()) return null;
  return (
    <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer">
      Find on OpenStreetMap
    </a>
  );
}

/**
 * Someone in the organization, picked by email: tenants for a lease, the account a vendor signs in
 * with. People join by invitation (Team), so only members can be picked.
 */
export function MemberSelect({
  value,
  onChange,
  label,
  exclude = [],
  allowNone,
}: {
  value: string;
  onChange: (member: Member | null) => void;
  label: string;
  exclude?: string[];
  allowNone?: string;
}) {
  const members = useMembers();
  const list = (members.data ?? [])
    .filter((m) => !exclude.includes(m.subject) || m.subject === value)
    .sort((a, b) => (a.email ?? a.subject).localeCompare(b.email ?? b.subject));
  return (
    <select
      aria-label={label}
      value={value}
      disabled={members.isPending}
      onChange={(e) => onChange(list.find((m) => m.subject === e.target.value) ?? null)}
    >
      <option value="">{members.isPending ? "Loading people…" : (allowNone ?? "Choose someone")}</option>
      {list.map((m) => (
        <option key={m.subject} value={m.subject}>
          {m.email ?? m.subject}
          {m.role !== "MEMBER" ? ` (${m.role.toLowerCase()})` : ""}
        </option>
      ))}
    </select>
  );
}
