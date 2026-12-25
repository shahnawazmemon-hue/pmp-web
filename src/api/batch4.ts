import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { HouseCategory, HouseCost, TaxYear } from "./house";
import type { Uuid } from "./types";

// ---- deadlines and notices ----

export type DeadlineKind = "RENEWAL_DECISION" | "LEASE_END" | "MOVE_OUT" | "DEPOSIT_STATEMENT" | "CUSTOM";

export interface Deadline {
  kind: DeadlineKind;
  due: string;
  title: string;
  detail?: string;
  leaseId?: Uuid;
  propertyId?: Uuid;
  address?: string;
  action: "DRAFT_RENEWAL" | "DEPOSIT_STATEMENT" | "MOVE_OUT_INSPECTION" | "NONE";
  customId?: Uuid;
}

export interface DeadlineSettings {
  renewalNoticeDays: number;
  depositReturnDays: number;
  entryNoticeHours: number;
}

export function useDeadlines(days: number) {
  const api = useApi();
  return useQuery({ queryKey: useKey("deadlines", days), queryFn: () => api.get<Deadline[]>("/v1/deadlines", { days: String(days) }) });
}

export function useDeadlineSettings() {
  const api = useApi();
  return useQuery({ queryKey: useKey("deadlines", "settings"), queryFn: () => api.get<DeadlineSettings>("/v1/deadlines/settings") });
}

function useInvalidate() {
  const client = useQueryClient();
  const key = useKey("deadlines");
  return () => void client.invalidateQueries({ queryKey: key });
}

export function useSaveDeadlineSettings() {
  const api = useApi();
  const done = useInvalidate();
  return useMutation({
    mutationFn: (s: DeadlineSettings) => api.put<DeadlineSettings>("/v1/deadlines/settings", s),
    onSuccess: done,
  });
}

export function useAddDeadline() {
  const api = useApi();
  const done = useInvalidate();
  return useMutation({
    mutationFn: (d: { title: string; dueOn: string; notes?: string }) => api.post<{ id: string }>("/v1/deadlines", d),
    onSuccess: done,
  });
}

export function useDeadlineDone() {
  const api = useApi();
  const done = useInvalidate();
  return useMutation({ mutationFn: (id: string) => api.post<void>(`/v1/deadlines/${id}/done`), onSuccess: done });
}

export type NoticeKind = "RENEWAL_OFFER" | "NON_RENEWAL" | "RENT_INCREASE" | "ENTRY";

export interface NoticeAsk {
  kind: NoticeKind;
  newRent?: string;
  effectiveOn?: string;
  entryOn?: string;
  entryWindow?: string;
  reason?: string;
}

export interface NoticeDraft {
  title: string;
  body: string;
  language: string;
  checks: string[];
}

export function useNoticeDraft(leaseId: string) {
  const api = useApi();
  return useMutation({ mutationFn: (a: NoticeAsk) => api.post<NoticeDraft>(`/v1/leases/${leaseId}/notice-draft`, a) });
}

// ---- house usage and tax pack ----

export interface Spike {
  costId: Uuid;
  category: HouseCategory;
  billDate: string;
  percentAbove: number;
  basis: "USAGE_PER_DAY" | "AMOUNT";
  now: number;
  usual: number;
  summary: string;
  whatToCheck: string[];
}

export interface Usage {
  category: HouseCategory;
  bills: HouseCost[];
  spikes: Spike[];
}

export function useHouseUsage() {
  const api = useApi();
  return useQuery({ queryKey: useKey("house", "usage"), queryFn: () => api.get<Usage[]>("/v1/house/usage") });
}

export function useTaxChecklist(year: number) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("house", "tax-checklist", year),
    queryFn: () => api.get<{ year: TaxYear; checklist: string[] }>(`/v1/house/tax-years/${year}/checklist`),
  });
}

// ---- search ----

export interface DocumentHit {
  documentId: Uuid;
  fileName: string;
  ownerType: "PROPERTY" | "LEASE" | "SERVICE_REQUEST" | "WORK_ORDER";
  ownerId: Uuid;
  summary?: string;
  snippet?: string;
}

export interface DocumentSearchResult {
  answer?: string;
  sources: DocumentHit[];
  hits: DocumentHit[];
}

export function useSearchDocuments() {
  const api = useApi();
  return useMutation({
    mutationFn: (question: string) => api.post<DocumentSearchResult>("/v1/assistant/search-documents", { question }),
  });
}
