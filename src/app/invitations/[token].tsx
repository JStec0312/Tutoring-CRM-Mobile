import { useLocalSearchParams } from "expo-router";
import { InvitationScreen } from "@/features/student-invitations/components/InvitationScreen";

export default function InvitationRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <InvitationScreen key={token} token={token ?? ""} />;
}
