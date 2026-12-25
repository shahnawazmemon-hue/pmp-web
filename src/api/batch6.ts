import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { IsoInstant, Uuid } from "./types";

// ---- a bill explained ----

export interface BillExplanation {
  month: string;
  previousMonth?: string;
  currency: string;
  total: number;
  previousTotal?: number;
  change?: number;
  stillOwed: number;
  reasons: string[];
  answer: string;
  askManager: boolean;
  model?: string;
}

export function useExplainBill(leaseId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (b: { month?: string; question?: string }) => api.post<BillExplanation>("/v1/assistant/explain-bill", { leaseId, ...b }),
  });
}

// ---- welcome guide ----

export interface GuideSection {
  heading: string;
  text: string;
}

export interface WelcomeGuide {
  id: Uuid;
  propertyId: Uuid;
  unitId?: Uuid;
  sections: GuideSection[];
  published: boolean;
  publishedAt?: IsoInstant;
  updatedAt: IsoInstant;
}

export interface GuideDraft {
  sections: GuideSection[];
  missing: string[];
  rulesUsed: boolean;
  model?: string;
}

export function useWelcomeGuide(propertyId: string, unitId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("welcome-guide", propertyId, unitId),
    queryFn: async () =>
      (await api.get<WelcomeGuide | undefined>(`/v1/properties/${propertyId}/welcome-guide`, { unitId: unitId || undefined })) ?? null,
  });
}

export function useLeaseGuide(leaseId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("welcome-guide", "lease", leaseId),
    queryFn: async () => (await api.get<WelcomeGuide | undefined>(`/v1/leases/${leaseId}/welcome-guide`)) ?? null,
  });
}

export function useDraftGuide(propertyId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (b: { unitId?: string; notes?: string }) => api.post<GuideDraft>(`/v1/properties/${propertyId}/welcome-guide/draft`, b),
  });
}

export function useSaveGuide(propertyId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("welcome-guide");
  return useMutation({
    mutationFn: (b: { unitId?: string; sections: GuideSection[]; publish: boolean }) =>
      api.put<WelcomeGuide>(`/v1/properties/${propertyId}/welcome-guide`, b),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}

// ---- which vendor ----

export interface VendorAdvice {
  suggested?: Uuid;
  cheaper?: Uuid;
  currency: string;
  options: { vendorId: Uuid; name: string; reasons: string[]; typicalBill?: number; bills: number }[];
  why: string;
  model?: string;
}

export function useVendorAdvice(requestId: string) {
  const api = useApi();
  return useMutation({ mutationFn: () => api.get<VendorAdvice>(`/v1/service-requests/${requestId}/vendor-advice`) });
}

// ---- a lease from outside ----

export type LeaseVerdict = "OK" | "MISSING" | "UNUSUAL" | "DIFFERENT" | "NOT_CHECKED";

export interface LeaseReview {
  comparedWithTemplate: boolean;
  findings: { topic: string; label: string; verdict: LeaseVerdict; note?: string; quote?: string }[];
  toLookAt: number;
  notes: string[];
  model?: string;
}

export function useReviewLease() {
  const api = useApi();
  return useMutation({
    mutationFn: (b: { documentId: string; templateDocumentId?: string }) => api.post<LeaseReview>("/v1/assistant/review-lease", b),
  });
}

// ---- photo coaching ----

export interface PhotoCoaching {
  photos: { documentId: Uuid; room: string; issues: string[]; tip?: string; quality: number }[];
  missing: string[];
  order: Uuid[];
  leftOut: number;
}

export function useCoachPhotos(propertyId: string) {
  const api = useApi();
  return useMutation({ mutationFn: () => api.post<PhotoCoaching>("/v1/assistant/coach-photos", { propertyId }) });
}
