import AdminDashboard from "../admin-dashboard";
import { requireAuthenticatedUser } from "../auth-guard";

export default async function SessionsPage(){
 const {user}=await requireAuthenticatedUser(["NEXUS_ROOT","NEXUS_ADMIN"]);
 const name=user.user_metadata?.full_name?.trim()||user.user_metadata?.name?.trim();
 return <AdminDashboard initialSection="Sessões" viewerName={name}/>;
}
