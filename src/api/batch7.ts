import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { Uuid } from "./types";

// ---- a repair by voice ----

export interface VoiceDraft {
  transcript: string;
  title: string;
  description: string;
  trade: string;
  urgency: string;
}

export function useVoiceRepair(propertyId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (audio: Blob) => {
      const form = new FormData();
      form.append("audio", audio, "note");
      return api.postForm<VoiceDraft>("/v1/assistant/voice-repair", form, { propertyId });
    },
  });
}

// ---- energy ----

export interface EnergyIdea {
  title: string;
  detail: string;
  low?: number;
  high?: number;
  source?: string;
  sourceUrl?: string;
}

export interface Energy {
  currency: string;
  electricity?: number;
  gas?: number;
  ideas: EnergyIdea[];
  needs: string[];
}

export function useEnergy() {
  const api = useApi();
  return useQuery({ queryKey: useKey("house", "energy"), queryFn: () => api.get<Energy>("/v1/house/energy") });
}

// ---- next year's budget ----

export interface BudgetAsk {
  year: number;
  rentChange: number;
  vacancy: number;
  expenseChange: number;
  currency: string;
}

export interface Budget {
  year: number;
  currency: string;
  rent: number;
  vacancyLoss: number;
  income: number;
  repairs: number;
  replacements: number;
  net: number;
  months: { month: string; rent: number }[];
  byProperty: { propertyId: Uuid; address: string; rent: number; repairs: number; replacements: number; net: number }[];
  noCost: string[];
  lastYearIncome: number;
  lastYearExpenses: number;
  drivers: string[];
  explanation?: string;
  model?: string;
}

export function useBudget(ask: BudgetAsk) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("budget", JSON.stringify(ask)),
    queryFn: () => api.get<Budget>("/v1/reports/budget", { ...ask }),
    placeholderData: keepPreviousData,       // the figures stay up while a what-if is worked out
  });
}

export function useExplainBudget() {
  const api = useApi();
  return useMutation({ mutationFn: (ask: BudgetAsk) => api.get<Budget>("/v1/reports/budget", { ...ask, explain: true }) });
}

// ---- a bank statement ----

export interface BankFound {
  kind: "BILL" | "HOUSE_COST" | "RENT";
  id: Uuid;
  leaseId?: Uuid;
  who?: string;
  what: string;
  amount: number;
  on: string;
}

export interface BankRow {
  date: string;
  description: string;
  /** Money out is negative. */
  amount: number;
  status: "RECORDED" | "TO_CONFIRM" | "UNKNOWN";
  entry?: BankFound;
  /** The name fits too, not only the amount. */
  sure: boolean;
  action: "RECORD_BILL" | "MARK_COST_PAID" | "APPROVE_FIRST" | "NONE";
}

export interface BankMatch {
  from: string;
  to: string;
  recorded: number;
  toConfirm: number;
  unknown: number;
  rows: BankRow[];
  notOnStatement: BankFound[];
  notes: string[];
}

export function useMatchStatement() {
  const api = useApi();
  return useMutation({
    mutationFn: ({ file, flip }: { file: File; flip: boolean }) => {
      const form = new FormData();
      form.append("file", file);
      return api.postForm<BankMatch>("/v1/bank-statements/match", form, { flip });
    },
  });
}
