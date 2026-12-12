import { useMutation, useQuery } from "@tanstack/react-query";
import { useApi } from "../api/ApiProvider";

/** A photo, video or floor plan of a listing; its links work for a while (expiresAt). */
export interface ListingMedia {
  documentId: string;
  kind: "PHOTO" | "VIDEO" | "FLOOR_PLAN";
  caption?: string | null;
  contentType?: string | null;
  width?: number | null;
  height?: number | null;
  url?: string | null;
  displayUrl?: string | null;
  thumbUrl?: string | null;
  expiresAt?: string | null;
}

export interface Listing {
  id: string;
  propertyId: string;
  unitLabel: string;
  line1: string;
  city: string;
  region?: string | null;
  postalCode?: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  type?: string | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  areaSqFt?: number | null;
  askingRent?: number | null;
  currency?: string | null;
  availableFrom?: string | null;
  description?: string | null;
  distanceKm?: number | null;
  amenities: string[];
  pets: string;
  smokingAllowed: boolean;
  utilitiesIncluded: string[];
  media: ListingMedia[];
}

export interface ListingResults {
  total: number;
  page: number;
  size: number;
  items: Listing[];
}

export interface NearbyPlace {
  name: string;
  category: "SCHOOL" | "GROCERY" | "TRANSIT" | "PARK" | "HEALTH" | "RESTAURANT";
  kind: string;
  latitude: number;
  longitude: number;
  distanceM: number;
}

export interface Nearby {
  places: NearbyPlace[];
  attribution: string;
}

export interface ListingFilters {
  q?: string;
  minBedrooms?: string;
  maxRent?: string;
  types?: string;
  amenities?: string;
  pets?: string;
  bbox?: string;
  sort?: string;
  page?: string;
}

export const AMENITIES = [
  "PARKING", "GARAGE", "EV_CHARGING", "IN_UNIT_LAUNDRY", "SHARED_LAUNDRY", "AIR_CONDITIONING", "HEATING", "DISHWASHER",
  "BALCONY", "YARD", "POOL", "GYM", "ELEVATOR", "WHEELCHAIR_ACCESS", "FURNISHED", "STORAGE", "DOORMAN", "BIKE_STORAGE",
] as const;

export const UTILITIES = ["WATER", "ELECTRICITY", "GAS", "HEAT", "TRASH", "INTERNET"] as const;

export const PROPERTY_TYPES = ["APARTMENT", "CONDO", "TOWNHOUSE", "SINGLE_FAMILY", "MULTI_FAMILY", "COMMERCIAL"] as const;

/** No sign-in and no organization: the public listing calls. */
const PUBLIC = { org: false } as const;

export function useListings(filters: ListingFilters) {
  const api = useApi();
  return useQuery({
    queryKey: ["public", "listings", filters],
    queryFn: () =>
      api.get<ListingResults>("/v1/listings", { ...filters, currency: filters.maxRent ? "USD" : undefined, size: 50 }, PUBLIC),
    placeholderData: (previous) => previous,
  });
}

export function useListing(unitId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: ["public", "listing", unitId],
    queryFn: () => api.get<Listing>(`/v1/listings/${unitId}`, undefined, PUBLIC),
    enabled: !!unitId,
    // Its links expire after half an hour: fetch it again well before
    refetchInterval: 20 * 60_000,
  });
}

export function useNearby(unitId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: ["public", "nearby", unitId],
    queryFn: () => api.get<Nearby>(`/v1/listings/${unitId}/nearby`, undefined, PUBLIC),
    enabled: !!unitId,
    staleTime: 60 * 60_000,
  });
}

export interface TourRequest {
  name: string;
  email: string;
  phone?: string;
  preferredTimes?: string;
  message?: string;
  /** Hidden from people; a robot that fills it in is ignored. */
  website?: string;
}

export function useRequestTour(unitId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (request: TourRequest) => api.post<{ received: boolean }>(`/v1/listings/${unitId}/tour-requests`, request),
  });
}

export interface ApplicationForm {
  unitId: string;
  name: string;
  email?: string;
  phone?: string;
  moveIn?: string;
  occupants?: number;
  pets?: string;
  monthlyIncome?: number;
  currency?: string;
  employer?: string;
  currentAddress?: string;
  message?: string;
}

export interface MyApplication {
  id: string;
  unitId: string;
  listingTitle: string;
  status: "SUBMITTED" | "REVIEWING" | "APPROVED" | "DECLINED" | "WITHDRAWN";
  createdAt: string;
  decidedAt?: string | null;
}

export function useApply() {
  const api = useApi();
  return useMutation({ mutationFn: (form: ApplicationForm) => api.post<MyApplication>("/v1/me/applications", form) });
}

export function useMyApplications(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: ["public", "my-applications"],
    queryFn: () => api.get<MyApplication[]>("/v1/me/applications", undefined, PUBLIC),
    enabled,
  });
}

export function distance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`;
}
