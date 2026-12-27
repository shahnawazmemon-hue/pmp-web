import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { Classification, Vendor1099, VendorTaxInput } from "./taxes";
import type { Uuid } from "./types";

// Paying property owners. US dollars, by money received and paid.

export interface OwnerBalance {
  owner: string;
  properties: number;
  /** Owed on approved statements and not paid yet; what is on its way is already off it. */
  balance: number;
  paying: number;
  payoutAccount: boolean;
}

export type OwnerPaymentMethod = "PAYOUT" | "CHECK" | "BANK_TRANSFER" | "CASH" | "OTHER";

export interface OwnerPayment {
  id: Uuid;
  owner: string;
  amount: number;
  status: "PAYING" | "PAID" | "CANCELLED";
  method: OwnerPaymentMethod;
  reference?: string | null;
  paidOn?: string | null;
  createdAt: string;
}

export interface Adjustment {
  id: Uuid;
  propertyId: Uuid;
  amount: number;
  note: string;
}

export interface OwnerOverview {
  lastThrough?: string | null;
  suggestedThrough?: string | null;
  owed: number;
  owners: OwnerBalance[];
  adjustments: Adjustment[];
  payments: OwnerPayment[];
}

/** One property, whole amounts; `shares` is each owner's part of `toOwners`. */
export interface PropertyLine {
  propertyId: Uuid;
  address: string;
  keptBefore: number;
  collected: number;
  collectedEarlier: number;
  repairs: number;
  repairsEarlier: number;
  feePercent: number;
  fee: number;
  adjustments: number;
  keptAfter: number;
  toOwners: number;
  unassigned?: number | null;
  billsWaiting?: number | null;
  shares: { owner: string; percent: number; amount: number }[];
  notes: { note: string; amount: number }[];
}

export interface OwnerRun {
  id?: Uuid | null;
  from: string;
  through: string;
  total: number;
  fees: number;
  properties: PropertyLine[];
  owners: { owner: string; amount: number }[];
}

export interface RunSummary {
  id: Uuid;
  from: string;
  through: string;
  total: number;
  fees: number;
  approvedAt: string;
}

export interface PropertyTerms {
  propertyId: Uuid;
  address: string;
  feePercent: number;
  feeMonthly: number;
  reserve: number;
  kept: number;
  ownedPercent: number;
}

export interface OwnerAccount {
  balance: number;
  paying: number;
  payoutAccount: boolean;
  statements: { runId: Uuid; from: string; through: string; amount: number }[];
  payments: OwnerPayment[];
}

export interface OwnerStatement {
  runId: Uuid;
  owner: string;
  from: string;
  through: string;
  amount: number;
  properties: PropertyLine[];
}

export interface Owner1099 {
  owner: string;
  legalName?: string | null;
  classification?: Classification | null;
  address?: string | null;
  w9ReceivedOn?: string | null;
  collected: number;
  status: Vendor1099["status"];
}

export interface Owners1099 {
  year: number;
  yearOver: boolean;
  through?: string | null;
  complete: boolean;
  limit: number;
  limitSure: boolean;
  dueOn: string;
  filePaperBy: string;
  fileOnlineBy: string;
  toSend: number;
  toReport: number;
  owners: Owner1099[];
}

export function useOwnerOverview() {
  const api = useApi();
  return useQuery({ queryKey: useKey("owner-accounts"), queryFn: () => api.get<OwnerOverview>("/v1/owner-accounts") });
}

export function useRunPreview(through: string, startOn: string | undefined, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("owner-accounts", "preview", through, startOn),
    queryFn: () => api.get<OwnerRun>("/v1/owner-runs/preview", { through, startOn }),
    enabled: enabled && through !== "",
    staleTime: 0, // money: always as it is now
  });
}

export function useRuns() {
  const api = useApi();
  return useQuery({ queryKey: useKey("owner-accounts", "runs"), queryFn: () => api.get<RunSummary[]>("/v1/owner-runs") });
}

export function useRun(id: Uuid | undefined) {
  const api = useApi();
  return useQuery({ queryKey: useKey("owner-accounts", "run", id), queryFn: () => api.get<OwnerRun>(`/v1/owner-runs/${id}`), enabled: !!id });
}

export function useOwnerTerms() {
  const api = useApi();
  return useQuery({ queryKey: useKey("owner-accounts", "terms"), queryFn: () => api.get<PropertyTerms[]>("/v1/owner-terms") });
}

