import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useOrg } from "../org/OrgProvider";
import type {
  Bill,
  BillPaymentMethod,
  BillStatus,
  Charge,
  Delinquency,
  IncomeStatement,
  Lease,
  LeaseBalance,
  OwnerShare,
  OwnerStatement,
  Payment,
  Property,
  RentRoll,
  LeaseStatus,
  RequestStatus,
  ServiceRequest,
  Vendor,
  VendorMatch,
  WorkOrder,
  Unit,
  UnitOccupancy,
} from "./types";

// Every key starts with the organization, so switching organizations never shows another's data.
function useKey(...parts: unknown[]): unknown[] {
  return [useOrg().org.orgId, ...parts];
}

// ---- reports ----

export function useRentRoll(asOf?: string, propertyIds?: string[]) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("rent-roll", asOf ?? "today", propertyIds ?? []),
    queryFn: () => api.get<RentRoll>("/v1/reports/rent-roll", { asOf, propertyId: propertyIds }),
  });
}

export function useDelinquency(asOf?: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("delinquency", asOf ?? "today"),
    queryFn: () => api.get<Delinquency>("/v1/reports/delinquency", { asOf }),
  });
}

export function useIncomeStatement(from: string, to: string, currency: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("income-statement", from, to, currency),
    queryFn: () => api.get<IncomeStatement>("/v1/reports/income-statement", { from, to, currency }),
    enabled: Boolean(from && to && from <= to),
  });
}

export function useOwnerStatement(owner: string | undefined, from: string, to: string, currency: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("owner-statement", owner ?? "me", from, to, currency),
    queryFn: () => api.get<OwnerStatement>("/v1/reports/owner-statement", { owner, from, to, currency }),
    enabled: Boolean(from && to && from <= to),
  });
}

// ---- properties ----

export function useProperty(id: string) {
  const api = useApi();
  return useQuery({ queryKey: useKey("property", id), queryFn: () => api.get<Property>(`/v1/properties/${id}`) });
}

export function useUnits(propertyId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("property", propertyId, "units"),
    queryFn: () => api.get<Unit[]>(`/v1/properties/${propertyId}/units`),
  });
}

export function useOccupancy(propertyId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("property", propertyId, "occupancy"),
    queryFn: () => api.get<UnitOccupancy[]>(`/v1/properties/${propertyId}/occupancy`),
  });
}

export function useOwners(propertyId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("property", propertyId, "owners"),
    queryFn: () => api.get<OwnerShare[]>(`/v1/properties/${propertyId}/owners`),
  });
}

export function useSetOwners(propertyId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("property", propertyId, "owners");
  return useMutation({
    mutationFn: (owners: OwnerShare[]) => api.put<OwnerShare[]>(`/v1/properties/${propertyId}/owners`, owners),
    onSuccess: (owners) => client.setQueryData(key, owners),
  });
}

// ---- leases ----

export function useLease(id: string) {
  const api = useApi();
  return useQuery({ queryKey: useKey("lease", id), queryFn: () => api.get<Lease>(`/v1/leases/${id}`) });
}

export function useLeaseBalance(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("lease", id, "balance"),
    queryFn: () => api.get<LeaseBalance>(`/v1/leases/${id}/balance`),
  });
}

export function useCharges(id: string) {
  const api = useApi();
  return useQuery({ queryKey: useKey("lease", id, "charges"), queryFn: () => api.get<Charge[]>(`/v1/leases/${id}/charges`) });
}

export function usePayments(id: string) {
  const api = useApi();
  return useQuery({ queryKey: useKey("lease", id, "payments"), queryFn: () => api.get<Payment[]>(`/v1/leases/${id}/payments`) });
}

// ---- vendor bills ----

export function useBills(status?: BillStatus) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("bills", status ?? "all"),
    queryFn: () => api.get<Bill[]>("/v1/bills", { status }),
  });
}

export type BillAction =
  | { kind: "approve" }
  | { kind: "reject"; reason: string }
  | { kind: "pay" }
  | { kind: "cancel-payment" }
  | { kind: "record-payment"; method: Exclude<BillPaymentMethod, "PAYOUT">; reference?: string; paidOn?: string };

export function useBillAction() {
  const api = useApi();
  const client = useQueryClient();
  const billsKey = useKey("bills");
  return useMutation({
    mutationFn: ({ billId, action }: { billId: string; action: BillAction }) => {
      const path = `/v1/bills/${billId}/${action.kind}`;
      switch (action.kind) {
        case "reject":
          return api.post<Bill>(path, { reason: action.reason });
        case "record-payment":
          return api.post<Bill>(path, {
            method: action.method,
            reference: action.reference || undefined,
            paidOn: action.paidOn || undefined,
          });
        default:
          return api.post<Bill>(path);
      }
    },
    onSettled: () => client.invalidateQueries({ queryKey: billsKey }),
  });
}

// ---- lists ----

export function useLeases(status?: LeaseStatus, propertyId?: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("leases", status ?? "all", propertyId ?? "all"),
    queryFn: () => api.get<Lease[]>("/v1/leases", { status, propertyId }),
  });
}

// ---- maintenance ----

export function useServiceRequests(status?: RequestStatus, propertyId?: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("service-requests", status ?? "all", propertyId ?? "all"),
    queryFn: () => api.get<ServiceRequest[]>("/v1/service-requests", { status, propertyId }),
  });
}

export function useServiceRequest(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("service-request", id),
    queryFn: () => api.get<ServiceRequest>(`/v1/service-requests/${id}`),
  });
}

export function useWorkOrders(requestId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("service-request", requestId, "work-orders"),
    queryFn: () => api.get<WorkOrder[]>(`/v1/service-requests/${requestId}/work-orders`),
  });
}

export function useVendorMatches(requestId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("service-request", requestId, "vendor-matches"),
    queryFn: () => api.get<VendorMatch[]>(`/v1/service-requests/${requestId}/vendor-matches`, { limit: 10 }),
    enabled,
  });
}

export function useAssign(requestId: string) {
  const api = useApi();
  const client = useQueryClient();
  const requestKey = useKey("service-request", requestId);
  const listKey = useKey("service-requests");
  return useMutation({
    mutationFn: ({ vendorId, quote }: { vendorId: string; quote?: string }) =>
      api.post<WorkOrder>(`/v1/service-requests/${requestId}/assign`, {
        vendorId,
        quoteAmount: quote || undefined,
        currency: quote ? "USD" : undefined,
      }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: requestKey });
      void client.invalidateQueries({ queryKey: listKey });
    },
  });
}

export function useVendors() {
  const api = useApi();
  return useQuery({ queryKey: useKey("vendors"), queryFn: () => api.get<Vendor[]>("/v1/vendors"), staleTime: 5 * 60_000 });
}

/** Property addresses by id, from the rent roll (cached): lists show where, not just an id. */
export function usePropertyNames(): Map<string, string> {
  const roll = useRentRoll();
  const names = new Map<string, string>();
  for (const row of roll.data?.rows ?? []) names.set(row.propertyId, row.address);
  return names;
}
