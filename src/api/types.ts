// Shapes of the PMP API's JSON, as the backend's Java records produce them. Dates are ISO strings
// (yyyy-mm-dd), instants ISO date-times, ids UUID strings, amounts JSON numbers.

export type Uuid = string;
export type IsoDate = string;
export type IsoInstant = string;

export interface Money {
  amount: number;
  currency: string;
}

export type Role = "ADMIN" | "MANAGER" | "STAFF" | "MEMBER";

/** Someone in the organization: staff, tenants and vendors alike (GET /v1/organization/members). */
export interface Member {
  subject: string;
  role: Role;
  email: string | null;
  joinedAt: IsoInstant;
  invitedBy: string | null;
}

/** Why someone is invited: the team (any role), or as a tenant or an owner (always a member). */
export type InvitePurpose = "TEAM" | "TENANT" | "OWNER";

export interface Invitation {
  id: Uuid;
  /** Missing for an invitation by code only. */
  email?: string;
  role: Role;
  invitedBy: string;
  createdAt: IsoInstant;
  expiresAt: IsoInstant;
  purpose?: InvitePurpose;
}

/** Returned once: the link's token, and for tenants and owners a code to read out. */
export interface IssuedInvitation {
  invitation: Invitation;
  token: string;
  code?: string;
}

/** What brings someone here, asked once after they register. */
export type Intent = "MANAGER" | "OWNER" | "TENANT" | "PROSPECT" | "PROVIDER" | "HOMEOWNER";

export interface Membership {
  orgId: Uuid;
  orgName: string;
  role: Role;
  /** HOUSEHOLD: a homeowner's own house, not a landlord's business (missing from older servers). */
  kind?: "BUSINESS" | "HOUSEHOLD";
}

// ---- properties ----

export interface Listing {
  type: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  areaSqFt: number | null;
  askingRent: number | null;
  currency: string | null;
  availableFrom: IsoDate | null;
  listed: boolean;
  description: string | null;
}

export interface Property {
  id: Uuid;
  orgId: Uuid;
  line1: string;
  city: string;
  region: string | null;
  postalCode: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  listing: Listing | null;
  version: number;
  createdAt: IsoInstant;
  updatedAt: IsoInstant | null;
}

export interface Unit {
  id: Uuid;
  propertyId: Uuid;
  label: string;
  bedrooms: number | null;
  bathrooms: number | null;
  areaSqFt: number | null;
  marketRent: number | null;
  currency: string | null;
  offline: boolean;
  listed: boolean;
  availableFrom: IsoDate | null;
  description: string | null;
}

export interface UnitOccupancy {
  unitId: Uuid;
  label: string;
  status: "OCCUPIED" | "VACANT" | "OFFLINE";
  leaseId: Uuid | null;
  leaseEnds: IsoDate | null;
  moveOutDate: IsoDate | null;
}

export interface OwnerShare {
  subject: string;
  share: number;
}

// ---- leases and billing ----

export type LeaseStatus = "DRAFT" | "ACTIVE" | "ENDED";

export type PartyRole = "PRIMARY" | "CO_TENANT" | "OCCUPANT" | "GUARANTOR";

export interface Party {
  subject: string;
  email: string | null;
  role: PartyRole;
}

export interface Lease {
  id: Uuid;
  propertyId: Uuid;
  unitId: Uuid | null;
  status: LeaseStatus;
  startDate: IsoDate;
  endDate: IsoDate;
  monthlyRent: Money;
  dueDay: number;
  securityDeposit: Money;
  parties: Party[];
  moveOutDate: IsoDate | null;
  endedOn: IsoDate | null;
  endReason: string | null;
  renewalOf: Uuid | null;
}

export interface Charge {
  id: Uuid;
  leaseId: Uuid;
  kind: "RENT" | "DEPOSIT" | "LATE_FEE" | "DEDUCTION";
  periodStart: IsoDate;
  periodEnd: IsoDate;
  dueDate: IsoDate;
  amount: Money;
  amountPaid: Money;
  status: "OPEN" | "PARTIALLY_PAID" | "PAID" | "WAIVED";
}

export interface LeaseBalance {
  leaseId: Uuid;
  amountDue: Money;
  unappliedCredit: Money;
}

export interface Payment {
  id: Uuid;
  leaseId: Uuid;
  payer: string;
  methodId: Uuid;
  rail: "CARD" | "ACH" | "WALLET";
  amount: Money;
  status: "PENDING" | "PROCESSING" | "SETTLED" | "FAILED" | "RETURNED";
  autopay: boolean;
  failureCode: string | null;
  failureMessage: string | null;
  createdAt: IsoInstant;
  settledAt: IsoInstant | null;
}

// ---- vendor bills ----

export type BillStatus = "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "PAYING" | "PAID";
export type BillPaymentMethod = "PAYOUT" | "CHECK" | "BANK_TRANSFER" | "CASH" | "CARD" | "OTHER";

