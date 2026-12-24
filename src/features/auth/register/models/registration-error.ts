import { ApiError } from "@/shared/api/api-error";

export function getRegistrationError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "Email.InvalidEmailAddressFormat":
        return "Enter a valid email address.";
      case "Email.AlreadyTaken":
        return "This email address is already taken.";
      case "Username.AlreadyTaken":
        return "This username is already taken.";
      case "Password.PolicyViolation":
        return "The password does not meet the requirements.";
      case "Request.Invalid":
      case "Http.400":
        return "Check your registration details and try again.";
      case "Network.Unavailable":
        return "Cannot connect to the server.";
    }

    if (error.status === 429) {
      return "Too many registration attempts. Please try again shortly.";
    }
  }

  return "Could not create your account. Please try again.";
}
