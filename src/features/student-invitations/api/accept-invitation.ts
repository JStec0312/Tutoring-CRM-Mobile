import type { ApiClient } from "@/shared/api/api-client";

export function acceptInvitation(api: ApiClient, token: string, kind: "student" | "parent" = "student") {
  let path = "student-invitations";
  if (kind === "parent") path = "parent-invitations";
  return api.post(
    `/api/${path}/${encodeURIComponent(token)}/accept`,
  );
}

export function getParentInvitation(api: ApiClient, token: string, signal: AbortSignal) {
  return api.get<{ parentName: string; validUntilUtc: string }>(
    `/api/parent-invitations/${encodeURIComponent(token)}`, { signal },
  );
}
