import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { IsoInstant, Uuid } from "./types";

/** Who a notice is for: one lease's tenants, or everyone living at a property. */
export type NoticeTarget = { leaseId: Uuid } | { propertyId: Uuid };

export interface Notice {
  id: Uuid;
  propertyId: Uuid;
  leaseId?: Uuid;
  sender: string;
  title: string;
  body: string;
  urgent: boolean;
  recipients: number;
  createdAt: IsoInstant;
}

function path(target: NoticeTarget) {
  return "leaseId" in target ? `/v1/leases/${target.leaseId}/notices` : `/v1/properties/${target.propertyId}/notices`;
}

export function useNotices(target: NoticeTarget) {
  const api = useApi();
  return useQuery({ queryKey: useKey("notices", path(target)), queryFn: () => api.get<Notice[]>(path(target)) });
}

export function useSendNotice(target: NoticeTarget) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("notices", path(target));
  return useMutation({
    mutationFn: (n: { title: string; body: string; urgent: boolean }) => api.post<Notice>(path(target), n),
    onSuccess: (sent) => client.setQueryData<Notice[]>(key, (all) => [sent, ...(all ?? [])]),
  });
}

/** The assistant's draft: a notice has a title, a chat reply does not. Notes list placeholders to fill. */
export interface MessageDraft {
  title?: string;
  body: string;
  notes: string[];
  model: string;
}

export function useDraftMessage(target: NoticeTarget | { workOrderId: Uuid }) {
  const api = useApi();
  return useMutation({
    mutationFn: (ask: { brief: string; current: string }) =>
      api.post<MessageDraft>("/v1/assistant/draft-message", {
        ...target,
        brief: ask.brief.trim() || null,
        current: ask.current.trim() || null,
      }),
  });
}
