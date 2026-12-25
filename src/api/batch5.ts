import { useMutation, useQuery } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { InboxMessage } from "./inbox";
import type { Uuid } from "./types";

// ---- make-ready ----

export interface MakeReadyJob {
  step: number;
  trade: string;
  title: string;
  description?: string;
  room?: string;
  days: number;
  costLow?: number;
  costHigh?: number;
}

export interface MakeReadyPlan {
  leaseId: Uuid;
  jobs: MakeReadyJob[];
  daysVacant: number;
  currency: string;
  notes: string[];
  fromInspection: boolean;
}

export function useMakeReady(leaseId: string) {
  const api = useApi();
  return useMutation({ mutationFn: (notes?: string) => api.post<MakeReadyPlan>(`/v1/leases/${leaseId}/make-ready`, { notes }) });
}

export function useCreateMakeReadyRepairs(leaseId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (jobs: { trade: string; title: string; description?: string }[]) =>
      api.post<{ requestIds: Uuid[] }>(`/v1/leases/${leaseId}/make-ready/repairs`, { jobs }),
  });
}

// ---- repeat repairs ----

export interface RepeatRepair {
  propertyId: Uuid;
  unitId?: Uuid;
  place: string;
  category: string;
  problem: string;
  count: number;
  repairs: { id: Uuid; title: string; reportedAt: string; billed?: number }[];
  spent: number;
  currency: string;
  advice: string;
  replaceLow?: number;
  replaceHigh?: number;
}

export function useRepeatRepairs() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("insights", "repeat-repairs"),
    queryFn: () => api.get<RepeatRepair[]>("/v1/insights/repeat-repairs"),
    staleTime: 10 * 60_000,
  });
}

// ---- insurance claim ----

export interface ClaimSummary {
  requestId: Uuid;
  address: string;
  summary: string;
  timeline: string[];
  costs: { vendor: string; amount: number; currency: string }[];
  total: number;
  currency: string;
  photos: number;
  invoices: number;
  missing: string[];
}

export function useClaimSummary(requestId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("claim", requestId),
    queryFn: () => api.get<ClaimSummary>(`/v1/service-requests/${requestId}/claim-summary`),
    enabled,
  });
}

// ---- inbox triage ----

export type Urgency = "NOW" | "TODAY" | "THIS_WEEK" | "FYI";

export interface TriageItem {
  notification: InboxMessage;
  urgency: Urgency;
  topic: string;
  why?: string;
  draft?: string;
  replyTo?: string;
}

export function useInboxTriage(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("inbox", "triage"),
    queryFn: () => api.get<TriageItem[]>("/v1/inbox/triage"),
    enabled,
    staleTime: 60_000,
  });
}
