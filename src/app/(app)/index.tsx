import { Redirect } from "expo-router";

import { UnsupportedPortalScreen } from "@/features/portals/UnsupportedPortalScreen";
import { useAuth } from "@/shared/session/AuthProvider";
import { getPortalRoute } from "@/shared/session/portal-route";
import { getPendingInvitation, getPendingInvitationKind } from "@/features/student-invitations/models/pending-invitation";

export default function PortalIndex() {
  const { roles } = useAuth();
  const portal = getPortalRoute(roles);
  const invitationToken = getPendingInvitation();

  if (invitationToken) {
    let pathname: "/invitations/[token]" | "/parent-invitations/[token]" = "/invitations/[token]";
    if (getPendingInvitationKind() === "parent") pathname = "/parent-invitations/[token]";
    return <Redirect href={{ pathname, params: { token: invitationToken } }} />;
  }

  return portal ? <Redirect href={portal} /> : <UnsupportedPortalScreen />;
}
