import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { IsoInstant, Uuid } from "./types";

export interface MyIdentity {
  status: "NONE" | "PENDING" | "PROCESSING" | "VERIFIED" | "REQUIRES_INPUT" | "CANCELED";
  verifiedName?: string;
  verifiedAt?: IsoInstant;
  /** The test service checked nothing. */
  test: boolean;
  error?: string;
}

export interface VerificationCheck {
  id: Uuid;
  orgId: Uuid;
  kind: "OWNERSHIP" | "LICENSE";
  propertyId?: Uuid;
  address?: string;
  documentId?: Uuid;
  claimedName?: string;
  licenseState?: string;
  licenseNumber?: string;
  findings: {
    kind?: string;
    owners?: string[];
    address?: string;
    dated?: string;
    issuer?: string;
    concerns?: string[];
    reasons?: string[];
    comparedWith?: string[];
  };
  suggestion?: "MATCH" | "MISMATCH" | "UNSURE";
  status: "SUBMITTED" | "APPROVED" | "REJECTED" | "WITHDRAWN";
  reviewNote?: string;
  reviewedAt?: IsoInstant;
  validUntil?: string;
  createdAt: IsoInstant;
}

export interface Badges {
  identity: boolean;
  ownedProperties: Uuid[];
  licenses: string[];
}

export interface Waiting {
  check: VerificationCheck;
  organization: string;
  verifiedNames: string[];
  documentUrl?: string;
}

const ME = { org: false } as const;

export function useMyIdentity() {
  const api = useApi();
  return useQuery({ queryKey: ["me", "identity"], queryFn: () => api.get<MyIdentity>("/v1/me/identity", undefined, ME) });
}

export function useStartIdentity() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name?: string) =>
      api.post<{ status: MyIdentity["status"]; url?: string }>("/v1/me/identity", { name }, undefined, ME),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["me", "identity"] }),
  });
}

export function useRefreshIdentity() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<MyIdentity>("/v1/me/identity/refresh", undefined, undefined, ME),
    onSuccess: (i) => client.setQueryData(["me", "identity"], i),
  });
}

export function useVerification() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("verification"),
    queryFn: () => api.get<{ badges: Badges; checks: VerificationCheck[] }>("/v1/verification"),
  });
}

function useClaim<B>(path: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("verification");
  return useMutation({
    mutationFn: (b: B) => api.post<VerificationCheck>(path, b),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}

export function useClaimOwnership() {
  return useClaim<{ propertyId: string; documentId: string; claimedName?: string }>("/v1/verification/ownership");
}

export function useClaimLicense() {
  return useClaim<{ state: string; number: string; nameOnLicense: string }>("/v1/verification/license");
}

export function useWithdrawCheck() {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("verification");
  return useMutation({
    mutationFn: (id: string) => api.post<void>(`/v1/verification/checks/${id}/withdraw`),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}

export function useReviewQueue() {
  const api = useApi();
  return useQuery({ queryKey: ["verification", "review"], queryFn: () => api.get<Waiting[]>("/v1/verification/review", undefined, ME) });
}

export function useDecide() {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve, note }: { id: string; approve: boolean; note?: string }) =>
      api.post<VerificationCheck>(`/v1/verification/review/${id}`, { approve, note }, undefined, ME),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["verification", "review"] }),
  });
}
