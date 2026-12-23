// @vitest-environment jsdom
import { useEffect } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ApiClient } from "@/shared/api/api-client";
import { ApiProvider } from "@/shared/api/api-context";
import { ApiError } from "@/shared/api/api-error";
import { ReceivedInvitations } from "@/features/student-invitations";
import type { ReceivedInvitation } from "@/features/student-invitations/api/received-invitations";

vi.mock("react-native", () => vi.importActual("react-native-web"));
vi.mock("react-native-safe-area-context", async () => {
  const { View } = await vi.importActual<typeof import("react-native")>("react-native-web");
  return { SafeAreaView: View };
});
vi.mock("expo-router", () => ({ useFocusEffect: (callback: () => void) => useEffect(callback, [callback]) }));
afterEach(cleanup);

const tutor: ReceivedInvitation = { invitationId: "tutor-invite", type: "Tutor", senderName: "Maria Tutor",
  title: "Math course", subject: "Mathematics", createdAtUtc: "2026-12-23T12:00:00Z", validUntilUtc: "2026-12-30T12:00:00Z" };
const parent: ReceivedInvitation = { ...tutor, invitationId: "parent-invite", type: "Parent", senderName: "Anna Parent", title: null, subject: null };

function setup({ invitations = [tutor, parent], post = vi.fn().mockResolvedValue(undefined), get }: {
  invitations?: ReceivedInvitation[]; post?: ReturnType<typeof vi.fn>; get?: ReturnType<typeof vi.fn>;
} = {}) {
  const load = get ?? vi.fn().mockResolvedValue(invitations);
  const accepted = vi.fn();
  const api = { get: load, post } as unknown as ApiClient;
  const view = render(<ApiProvider client={api}><ReceivedInvitations onAccepted={accepted} /></ApiProvider>);
  return { ...view, get: load, post, accepted };
}

it("shows both tutor and parent invitations without accepting on display", async () => {
  const { get, post } = setup();
  await screen.findByText("Tutor invitation from Maria Tutor");
  expect(screen.getByText("Parent invitation from Anna Parent")).toBeTruthy();
  expect(screen.getByText("Math course · Mathematics")).toBeTruthy();
  expect(get).toHaveBeenCalledWith("/api/students/me/invitations", expect.anything());
  expect(post).not.toHaveBeenCalled();
});

it.each([tutor, parent])("requires explicit confirmation and accepts a $type invitation", async invitation => {
  const { post, accepted, get } = setup();
  await screen.findByText(`${invitation.type} invitation from ${invitation.senderName}`);
  fireEvent.click(screen.getByRole("button", { name: `Review invitation from ${invitation.senderName}` }));
  expect(post).not.toHaveBeenCalled();
  if (invitation.type === "Parent") expect(screen.getByText(/This parent will be able to view your lessons/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Confirm acceptance" }));
  await waitFor(() => expect(post).toHaveBeenCalledWith(`/api/students/me/invitations/${invitation.invitationId}/accept`, { type: invitation.type }));
  await waitFor(() => expect(accepted).toHaveBeenCalledOnce());
  expect(get).toHaveBeenCalledTimes(2);
});

it("can leave review without accepting", async () => {
  const { post } = setup();
  fireEvent.click(await screen.findByRole("button", { name: "Review invitation from Anna Parent" }));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.queryByRole("button", { name: "Confirm acceptance" })).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it("keeps the invitation and shows a conflict when acceptance fails", async () => {
  const post = vi.fn().mockRejectedValue(new ApiError(409, "ParentInvitations.Unavailable", { detail: "Invitation is no longer available." }));
  const { accepted } = setup({ post });
  fireEvent.click(await screen.findByRole("button", { name: "Review invitation from Anna Parent" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm acceptance" }));
  await screen.findByText("Invitation is no longer available.");
  expect(accepted).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Confirm acceptance" })).toBeTruthy();
});

it("blocks duplicate acceptance while pending", async () => {
  let finish!: () => void;
  const post = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  setup({ post });
  fireEvent.click(await screen.findByRole("button", { name: "Review invitation from Maria Tutor" }));
  const confirm = screen.getByRole("button", { name: "Confirm acceptance" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(post).toHaveBeenCalledOnce());
  await act(async () => finish());
});

it("shows an empty inbox and allows refreshing", async () => {
  const { get } = setup({ invitations: [] });
  await screen.findByText("No pending invitations.");
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Refresh invitations" }));
  });
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
});

it("retries a failed inbox read", async () => {
  const get = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue([parent]);
  setup({ get });
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await screen.findByText("Parent invitation from Anna Parent");
});
