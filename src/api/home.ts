import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { OrgContext } from "../org/OrgProvider";
import { useApi } from "./ApiProvider";
import type { Money } from "./types";

export type HomeRole = "HOMEOWNER" | "STAFF" | "OWNER" | "TENANT" | "VENDOR" | "PROVIDER" | "REVIEWER" | "APPLICANT" | "NEWCOMER";

/** A short line to show: {@code kind} says what it is (REPAIR, BILL, LEASE, JOB, CHARGE, LETTER, WARNING, APPLICATION). */
export interface HomeItem {
  kind: string;
  id?: string;
  title: string;
  detail?: string;
  amount?: Money;
  date?: string;
  status?: string;
}

type ByCurrency = Record<string, number>;

export interface StaffHome {
  canApprove: boolean;
  units: number;
  occupied: number;
  onNotice: number;
  vacant: number;
  occupancyPercent: number;
  monthlyRent: ByCurrency;
  owed: ByCurrency;
  leasesOwing: number;
  openRepairs: number;
  emergencies: number;
  repairsAwaiting: number;
  repairsToApprove: HomeItem[];
  billsAwaiting: number;
  billsToApprove: HomeItem[];
  leasesEnding: number;
  endingSoon: HomeItem[];
  warnings: number;
  topWarnings: HomeItem[];
  /** Possible fraud waiting for review (absent from servers before fraud detection). */
  riskOpen?: number;
  riskHigh?: number;
  riskFlags?: HomeItem[];
}

export interface OwnerHome {
  currency: string;
  month?: Money;
  monthExpenses?: Money;
  monthNet?: Money;
  yearIncome?: Money;
  yearExpenses?: Money;
  yearNet?: Money;
  yearCollected?: Money;
  properties: number;
  units: number;
  occupied: number;
  vacant: number;
  occupancyPercent: number;
  leasesEnding: HomeItem[];
  openRepairs: HomeItem[];
  repairCostsThisYear?: Money;
  letters: HomeItem[];
  /** Owed on approved statements; missing before the first one. */
  payoutBalance?: Money;
  payoutOnItsWay?: Money;
  payoutAccount?: boolean;
}

export interface TenantLease {
  leaseId: string;
  address?: string;
  unit?: string;
  owed?: Money;
  credit?: Money;
  nextCharge?: HomeItem;
  autopay: boolean;
  leaseEnds?: string;
  moveOut?: string;
}

export interface TenantHome {
  homes: TenantLease[];
  openRequests: HomeItem[];
}

export interface VendorHome {
  names: string[];
  offered: number;
  activeJobs: HomeItem[];
  jobsDoneThisYear: number;
  billsUnpaid: number;
  billedUnpaid: ByCurrency;
  payoutsOnTheWay: ByCurrency;
}

export interface ProviderHome {
  id: string;
  businessName: string;
  status: "SUBMITTED" | "VERIFIED" | "REJECTED" | "SUSPENDED";
  reviewNote?: string;
  available: boolean;
  offered: number;
  activeJobs: HomeItem[];
  jobsDoneThisYear: number;
  receivedThisYear: ByCurrency;
  feesThisYear: ByCurrency;
  onTheWay: ByCurrency;
  licenceExpires?: string;
  insuranceExpires?: string;
}

export interface ReviewerHome {
  waiting: number;
  verified: number;
  feesThisMonth: ByCurrency;
  payoutsThisMonth: number;
}

/** Everyone's home page: one section for each way they use the platform; {@code roles} lists them, main first. */
export interface HomeownerHome {
  houseId?: string;
  address?: string;
  currency: string;
  thisMonth: number;
  thisYear: number;
  utilitiesThisYear: number;
  unpaid: number;
  /** HOUSE_COST (unpaid) or HOUSE_RECURRING (coming due) */
  dueSoon: HomeItem[];
  openRepairs: number;
  /** Repairs and repair bills waiting for them */
  toApprove: HomeItem[];
}

export interface Home {
  organization?: { id: string; name?: string; role: string; kind?: "BUSINESS" | "HOUSEHOLD" };
  /** A homeowner's own house (the organization is a household). */
  homeowner?: HomeownerHome;
  roles: HomeRole[];
  staff?: StaffHome;
  owner?: OwnerHome;
  tenant?: TenantHome;
  vendor?: VendorHome;
  provider?: ProviderHome;
  reviewer?: ReviewerHome;
  /** screenings: credit and background checks waiting for the applicant (kind SCREENING) */
  applicant?: { applications: HomeItem[]; screenings?: HomeItem[] };
  unavailable: string[];
}

/**
 * The home page for the organization chosen, or, for someone in none yet (outside the OrgProvider's
 * children), the sections that belong to no one organization: provider, reviewer, applicant.
 */
export function useHome() {
  const api = useApi();
  const orgId = useContext(OrgContext)?.org.orgId;
  return useQuery({
    queryKey: [orgId ?? "no-organization", "home"],
    queryFn: () => api.get<Home>("/v1/home", undefined, { org: orgId !== undefined }),
    refetchInterval: 5 * 60_000,
  });
}
