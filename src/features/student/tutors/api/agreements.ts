import type { ApiClient } from '@/shared/api/api-client';

export type StudentAgreement = {
  agreementId: string;
  title: string;
  subject: string;
  status: string;
  tutorUserName: string;
  hourlyRate: number | null;
  currency: string | null;
};

export function getStudentAgreements(api: ApiClient, signal: AbortSignal, studentId?: string) {
  let path = '/api/students/me/agreements';
  if (studentId) path = `/api/parents/me/students/${encodeURIComponent(studentId)}/agreements`;
  return api.get<StudentAgreement[]>(path, { signal });
}

export function tutorName(agreement: { tutorUserName: string }) {
  return agreement.tutorUserName;
}

export function agreementLabel(agreement: StudentAgreement) {
  return `${tutorName(agreement)} / ${agreement.subject}`;
}
