import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { uploadAndWait, type Amount } from "./assistant";
import { useKey } from "./queries";
import type { Money } from "./types";

export type HouseCategory =
  | "UTILITIES" | "ELECTRICITY" | "GAS" | "WATER" | "SEWER_TRASH" | "INTERNET" | "PHONE" | "PROPERTY_TAX" | "MORTGAGE"
  | "INSURANCE" | "HOA" | "REPAIR" | "IMPROVEMENT" | "OTHER";
export type TaxTag = "PROPERTY_TAX" | "MORTGAGE_INTEREST" | "HOME_OFFICE" | "IMPROVEMENT" | "ENERGY_CREDIT" | "INSURANCE";
export type Every = "MONTHLY" | "QUARTERLY" | "TWICE_A_YEAR" | "YEARLY";

export const CATEGORIES: { value: HouseCategory; label: string; utility?: boolean }[] = [
  { value: "UTILITIES", label: "Several utilities on one bill", utility: true },
  { value: "ELECTRICITY", label: "Electricity", utility: true },
  { value: "GAS", label: "Gas", utility: true },
  { value: "WATER", label: "Water", utility: true },
  { value: "SEWER_TRASH", label: "Sewer and trash", utility: true },
  { value: "INTERNET", label: "Internet", utility: true },
  { value: "PHONE", label: "Phone", utility: true },
  { value: "PROPERTY_TAX", label: "Property tax" },
  { value: "MORTGAGE", label: "Mortgage" },
  { value: "INSURANCE", label: "Home insurance" },
  { value: "HOA", label: "HOA dues" },
  { value: "REPAIR", label: "Repair" },
  { value: "IMPROVEMENT", label: "Improvement" },
  { value: "OTHER", label: "Other" },
];

export const TAX_TAGS: { value: TaxTag; label: string }[] = [
  { value: "PROPERTY_TAX", label: "Property tax" },
  { value: "MORTGAGE_INTEREST", label: "Mortgage interest" },
  { value: "HOME_OFFICE", label: "Home office" },
  { value: "IMPROVEMENT", label: "Improvement (cost basis)" },
  { value: "ENERGY_CREDIT", label: "Energy credit" },
  { value: "INSURANCE", label: "Insurance" },
];

export const EVERY: { value: Every; label: string }[] = [
  { value: "MONTHLY", label: "Every month" },
  { value: "QUARTERLY", label: "Every 3 months" },
  { value: "TWICE_A_YEAR", label: "Twice a year" },
  { value: "YEARLY", label: "Every year" },
];

/** What may be a part of a combined bill (a city's, for electricity, water, sewer and refuse). */
export const PART_CATEGORIES = CATEGORIES.filter((c) => c.utility && c.value !== "UTILITIES");

/** One utility's share of a combined bill, with its own use when the bill gives it. */
export interface BillPart {
  category: HouseCategory;
  amount: number;
  usage?: number | null;
  usageUnit?: string | null;
}

export const categoryLabel = (c: HouseCategory) => CATEGORIES.find((x) => x.value === c)?.label ?? c;
export const tagLabel = (t: TaxTag) => TAX_TAGS.find((x) => x.value === t)?.label ?? t;

export interface HouseCost {
  id: string;
  propertyId: string;
  category: HouseCategory;
  payee: string;
  description?: string;
  amount: Money;
  billDate: string;
  dueOn?: string;
  paidOn?: string;
  periodStart?: string;
  periodEnd?: string;
  usage?: number;
  usageUnit?: string;
  taxTag?: TaxTag;
  taxAmount?: number;
  taxYear: number;
  documentId?: string;
  recurringId?: string;
  workOrderId?: string;
  source: "TYPED" | "READ" | "REMINDER" | "REPAIR";
  /** For several utilities on one bill: what each came to. */
  parts?: BillPart[];
}

export interface CostInput {
  category: HouseCategory;
  payee: string;
  description?: string;
  amount: number;
  currency: string;
  billDate: string;
  dueOn?: string;
  paidOn?: string;
  periodStart?: string;
  periodEnd?: string;
  usage?: number;
  usageUnit?: string;
  taxTag?: TaxTag;
  taxAmount?: number;
  documentId?: string;
  read?: boolean;
  parts?: BillPart[];
}

export interface Recurring {
  id: string;
  category: HouseCategory;
  payee: string;
  amount?: Money;
  every: Every;
  nextDue: string;
  remindDays: number;
  taxTag?: TaxTag;
  active: boolean;
}

/** One month ("2026-12"); a combined bill counts under each of its utilities, its fees under UTILITIES. */
export interface HouseMonth {
  month: string;
  byCategory: Partial<Record<HouseCategory, number>>;
}

/** An idea; `low` and `high` a year, or neither when the bills can't say. */
export interface SavingIdea {
  title: string;
  detail: string;
  low?: number;
  high?: number;
  source?: string;
  sourceUrl?: string;
}

export interface HouseInsights {
  currency: string;
  /** The last 24, oldest first */
  months: HouseMonth[];
  trends: { kind: HouseCategory | "ALL_UTILITIES"; recent: number; before: number; percent: number; against: "LAST_YEAR" | "EARLIER"; summary: string }[];
  savings: { low?: number; high?: number; ideas: SavingIdea[]; needs: string[] };
}

