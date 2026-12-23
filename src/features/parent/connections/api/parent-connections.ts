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
