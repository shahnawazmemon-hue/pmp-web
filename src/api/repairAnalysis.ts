import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "./client";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { Uuid } from "./types";

export type AnalysisHeadline = "FINE" | "NOT_SHOWN_YET" | "KEEPS_COMING_BACK" | "QUESTION";
export type AnalysisPrice = "FAIR" | "HIGH" | "VERY_HIGH" | "UNUSUALLY_LOW" | "ABOVE_QUOTE" | "ABOVE_LIMIT" | "UNKNOWN" | "NO_INVOICE";

/** A finished repair, looked at for its landlord. Advice: it approves, pays and refuses nothing. */
export interface RepairAnalysis {
  requestId: Uuid;
  workOrderId: Uuid;
  propertyId: Uuid;
  title: string;
  trade: string;
  headline: AnalysisHeadline;
  summary?: string | null;
  advice?: string | null;
  ask?: string | null;
  price: {
    verdict: AnalysisPrice;
    note: string;
    billed?: number | null;
    currency?: string | null;
    estimateLow?: number | null;
    estimateHigh?: number | null;
  };
  /** No verdict when the photos could not be compared. */
  photos: { verdict?: "LOOKS_DONE" | "UNCLEAR" | "NOT_SHOWN" | "NO_PHOTOS" | null; findings: string[]; before: number; after: number };
  history: { count: number; spent: number };
  hoursToFix?: number | null;
  model?: string | null;
  analysedAt: string;
}

/** The repair's analysis; null while there is none, or when it isn't this person's to read (a tenant, a vendor). */
export function useRepairAnalysis(requestId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("repair-analysis", requestId),
    enabled,
    queryFn: async () => {
      try {
        return (await api.get<RepairAnalysis | undefined>(`/v1/service-requests/${requestId}/analysis`)) ?? null;
      } catch (e) {
        if (e instanceof ApiError && (e.status === 403 || e.status === 404)) return null;
        throw e;
      }
    },
    // Made in the minute after the work is finished
    refetchInterval: (q) => (q.state.data === null && q.state.dataUpdateCount < 12 ? 10_000 : false),
  });
}

export function useAnalyseRepair(requestId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("repair-analysis", requestId);
  const list = useKey("repair-analyses");
  return useMutation({
    mutationFn: () => api.post<RepairAnalysis>(`/v1/service-requests/${requestId}/analysis`),
    onSuccess: (a) => {
      client.setQueryData(key, a);
      void client.invalidateQueries({ queryKey: list });
    },
  });
}

/** The latest ones: all of the organization's for staff, an owner's own properties for an owner. */
export function useRepairAnalyses(limit = 5) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("repair-analyses", limit),
    queryFn: () => api.get<RepairAnalysis[]>("/v1/repair-analyses", { limit }),
  });
}
