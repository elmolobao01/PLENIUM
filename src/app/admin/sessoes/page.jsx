import AdminDashboard from "../admin-dashboard";
import { requireAuthenticatedUser } from "../auth-guard";

export default async function SessionsPage(){
 const { displayName }=await requireAuthenticatedUser(["NEXUS_ROOT","NEXUS_ADMIN"]);

 return <AdminDashboard initialSection="Sessões" viewerName={displayName||undefined}/>;
}
