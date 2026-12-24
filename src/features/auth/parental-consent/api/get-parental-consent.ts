import type { ApiClient } from "@/shared/api/api-client";
import { ApiError } from "@/shared/api/api-error";
import type { ParentalConsent } from "../models/parental-consent";

export async function getParentalConsent(api: ApiClient, token: string, signal?: AbortSignal): Promise<ParentalConsent> {
  const response = await api.get<ParentalConsent>(
    `/api/auth/parental-consent?token=${encodeURIComponent(token)}`,
    { auth: false, signal },
  );
  if (!response || typeof response.studentEmail !== "string" || !response.studentEmail.trim() ||
    typeof response.consentText !== "string" || !response.consentText.trim() ||
    typeof response.consentVersion !== "string" || !response.consentVersion.trim()) {
    throw new ApiError(200, "Response.InvalidParentalConsent");
  }
  return response;
}
