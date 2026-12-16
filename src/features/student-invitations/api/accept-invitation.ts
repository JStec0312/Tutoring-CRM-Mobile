import type { ApiClient } from "@/shared/api/api-client";

export function acceptInvitation(api: ApiClient, token: string) {
  return api.post<{ agreementId: string }>(
    `/api/student-invitations/${encodeURIComponent(token)}/accept`,
  );
}
