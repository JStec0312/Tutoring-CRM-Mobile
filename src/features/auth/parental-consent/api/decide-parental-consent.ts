import type { ApiClient } from "@/shared/api/api-client";

export function decideParentalConsent(api: ApiClient, token: string, accepted: boolean, consentVersion: string) {
  return api.post("/api/auth/parental-consent/decision", {
    token, accepted, consentVersion,
  }, { auth: false });
}
