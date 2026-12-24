// @vitest-environment jsdom
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ParentalConsentScreen } from "@/features/auth/parental-consent/components/ParentalConsentScreen";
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

const token = "A".repeat(64);
const details = { studentEmail: "student@example.com", consentText: "I confirm I am the parent and consent to this student account.", consentVersion: "v1" };

type TestFetch = (url: RequestInfo | URL, options?: RequestInit) => Promise<Response>;

function setup(response: TestFetch = async (_url, options) => {
  if (options?.method === "POST") return new Response(null, { status: 204 });
  return Response.json(details);
}, linkToken = token) {
  const fetcher = vi.fn(response);
  const api = createApiClient({ baseUrl: "https://example.com", fetcher });
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}><ApiProvider client={api}>{children}</ApiProvider></QueryClientProvider>
  );
  const view = render(<ParentalConsentScreen key={linkToken} token={linkToken} />, { wrapper });
  return { fetcher, api, ...view };
}

it("loads the versioned consent text anonymously without granting consent on opening", async () => {
  const { fetcher } = setup();
  await screen.findByText(details.consentText);
  expect(screen.getByText("Student account: student@example.com")).toBeTruthy();
  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher.mock.calls[0][0]).toBe(`https://example.com/api/auth/parental-consent?token=${token}`);
  expect(fetcher.mock.calls[0][1]?.method).toBe("GET");
  expect(new Headers(fetcher.mock.calls[0][1]?.headers).has("Authorization")).toBe(false);
  expect(screen.queryByText("Consent recorded")).toBeNull();
});

it.each([true, false])("records an explicit decision (%s) with the version displayed by the server", async accepted => {
  const { fetcher } = setup();
  await screen.findByText(details.consentText);
  let buttonName = "Decline consent";
  let resultTitle = "Consent declined";
  if (accepted) {
    buttonName = "I agree";
    resultTitle = "Consent recorded";
  }
  fireEvent.click(screen.getByRole("button", { name: buttonName }));
  await screen.findByText(resultTitle);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[1][0]).toBe("https://example.com/api/auth/parental-consent/decision");
  const options = fetcher.mock.calls[1][1];
  expect(options?.method).toBe("POST");
  expect(JSON.parse(String(options?.body))).toEqual({ token, accepted, consentVersion: "v1" });
  expect(new Headers(options?.headers).has("Authorization")).toBe(false);
  expect(screen.queryByRole("button", { name: "I agree" })).toBeNull();
  if (accepted) {
    expect(screen.getByText(/account is active/)).toBeTruthy();
  } else {
    expect(screen.getByText(/account remains inactive/)).toBeTruthy();
  }
});

it.each(["", "not-a-token"])("does not request or grant consent for a malformed link (%s)", linkToken => {
  const { fetcher } = setup(undefined, linkToken);
  expect(screen.getByText("Invalid consent link")).toBeTruthy();
  expect(fetcher).not.toHaveBeenCalled();
});

it("shows an expired or used link without offering a decision", async () => {
  setup(async () => Response.json({ code: "Request.Invalid" }, { status: 400 }));
  await screen.findByRole("alert");
  expect(screen.getByRole("alert").textContent).toContain("invalid, expired, already used");
  expect(screen.queryByRole("button", { name: "I agree" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Decline consent" })).toBeNull();
});

it("does not offer consent when the server omits the consent text or version", async () => {
  setup(async () => Response.json({ studentEmail: "student@example.com" }));
  await screen.findByRole("alert");
  expect(screen.queryByRole("button", { name: "I agree" })).toBeNull();
});

it("retries a failed read without posting a decision", async () => {
  const { fetcher } = setup(async () => { throw new TypeError("offline"); });
  await screen.findByText("Cannot connect to the server. Check your connection and try again.");
  fetcher.mockImplementation(async () => Response.json(details));
  fireEvent.click(screen.getByRole("button", { name: "Reload request" }));
  await screen.findByText(details.consentText);
  expect(fetcher.mock.calls.every(([, options]) => options?.method === "GET")).toBe(true);
});

it("does not report success after a failed decision and reloads the current version before retrying", async () => {
  const { fetcher } = setup(async (_url, options) => {
    if (options?.method === "POST") return Response.json({ code: "Request.Invalid" }, { status: 400 });
    return Response.json(details);
  });
  fireEvent.click(await screen.findByRole("button", { name: "I agree" }));
  await screen.findByRole("alert");
  expect(screen.queryByText("Consent recorded")).toBeNull();
  fetcher.mockImplementation(async (_url, options) => {
    if (options?.method === "POST") return new Response(null, { status: 204 });
    return Response.json({ ...details, consentText: "Updated consent text", consentVersion: "v2" });
  });
  fireEvent.click(screen.getByRole("button", { name: "Reload request" }));
  await screen.findByText("Updated consent text");
  expect(fetcher).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByRole("button", { name: "I agree" }));
  await screen.findByText("Consent recorded");
  expect(JSON.parse(String(fetcher.mock.calls[3][1]?.body)).consentVersion).toBe("v2");
});

it("blocks duplicate and opposing decisions while a request is pending", async () => {
  let finish!: (response: Response) => void;
  const { fetcher } = setup(async (_url, options) => {
    if (options?.method === "POST") return new Promise<Response>(resolve => { finish = resolve; });
    return Response.json(details);
  });
  fireEvent.click(await screen.findByRole("button", { name: "I agree" }));
  fireEvent.click(screen.getByRole("button", { name: "I agree" }));
  fireEvent.click(screen.getByRole("button", { name: "Decline consent" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  await act(async () => finish(new Response(null, { status: 204 })));
  await screen.findByText("Consent recorded");
});

it("ignores a stale read after opening a different consent link", async () => {
  let finish!: (response: Response) => void;
  const newToken = "B".repeat(64);
  const { rerender, fetcher } = setup(async url => {
    if (String(url).endsWith(token)) return new Promise<Response>(resolve => { finish = resolve; });
    return Response.json({ ...details, studentEmail: "second@example.com" });
  });
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  rerender(<ParentalConsentScreen key={newToken} token={newToken} />);
  await screen.findByText("Student account: second@example.com");
  await act(async () => finish(Response.json(details)));
  expect(screen.queryByText("Student account: student@example.com")).toBeNull();
  expect(fetcher.mock.calls.every(([, options]) => options?.method === "GET")).toBe(true);
});
