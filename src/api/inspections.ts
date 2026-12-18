import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "./client";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { DocumentView, UploadTicket } from "./types";

export type InspectionKind = "MOVE_IN" | "MOVE_OUT";

export interface InspectionPhoto {
  documentId: string;
  room: string;
  note?: string;
  addedBy: string;
  addedAt: string;
}

export interface Inspection {
  id: string;
  leaseId: string;
  kind: InspectionKind;
  startedBy: string;
  startedAt: string;
  completedBy?: string;
  completedAt?: string;
  photos: InspectionPhoto[];
}

export function useInspections(leaseId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("inspections", leaseId),
    queryFn: () => api.get<Inspection[]>(`/v1/leases/${leaseId}/inspections`),
  });
}

function useRefresh(leaseId: string) {
  const client = useQueryClient();
  const key = useKey("inspections", leaseId);
  return () => void client.invalidateQueries({ queryKey: key });
}

/** Uploads photos to the lease and adds them to the inspection under one room. */
export function useAddInspectionPhotos(leaseId: string, kind: InspectionKind) {
  const api = useApi();
  const refresh = useRefresh(leaseId);
  return useMutation({
    mutationFn: async ({ files, room, note }: { files: File[]; room: string; note: string }) => {
      for (const file of files) {
        const ticket = await api.post<UploadTicket>("/v1/documents/uploads", {
          ownerType: "LEASE", ownerId: leaseId, kind: "PHOTO", fileName: file.name,
          contentType: file.type || "application/octet-stream", sizeBytes: file.size,
        });
        const put = await fetch(ticket.uploadUrl, { method: "PUT", headers: ticket.headers, body: file });
        if (!put.ok) throw new ApiError(put.status, `The upload of ${file.name} failed (${put.status})`);
        await api.post<DocumentView>(`/v1/documents/${ticket.documentId}/complete`);
        await api.post<Inspection>(`/v1/leases/${leaseId}/inspections/${kind}/photos`, {
          documentId: ticket.documentId, room: room.trim(), note: note.trim() || null,
        });
      }
    },
    onSettled: refresh,
  });
}

export function useRemoveInspectionPhoto(leaseId: string, kind: InspectionKind) {
  const api = useApi();
  const refresh = useRefresh(leaseId);
  return useMutation({
    mutationFn: (documentId: string) => api.delete(`/v1/leases/${leaseId}/inspections/${kind}/photos/${documentId}`),
    onSettled: refresh,
  });
}

export function useCompleteInspection(leaseId: string, kind: InspectionKind) {
  const api = useApi();
  const refresh = useRefresh(leaseId);
  return useMutation({
    mutationFn: () => api.post<Inspection>(`/v1/leases/${leaseId}/inspections/${kind}/complete`),
    onSettled: refresh,
  });
}

export type RoomVerdict = "NO_CHANGE" | "WEAR" | "DAMAGE" | "UNCLEAR" | "ONLY_MOVE_IN" | "ONLY_MOVE_OUT";

export interface InspectionComparison {
  leaseId: string;
  rooms: { room: string; verdict: RoomVerdict; findings: string[]; moveIn: string[]; moveOut: string[] }[];
  model: string;
}

export function useCompareInspections(leaseId: string) {
  const api = useApi();
  return useMutation({ mutationFn: () => api.post<InspectionComparison>(`/v1/assistant/compare-inspections/${leaseId}`) });
}
