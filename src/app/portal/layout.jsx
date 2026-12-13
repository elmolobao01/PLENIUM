import "../admin/globals.css";
import SingleTab from "./single-tab";
import { requireAuthenticatedUser } from "./auth-guard";

export default async function PortalLayout({ children }) {
  const session = await requireAuthenticatedUser([
    "CLIENT_ADMIN",
    "MANAGER",
    "SUPERVISOR",
    "OPERATOR",
    "VIEWER",
  ]);
  return <SingleTab session={{profile:session.profile,organizationId:session.organizationId,user:{id:session.user.id,displayName:session.displayName}}}>{children}</SingleTab>;
}
