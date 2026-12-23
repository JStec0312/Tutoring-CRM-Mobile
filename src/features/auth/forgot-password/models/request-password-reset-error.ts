import { ApiError } from "@/shared/api/api-error";

export function getRequestPasswordResetError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "Auth.GoogleAccountHasNoPassword") {
      return "This account is linked to Google and has no password. Sign in with Google.";
    }
    if (error.code === "Email.InvalidEmailAddressFormat") {
      return "Enter a valid email address.";
    }
    if (error.code === "Network.Unavailable") {
      return "Cannot connect to the server.";
    }
    if (error.status === 429) {
      return "Too many attempts. Please try again shortly.";
    }
  }

  return "Could not request a password reset. Please try again.";
}
