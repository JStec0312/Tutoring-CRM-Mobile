import type { ApiClient } from "@/shared/api/api-client";

export function confirmEmail(api: ApiClient, token: string) {
  return api.get<{ message: string }>(
    `/api/auth/email/confirm?token=${encodeURIComponent(token)}`,
    { auth: false },
  );
}
