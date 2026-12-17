import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "../api/ApiProvider";
import type { Membership, Role } from "../api/types";
import { readSetting, writeSetting } from "../lib/storage";
import { ErrorBox, Loading } from "../components/ui";
import { StartOrganization } from "./StartOrganization";

const STORAGE_KEY = "pmp.org";

export interface OrgState {
  org: Membership;
  memberships: Membership[];
  switchTo: (orgId: string) => void;
  /** Staff and above see the whole organization. */
  isStaff: boolean;
  /** Managers and admins approve, pay and change things. */
  canManage: boolean;
}

/** Exported for tests, which provide an organization without fetching one. */
export const OrgContext = createContext<OrgState | null>(null);

const STAFF: Role[] = ["ADMIN", "MANAGER", "STAFF"];
const MANAGERS: Role[] = ["ADMIN", "MANAGER"];

/**
 * The organization the console works in. A person in several picks one; the choice is sent as
 * X-Org-Id with every request (see ApiClient) and remembered in this browser.
 */
/** @param onChange stores the chosen id where the API client reads it; called during render, so it must only do that */
export function OrgProvider({ onChange, children }: { onChange: (orgId: string) => void; children: ReactNode }) {
  const api = useApi();
  const memberships = useQuery({
    queryKey: ["me", "organizations"],
    queryFn: () => api.get<Membership[]>("/v1/me/organizations", undefined, { org: false }),
    staleTime: 5 * 60_000,
  });
  const [chosen, setChosen] = useState<string | null>(() => readSetting(STORAGE_KEY));

  const list = memberships.data ?? [];
  const org = list.find((m) => m.orgId === chosen) ?? list[0];

  // Set before anything below renders: children's queries start in their own effects, which run
  // before this component's. onChange only stores the id where the API client reads it.
  if (org) onChange(org.orgId);

  const value = useMemo<OrgState | null>(
    () =>
      org
        ? {
            org,
            memberships: list,
            switchTo: (orgId) => {
              writeSetting(STORAGE_KEY, orgId);
              onChange(orgId);
              setChosen(orgId);
            },
            isStaff: STAFF.includes(org.role),
            canManage: MANAGERS.includes(org.role),
          }
        : null,
    [org, list, onChange],
  );

  if (memberships.isPending) return <Loading what="your organizations" />;
  if (memberships.isError) return <ErrorBox error={memberships.error} />;
  if (!value) {
    return (
      <div className="center-card">
        <h1>No organization yet</h1>
        <p className="muted">
          Start one for your company or your own properties. Joining someone else's? Ask a manager to invite you,
          then open the link in the invitation email.
        </p>
        <StartOrganization
          onCreated={(orgId) => {
            writeSetting(STORAGE_KEY, orgId);
            setChosen(orgId);
          }}
        />
      </div>
    );
  }
  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg(): OrgState {
  const state = useContext(OrgContext);
  if (!state) throw new Error("useOrg needs an OrgProvider");
  return state;
}
