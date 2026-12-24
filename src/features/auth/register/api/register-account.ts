import type { ApiClient } from "@/shared/api/api-client";
import type { RegistrationRole } from "@/shared/session/registration-role";

export type { RegistrationRole } from "@/shared/session/registration-role";

const endpoints = {
  student: "/api/auth/register/student",
  tutor: "/api/auth/register/tutor",
  parent: "/api/auth/register/parent",
} as const;

type RegistrationInput = {
  email: string;
  password: string;
  userName: string;
  is16OrOlder?: boolean | null;
  parentEmail?: string;
};

export async function registerAccount(
  api: ApiClient,
  role: RegistrationRole,
  input: RegistrationInput,
) {
  const body: RegistrationInput = {
    email: input.email.trim(),
    userName: input.userName.trim(),
    password: input.password,
  };
  if (role === "student") {
    body.is16OrOlder = input.is16OrOlder;
    if (input.is16OrOlder === false) {
      body.parentEmail = input.parentEmail?.trim();
    }
  }
  const response = await api.post<{ parentalConsentRequired?: boolean }>(
    endpoints[role], body, { auth: false },
  );
  return { parentalConsentRequired: response.parentalConsentRequired === true };
}
