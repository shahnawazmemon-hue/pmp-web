import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { Money } from "./types";

export type ScreeningCheck = "CREDIT" | "CRIMINAL" | "EVICTION" | "IDENTITY";
export type ScreeningStatus =
  | "AWAITING_APPLICANT"
  | "PAYMENT_FAILED"
  | "PAID"
  | "ORDERED"
  | "COMPLETE"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED";

export const CHECKS: { check: ScreeningCheck; label: string }[] = [
  { check: "CREDIT", label: "Credit report and score" },
  { check: "CRIMINAL", label: "Criminal convictions" },
  { check: "EVICTION", label: "Eviction records" },
  { check: "IDENTITY", label: "Identity check" },
];

export interface ScreeningSettings {
  fee: Money;
  checks: ScreeningCheck[];
  /** The screening service: "test" makes up sample reports. */
  provider: string;
  sample: boolean;
}

/** A screening as staff see it: how it came out, not the report. */
export interface Screening {
  id: string;
  applicationId: string;
  applicantName: string;
  listingTitle: string;
  checks: ScreeningCheck[];
  fee: Money;
  status: ScreeningStatus;
  requestedBy: string;
  requestedAt: string;
  expiresAt: string;
  consentedAt?: string;
  completedAt?: string;
  identityVerified?: boolean;
  creditScore?: number;
  evictions?: number;
  criminalRecords?: number;
  collections?: number;
  sample: boolean;
  failure?: string;
  adverseActionAt?: string;
  purged: boolean;
}

export interface ScreeningReport {
  screeningId: string;
  applicantName: string;
  provider: string;
  providerRef: string;
  providerContact: string;
  sample: boolean;
  completedAt: string;
  identity?: { verified: boolean; notes: string[] };
  credit?: {
    score?: number;
    scoreModel?: string;
    factors: string[];
    openAccounts: number;
    collections: number;
    collectionsOwed: Money;
    bankruptcies: number;
    latePayments24Months: number;
    monthlyDebt: Money;
    note?: string;
  };
  evictions?: { filedOn: string; court: string; plaintiff: string; amount?: Money; outcome: string }[];
  criminal?: {
    offenseOn: string;
    offense: string;
    severity: string;
    jurisdiction: string;
    disposition: string;
    dispositionOn?: string;
  }[];
}

export const STATUS_TEXT: Record<ScreeningStatus, string> = {
  AWAITING_APPLICANT: "Waiting for the applicant to agree",
  PAYMENT_FAILED: "The applicant's card was declined",
  PAID: "Paid; being ordered",
  ORDERED: "With the screening service",
  COMPLETE: "Complete",
  FAILED: "Could not be completed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired: the applicant did not complete it",
};

export function useScreeningSettings(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("screening", "settings"),
    queryFn: () => api.get<ScreeningSettings>("/v1/screening/settings"),
    enabled,
  });
}

export function useSaveScreeningSettings() {
  const api = useApi();
  const qc = useQueryClient();
  const key = useKey("screening", "settings");
  return useMutation({
    mutationFn: (body: { fee: number; currency: string; checks: ScreeningCheck[] }) =>
      api.put<ScreeningSettings>("/v1/screening/settings", body),
    onSuccess: (saved) => qc.setQueryData(key, saved),
  });
}

export function useScreenings(applicationId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("screening", "application", applicationId),
    queryFn: () => api.get<Screening[]>(`/v1/applications/${applicationId}/screenings`),
    refetchInterval: (q) => {
      const s = q.state.data?.[0]?.status;
      return s === "PAID" || s === "ORDERED" ? 5_000 : false;
    },
  });
}

export function useRequestScreening(applicationId: string) {
  const api = useApi();
  const qc = useQueryClient();
  const key = useKey("screening", "application", applicationId);
  return useMutation({
    mutationFn: () => api.post<Screening>(`/v1/applications/${applicationId}/screenings`),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
}

export function useCancelScreening(applicationId: string) {
  const api = useApi();
  const qc = useQueryClient();
  const key = useKey("screening", "application", applicationId);
  return useMutation({
    mutationFn: (id: string) => api.post<Screening>(`/v1/screenings/${id}/cancel`),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
}

/** Opening it is recorded with who opened it, so it is fetched only when asked for. */
export function useScreeningReport(id: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("screening", "report", id),
    queryFn: () => api.get<ScreeningReport>(`/v1/screenings/${id}/report`),
    enabled,
    staleTime: Infinity,
  });
}
