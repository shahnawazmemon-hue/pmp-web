import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import type { Pro } from "./house";
import { useKey } from "./queries";
import type { ServiceRequest, WorkOrder } from "./types";

function useRepairChanged(requestId: string) {
  const client = useQueryClient();
  const keys = [useKey("service-request", requestId), useKey("service-requests"), useKey("vendors"), useKey("house", "pros"), useKey("home")];
  return () => keys.forEach((queryKey) => void client.invalidateQueries({ queryKey }));
}

/** Sends the repair to a pro: one of the homeowner's own, or one from the marketplace (added to their own first). */
export function useSendToPro(requestId: string) {
  const api = useApi();
  const changed = useRepairChanged(requestId);
  return useMutation({
    mutationFn: async (to: { vendorId: string } | { providerId: string }) => {
      const vendorId = "vendorId" in to ? to.vendorId : (await api.post<Pro>(`/v1/house/pros/${to.providerId}/add`)).vendorId;
      return api.post<WorkOrder>(`/v1/service-requests/${requestId}/assign`, { vendorId });
    },
    onSettled: changed,
  });
}

/** To everyone nearby at once, their own pros first: the first to accept gets it. Answers how many were asked. */
export function useOfferNearby(requestId: string) {
  const api = useApi();
  const changed = useRepairChanged(requestId);
  return useMutation({
    mutationFn: () => api.post<{ offered: number }>(`/v1/service-requests/${requestId}/offer-nearby`),
    onSettled: changed,
  });
}

/** From whoever has the job and has not started. */
export function useTakeBack(requestId: string) {
  const api = useApi();
  const changed = useRepairChanged(requestId);
  return useMutation({
    mutationFn: (reason: string) => api.post<ServiceRequest>(`/v1/service-requests/${requestId}/take-back`, { reason }),
    onSettled: changed,
  });
}

/** Sorted without a job here. */
export function useCloseRepair(requestId: string) {
  const api = useApi();
  const changed = useRepairChanged(requestId);
  return useMutation({ mutationFn: () => api.post<ServiceRequest>(`/v1/service-requests/${requestId}/close`), onSettled: changed });
}
