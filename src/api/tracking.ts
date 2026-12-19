import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { IsoInstant, Uuid, WorkOrder, WorkOrderStatus } from "./types";

/** Where a job stands; the vendor's position and arrival estimate only while they are on the way. */
export interface Tracking {
  workOrderId: Uuid;
  status: WorkOrderStatus;
  visitStartsAt?: IsoInstant;
  visitEndsAt?: IsoInstant;
  onTheWayAt?: IsoInstant;
  latitude?: number;
  longitude?: number;
  positionAt?: IsoInstant;
  distanceKm?: number;
  etaMinutes?: number;
  arrivedAt?: IsoInstant;
  propertyLatitude: number;
  propertyLongitude: number;
  /** The drive time and distance are by road (the routing server); otherwise a straight-line estimate. */
  etaByRoad?: boolean;
}

export interface JobMessage {
  id: Uuid;
  sender: string;
  role: "REPORTER" | "VENDOR" | "STAFF";
  body: string;
  createdAt: IsoInstant;
}

export interface TimelineEntry {
  at: IsoInstant;
  kind: string;
  text: string;
}

export function useTracking(workOrderId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("work-order", workOrderId ?? "none", "tracking"),
    queryFn: () => api.get<Tracking>(`/v1/work-orders/${workOrderId}/tracking`),
    enabled: !!workOrderId,
    // Often while the vendor is on the way, now and then otherwise
    refetchInterval: (q) => (q.state.data?.status === "ACCEPTED" && q.state.data.onTheWayAt ? 15_000 : 60_000),
  });
}

export function useTimeline(requestId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("request", requestId, "timeline"),
    queryFn: () => api.get<TimelineEntry[]>(`/v1/service-requests/${requestId}/timeline`),
    refetchInterval: 60_000,
  });
}

export function useJobMessages(workOrderId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("work-order", workOrderId ?? "none", "messages"),
    queryFn: () => api.get<JobMessage[]>(`/v1/work-orders/${workOrderId}/messages`),
    enabled: !!workOrderId,
    refetchInterval: 15_000,
  });
}

export function useSendMessage(workOrderId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("work-order", workOrderId, "messages");
  return useMutation({
    mutationFn: (body: string) => api.post<JobMessage>(`/v1/work-orders/${workOrderId}/messages`, { body }),
    onSuccess: (sent) => client.setQueryData<JobMessage[]>(key, (all) => [...(all ?? []), sent]),
  });
}

/** The job a vendor has taken, if any: the one the request follows. */
export function activeJob(orders: WorkOrder[] | undefined): WorkOrder | undefined {
  return orders?.find((w) => w.status === "ACCEPTED" || w.status === "IN_PROGRESS" || w.status === "COMPLETED");
}