export interface Bill {
  id: Uuid;
  vendorId: Uuid;
  vendorName: string | null;
  propertyId: Uuid;
  requestId: Uuid;
  amount: Money;
  invoicedOn: IsoDate;
  dueDate: IsoDate;
  status: BillStatus;
  approvedBy: string | null;
  approvedAt: IsoInstant | null;
  rejectedBy: string | null;
  rejectionReason: string | null;
  payoutId: Uuid | null;
  paymentMethod: BillPaymentMethod | null;
  paymentReference: string | null;
  paidOn: IsoDate | null;
  paidBy: string | null;
  createdAt: IsoInstant;
}

// ---- reports ----

export type UnitStatus = "OCCUPIED" | "NOTICE" | "VACANT" | "OFFLINE";

export interface RentRollRow {
  propertyId: Uuid;
  address: string;
  unitId: Uuid;
  unit: string;
  status: UnitStatus;
  tenants: string | null;
  leaseId: Uuid | null;
  leaseStart: IsoDate | null;
  leaseEnd: IsoDate | null;
  moveOut: IsoDate | null;
  rent: number | null;
  marketRent: number | null;
  depositHeld: number | null;
  balance: number | null;
  currency: string | null;
}

/** Amounts by currency code. */
export type ByCurrency = Record<string, number>;

export interface RentRoll {
  asOf: IsoDate;
  units: number;
  occupied: number;
  onNotice: number;
  vacant: number;
  offline: number;
  occupancyPercent: number;
  scheduledRent: ByCurrency;
  marketRent: ByCurrency;
  balance: ByCurrency;
  rows: RentRollRow[];
}

export interface DelinquencyRow {
  leaseId: Uuid;
  leaseStatus: LeaseStatus;
  propertyId: Uuid;
  address: string;
  unit: string | null;
  tenants: string | null;
  days0to30: number;
  days31to60: number;
  days61to90: number;
  over90: number;
  total: number;
  oldestDue: IsoDate;
  currency: string;
}

export interface Delinquency {
  asOf: IsoDate;
  total: ByCurrency;
  rows: DelinquencyRow[];
}

export interface AccountLine {
  account: string;
  name: string;
  amount: number;
}

export interface PropertyResult {
  propertyId: Uuid;
  address: string;
  income: number;
  expenses: number;
  net: number;
}

export interface IncomeStatement {
  from: IsoDate;
  to: IsoDate;
  currency: string;
  income: AccountLine[];
  expenses: AccountLine[];
  totalIncome: number;
  totalExpenses: number;
  net: number;
  byProperty: PropertyResult[];
}

export interface OwnerProperty {
  propertyId: Uuid;
  address: string;
  share: number;
  income: number;
  expenses: number;
  net: number;
  collected: number;
}

export interface OwnerStatement {
  owner: string;
  from: IsoDate;
  to: IsoDate;
  currency: string;
  properties: OwnerProperty[];
  income: number;
  expenses: number;
  net: number;
  collected: number;
  distributions: number;
}

// ---- maintenance ----

export type Trade =
  | "PLUMBING" | "ELECTRICAL" | "HVAC" | "APPLIANCE" | "CARPENTRY" | "PAINTING" | "ROOFING"
  | "PEST_CONTROL" | "LOCKSMITH" | "CLEANING" | "LANDSCAPING" | "GENERAL";
export type Urgency = "EMERGENCY" | "URGENT" | "ROUTINE";
export type RequestStatus = "OPEN" | "ASSIGNED" | "COMPLETED" | "CANCELLED";
/** A tenant's request waits for a manager before any provider sees it; staff reports start approved. */
export type Approval = "PENDING" | "APPROVED" | "REJECTED";
/** LAPSED: an automatic offer nobody answered in time. WITHDRAWN: another vendor offered the same job accepted first. */
export type WorkOrderStatus =
  | "OFFERED" | "ACCEPTED" | "DECLINED" | "LAPSED" | "WITHDRAWN" | "IN_PROGRESS" | "COMPLETED";

export interface ServiceRequest {
  id: Uuid;
  propertyId: Uuid;
  unitId: Uuid | null;
  leaseId: Uuid | null;
  category: Trade;
  urgency: Urgency;
  title: string;
  description: string | null;
  status: RequestStatus;
  reportedBy: string;
  createdAt: IsoInstant;
  dispatchDueAt: IsoInstant;
  escalated: boolean;
  approval?: Approval;
  decidedBy?: string;
  decidedAt?: IsoInstant;
  costLimit?: Money;
  decisionNote?: string;
}

export interface WorkOrder {
  id: Uuid;
  requestId: Uuid;
  vendorId: Uuid;
  status: WorkOrderStatus;
  quote: Money | null;
  invoice: Money | null;
  notes: string | null;
  offeredAt: IsoInstant;
  acceptedAt: IsoInstant | null;
  checkedInAt: IsoInstant | null;
  completedAt: IsoInstant | null;
  /** Offered by the platform (an emergency), not by a manager. */
  autoOffered: boolean;
  /** For an automatic offer: when it lapses if not accepted. */
  answerBy: IsoInstant | null;
}

