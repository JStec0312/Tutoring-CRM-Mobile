import { Redirect } from "expo-router";

import { UnsupportedPortalScreen } from "@/features/portals/UnsupportedPortalScreen";
import { useAuth } from "@/shared/session/AuthProvider";
import { getPortalRoute } from "@/shared/session/portal-route";
import { getPendingInvitation } from "@/features/student-invitations/models/pending-invitation";

export default function PortalIndex() {
  const { roles } = useAuth();
  const portal = getPortalRoute(roles);
  const invitationToken = getPendingInvitation();

  if (invitationToken) {
    return <Redirect href={{ pathname: "/invitations/[token]", params: { token: invitationToken } }} />;
  }

  return portal ? <Redirect href={portal} /> : <UnsupportedPortalScreen />;
}
