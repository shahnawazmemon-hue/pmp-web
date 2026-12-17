import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "./client";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { ApiClient } from "./client";
import type { DocumentKind, DocumentOwner, DocumentView, PartyRole, UploadTicket } from "./types";

export interface Amount {
  amount: number;
  currency: string;
}

/** What a signed lease says, read by the assistant. Empty where it could not tell; notes say what to check. */
export interface LeaseDraft {
  startDate?: string;
  endDate?: string;
  monthlyRent?: Amount;
  dueDay?: number;
  securityDeposit?: Amount;
  unit?: string;
  tenants: { name: string; email?: string; role: PartyRole }[];
  terms: string[];
  notes: string[];
  model: string;
}

/** Whether an assistant is set up: the buttons that need one are shown only then. */
export function useAssistant() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("assistant"),
    queryFn: () => api.get<{ enabled: boolean }>("/v1/assistant"),
    staleTime: 10 * 60_000,
  });
}

/** Uploads the file where it belongs, waits for the malware scan, and returns it once it can be read. */
async function uploadAndWait(api: ApiClient, ownerType: DocumentOwner, ownerId: string, kind: DocumentKind, file: File,
                             wait = 1500, tries = 40): Promise<DocumentView> {
  const ticket = await api.post<UploadTicket>("/v1/documents/uploads", {
    ownerType, ownerId, kind, fileName: file.name, contentType: file.type || "application/octet-stream", sizeBytes: file.size,
  });
  const put = await fetch(ticket.uploadUrl, { method: "PUT", headers: ticket.headers, body: file });
  if (!put.ok) throw new ApiError(put.status, `The upload of ${file.name} failed (${put.status})`);
  let doc = await api.post<DocumentView>(`/v1/documents/${ticket.documentId}/complete`);
  for (let i = 0; doc.status === "PROCESSING" && i < tries; i++) {
    await new Promise((r) => setTimeout(r, wait));
    const all = await api.get<DocumentView[]>("/v1/documents", { ownerType, ownerId });
    doc = all.find((d) => d.id === doc.id) ?? doc;
  }
  if (doc.status !== "AVAILABLE") throw new ApiError(422, `${file.name} could not be checked; try again`);
  return doc;
}

/** A signed lease, attached to its property and read into a draft for the new-lease form. */
export function useReadLease(propertyId: string, wait?: number) {
  const api = useApi();
  return useMutation({
    mutationFn: async (file: File) => {
      const doc = await uploadAndWait(api, "PROPERTY", propertyId, "LEASE_AGREEMENT", file, wait);
      return { fileName: doc.fileName, draft: await api.post<LeaseDraft>("/v1/assistant/read-lease", { documentId: doc.id }) };
    },
  });
}
