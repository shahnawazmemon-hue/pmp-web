import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";

export type RiskSubject = "BILL" | "WORK_ORDER" | "SERVICE_REQUEST" | "APPLICATION" | "LISTING" | "LEASE";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
export type RiskStatus = "OPEN" | "CLEARED" | "CONFIRMED";

export interface RiskReason {
  code: string;
  text: string;
  /** Its share of the score, out of 100. */
  weight: number;
  at: string;
}

/** Possible fraud on one thing, for a person to review. Nothing is blocked by it. */
export interface RiskFlag {
  id: string;
  subjectType: RiskSubject;
  /** A BILL's id is its job's (work order); a LISTING's is the property's. */
  subjectId: string;
  title: string;
  score: number;
  level: RiskLevel;
  reasons: RiskReason[];
  status: RiskStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export function useRiskFlags(filter: { status?: RiskStatus; subjectType?: RiskSubject; subjectId?: string }, enabled = true) {
  const api = useApi();
  const key = useKey("risk", "flags", filter.status ?? "all", filter.subjectType ?? "any", filter.subjectId ?? "any");
  const params = new URLSearchParams();
  if (filter.status) params.set("status", filter.status);
  if (filter.subjectType) params.set("subjectType", filter.subjectType);
  if (filter.subjectId) params.set("subjectId", filter.subjectId);
  return useQuery({
    queryKey: key,
    queryFn: () => api.get<RiskFlag[]>(`/v1/risk/flags?${params.toString()}`),
    enabled,
    staleTime: 60_000,
  });
}

export function useRiskCounts(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("risk", "counts"),
    queryFn: () => api.get<{ open: number; high: number }>("/v1/risk/counts"),
    enabled,
    refetchInterval: 5 * 60_000,
  });
}

export function useReviewFlag() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: "CLEAR" | "CONFIRM"; note?: string }) =>
      api.post<RiskFlag>(`/v1/risk/flags/${id}/review`, { decision, note: note || undefined }),
    onSuccess: () => void client.invalidateQueries({ predicate: (q) => q.queryKey.includes("risk") || q.queryKey.includes("home") }),
  });
}

/** Where a flag's subject is in the console. */
export function riskLink(f: Pick<RiskFlag, "subjectType" | "subjectId">): string | undefined {
  switch (f.subjectType) {
    case "SERVICE_REQUEST":
      return `/maintenance/${f.subjectId}`;
    case "APPLICATION":
      return `/applications/${f.subjectId}`;
    case "LISTING":
      return `/properties/${f.subjectId}`;
    case "LEASE":
      return `/leases/${f.subjectId}`;
    case "BILL":
      return "/bills?status=ALL";
    default:
      return undefined;
  }
}
