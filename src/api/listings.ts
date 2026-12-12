import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type { IsoDate, IsoInstant, Listing, Property, Unit, Uuid } from "./types";

// The console's side of the public listings: what a property shows, its gallery, and the people
// who asked for a tour or applied.

export const AMENITIES = [
  "PARKING", "GARAGE", "EV_CHARGING", "IN_UNIT_LAUNDRY", "SHARED_LAUNDRY", "AIR_CONDITIONING", "HEATING",
  "DISHWASHER", "BALCONY", "YARD", "POOL", "GYM", "ELEVATOR", "WHEELCHAIR_ACCESS", "FURNISHED", "STORAGE",
  "DOORMAN", "BIKE_STORAGE",
] as const;
export const UTILITIES = ["WATER", "ELECTRICITY", "GAS", "HEAT", "TRASH", "INTERNET"] as const;
export const PROPERTY_TYPES = ["APARTMENT", "CONDO", "TOWNHOUSE", "SINGLE_FAMILY", "MULTI_FAMILY", "COMMERCIAL"] as const;
export type Pets = "NONE" | "CATS" | "DOGS" | "CATS_AND_DOGS";
export type MediaKind = "PHOTO" | "VIDEO" | "FLOOR_PLAN";

export interface ListingDetails {
  amenities: string[];
  pets: Pets;
  smokingAllowed: boolean;
  utilitiesIncluded: string[];
}

export interface GalleryItem {
  documentId: Uuid;
  /** Shown only with this unit; null: with every unit of the property. */
  unitId: Uuid | null;
  kind: MediaKind;
  caption: string | null;
}

export interface ListingExtras {
  details: ListingDetails;
  media: GalleryItem[];
}

export function useListingExtras(propertyId: string) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("property", propertyId, "extras"),
    queryFn: () => api.get<ListingExtras>(`/v1/properties/${propertyId}/listing/extras`),
  });
}

export function useSaveListingDetails(propertyId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("property", propertyId, "extras");
  return useMutation({
    mutationFn: (details: ListingDetails) => api.put<ListingExtras>(`/v1/properties/${propertyId}/listing/details`, details),
    onSuccess: (extras) => client.setQueryData(key, extras),
  });
}

/** The whole gallery, in order: it replaces the one before. */
export function useSaveGallery(propertyId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("property", propertyId, "extras");
  return useMutation({
    mutationFn: (items: GalleryItem[]) =>
      api.put<ListingExtras>(`/v1/properties/${propertyId}/listing/media`, {
        items: items.map((i) => ({ ...i, caption: i.caption?.trim() || null })),
      }),
    onSuccess: (extras) => client.setQueryData(key, extras),
  });
}

/**
 * The property's type. A property with one unit keeps that unit's advert: the API takes the whole
 * listing, and clears what is left out.
 */
export function useSetPropertyType(property: Property, units: Unit[]) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("property", property.id);
  return useMutation({
    mutationFn: (type: string | null) => {
      const unit = units.length === 1 ? units[0] : undefined;
      const body: Partial<Listing> = unit
        ? {
            type,
            bedrooms: unit.bedrooms,
            bathrooms: unit.bathrooms,
            areaSqFt: unit.areaSqFt,
            askingRent: unit.marketRent,
            currency: unit.currency,
            availableFrom: unit.availableFrom,
            listed: unit.listed,
            description: unit.description,
          }
        : { type };
      return api.put<Property>(`/v1/properties/${property.id}/listing`, body);
    },
    onSuccess: (saved) => {
      client.setQueryData(key, saved);
      void client.invalidateQueries({ queryKey: key });
    },
  });
}

export interface UnitAdvert {
  listed: boolean;
  availableFrom?: IsoDate | null;
  description?: string | null;
}

/** Lists a unit in the public search, or takes it down. */
export function useUnitAdvert(propertyId: string) {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("property", propertyId);
  return useMutation({
    mutationFn: ({ unitId, advert }: { unitId: string; advert: UnitAdvert }) =>
      api.put<Unit>(`/v1/properties/${propertyId}/units/${unitId}/listing`, advert),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}

export interface Position {
  latitude: number;
  longitude: number;
  displayName: string;
}

/** Where an address is, from OpenStreetMap; 404 when it can't be found. */
export function useGeocode() {
  const api = useApi();
  return useMutation({
    mutationFn: (address: { line1: string; city: string; region?: string; postalCode?: string; countryCode: string }) =>
      api.get<Position>("/v1/places/geocode", address),
  });
}

// ---- prospects ----

export type TourStatus = "NEW" | "SCHEDULED" | "DONE" | "DECLINED";
export type ApplicationStatus = "SUBMITTED" | "REVIEWING" | "APPROVED" | "DECLINED" | "WITHDRAWN";

export interface TourView {
  id: Uuid;
  propertyId: Uuid;
  unitId: Uuid;
  listingTitle: string;
  name: string;
  email: string;
  phone: string | null;
  preferredTimes: string | null;
  message: string | null;
  status: TourStatus;
  createdAt: IsoInstant;
  updatedAt: IsoInstant | null;
  handledBy: string | null;
}

export interface ApplicationView {
  id: Uuid;
  propertyId: Uuid;
  unitId: Uuid;
  listingTitle: string;
  applicant: string;
  name: string;
  email: string;
  phone: string | null;
  moveIn: IsoDate | null;
  occupants: number | null;
  pets: string | null;
  monthlyIncome: number | null;
  currency: string | null;
  employer: string | null;
  currentAddress: string | null;
  message: string | null;
  status: ApplicationStatus;
  createdAt: IsoInstant;
  decidedAt: IsoInstant | null;
  decidedBy: string | null;
}

export function useTours(status?: TourStatus) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("tours", status ?? "all"),
    queryFn: () => api.get<TourView[]>("/v1/tour-requests", { status, limit: 200 }),
  });
}

export function useUpdateTour() {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("tours");
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: TourStatus }) =>
      api.put<TourView>(`/v1/tour-requests/${id}`, { status }),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}

export function useApplications(status?: ApplicationStatus) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("applications", status ?? "all"),
    queryFn: () => api.get<ApplicationView[]>("/v1/applications", { status, limit: 200 }),
  });
}

/** A manager's decision; the applicant is emailed. */
export function useDecide() {
  const api = useApi();
  const client = useQueryClient();
  const key = useKey("applications");
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ApplicationStatus }) =>
      api.put<ApplicationView>(`/v1/applications/${id}`, { status }),
    onSuccess: () => void client.invalidateQueries({ queryKey: key }),
  });
}
