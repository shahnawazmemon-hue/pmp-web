import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import type { Provider, ProviderStatus } from "./types";

/** Whether the signed-in person reviews marketplace providers for the platform (by their verified email). */
export function useMarketplaceAdmin() {
  const api = useApi();
  return useQuery({
    queryKey: ["marketplace", "admin"],
    queryFn: () => api.get<{ admin: boolean }>("/v1/marketplace/admin"),
    staleTime: 10 * 60_000,
    select: (r) => r.admin,
  });
}

export function useProviders(status: ProviderStatus | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: ["marketplace", "providers", status ?? "all"],
    queryFn: () => api.get<Provider[]>("/v1/marketplace/providers", { status }),
    enabled,
  });
}

export type Review = { action: "verify"; note?: string } | { action: "reject" | "suspend"; reason: string };

/** The platform verifies, turns down or suspends a provider; the provider sees the note or reason. */
export function useReview(providerId: string) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (review: Review) =>
      api.post<Provider>(
        `/v1/marketplace/providers/${providerId}/${review.action}`,
        review.action === "verify" ? { note: review.note?.trim() || undefined } : { reason: review.reason.trim() },
      ),
    onSettled: () => void client.invalidateQueries({ queryKey: ["marketplace", "providers"] }),
  });
}
