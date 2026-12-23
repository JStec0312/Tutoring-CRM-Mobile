import { useLocalSearchParams } from "expo-router";
import { InvitationScreen } from "@/features/student-invitations/components/InvitationScreen";
import { useAuth, useSessionManager } from "@/shared/session/AuthProvider";

export default function ParentInvitationRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  useAuth();
  const manager = useSessionManager();
  return <InvitationScreen key={`${token}:${manager.getGeneration()}`} token={token ?? ""} kind="parent" />;
}