export interface Rating {
  workOrderId: Uuid;
  vendorId: Uuid;
  stars: number;
  comment: string | null;
  ratedBy: string;
  ratedAt: IsoInstant;
}

export type DocumentOwner = "PROPERTY" | "LEASE" | "SERVICE_REQUEST" | "WORK_ORDER";
export type DocumentKind =
  | "PHOTO" | "VIDEO" | "FLOOR_PLAN" | "LEASE_AGREEMENT" | "INVOICE" | "INSPECTION_REPORT" | "RECEIPT" | "CERTIFICATE" | "HOUSE_RULES" | "OTHER";

export interface DocumentView {
  id: Uuid;
  ownerType: DocumentOwner;
  ownerId: Uuid;
  kind: DocumentKind;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  /** PROCESSING: being scanned for malware and, for photos, copied to screen sizes (a few seconds). */
  status: "PENDING_UPLOAD" | "PROCESSING" | "AVAILABLE" | "REJECTED" | "EXPIRED";
  uploadedBy: string;
  createdAt: IsoInstant;
  availableAt: IsoInstant | null;
  /** A photo's or video's size, upright; null for other files. */
  width: number | null;
  height: number | null;
  /**
   * Copies made of it, without metadata. A photo (also HEIC, HEIF, WebP): "thumb" (480 px) and
   * "display" (1600 px) JPEGs. A video: "thumb", a still from it, and "display", an MP4 every browser plays.
   */
  renditions: string[];
}

export interface UploadTicket {
  documentId: Uuid;
  uploadUrl: string;
  headers: Record<string, string>;
  expiresAt: IsoInstant;
}

export type Rendition = "thumb" | "display" | "original";

export interface DownloadLink {
  url: string;
  expiresAt: IsoInstant;
}

export interface Vendor {
  id: Uuid;
  name: string;
  trades: Trade[];
  email: string | null;
  phone: string | null;
  userSubject: string | null;
  baseLatitude: number;
  baseLongitude: number;
  serviceRadiusKm: number;
  /** Not known for someone a homeowner added themselves. */
  licenseExpiresOn?: IsoDate | null;
  insuranceExpiresOn?: IsoDate | null;
  rating: number | null;
  ratingCount: number;
  active: boolean;
  /** Set when the vendor came from the marketplace: their details are their own; the organization can only block them. */
  marketplaceProviderId?: Uuid;
}

export interface VendorMatch {
  vendor: Vendor;
  distanceKm: number;
  /** Best fit first: 0 to 1, from their record here, rating, distance and knowing the property */
  score?: number;
  /** Why, in plain words ("took 9 of 10 offers", "has worked at this property before") */
  reasons?: string[];
}

// ---- what the create and edit screens send ----

export interface NewProperty {
  line1: string;
  city: string;
  region?: string;
  postalCode?: string;
  countryCode: string;
  /** Left out (both): the API looks the address up on the map. */
  latitude?: number;
  longitude?: number;
  timeZone: string;
  /** Unit labels; left empty, the property gets one unit, "Main". */
  units: string[];
}

export interface UnitInput {
  label: string;
  bedrooms?: number;
  bathrooms?: number;
  areaSqFt?: number;
  marketRent?: string;
  currency?: string;
  offline: boolean;
}

export interface NewLease {
  propertyId: Uuid;
  unitId?: Uuid;
  startDate: IsoDate;
  endDate: IsoDate;
  monthlyRent: string;
  securityDeposit: string;
  currency: string;
  dueDay: number;
  parties: Array<{ subject: string; email: string | null; role: PartyRole }>;
}

/** A repair provider in the marketplace, outside any organization; the platform verifies them. */
export type ProviderStatus = "SUBMITTED" | "VERIFIED" | "REJECTED" | "SUSPENDED";

export interface Provider {
  id: Uuid;
  userSubject: string;
  businessName: string;
  contactName?: string;
  email?: string;
  phone: string;
  trades: Trade[];
  baseLatitude: number;
  baseLongitude: number;
  serviceRadiusKm: number;
  licenseNumber: string;
  licenseRegion?: string;
  licenseExpiresOn: IsoDate;
  insuranceCarrier: string;
  insurancePolicy: string;
  insuranceExpiresOn: IsoDate;
  status: ProviderStatus;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: IsoInstant;
  available: boolean;
  rating: number;
  ratingCount: number;
  createdAt: IsoInstant;
}

export interface VendorInput {
  name: string;
  trades: Trade[];
  email?: string;
  phone?: string;
  userSubject?: string;
  baseLatitude: number;
  baseLongitude: number;
  serviceRadiusKm: number;
  licenseExpiresOn?: IsoDate;
  insuranceExpiresOn?: IsoDate;
  active?: boolean;
}

