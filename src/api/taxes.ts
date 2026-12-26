import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { Money, Uuid } from "./types";

/** Schedule E's expense lines, in the form's order. */
export const EXPENSE_LINES = {
  ADVERTISING: "Advertising",
  AUTO_TRAVEL: "Auto and travel",
  CLEANING_MAINTENANCE: "Cleaning and maintenance",
  COMMISSIONS: "Commissions",
  INSURANCE: "Insurance",
  LEGAL_PROFESSIONAL: "Legal and other professional fees",
  MANAGEMENT_FEES: "Management fees",
  MORTGAGE_INTEREST: "Mortgage interest",
  OTHER_INTEREST: "Other interest",
  REPAIRS: "Repairs",
  SUPPLIES: "Supplies",
  TAXES: "Property and other taxes",
  UTILITIES: "Utilities",
  DEPRECIATION: "Depreciation",
  OTHER: "Other (HOA dues and the rest)",
} as const;
export type ExpenseLine = keyof typeof EXPENSE_LINES;
export type ExpenseMethod = "CHECK" | "BANK_TRANSFER" | "CASH" | "CARD" | "OTHER";

export interface Expense {
  id: Uuid;
  propertyId: Uuid;
  line: ExpenseLine;
  payee: string;
  vendorId?: Uuid | null;
  amount: Money;
  paidOn: string;
  method?: ExpenseMethod | null;
  note?: string | null;
}

export interface ExpenseInput {
  propertyId: Uuid;
  line: ExpenseLine;
  payee: string;
  vendorId?: Uuid;
  amount: string;
  paidOn: string;
  method?: ExpenseMethod;
  note?: string;
}

export interface PropertyForm {
  propertyId: Uuid;
  address: string;
  share: number;
  daysRented: number;
  rents: number;
  expenses: { number: number; name: string; amount: number }[];
  totalExpenses: number;
  net: number;
  large: { billId: Uuid; vendor: string | null; paidOn: string; amount: number }[];
  missing: string[];
}

export interface ScheduleE {
  year: number;
  yearOver: boolean;
  owner?: string | null;
  properties: PropertyForm[];
  rents: number;
  expenses: number;
  net: number;
  notes: string[];
}

export type Classification = "INDIVIDUAL" | "PARTNERSHIP" | "C_CORPORATION" | "S_CORPORATION" | "OTHER";

export interface Vendor1099 {
  vendorId: Uuid;
  name: string;
  legalName?: string | null;
  classification?: Classification | null;
  address?: string | null;
  w9ReceivedOn?: string | null;
  paid: number;
  byCard: number;
  reportable: number;
  status: "READY" | "NEEDS_W9" | "BELOW_LIMIT" | "CORPORATION" | "BY_CARD";
}

export interface Vendors1099 {
  year: number;
  yearOver: boolean;
  limit: number;
  /** False when the IRS may have raised the limit since. */
  limitSure: boolean;
  dueOn: string;
  toSend: number;
  toReport: number;
  vendors: Vendor1099[];
}

export interface VendorTaxInput {
  legalName: string;
  classification: Classification;
  address?: string;
  w9ReceivedOn?: string;
}

export function useScheduleE(year: number) {
  const api = useApi();
  return useQuery({ queryKey: useKey("schedule-e", year), queryFn: () => api.get<ScheduleE>("/v1/reports/schedule-e", { year }) });
}

export function useVendors1099(year: number) {
  const api = useApi();
  return useQuery({ queryKey: useKey("vendor-1099", year), queryFn: () => api.get<Vendors1099>("/v1/reports/vendor-1099", { year }) });
}

export function useExpenses(year: number) {
  const api = useApi();
  return useQuery({ queryKey: useKey("expenses", year), queryFn: () => api.get<Expense[]>("/v1/expenses", { year }) });
}

function useTaxesChanged() {
  const client = useQueryClient();
  const keys = [useKey("expenses"), useKey("schedule-e"), useKey("vendor-1099")];
  return () => keys.forEach((queryKey) => void client.invalidateQueries({ queryKey }));
}

export function useSaveExpense() {
  const api = useApi();
  const changed = useTaxesChanged();
  return useMutation({
    mutationFn: ({ id, expense }: { id?: Uuid; expense: ExpenseInput }) =>
      id ? api.put<Expense>(`/v1/expenses/${id}`, expense) : api.post<Expense>("/v1/expenses", expense),
    onSuccess: changed,
  });
}

export function useDeleteExpense() {
  const api = useApi();
  const changed = useTaxesChanged();
  return useMutation({ mutationFn: (id: Uuid) => api.delete(`/v1/expenses/${id}`), onSuccess: changed });
}

export function useSaveVendorTax() {
  const api = useApi();
  const changed = useTaxesChanged();
  return useMutation({
    mutationFn: ({ vendorId, details }: { vendorId: Uuid; details: VendorTaxInput }) => api.put(`/v1/vendors/${vendorId}/tax`, details),
    onSuccess: changed,
  });
}
