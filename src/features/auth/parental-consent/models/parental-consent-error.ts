import { ApiError } from "@/shared/api/api-error";

export function getParentalConsentError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) {
      return "This consent request is invalid, expired, already used or has changed. Reload the request to check its status.";
    }
    if (error.code === "Network.Unavailable") {
      return "Cannot connect to the server. Check your connection and try again.";
    }
    if (error.status === 429) {
      return "Too many requests. Please try again shortly.";
    }
  }
  return "Could not complete the consent request. Please try again.";
}
