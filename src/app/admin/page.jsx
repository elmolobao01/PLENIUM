import AdminDashboard from "./admin-dashboard";
import { requireAuthenticatedUser } from "./auth-guard";

export const metadata = {
  title: "Centro de Controle ROOT | PLENIUM",
  description: "Painel executivo do ecossistema PLENIUM.",
};

export default async function AdminPage() {
  const { displayName, profile } = await requireAuthenticatedUser(["NEXUS_ROOT","NEXUS_ADMIN"]);

  return <AdminDashboard allowSimulation={profile==="NEXUS_ROOT"} viewerName={displayName||undefined}/>;
}
