// @vitest-environment jsdom
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RegisterScreen } from "@/features/auth/register/components/RegisterScreen";
import { ApiProvider } from "@/shared/api/api-context";
import { createApiClient } from "@/shared/api/api-client";

vi.mock("react-native", () => vi.importActual("react-native-web"));
vi.mock("react-native-safe-area-context", async () => {
  const { View } = await vi.importActual<typeof import("react-native")>("react-native-web");
  return { SafeAreaView: View };
});
vi.mock("expo-router", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

afterEach(cleanup);

type TestFetch = (url: RequestInfo | URL, options?: RequestInit) => Promise<Response>;

function setup(response: TestFetch = async () => Response.json({ userId: "student", parentalConsentRequired: true }, { status: 201 })) {
  const fetcher = vi.fn(response);
  const api = createApiClient({ baseUrl: "https://example.com", fetcher });
  render(<ApiProvider client={api}><RegisterScreen /></ApiProvider>);
  fireEvent.click(screen.getByRole("radio", { name: "Student" }));
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "student@example.com" } });
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "student" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Password123!" } });
  return fetcher;
}

it("requires an explicit age answer without defaulting to yes or no", () => {
  const fetcher = setup();
  expect(screen.getByRole("radio", { name: "Yes" }).getAttribute("aria-checked")).toBe("false");
  expect(screen.getByRole("radio", { name: "No" }).getAttribute("aria-checked")).toBe("false");
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByRole("alert").textContent).toBe("Answer whether you are 16 or older.");
  expect(fetcher).not.toHaveBeenCalled();
});

it.each(["", "invalid", "STUDENT@example.com"])("rejects a missing, invalid or shared parent email (%s)", (parentEmail) => {
  const fetcher = setup();
  fireEvent.click(screen.getByRole("radio", { name: "No" }));
  fireEvent.change(screen.getByLabelText("Parent or legal guardian email"), { target: { value: parentEmail } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(fetcher).not.toHaveBeenCalled();
});

it("sends the under-16 declaration and tells the student to wait for the parent's consent only", async () => {
  const fetcher = setup();
  fireEvent.click(screen.getByRole("radio", { name: "No" }));
  fireEvent.change(screen.getByLabelText("Parent or legal guardian email"), { target: { value: " parent@example.com " } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByText("Waiting for parent consent");
  expect(screen.getByText(/We sent a consent request to parent@example.com/)).toBeTruthy();
  expect(screen.queryByText("Confirm your email address")).toBeNull();
  expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
    email: "student@example.com", userName: "student", password: "Password123!",
    is16OrOlder: false, parentEmail: "parent@example.com",
  });
  expect(fetcher).toHaveBeenCalledOnce();
});

it("uses student email confirmation for 16+ and omits a previously entered parent email", async () => {
  const fetcher = setup(async () => Response.json({ userId: "student", parentalConsentRequired: false }, { status: 201 }));
  fireEvent.click(screen.getByRole("radio", { name: "No" }));
  fireEvent.change(screen.getByLabelText("Parent or legal guardian email"), { target: { value: "parent@example.com" } });
  fireEvent.click(screen.getByRole("radio", { name: "Yes" }));
  expect(screen.queryByLabelText("Parent or legal guardian email")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByText("Confirm your email address");
  const body = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
  expect(body.is16OrOlder).toBe(true);
  expect(body).not.toHaveProperty("parentEmail");
  expect(screen.queryByText("Waiting for parent consent")).toBeNull();
});

it.each(["Tutor", "Parent"])("keeps %s registration unchanged when switching away from Student", async role => {
  const fetcher = setup(async () => Response.json({ userId: "adult" }, { status: 201 }));
  fireEvent.click(screen.getByRole("radio", { name: "No" }));
  fireEvent.click(screen.getByRole("radio", { name: role }));
  expect(screen.queryByRole("radiogroup", { name: "Are you 16 or older?" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await screen.findByText("Confirm your email address");
  expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
    email: "student@example.com", userName: "student", password: "Password123!",
  });
});

it("blocks duplicate registration while awaiting the server", async () => {
  let finish!: (response: Response) => void;
  const fetcher = setup(() => new Promise<Response>(resolve => { finish = resolve; }));
  fireEvent.click(screen.getByRole("radio", { name: "Yes" }));
  const button = screen.getByRole("button", { name: "Create account" });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  expect(screen.getByLabelText("Email address").getAttribute("readonly")).not.toBeNull();
  await act(async () => finish(Response.json({ userId: "student", parentalConsentRequired: false }, { status: 201 })));
  await screen.findByText("Confirm your email address");
});
