import { useHome } from "../api/home";
import { BRAND, HouseIcon } from "../components/Brand";
import { Loading } from "../components/ui";
import { Sections } from "../pages/HomePage";
import { Welcome } from "./Welcome";

/**
 * Someone in no organization yet. A marketplace provider, the platform's reviewer or someone who applied
 * for a home has a home page all the same; under it, the ways to join or start an organization. There is
 * no router here (it lives inside the organization), so nothing on this page is a router link.
 */
export function NoOrganizationHome({ onCreated }: { onCreated: (orgId: string) => void }) {
  const home = useHome();
  if (home.isPending) return <Loading what="your home page" />;
  const roles = (home.data?.roles ?? []).filter((r) => r !== "NEWCOMER");
  if (!home.data || roles.length === 0) return <Welcome onCreated={onCreated} />;
  return (
    <div className="home-alone">
      <div className="brand" aria-hidden="true"><HouseIcon size={18} /> <span>{BRAND}</span></div>
      <h1>Home</h1>
      <Sections home={home.data} withoutOrganization />
      <Welcome onCreated={onCreated} />
    </div>
  );
}
