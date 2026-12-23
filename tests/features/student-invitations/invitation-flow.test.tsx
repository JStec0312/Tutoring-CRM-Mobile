// @vitest-environment jsdom
import { useEffect } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { InvitationScreen } from "@/features/student-invitations/components/InvitationScreen";
import { getPendingInvitation, setPendingInvitation } from "@/features/student-invitations/models/pending-invitation";
import { ApiProvider } from "@/shared/api/api-context";
import { createApiClient } from "@/shared/api/api-client";
import PortalIndex from "@/app/(app)/index";

const { push, auth } = vi.hoisted(() => ({
  push: vi.fn(),
  auth: { status: "anonymous", roles: [] as string[], signOut: vi.fn() },
}));
vi.mock("react-native", () => vi.importActual("react-native-web"));
vi.mock("react-native-safe-area-context", async () => {
  const { View } = await vi.importActual<typeof import("react-native")>("react-native-web");
  return { SafeAreaView: View };
});
vi.mock("expo-router", () => ({
  router: { push },
  useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
  Redirect: ({ href }: { href: unknown }) => <output>{JSON.stringify(href)}</output>,
}));
vi.mock("@/shared/session/AuthProvider", () => ({ useAuth: () => auth }));

beforeEach(() => {
  vi.clearAllMocks();
  auth.status = "anonymous";
  auth.roles = [];
  setPendingInvitation(null);
});
afterEach(cleanup);

function setup(response = () => Promise.resolve(Response.json({ agreementId: "agreement-id" })), kind: "student" | "parent" = "student") {
  const fetcher = vi.fn(response);
  const api = createApiClient({ baseUrl: "https://api.example.com", fetcher, session: {
    getGeneration: () => 1,
    assertCurrent: () => {},
    getValidAccessToken: async () => "student-access-token",
    refreshAfterUnauthorized: async () => null,
  } });
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const view = render(<QueryClientProvider client={queryClient}><ApiProvider client={api}>
    <InvitationScreen token="invitation-token" kind={kind} />
  </ApiProvider></QueryClientProvider>);
  return { ...view, fetcher, invalidate };
}

it.each(["Sign in to continue", "Create a student account"])("keeps the invitation when choosing %s and resumes after authentication", (label) => {
  const { fetcher } = setup();
  fireEvent.click(screen.getByRole("button", { name: label }));
  expect(getPendingInvitation()).toBe("invitation-token");
  expect(push).toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
  auth.roles = ["Student"];
  auth.status = "authenticated";
  cleanup();
  render(<PortalIndex />);
  expect(screen.getByRole("status").textContent).toContain('"pathname":"/invitations/[token]"');
  expect(screen.getByRole("status").textContent).toContain('"token":"invitation-token"');
});

it("does not accept on opening the page; sends POST on confirmation and refreshes student data", async () => {
  auth.status = "authenticated";
  auth.roles = ["Student"];
  const { fetcher, invalidate } = setup();
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
  await screen.findByText("Invitation accepted");
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(
    "https://api.example.com/api/student-invitations/invitation-token/accept",
    expect.objectContaining({ method: "POST" }),
  );
  expect(invalidate).toHaveBeenCalledOnce();
  expect(screen.getByRole("link", { name: "Go to your student dashboard" }).getAttribute("href")).toBe("/student");
});

it("blocks duplicate submissions while accepting", async () => {
  auth.status = "authenticated";
  auth.roles = ["Student"];
  let resolve!: (response: Response) => void;
  const { fetcher } = setup(() => new Promise<Response>(done => { resolve = done; }));
  const button = screen.getByRole("button", { name: "Accept invitation" });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  await act(async () => resolve(Response.json({ agreementId: "agreement-id" })));
  await screen.findByText("Invitation accepted");
});

it.each([
  [404, "StudentInvitations.NotFound", "This invitation link is invalid."],
  [409, "StudentInvitations.Unavailable", "This invitation has expired or has already been used."],
  [403, "StudentInvitations.RecipientMismatch", "This invitation belongs to another email address."],
  [409, "Students.AlreadyAssigned", "You already have an active agreement with this tutor."],
])("shows API error %s %s without reporting success", async (status, code, message) => {
  auth.status = "authenticated";
  auth.roles = ["Student"];
  const { invalidate } = setup(() => Promise.resolve(Response.json({ code }, { status })));
  fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
  await screen.findByText(new RegExp(message.replaceAll(".", "\\.")));
  expect(screen.queryByText("Invitation accepted")).toBeNull();
  expect(invalidate).not.toHaveBeenCalled();
});

it("keeps the confirmation available for retry after a network failure", async () => {
  auth.status = "authenticated";
  auth.roles = ["Student"];
  const { fetcher } = setup(() => Promise.reject(new TypeError("Failed to fetch")));
  fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
  await screen.findByText("Cannot connect to the server. Check your connection and try again.");
  fetcher.mockImplementation(() => Promise.resolve(Response.json({ agreementId: "agreement-id" })));
  const retry = screen.getByRole("button", { name: "Accept invitation" });
  await waitFor(() => expect(retry.getAttribute("aria-disabled")).not.toBe("true"));
  await act(async () => { fireEvent.click(retry); });
  await screen.findByText("Invitation accepted");
});

it("asks a tutor to switch accounts without making an acceptance request", () => {
  auth.status = "authenticated";
  auth.roles = ["Tutor"];
  const { fetcher } = setup();
  expect(screen.queryByRole("button", { name: "Accept invitation" })).toBeNull();
  expect(screen.getByText("A student account is required to accept this invitation.")).toBeTruthy();
  expect(fetcher).not.toHaveBeenCalled();
});

it("retains the invitation if browser storage is blocked", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Blocked"); });
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Blocked"); });
  setPendingInvitation("invitation-token");
  expect(getPendingInvitation()).toBe("invitation-token");
  vi.restoreAllMocks();
});


it("returns a parent invitation to the correct route after sign-in", () => {
  const { fetcher } = setup(undefined, "parent");
  fireEvent.click(screen.getByRole("button", { name: "Sign in to continue" }));
  expect(fetcher).not.toHaveBeenCalled();
  auth.roles = ["Student"];
  auth.status = "authenticated";
  cleanup();
  render(<PortalIndex />);
  expect(screen.getByRole("status").textContent).toContain('"pathname":"/parent-invitations/[token]"');
  expect(screen.getByRole("status").textContent).toContain('"token":"invitation-token"');
});

it("previews the parent before explicit acceptance and reuses the invitation screen", async () => {
  auth.status = "authenticated";
  auth.roles = ["Student"];
  const { fetcher } = setup(() => Promise.resolve(Response.json({ parentName: "Test Parent" })), "parent");
  await screen.findByText("Parent: Test Parent");
  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledWith("https://api.example.com/api/parent-invitations/invitation-token", expect.objectContaining({ method: "GET" }));
  fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));
  await screen.findByText("You are now connected with your parent.");
  expect(fetcher).toHaveBeenLastCalledWith(
    "https://api.example.com/api/parent-invitations/invitation-token/accept",
    expect.objectContaining({ method: "POST" }),
  );
});

it("does not offer parent acceptance to the wrong recipient and supports retry", async () => {
  auth.status = "authenticated";
  auth.roles = ["Student"];
  const { fetcher } = setup(() => Promise.resolve(Response.json({ code: "ParentInvitations.RecipientMismatch" }, { status: 403 })), "parent");
  await screen.findByText(/This invitation belongs to another email address/);
  expect(screen.queryByRole("button", { name: "Accept invitation" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Retry invitation" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
});
