import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { Charge, Lease, Money } from "./types";

// ---- the end of a lease, and the next one ----

export type LeaseStep =
  | { kind: "notice"; moveOutDate: string }
  | { kind: "renew"; endDate: string; monthlyRent?: string }
  | { kind: "end"; lastDay: string; reason?: string };

/** Notice to move out, a renewal (answers the new draft lease), or ending the lease. */
export function useLeaseStep(leaseId: string) {
  const api = useApi();
  const client = useQueryClient();
  const keys = [useKey("lease", leaseId), useKey("leases"), useKey("rent-roll")];
  return useMutation({
    mutationFn: ({ kind, ...body }: LeaseStep) => api.post<Lease>(`/v1/leases/${leaseId}/${kind}`, body),
    onSuccess: () => keys.forEach((queryKey) => void client.invalidateQueries({ queryKey })),
  });
}

// ---- late fees ----

export interface LateFeePolicy {
  graceDays: number;
  type: "FLAT" | "PERCENT";
  flatAmount?: Money | null;
  percent?: number | null;
  maxAmount?: Money | null;
  currency: string;
}

export function useLateFeePolicy(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("late-fee-policy"),
    enabled,
    queryFn: async () => {
      try {
        return await api.get<LateFeePolicy>("/v1/billing/late-fee-policy");
      } catch (e) {
        if ((e as { status?: number }).status === 404) return null; // none set: no late fees
        throw e;
      }
    },
  });
}

export function useSaveLateFeePolicy() {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("late-fee-policy");
  return useMutation({
    mutationFn: (policy: LateFeePolicy) => api.put<LateFeePolicy>("/v1/billing/late-fee-policy", policy),
    onSuccess: (saved) => client.setQueryData(key, saved),
  });
}

export function useWaiveFee(leaseId: string) {
  const api = useApi();
  const client = useQueryClient();
  const lease = useKey("lease", leaseId);
  return useMutation({
    mutationFn: ({ chargeId, reason }: { chargeId: string; reason: string }) => api.post<Charge>(`/v1/charges/${chargeId}/waive`, { reason }),
    onSuccess: () => void client.invalidateQueries({ queryKey: lease }),
  });
}

// ---- what reaches me, and when ----

export type Mutable = "REMINDER" | "CONVERSATION" | "PRODUCT";

export interface NotificationSettings {
  email?: string | null;
  phone?: string | null;
  timeZone: string;
  quietStart?: string | null;
  quietEnd?: string | null;
  muted: string[];
  pushEnabled: boolean;
  onCall: boolean;
}

export function useNotificationSettings() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("notification-settings"),
    queryFn: async () => {
      try {
        return await api.get<NotificationSettings>("/v1/me/notification-preferences");
      } catch (e) {
        if ((e as { status?: number }).status === 404) return null; // never saved: the defaults apply
        throw e;
      }
    },
  });
}

export function useSaveNotificationSettings() {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("notification-settings");
  return useMutation({
    mutationFn: (s: NotificationSettings) => api.put<NotificationSettings>("/v1/me/notification-preferences", s),
    onSuccess: (saved) => client.setQueryData(key, saved),
  });
}
