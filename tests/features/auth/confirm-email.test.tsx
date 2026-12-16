// @vitest-environment jsdom
import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ConfirmEmailScreen } from "@/features/auth/confirm-email/components/ConfirmEmailScreen";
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

function setup(token = "verification-token", response = () => Promise.resolve(Response.json({ message: "Email confirmed successfully." }))) {
  const fetcher = vi.fn(response);
  const api = createApiClient({ baseUrl: "https://dev.tutoringcrm.pl", fetcher });
  render(<ApiProvider client={api}><ConfirmEmailScreen token={token} /></ApiProvider>);
  return fetcher;
}

it("confirms from the frontend without a session only after user confirmation", async () => {
  const fetcher = setup("token+with/special=characters");
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm email" }));
  await screen.findByText("Email confirmed");
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(
    "https://dev.tutoringcrm.pl/api/auth/email/confirm?token=token%2Bwith%2Fspecial%3Dcharacters",
    expect.objectContaining({ method: "GET" }),
  );
  const [, options] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
  expect(new Headers(options.headers).has("Authorization")).toBe(false);
  expect(screen.getByRole("link", { name: "Continue to sign in" }).getAttribute("href")).toBe("/sign-in");
});

it("rejects a missing token without sending a request", () => {
  const fetcher = setup("");
  expect(screen.getByText("Invalid confirmation link")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Confirm email" })).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
});

it("shows an invalid or expired token error without reporting success", async () => {
  setup("expired-token", () => Promise.resolve(Response.json({ code: "Auth.InvalidEmailVerificationToken" }, { status: 401 })));
  fireEvent.click(screen.getByRole("button", { name: "Confirm email" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("alert").textContent).toBe("This confirmation link is invalid, expired or has already been used.");
  expect(screen.queryByText("Email confirmed")).toBeNull();
});

it("allows retry after a network error", async () => {
  const fetcher = setup("verification-token", () => Promise.reject(new TypeError("Failed to fetch")));
  fireEvent.click(screen.getByRole("button", { name: "Confirm email" }));
  await screen.findByText("Cannot connect to the server. Check your connection and try again.");
  fetcher.mockImplementation(() => Promise.resolve(Response.json({ message: "Email confirmed successfully." })));
  fireEvent.click(screen.getByRole("button", { name: "Confirm email" }));
  await screen.findByText("Email confirmed");
});

it("blocks duplicate submissions while the request is pending", async () => {
  let resolve!: (response: Response) => void;
  const fetcher = setup("verification-token", () => new Promise<Response>(done => { resolve = done; }));
  const button = screen.getByRole("button", { name: "Confirm email" });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  await act(async () => resolve(Response.json({ message: "Email confirmed successfully." })));
  await screen.findByText("Email confirmed");
});
