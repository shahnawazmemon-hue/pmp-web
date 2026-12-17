import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { useKey } from "./queries";
import type {
  InvitePurpose,
  IssuedInvitation,
  Invitation,
  Lease,
  Member,
  NewLease,
  NewProperty,
  Property,
  Role,
  Unit,
  UnitInput,
  Vendor,
  VendorInput,
} from "./types";

// The calls behind the console's create and edit screens. Each mutation refreshes what it changes:
// the lists it appears in, and the rent roll that the portfolio and dashboard are built from.

// ---- properties and units ----

/** Every property of the organization (up to 500), oldest first. */
export function useProperties() {
  const api = useApi();
  return useQuery({
    queryKey: useKey("properties"),
    queryFn: () => api.get<Property[]>("/v1/properties", { limit: 500 }),
  });
}

export function useCreateProperty() {
  const api = useApi();
  const client = useQueryClient();
  const properties = useKey("properties");
  const roll = useKey("rent-roll");
  return useMutation({
    mutationFn: (property: NewProperty) => api.post<Property>("/v1/properties", property),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: properties });
      void client.invalidateQueries({ queryKey: roll });
    },
  });
}

/** Adds a unit, or changes one when {@code unitId} is given. */
export function useSaveUnit(propertyId: string) {
  const api = useApi();
  const client = useQueryClient();
  const property = useKey("property", propertyId);
  const roll = useKey("rent-roll");
  return useMutation({
    mutationFn: ({ unitId, unit }: { unitId?: string; unit: UnitInput }) =>
      unitId
        ? api.put<Unit>(`/v1/properties/${propertyId}/units/${unitId}`, unit)
        : api.post<Unit>(`/v1/properties/${propertyId}/units`, unit),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: property });
      void client.invalidateQueries({ queryKey: roll });
    },
  });
}

// ---- leases ----

export function useCreateLease() {
  const api = useApi();
  const client = useQueryClient();
  const leases = useKey("leases");
  return useMutation({
    mutationFn: (lease: NewLease) => api.post<Lease>("/v1/leases", lease),
    onSuccess: () => void client.invalidateQueries({ queryKey: leases }),
  });
}

/** A draft becomes active: rent is charged from its start, the deposit at once. */
export function useSignLease(leaseId: string) {
  const api = useApi();
  const client = useQueryClient();
  const lease = useKey("lease", leaseId);
  const leases = useKey("leases");
  const roll = useKey("rent-roll");
  return useMutation({
    mutationFn: () => api.post<Lease>(`/v1/leases/${leaseId}/sign`),
    onSuccess: (signed) => {
      client.setQueryData(lease, signed);
      void client.invalidateQueries({ queryKey: lease });
      void client.invalidateQueries({ queryKey: leases });
      void client.invalidateQueries({ queryKey: roll });
    },
  });
}

// ---- vendors ----

/** Registers a vendor, or changes one when {@code vendorId} is given. */
export function useSaveVendor() {
  const api = useApi();
  const client = useQueryClient();
  const vendors = useKey("vendors");
  return useMutation({
    mutationFn: ({ vendorId, vendor }: { vendorId?: string; vendor: VendorInput }) =>
      vendorId ? api.put<Vendor>(`/v1/vendors/${vendorId}`, vendor) : api.post<Vendor>("/v1/vendors", vendor),
    onSuccess: () => void client.invalidateQueries({ queryKey: vendors }),
  });
}

// ---- the team ----

export function useMembers() {
  const api = useApi();
  return useQuery({ queryKey: useKey("members"), queryFn: () => api.get<Member[]>("/v1/organization/members") });
}

export function useInvitations(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: useKey("invitations"),
    queryFn: () => api.get<Invitation[]>("/v1/organization/invitations"),
    enabled,
  });
}

/**
 * Invites someone. The team by email (the link works once, for that address); tenants and owners by email
 * (they join by themselves when they sign in with it), by link, or by the code that comes back.
 */
export function useInvite() {
  const api = useApi();
  const client = useQueryClient();
  const invitations = useKey("invitations");
  return useMutation({
    mutationFn: ({ email, role, purpose = "TEAM" }: { email: string; role?: Role; purpose?: InvitePurpose }) =>
      api.post<IssuedInvitation>("/v1/organization/invitations", {
        email: email.trim() || undefined,
        role: purpose === "TEAM" ? role : undefined,
        purpose,
      }),
    onSuccess: () => void client.invalidateQueries({ queryKey: invitations }),
  });
}

export function useRevokeInvitation() {
  const api = useApi();
  const client = useQueryClient();
  const invitations = useKey("invitations");
  return useMutation({
    mutationFn: (id: string) => api.delete(`/v1/organization/invitations/${id}`),
    onSuccess: () => void client.invalidateQueries({ queryKey: invitations }),
  });
}

export function useChangeRole() {
  const api = useApi();
  const client = useQueryClient();
  const members = useKey("members");
  return useMutation({
    mutationFn: ({ subject, role }: { subject: string; role: Role }) =>
      api.put<Member>(`/v1/organization/members/${encodeURIComponent(subject)}/role`, { role }),
    onSuccess: () => void client.invalidateQueries({ queryKey: members }),
  });
}

export function useRemoveMember() {
  const api = useApi();
  const client = useQueryClient();
  const members = useKey("members");
  return useMutation({
    mutationFn: (subject: string) => api.delete(`/v1/organization/members/${encodeURIComponent(subject)}`),
    onSuccess: () => void client.invalidateQueries({ queryKey: members }),
  });
}
