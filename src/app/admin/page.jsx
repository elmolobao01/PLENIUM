import AdminDashboard from "./admin-dashboard";
import { requireAuthenticatedUser } from "./auth-guard";

export const metadata = {
  title: "Centro de Controle ROOT | PLENIUM",
  description: "Painel executivo do ecossistema PLENIUM.",
};

export default async function AdminPage() {
  const { user } = await requireAuthenticatedUser(["NEXUS_ROOT","NEXUS_ADMIN"]);
  const name = user.user_metadata?.full_name?.trim() || user.user_metadata?.name?.trim();
  return <AdminDashboard viewerName={name}/>;
}
