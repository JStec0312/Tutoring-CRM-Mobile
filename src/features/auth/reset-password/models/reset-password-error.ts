import { ApiError } from "@/shared/api/api-error";

export function getResetPasswordError(error: unknown): { message: string; invalidLink?: true } {
  if (error instanceof ApiError) {
    if (error.code === "Auth.InvalidPasswordResetToken") {
      return { message: "This link is invalid or has expired.", invalidLink: true };
    }
    if (error.code === "Password.PolicyViolation") {
      return { message: "The password does not meet the requirements." };
    }
    if (error.code === "Network.Unavailable") {
      return { message: "Cannot connect to the server." };
    }
    if (error.status === 429) {
      return { message: "Too many attempts. Please try again shortly." };
    }
  }

  return { message: "Could not change your password. Please try again." };
}
