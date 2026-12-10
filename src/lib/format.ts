// Display helpers. Amounts from the API are plain numbers in a stated currency.

const moneyFormats = new Map<string, Intl.NumberFormat>();

export function money(amount: number | null | undefined, currency: string | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  const code = currency ?? "USD";
  let format = moneyFormats.get(code);
  if (!format) {
    try {
      format = new Intl.NumberFormat("en-US", { style: "currency", currency: code });
    } catch {
      format = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    moneyFormats.set(code, format);
  }
  return format.format(amount);
}

/** "2027-03-01" -> "Mar 1, 2027", read as a calendar date (never shifted by the time zone). */
export function date(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? iso : at.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

/** Today as yyyy-mm-dd in the browser's time zone. */
export function today(now: Date = new Date()): string {
  return isoDate(now);
}

export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function firstOfMonth(now: Date = new Date()): string {
  return isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
}

export function firstOfYear(now: Date = new Date()): string {
  return isoDate(new Date(now.getFullYear(), 0, 1));
}

/** "PENDING_APPROVAL" -> "Pending approval" */
export function label(constant: string | null | undefined): string {
  if (!constant) return "—";
  const words = constant.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The first currency of an amounts-by-currency map, with its amount; one line per currency otherwise. */
export function moneyByCurrency(amounts: Record<string, number> | undefined): string {
  const entries = Object.entries(amounts ?? {});
  if (entries.length === 0) return money(0, "USD");
  return entries.map(([code, amount]) => money(amount, code)).join(" · ");
}
