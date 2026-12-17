import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useApi } from "../api/ApiProvider";
import { ErrorBox } from "../components/ui";

interface Created {
  id: string;
  name: string;
}

/**
 * Starts an organization (a property management company, or a landlord's own): the person who starts it
 * is its admin, and can then add properties and invite their team.
 */
export function StartOrganization({ onCreated, onCancel }: { onCreated: (orgId: string) => void; onCancel?: () => void }) {
  const api = useApi();
  const client = useQueryClient();
  const [name, setName] = useState("");
  const create = useMutation({
    mutationFn: (orgName: string) => api.post<Created>("/v1/organizations", { name: orgName }),
    onSuccess: async (org) => {
      await client.invalidateQueries({ queryKey: ["me", "organizations"] });
      onCreated(org.id);
    },
  });
  return (
    <form
      className="start-org"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) create.mutate(name.trim());
      }}
    >
      <label className="field">
        <span>Organization name</span>
        <input value={name} maxLength={200} autoFocus placeholder="Lakeview Property Management"
          onChange={(e) => setName(e.target.value)} />
      </label>
      <p className="muted small">You'll be its admin: add properties, then invite your team from Team.</p>
      {create.isError && <ErrorBox error={create.error} />}
      <div className="actions">
        <button className="button primary" type="submit" disabled={create.isPending || !name.trim()}>
          {create.isPending ? "Creating…" : "Create organization"}
        </button>
        {onCancel && (
          <button className="button" type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
