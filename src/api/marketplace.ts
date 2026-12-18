import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import type { Provider, ProviderStatus } from "./types";

/** Whether the signed-in person reviews marketplace providers for the platform (by their verified email). */
export function useMarketplaceAdmin() {
  const api = useApi();
  return useQuery({
    queryKey: ["marketplace", "admin"],
    queryFn: () => api.get<{ admin: boolean }>("/v1/marketplace/admin"),
    staleTime: 10 * 60_000,
    select: (r) => r.admin,
  });
}

export function useProviders(status: ProviderStatus | undefined, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: ["marketplace", "providers", status ?? "all"],
    queryFn: () => api.get<Provider[]>("/v1/marketplace/providers", { status }),
    enabled,
  });
}

export type Review = { action: "verify"; note?: string } | { action: "reject" | "suspend"; reason: string };

/** The platform verifies, turns down or suspends a provider; the provider sees the note or reason. */
export function useReview(providerId: string) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (review: Review) =>
      api.post<Provider>(
        `/v1/marketplace/providers/${providerId}/${review.action}`,
        review.action === "verify" ? { note: review.note?.trim() || undefined } : { reason: review.reason.trim() },
      ),
    onSettled: () => void client.invalidateQueries({ queryKey: ["marketplace", "providers"] }),
  });
}

export type CertificateKind = "LICENSE" | "INSURANCE";

/** A provider's licence or insurance certificate; {@code status} is PROCESSING while it is checked for malware. */
export interface Certificate {
  documentId: string;
  kind: CertificateKind;
  fileName: string;
  contentType: string;
  status: string;
  addedAt: string;
}

/** A provider's certificates, for the platform's reviewers. */
export function useProviderCertificates(providerId: string) {
  const api = useApi();
  return useQuery({
    queryKey: ["marketplace", "providers", providerId, "certificates"],
    queryFn: () => api.get<Certificate[]>(`/v1/marketplace/providers/${providerId}/certificates`),
  });
}

/** Opens a certificate in a new tab through a short-lived link. */
export function useOpenCertificate(providerId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (documentId: string) =>
      api.get<{ url: string }>(`/v1/marketplace/providers/${providerId}/certificates/${documentId}/download`),
    onSuccess: (link) => void window.open(link.url, "_blank", "noopener"),
  });
}

export type FieldResult = "MATCH" | "DIFFERENT" | "NOT_FOUND";

/** A certificate read by the assistant and compared, field by field, with what the provider entered. */
export interface CertificateCheck {
  providerId: string;
  documentId: string;
  kind: CertificateKind;
  fields: { label: string; stated?: string; read?: string; result: FieldResult }[];
  expiresOn?: string;
  expired: boolean;
  notes: string[];
  model?: string;
}

export function useCheckCertificate(providerId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (documentId: string) =>
      api.post<CertificateCheck>(`/v1/assistant/check-certificate/${providerId}/${documentId}`),
  });
}

/** The platform's fees on marketplace payouts paid in a period, per currency. */
export interface FeeTotal {
  currency: string;
  payouts: number;
  paid: number;
  fees: number;
}

/** {@code from} inclusive, {@code to} exclusive, as YYYY-MM-DD (UTC days). Reviewers only. */
export function useMarketplaceFees(from: string, to: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: ["marketplace", "fees", from, to],
    queryFn: () => api.get<FeeTotal[]>(`/v1/marketplace/fees?from=${from}&to=${to}`),
    enabled,
  });
}