function useChanged() {
  const client = useQueryClient();
  const keys = [useKey("owner-accounts"), useKey("owner-1099"), useKey("my-owner-account"), useKey("home")];
  return () => keys.forEach((queryKey) => void client.invalidateQueries({ queryKey }));
}

export function useApproveRun() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({
    mutationFn: (body: { through: string; startOn?: string; expectedTotal: string }) => api.post<OwnerRun>("/v1/owner-runs", body),
    // Refused because the figures moved: show the new ones
    onSettled: changed,
  });
}

export function useSaveTerms() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({
    mutationFn: (body: { propertyIds: Uuid[]; feePercent: string; feeMonthly: string; reserve: string }) => api.put("/v1/owner-terms", body),
    onSuccess: changed,
  });
}

export function useAddAdjustment() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({
    mutationFn: (body: { propertyId: Uuid; amount: string; note: string }) => api.post("/v1/owner-adjustments", body),
    onSuccess: changed,
  });
}

export function useDeleteAdjustment() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({ mutationFn: (id: Uuid) => api.delete(`/v1/owner-adjustments/${id}`), onSuccess: changed });
}

export interface PayOwner {
  owner: string;
  method: OwnerPaymentMethod;
  amount: string;
  reference?: string;
  paidOn?: string;
}

export function usePayOwner() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({ mutationFn: (body: PayOwner) => api.post<OwnerPayment>("/v1/owner-payments", body), onSuccess: changed });
}

export function useCancelOwnerPayment() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({ mutationFn: (id: Uuid) => api.post<OwnerPayment>(`/v1/owner-payments/${id}/cancel`, {}), onSuccess: changed });
}

export function useOwners1099(year: number) {
  const api = useApi();
  return useQuery({ queryKey: useKey("owner-1099", year), queryFn: () => api.get<Owners1099>("/v1/reports/owner-1099", { year }) });
}

export function useSaveOwnerTax() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({ mutationFn: (body: VendorTaxInput & { owner: string }) => api.put("/v1/owner-tax", body), onSuccess: changed });
}

// ---- an owner's own ----

export function useMyOwnerAccount() {
  const api = useApi();
  return useQuery({ queryKey: useKey("my-owner-account"), queryFn: () => api.get<OwnerAccount>("/v1/me/owner-account") });
}

export function useMyStatement(runId: Uuid | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("my-owner-account", "statement", runId),
    queryFn: () => api.get<OwnerStatement>("/v1/reports/owner-payout-statement", { runId }),
    enabled: !!runId,
  });
}

export interface PaymentMethod {
  id: Uuid;
  type: "CARD" | "ACH" | "WALLET";
  label: string;
  canReceive: boolean;
}

/** The person's bank accounts that can be paid to, and the one chosen. */
export function usePayoutAccount() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("my-owner-account", "bank"),
    queryFn: async () => {
      const methods = await api.get<PaymentMethod[]>("/v1/me/payment-methods");
      // 404 when none is chosen
      const chosen = await api.get<PaymentMethod>("/v1/me/payout-account").catch((e: { status?: number }) => {
        if (e.status === 404) return undefined;
        throw e;
      });
      return { accounts: methods.filter((m) => m.canReceive), chosen };
    },
  });
}

export function useChoosePayoutAccount() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({ mutationFn: (methodId: Uuid) => api.put("/v1/me/payout-account", { methodId }), onSuccess: changed });
}

interface Setup {
  provider: string;
  url?: string | null;
  account?: string | null;
}

/** Step 1: where to enter a bank account. Bank details go to the payment provider, never here. */
export function useStartPayoutSetup() {
  const api = useApi();
  return useMutation({ mutationFn: () => api.post<Setup>("/v1/me/payment-methods/setup", { type: "ACH", receive: true }) });
}

/** Step 2, back from the provider's page: the new account is the one to be paid to. */
export function useFinishPayoutSetup() {
  const api = useApi();
  const changed = useChanged();
  return useMutation({
    mutationFn: async (setup: Setup) => {
      const token = setup.provider === "fake" ? "fake_tok_bank" : setup.account;
      const method = await api.post<PaymentMethod>("/v1/me/payment-methods", { type: "ACH", providerToken: token });
      await api.put("/v1/me/payout-account", { methodId: method.id });
      return method;
    },
    onSuccess: changed,
  });
}
