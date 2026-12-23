import type { ApiClient } from "@/shared/api/api-client";
export type LinkedStudent = { studentId: string; displayName: string };
export function getLinkedStudents(api: ApiClient, signal: AbortSignal) {
  return api.get<LinkedStudent[]>("/api/parents/me/students", { signal });
}
export function inviteStudent(api: ApiClient, email: string) {
  return api.post<{ invitationId: string; invitationUrl: string; validUntilUtc: string }>(
    "/api/parents/me/student-invitations", { email: email.trim() },
  );
}

export type PendingParentInvitation = { invitationId: string; email: string; validUntilUtc: string };

export function getPendingParentInvitations(api: ApiClient, signal: AbortSignal) {
  return api.get<PendingParentInvitation[]>("/api/parents/me/student-invitations", { signal });
}

export async function getParentDashboard(api: ApiClient, signal: AbortSignal) {
  const [students, invitations] = await Promise.all([
    getLinkedStudents(api, signal), getPendingParentInvitations(api, signal),
  ]);
  return { students, invitations };
}
