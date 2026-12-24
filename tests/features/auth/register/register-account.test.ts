import { describe, expect, it, vi } from "vitest";

import { registerAccount } from "@/features/auth/register/api/register-account";
import { getRegistrationError } from "@/features/auth/register/models/registration-error";
import { createApiClient } from "@/shared/api/api-client";

describe("registerAccount", () => {
  it.each(["tutor", "parent"] as const)("registers a %s without student fields or a session", async (role) => {
    const fetcher = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) =>
      new Response(JSON.stringify({ userId: "new-user" }), { status: 201 }),
    );
    const api = createApiClient({ baseUrl: "https://example.com", fetcher });

    await registerAccount(api, role, {
      email: " user@example.com ",
      userName: " user ",
      password: " Secret123! ",
      is16OrOlder: false,
      parentEmail: "parent@example.com",
    });

    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe(`https://example.com/api/auth/register/${role}`);
    expect(options?.method).toBe("POST");
    expect(new Headers(options?.headers).has("Authorization")).toBe(false);
    expect(JSON.parse(String(options?.body))).toEqual({
      email: "user@example.com",
      userName: "user",
      password: " Secret123! ",
    });
  });

  it.each([true, false])("sends the student's age declaration (%s) and returns the verification path", async (is16OrOlder) => {
    const fetcher = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) => Response.json({
      userId: "new-student", parentalConsentRequired: !is16OrOlder,
    }, { status: 201 }));
    const api = createApiClient({ baseUrl: "https://example.com", fetcher });
    const result = await registerAccount(api, "student", {
      email: " student@example.com ", userName: " student ", password: "Secret123!",
      is16OrOlder, parentEmail: " parent@example.com ",
    });
    const body = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(body).toMatchObject({ email: "student@example.com", userName: "student", password: "Secret123!", is16OrOlder });
    if (is16OrOlder) {
      expect(body).not.toHaveProperty("parentEmail");
    } else {
      expect(body.parentEmail).toBe("parent@example.com");
    }
    expect(result.parentalConsentRequired).toBe(!is16OrOlder);
    expect(new Headers(fetcher.mock.calls[0][1]?.headers).has("Authorization")).toBe(false);
  });

  it("translates a registration conflict returned by the API", async () => {
    const api = createApiClient({
      baseUrl: "https://example.com",
      fetcher: async () => new Response(
        JSON.stringify({ code: "Email.AlreadyTaken" }),
        { status: 409 },
      ),
    });

    const result = registerAccount(api, "student", {
      email: "taken@example.com",
      userName: "user",
      password: "Secret123!",
    }).catch(getRegistrationError);

    await expect(result).resolves.toBe("This email address is already taken.");
  });
});
