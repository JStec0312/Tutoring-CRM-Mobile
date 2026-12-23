import { ApiError } from "@/shared/api/api-error";

export function getInvitationError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "ParentInvitations.NotFound") return "This invitation link is invalid. Ask the parent for a new invitation.";
    if (error.code === "ParentInvitations.Unavailable") return "This invitation has expired or has already been used.";
    if (error.code === "ParentInvitations.RecipientMismatch") return "This invitation belongs to another email address. Use the invited student account.";
    if (error.code === "Parents.AlreadyLinked") return "You are already connected with this parent.";
    if (error.code === "StudentInvitations.NotFound") {
      return "This invitation link is invalid. Ask your tutor for a new invitation.";
    }
    if (error.code === "StudentInvitations.Unavailable") {
      return "This invitation has expired or has already been used. Ask your tutor for a new invitation.";
    }
    if (error.code === "StudentInvitations.RecipientMismatch") {
      return "This invitation belongs to another email address. Sign in with the account your tutor invited.";
    }
    if (error.code === "Students.AlreadyAssigned") {
      return "You already have an active agreement with this tutor.";
    }
    if (error.status === 401) {
      return "Your session has expired. Sign in again to accept this invitation.";
    }
    if (error.status === 403) {
      return "Sign in with the student account your tutor invited.";
    }
    if (error.code === "Network.Unavailable") {
      return "Cannot connect to the server. Check your connection and try again.";
    }
  }
  return "Could not accept this invitation. Please try again.";
}
