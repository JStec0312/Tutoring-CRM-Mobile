import { useLocalSearchParams } from "expo-router";
import { ConfirmEmailScreen } from "@/features/auth/confirm-email/components/ConfirmEmailScreen";

export default function ConfirmEmailRoute() {
  const { token } = useLocalSearchParams<{ token?: string | string[] }>();
  let confirmationToken = "";
  if (typeof token === "string") {
    confirmationToken = token.trim();
  }
  return <ConfirmEmailScreen key={confirmationToken} token={confirmationToken} />;
}
