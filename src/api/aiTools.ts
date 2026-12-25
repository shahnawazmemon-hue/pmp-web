import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { Money } from "./types";

// ---- fair housing check ----

export interface WordingFinding {
  quote: string;
  why: string;
  suggestion?: string;
  source: "RULE" | "ASSISTANT";
}

export interface WordingCheck {
  findings: WordingFinding[];
  assistantChecked: boolean;
  model?: string;
}

export function useCheckWording(kind: "LISTING" | "MESSAGE") {
  const api = useApi();
  return useMutation({ mutationFn: (text: string) => api.post<WordingCheck>("/v1/assistant/check-wording", { text, kind }) });
}

// ---- the tenant assistant ----

export interface RepairDraft {
  title: string;
  description?: string;
  trade: string;
  urgency: "EMERGENCY" | "URGENT" | "ROUTINE";
}

export interface HomeAnswer {
  answer: string;
  quotes: string[];
  fromLease: boolean;
  leaseAttached: boolean;
  suggest: "NONE" | "ASK_MANAGER" | "REPORT_REPAIR";
  repair?: RepairDraft;
  rulesAttached?: boolean;
}

export interface Turn {
  fromTenant: boolean;
  text: string;
}

export function useAskLease(leaseId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: ({ question, history }: { question: string; history: Turn[] }) =>
      api.post<HomeAnswer>("/v1/assistant/ask-lease", { leaseId, question, history: history.slice(-10) }),
  });
}

export function useHandOff(leaseId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: ({ question, history }: { question: string; history: Turn[] }) =>
      api.post<{ managersTold: number }>("/v1/assistant/ask-lease/hand-off", { leaseId, question, history: history.slice(-10) }),
  });
}

export function useReportRepair() {
  const api = useApi();
  const qc = useQueryClient();
  const key = useKey("service-requests");
  return useMutation({
    mutationFn: (r: { propertyId: string; unitId?: string; leaseId?: string; category: string; urgency: string; title: string; description?: string }) =>
      api.post<{ id: string }>("/v1/service-requests", r),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
}

// ---- deposit statement ----

export type StatementLineKind = "DAMAGE" | "CLEANING" | "OTHER" | "RENT_CREDIT";

export interface SuggestedLine {
  kind: StatementLineKind;
  description: string;
  /** Missing when the manager must put the cost. */
  amount?: number;
  room?: string;
  requestId?: string;
  photos: string[];
  note?: string;
}

export interface DepositSuggestion {
  leaseId: string;
  currency: string;
  depositHeld: number;
  lines: SuggestedLine[];
  wear: { room: string; findings: string[] }[];
  unclear: { room: string; findings: string[] }[];
  comparedRooms: number;
  inspectionsNote?: string;
}

export interface DepositStatement {
  id?: string;
  leaseId: string;
  depositHeld: Money;
  deductions: Money;
  credits: Money;
  owedBefore: Money;
  applied: Money;
  refund: Money;
  balanceDue: Money;
  lines: { kind: StatementLineKind; description: string; amount: Money }[];
  issuedAt?: string;
  preview: boolean;
}

export function useSuggestDeposit(leaseId: string) {
  const api = useApi();
  return useMutation({ mutationFn: () => api.post<DepositSuggestion>(`/v1/assistant/suggest-deposit/${leaseId}`) });
}

export function useDepositStatement(leaseId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("deposit-statement", leaseId),
    queryFn: async () => {
      try {
        return await api.get<DepositStatement>(`/v1/leases/${leaseId}/deposit-statement`);
      } catch (e) {
        if ((e as { status?: number }).status === 404) return null;
        throw e;
      }
    },
    enabled,
  });
}

export function useIssueDeposit(leaseId: string) {
  const api = useApi();
  const qc = useQueryClient();
  const key = useKey("deposit-statement", leaseId);
  return useMutation({
    mutationFn: ({ currency, lines, preview }: { currency: string; lines: { kind: StatementLineKind; description: string; amount: string }[]; preview: boolean }) =>
      api.post<DepositStatement>(`/v1/leases/${leaseId}/deposit-statement`, { currency, lines }, { preview: String(preview) }),
    onSuccess: (s) => {
      if (!s.preview) qc.setQueryData(key, s);
    },
  });
}

// ---- repair help before a visit ----

export interface FirstAidAdvice {
  danger: boolean;
  dangerAdvice?: string;
  steps: string[];
  oftenFixedWithoutVisit: boolean;
  trade: string;
  urgency: "EMERGENCY" | "URGENT" | "ROUTINE";
}

export function useFirstAid() {
  const api = useApi();
  return useMutation({
    mutationFn: (b: { leaseId?: string; propertyId?: string; description: string; photos?: string[] }) =>
      api.post<FirstAidAdvice>("/v1/assistant/first-aid", b),
  });
}

// ---- translation ----

export interface Translation {
  text: string;
  from?: string;
  to: string;
}

export function useProfile() {
  const api = useApi();
  return useQuery({
    queryKey: ["me", "profile"],
    queryFn: () => api.get<{ intent?: string; language?: string }>("/v1/me/profile", undefined, { org: false }),
    staleTime: 10 * 60_000,
  });
}

export function useSetLanguage() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (language: string | null) => api.put<{ language?: string }>("/v1/me/language", { language }),
    onSuccess: (p) => qc.setQueryData(["me", "profile"], p),
  });
}

/** The reader's language: the one they chose, else their browser's. */
export function useMyLanguage(): string {
  const profile = useProfile();
  return profile.data?.language ?? (typeof navigator !== "undefined" ? navigator.language : "en");
}

export function useTranslate() {
  const api = useApi();
  return useMutation({ mutationFn: (b: { text: string; to: string }) => api.post<Translation>("/v1/assistant/translate", b) });
}

// ---- rent suggestion ----

export interface RentSuggestion {
  currency: string;
  suggested?: number;
  low?: number;
  high?: number;
  current?: number;
  comparables: { unitId: string; title: string; bedrooms?: number; areaSqFt?: number; askingRent: number; distanceKm: number }[];
  explanation: string;
}

export function useSuggestRent() {
  const api = useApi();
  return useMutation({
    mutationFn: (b: { propertyId: string; unitId?: string }) => api.post<RentSuggestion>("/v1/assistant/suggest-rent", b),
  });
}
