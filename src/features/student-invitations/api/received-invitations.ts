import type { ApiClient } from "@/shared/api/api-client";

export type ReceivedInvitation = {
  invitationId: string;
  type: "Tutor" | "Parent";
  senderName: string;
  title: string | null;
  subject: string | null;
  createdAtUtc: string;
  validUntilUtc: string;
};

export function getReceivedInvitations(api: ApiClient, signal: AbortSignal) {
  return api.get<ReceivedInvitation[]>("/api/students/me/invitations", { signal });
}

export function acceptReceivedInvitation(api: ApiClient, invitation: ReceivedInvitation) {
  return api.post(`/api/students/me/invitations/${encodeURIComponent(invitation.invitationId)}/accept`, {
    type: invitation.type,
  });
}
