import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { IsoInstant, Uuid } from "./types";

// ---- late rent and payment plans ----

export interface Installment {
  due: string;
  amount: number | string;
}

export interface PaymentPlan {
  id: Uuid;
  leaseId: Uuid;
  total: number;
  currency: string;
  installments: Installment[];
  status: "PROPOSED" | "ACTIVE" | "COMPLETED" | "BROKEN" | "CANCELLED";
  note?: string;
  createdAt: IsoInstant;
  acceptedAt?: IsoInstant;
  paid?: number;
  dueSoFar?: number;
  nextDue?: string;
}

export interface AtRisk {
  leaseId: Uuid;
  propertyId: Uuid;
  address: string;
  tenants: string[];
  currency: string;
  overdue: number;
  daysLate: number;
  score: number;
  level: "LOW" | "MEDIUM" | "HIGH";
  reasons: { code: string; text: string; weight: number }[];
  plan?: PaymentPlan;
}

export function useAtRisk(all: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("collections", "at-risk", all),
    queryFn: () => api.get<AtRisk[]>("/v1/collections/at-risk", { all: String(all) }),
  });
}

export function useReminderDraft(leaseId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: () => api.post<{ title: string; body: string; language: string }>(`/v1/leases/${leaseId}/rent-reminder-draft`),
  });
}

export function usePaymentPlan(leaseId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("payment-plan", leaseId),
    queryFn: async () => (await api.get<PaymentPlan | undefined>(`/v1/leases/${leaseId}/payment-plan`)) ?? null,
  });
}

export function useSuggestPlan(leaseId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (payments: number) =>
      api.get<Installment[]>(`/v1/leases/${leaseId}/payment-plan/suggestion`, { payments: String(payments) }),
  });
}

function usePlanAction<A>(leaseId: string, fn: (a: A) => Promise<PaymentPlan>) {
  const client = useQueryClient();
  const key = useKey("payment-plan", leaseId);
  return useMutation({
    mutationFn: fn,
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}

export function useProposePlan(leaseId: string) {
  const api = useApi();
  return usePlanAction(leaseId, (b: { installments: Installment[]; note?: string }) =>
    api.post<PaymentPlan>(`/v1/leases/${leaseId}/payment-plan`, b),
  );
}

export function useAcceptPlan(leaseId: string) {
  const api = useApi();
  return usePlanAction(leaseId, (planId: string) => api.post<PaymentPlan>(`/v1/leases/${leaseId}/payment-plan/${planId}/accept`));
}

export function useCancelPlan(leaseId: string) {
  const api = useApi();
  return usePlanAction(leaseId, (planId: string) => api.post<PaymentPlan>(`/v1/leases/${leaseId}/payment-plan/${planId}/cancel`));
}

// ---- equipment ----

export type EquipmentKind =
  | "WATER_HEATER" | "TANKLESS_WATER_HEATER" | "FURNACE" | "AIR_CONDITIONER" | "HEAT_PUMP" | "BOILER" | "REFRIGERATOR"
  | "RANGE" | "DISHWASHER" | "WASHER" | "DRYER" | "MICROWAVE" | "GARBAGE_DISPOSAL" | "ROOF" | "SMOKE_ALARM" | "CO_ALARM"
  | "WATER_SOFTENER" | "SUMP_PUMP" | "OTHER";

export const EQUIPMENT_KINDS: EquipmentKind[] = [
  "WATER_HEATER", "TANKLESS_WATER_HEATER", "FURNACE", "AIR_CONDITIONER", "HEAT_PUMP", "BOILER", "REFRIGERATOR", "RANGE",
  "DISHWASHER", "WASHER", "DRYER", "MICROWAVE", "GARBAGE_DISPOSAL", "ROOF", "SMOKE_ALARM", "CO_ALARM", "WATER_SOFTENER",
  "SUMP_PUMP", "OTHER",
];

export interface EquipmentInput {
  unitId?: Uuid | null;
  kind: EquipmentKind;
  name?: string;
  brand?: string;
  model?: string;
  serial?: string;
  madeYear?: number | null;
  installedOn?: string | null;
  lifeYears?: number | null;
  serviceEveryMonths?: number | null;
  lastServicedOn?: string | null;
  replacementCost?: string | null;
  currency?: string;
  photoId?: Uuid | null;
  notes?: string;
}

export interface Equipment extends Omit<EquipmentInput, "replacementCost"> {
  id: Uuid;
  propertyId: Uuid;
  lifeYears: number;
  replacementCost?: number | null;
  retiredOn?: string | null;
  ageYears?: number | null;
  replaceBy?: number | null;
  nextService?: string | null;
}

export function useEquipment(propertyId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("equipment", propertyId),
    queryFn: () => api.get<Equipment[]>(`/v1/properties/${propertyId}/equipment`),
  });
}

export function useEquipmentForecast() {
  const api = useApi();
  return useQuery({ queryKey: useKey("equipment", "forecast"), queryFn: () => api.get<Equipment[]>("/v1/equipment/forecast") });
}

export function useSaveEquipment(propertyId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("equipment");
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: EquipmentInput }) =>
      id ? api.put<Equipment>(`/v1/equipment/${id}`, input) : api.post<Equipment>(`/v1/properties/${propertyId}/equipment`, input),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}

export function useEquipmentAction() {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("equipment");
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "serviced" | "retire" }) =>
      api.post<Equipment>(`/v1/equipment/${id}/${action}`, action === "serviced" ? {} : undefined),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}

export interface LabelDraft {
  kind: EquipmentKind;
  brand?: string;
  model?: string;
  serial?: string;
  madeYear?: number;
  madeYearFrom?: "LABEL" | "SERIAL";
  capacity?: string;
  notes: string[];
}

export function useReadLabel() {
  const api = useApi();
  return useMutation({ mutationFn: (documentId: string) => api.post<LabelDraft>("/v1/assistant/read-label", { documentId }) });
}

// ---- quotes ----

export interface Quote {
  documentId: Uuid;
  vendor?: string;
  total?: number;
  currency: string;
  lines: { description: string; amount?: number }[];
  warranty?: string;
  startBy?: string;
  exclusions: string[];
}

export interface QuoteComparison {
  quotes: Quote[];
  cheapest?: Uuid;
  differences: string[];
  questions: string[];
  model?: string;
}

export function useCompareQuotes() {
  const api = useApi();
  return useMutation({
    mutationFn: (documentIds: string[]) => api.post<QuoteComparison>("/v1/assistant/compare-quotes", { documentIds }),
  });
}
