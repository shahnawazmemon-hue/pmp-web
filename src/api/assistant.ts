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

/** Whether an assistant is set up, and whether it can hear: the buttons that need them are shown only then. */
export function useAssistant() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("assistant"),
    queryFn: () => api.get<{ enabled: boolean; voice?: boolean }>("/v1/assistant"),
    staleTime: 10 * 60_000,
  });
}

/** Uploads the file where it belongs, waits for the malware scan, and returns it once it can be read. */
/** Sends a file to storage and has it checked; it can be read once its scan is done. */
export async function attachFile(api: ApiClient, ownerType: DocumentOwner, ownerId: string, kind: DocumentKind,
                                 file: File): Promise<DocumentView> {
  const ticket = await api.post<UploadTicket>("/v1/documents/uploads", {
    ownerType, ownerId, kind, fileName: file.name, contentType: file.type || "application/octet-stream", sizeBytes: file.size,
  });
  const put = await fetch(ticket.uploadUrl, { method: "PUT", headers: ticket.headers, body: file });
  if (!put.ok) throw new ApiError(put.status, `The upload of ${file.name} failed (${put.status})`);
  return api.post<DocumentView>(`/v1/documents/${ticket.documentId}/complete`);
}

export async function uploadAndWait(api: ApiClient, ownerType: DocumentOwner, ownerId: string, kind: DocumentKind, file: File,
                             wait = 1500, tries = 40): Promise<DocumentView> {
  let doc = await attachFile(api, ownerType, ownerId, kind, file);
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

/** A unit's advert drafted from the listing's facts and photos; `flagged`: words to look at before publishing. */
export interface AdvertDraft {
  description: string;
  highlights: string[];
  notes: string[];
  flagged: string[];
  model: string;
}

export function useWriteAdvert(propertyId: string, unitId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (instructions: string) =>
      api.post<AdvertDraft>("/v1/assistant/write-advert", { propertyId, unitId, instructions: instructions.trim() || null }),
  });
}

/** The gallery photo the assistant would put first, and a caption for each photo. */
export interface CoverPick {
  documentId: string;
  reason?: string;
  captions: { documentId: string; caption: string }[];
  model: string;
}

export function usePickCover(propertyId: string) {
  const api = useApi();
  return useMutation({ mutationFn: () => api.post<CoverPick>("/v1/assistant/pick-cover", { propertyId }) });
}

export type CostVerdict = "IN_LINE" | "ABOVE_ESTIMATE" | "ABOVE_LIMIT" | "ABOVE_QUOTE" | "NO_ESTIMATE" | "NO_INVOICE";
export type WorkVerdict = "LOOKS_DONE" | "UNCLEAR" | "NOT_SHOWN" | "NO_PHOTOS";

/** A finished job checked: the price by arithmetic, the work by comparing photos. Advice for the manager. */
export interface JobCheck {
  workOrderId: string;
  cost: {
    verdict: CostVerdict;
    invoice?: Amount;
    quote?: Amount;
    estimateLow?: Amount;
    estimateHigh?: Amount;
    costLimit?: Amount;
    overBy?: Amount;
    note: string;
  };
  work: { verdict: WorkVerdict; findings: string[]; ask?: string; beforePhotos: number; afterPhotos: number; model?: string };
  checkedAt: string;
}

export function useCheckJob(workOrderId: string) {
  const api = useApi();
  return useMutation({ mutationFn: () => api.post<JobCheck>(`/v1/assistant/check-job/${workOrderId}`) });
}

/** An application checked against the listing, and summed up by the assistant when there is one. The manager decides. */
export interface ApplicantSummary {
  applicationId: string;
  checks: { topic: string; verdict: "OK" | "CHECK" | "MISSING"; text: string }[];
  summary?: string;
  verify: string[];
  questions: string[];
  note?: string;
  model?: string;
}

export function useApplicantSummary(applicationId: string) {
  const api = useApi();
  return useMutation({ mutationFn: () => api.post<ApplicantSummary>(`/v1/applications/${applicationId}/summary`) });
}

/** A question about the portfolio, answered from one report; `table` is what the answer rests on. */
export interface PortfolioAnswer {
  question: string;
  source: "RENT_ROLL" | "DELINQUENCY" | "INCOME" | "REPAIRS" | "NONE";
  period?: string;
  answer: string;
  figures: { label: string; value: string }[];
  table?: { title: string; subtitle: string[]; headers: string[]; numeric: boolean[]; rows: string[][]; totals: string[][] };
  rowsInReport: number;
  model: string;
}

export function useAskPortfolio() {
  const api = useApi();
  return useMutation({ mutationFn: (question: string) => api.post<PortfolioAnswer>("/v1/reports/ask", { question }) });
}

export interface OwnerSummary {
  subject: string;
  properties: { propertyId: string; address: string; share: number }[];
}

/** A monthly letter to an owner; `facts` are what it was written from, to check it against. */
export interface OwnerLetter {
  owner: string;
  month: string;
  title: string;
  body: string;
  facts: string[];
  model: string;
}

export function useOwners(enabled: boolean) {
  const api = useApi();
  return useQuery({ queryKey: useKey("owners"), queryFn: () => api.get<OwnerSummary[]>("/v1/reports/owners"), enabled });
}

export function useDraftOwnerLetter() {
  const api = useApi();
  return useMutation({
    mutationFn: (ask: { owner: string; month: string; currency: string }) => api.post<OwnerLetter>("/v1/reports/owner-letter", ask),
  });
}

export function useSendOwnerLetter() {
  const api = useApi();
  return useMutation({
    mutationFn: (letter: { owner: string; month: string; title: string; body: string }) =>
      api.post<{ sent: boolean }>("/v1/reports/owner-letter/send", letter),
  });
}

export interface Warning {
  kind: "REPEAT_REPAIR" | "LATE_RENT" | "FAILED_PAYMENTS" | "RENEWAL";
  severity: "HIGH" | "MEDIUM";
  title: string;
  detail: string;
  link: string;
  requestIds: string[];
}

/** Things worth a look before they become problems; plain rules, no assistant needed. */
export function useWarnings() {
  const api = useApi();
  return useQuery({ queryKey: useKey("warnings"), queryFn: () => api.get<Warning[]>("/v1/reports/warnings"), staleTime: 5 * 60_000 });
}

export function useExplainRepeat() {
  const api = useApi();
  return useMutation({
    mutationFn: (requestIds: string[]) =>
      api.post<{ sameProblem: boolean; note: string; model: string }>("/v1/reports/warnings/explain", { requestIds }),
  });
}

export type PriceVerdict = "TYPICAL" | "ABOVE_TYPICAL" | "WELL_ABOVE" | "UNUSUALLY_LOW" | "NOT_ENOUGH_DATA";

/** A bill set against what similar jobs were billed here; the verdict is arithmetic, the comment the assistant's. */
export interface PriceCheck {
  billId: string;
  verdict: PriceVerdict;
  note: string;
  peers: number;
  median?: number;
  similar: { title: string; amount: number; invoicedOn?: string; sameProperty: boolean }[];
  comment?: string;
  ask?: string;
}

export function usePriceCheck(billId: string) {
  const api = useApi();
  return useMutation({ mutationFn: () => api.post<PriceCheck>(`/v1/bills/${billId}/price-check`) });
}
