import { useNavigate } from "react-router";
import { PageHeader } from "../components/ui";
import { useOrg } from "../org/OrgProvider";
import { StartOrganization } from "../org/StartOrganization";

/** Another organization, for someone already in one: they switch to it once it exists. */
export function NewOrganizationPage() {
  const { switchTo } = useOrg();
  const navigate = useNavigate();
  return (
    <>
      <PageHeader title="New organization" subtitle="A separate company or portfolio, with its own properties, team and books." />
      <section className="panel">
        <StartOrganization
          onCreated={(orgId) => {
            switchTo(orgId);
            navigate("/");
          }}
          onCancel={() => navigate(-1)}
        />
      </section>
    </>
  );
}
