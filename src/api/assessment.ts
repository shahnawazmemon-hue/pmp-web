import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "./client";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { IsoInstant, Money, Uuid } from "./types";

/** What the assistant made of a repair request's photos and words: a suggestion for the manager. */
export interface Assessment {
  requestId: Uuid;
  status: "PENDING" | "DONE" | "FAILED" | "OFF";
  trade?: string;
  urgency?: "EMERGENCY" | "URGENT" | "ROUTINE";
  summary?: string;
  likelyCause?: string;
  safety: string[];
  tenantAdvice?: string;
  costLow?: Money;
  costHigh?: Money;
  confidence?: "LOW" | "MEDIUM" | "HIGH";
  mediaCount: number;
  model?: string;
  error?: string;
  requestedAt: IsoInstant;
  finishedAt?: IsoInstant;
}

/** Null when nobody asked for one; looks again every few seconds while it is being made. */
export function useAssessment(requestId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("request", requestId, "assessment"),
    queryFn: async () => {
      try {
        return await api.get<Assessment>(`/v1/service-requests/${requestId}/assessment`);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
    refetchInterval: (query) => (query.state.data?.status === "PENDING" ? 3000 : false),
  });
}

export function useAssess(requestId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("request", requestId, "assessment");
  return useMutation({
    mutationFn: () => api.post<Assessment>(`/v1/service-requests/${requestId}/assessment`, {}),
    onSuccess: (a) => client.setQueryData(key, a),
  });
}