export interface HouseSummary {
  currency: string;
  thisMonth: number;
  thisYear: number;
  utilitiesThisYear: number;
  months: HouseMonth[];
  dueSoon: { costId?: string; recurringId?: string; category: HouseCategory; payee: string; amount?: Money; dueOn?: string }[];
  unpaid: number;
}

export interface TaxYear {
  year: number;
  currency: string;
  byTag: Partial<Record<TaxTag, number>>;
  improvementsToDate: number;
  items: HouseCost[];
}

/** What a bill says, read by the assistant; the person checks it before it is saved. */
export interface HouseBillDraft {
  payee?: string;
  category?: HouseCategory;
  total?: Amount;
  billDate?: string;
  dueDate?: string;
  periodStart?: string;
  periodEnd?: string;
  usage?: number;
  usageUnit?: string;
  accountEnding?: string;
  taxPart?: Amount;
  parts?: BillPart[];
  notes: string[];
  model: string;
}

export interface Pro {
  providerId: string;
  businessName: string;
  trades: string[];
  distanceKm: number;
  rating?: number;
  ratingCount: number;
  licensed: boolean;
  insured: boolean;
  vendorId?: string;
}

export function useHouseSummary(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: useKey("house", "summary"), queryFn: () => api.get<HouseSummary>("/v1/house/summary"), enabled });
}

/** Two years by month, how each utility is moving, and where money could be saved. */
export function useHouseInsights() {
  const api = useApi();
  return useQuery({ queryKey: useKey("house", "insights"), queryFn: () => api.get<HouseInsights>("/v1/house/insights") });
}

export function useHouseCosts(filter: { year?: number; category?: HouseCategory; unpaid?: boolean }) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("house", "costs", filter),
    queryFn: () =>
      api.get<HouseCost[]>("/v1/house/costs", {
        year: filter.year === undefined ? undefined : String(filter.year),
        category: filter.category,
        unpaid: filter.unpaid === undefined ? undefined : String(filter.unpaid),
      }),
  });
}

function useInvalidateHouse() {
  const qc = useQueryClient();
  const key = useKey("house");
  return () => qc.invalidateQueries({ queryKey: key });
}

export function useSaveCost() {
  const api = useApi();
  const done = useInvalidateHouse();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: CostInput }) =>
      id ? api.put<HouseCost>(`/v1/house/costs/${id}`, input) : api.post<HouseCost>("/v1/house/costs", input),
    onSuccess: done,
  });
}

export function useMarkPaid() {
  const api = useApi();
  const done = useInvalidateHouse();
  return useMutation({ mutationFn: (c: string | { id: string; paidOn: string }) =>
      typeof c === "string"
        ? api.post<HouseCost>(`/v1/house/costs/${c}/paid`, {})
        : api.post<HouseCost>(`/v1/house/costs/${c.id}/paid`, { paidOn: c.paidOn }),
    onSuccess: done });
}

export function useDeleteCost() {
  const api = useApi();
  const done = useInvalidateHouse();
  return useMutation({ mutationFn: (id: string) => api.delete(`/v1/house/costs/${id}`), onSuccess: done });
}

export function useRecurring() {
  const api = useApi();
  return useQuery({ queryKey: useKey("house", "recurring"), queryFn: () => api.get<Recurring[]>("/v1/house/recurring") });
}

export function useSaveRecurring() {
  const api = useApi();
  const done = useInvalidateHouse();
  return useMutation({
    mutationFn: (input: Omit<Recurring, "id" | "active" | "amount"> & { amount?: number; currency: string }) =>
      api.post<Recurring>("/v1/house/recurring", input),
    onSuccess: done,
  });
}

export function useStopRecurring() {
  const api = useApi();
  const done = useInvalidateHouse();
  return useMutation({ mutationFn: (id: string) => api.post<Recurring>(`/v1/house/recurring/${id}/stop`), onSuccess: done });
}

export function useTaxYear(year: number) {
  const api = useApi();
  return useQuery({ queryKey: useKey("house", "tax", year), queryFn: () => api.get<TaxYear>(`/v1/house/tax-years/${year}`) });
}

/** A bill attached to the house and read into a draft for the cost form. */
export function useReadHouseBill(houseId: string, wait?: number) {
  const api = useApi();
  return useMutation({
    mutationFn: async (file: File) => {
      const doc = await uploadAndWait(api, "PROPERTY", houseId, "RECEIPT", file, wait);
      return { documentId: doc.id, draft: await api.post<HouseBillDraft>("/v1/assistant/read-house-bill", { documentId: doc.id }) };
    },
  });
}

/** Only what each utility came to, from a combined bill already kept with the house. */
export function useReadBillParts() {
  const api = useApi();
  return useMutation({
    mutationFn: (documentId: string) => api.post<{ parts: BillPart[]; notes: string[] }>("/v1/assistant/read-bill-parts", { documentId }),
  });
}

/** A receipt kept with a cost, without reading it. */
export function useAttachReceipt(houseId: string, wait?: number) {
  const api = useApi();
  return useMutation({ mutationFn: (file: File) => uploadAndWait(api, "PROPERTY", houseId, "RECEIPT", file, wait) });
}

export function usePros(trade: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("house", "pros", trade),
    queryFn: () => api.get<Pro[]>("/v1/house/pros", { trade }),
    enabled: !!trade,
  });
}

export function useAddPro() {
  const api = useApi();
  const qc = useQueryClient();
  const key = useKey("house", "pros");
  return useMutation({
    mutationFn: (providerId: string) => api.post<Pro>(`/v1/house/pros/${providerId}/add`),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
}
