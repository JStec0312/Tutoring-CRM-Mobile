import { useLocalSearchParams } from "expo-router";
import { ParentalConsentScreen } from "@/features/auth/parental-consent/components/ParentalConsentScreen";

export default function ParentalConsentRoute() {
  const { token } = useLocalSearchParams<{ token?: string | string[] }>();
  let consentToken = "";
  if (typeof token === "string") {
    consentToken = token.trim();
  }
  return <ParentalConsentScreen key={consentToken} token={consentToken} />;
}
