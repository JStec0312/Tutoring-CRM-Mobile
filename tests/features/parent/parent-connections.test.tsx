// @vitest-environment jsdom
import { useEffect } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ParentConnections } from "@/features/parent/connections/components/ParentConnections";
import { ApiProvider } from "@/shared/api/api-context";
import { createApiClient } from "@/shared/api/api-client";

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn().mockResolvedValue(undefined) }));

vi.mock("react-native", () => vi.importActual("react-native-web"));
vi.mock("react-native-safe-area-context", async () => {
  const { View } = await vi.importActual<typeof import("react-native")>("react-native-web");
  return { SafeAreaView: View };
});
vi.mock("expo-router", () => ({
  useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  Link: ({ children, href }: { children: React.ReactNode; href: { params: { studentId: string } } }) =>
    <a href={`/parent/students/${href.params.studentId}`}>{children}</a>,
}));
vi.mock("@/shared/session/AuthProvider", () => ({ useAuth: () => ({ signOut }) }));
vi.mock("@/features/tutor/materials/models/save-material-download", () => ({ saveMaterialDownload: vi.fn() }));
afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

function setup({ students = [], invitations = [], status = 200, withDetails = false }: {
  students?: { studentId: string; displayName: string }[];
  invitations?: { invitationId: string; email: string; validUntilUtc: string }[];
  status?: number;
  withDetails?: boolean;
} = {}) {
  let pendingInvitations = invitations;
  const fetcher = vi.fn(async (url: RequestInfo | URL, options?: RequestInit) => {
    if (options?.method === "POST") {
      if (status !== 200) return Response.json({ detail: "This student is already connected with this parent." }, { status });
      const email = JSON.parse(String(options.body)).email;
      pendingInvitations = [{ invitationId: "invitation", email, validUntilUtc: "2027-01-01T10:00:00Z" }];
      return Response.json({ invitationId: "invitation", invitationUrl: "https://example.com/parent-invitations/token", validUntilUtc: "2027-01-01" });
    }
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/agreements")) {
      if (!withDetails) return Response.json([]);
      const studentId = path.split("/")[5];
      return Response.json([{ agreementId: `agreement-${studentId}`, title: "Math agreement", subject: "Mathematics",
        status: "Active", tutorUserName: "Tutor", hourlyRate: 80, currency: "PLN" }]);
    }
    if (path.endsWith("/lessons")) {
      const studentId = path.split("/")[5];
      return Response.json([{ lessonId: `lesson-${studentId}`, subject: "Mathematics", plannedTopic: `${studentId} topic`,
        startsAtUtc: "2027-01-01T10:00:00Z", endsAtUtc: "2027-01-01T11:00:00Z", status: "Scheduled", cancellationReason: null }]);
    }
    if (String(url).endsWith("/student-invitations")) return Response.json(pendingInvitations);
    return Response.json(students);
  });
  const api = createApiClient({ baseUrl: "https://api.example.com", fetcher, session: {
    getGeneration: () => 1, assertCurrent: () => {}, getValidAccessToken: async () => "parent-token",
    refreshAfterUnauthorized: async () => null,
  } });
  render(<ApiProvider client={api}><ParentConnections /></ApiProvider>);
  return fetcher;
}

it("keeps an empty dashboard quiet and opens the invitation form on demand", async () => {
  const fetcher = setup();
  await waitFor(() => expect(screen.queryByText("Loading dashboard…")).toBeNull());
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByText("No students connected yet.")).toBeNull();
  expect(screen.queryByText("Connected students")).toBeNull();
  expect(screen.queryByText("Pending invitations")).toBeNull();
  expect(screen.queryByLabelText("Student email")).toBeNull();
  expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Invite student" }));
  fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
  expect(screen.getByText("Enter the student's email address.")).toBeTruthy();
  expect(fetcher.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(0);
  fireEvent.change(screen.getByLabelText("Student email"), { target: { value: " student@example.com " } });
  fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
  await screen.findByText("Invitation created.");
  await screen.findByText("student@example.com");
  expect(screen.getByText("Pending invitations")).toBeTruthy();
  const [url, options] = fetcher.mock.calls.find(([, options]) => options?.method === "POST")!;
  expect(url).toBe("https://api.example.com/api/parents/me/student-invitations");
  expect(JSON.parse(String(options?.body))).toEqual({ email: "student@example.com" });
  expect(screen.queryByLabelText("Student email")).toBeNull();
});

it("shows connected students and refreshes the dashboard", async () => {
  const fetcher = setup({ students: [{ studentId: "student", displayName: "Anna" }] });
  await screen.findByText("Anna");
  expect(screen.getByRole("heading", { name: "Parent dashboard" })).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Refresh dashboard" }));
  await waitFor(() => expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith("/students"))).toHaveLength(2));
});

it("keeps the form available after a rejected invitation", async () => {
  setup({ status: 409 });
  await waitFor(() => expect(screen.queryByText("Loading dashboard…")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Invite student" }));
  fireEvent.change(screen.getByLabelText("Student email"), { target: { value: "student@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
  await screen.findByText("This student is already connected with this parent.");
  expect(screen.queryByText("Invitation created.")).toBeNull();
  expect(screen.getByLabelText("Student email").getAttribute("value")).toBe("student@example.com");
});

it("shows existing pending invitations without requiring connected students", async () => {
  setup({ invitations: [{ invitationId: "pending", email: "waiting@example.com", validUntilUtc: "2027-01-01T10:00:00Z" }] });
  await screen.findByText("waiting@example.com");
  expect(screen.getByText("Pending invitations")).toBeTruthy();
  expect(screen.queryByText("Connected students")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("switches students inline without leaving the parent dashboard", async () => {
  const fetcher = setup({ students: [
    { studentId: "child-a", displayName: "Anna" }, { studentId: "child-b", displayName: "Piotr" },
  ], withDetails: true });
  await screen.findByText("child-a topic");
  fireEvent.click(screen.getByRole("button", { name: "Anna" }));
  fireEvent.click(screen.getByRole("button", { name: "Piotr" }));
  expect(screen.queryByText("child-a topic")).toBeNull();
  await screen.findByText("child-b topic");
  expect(screen.getByRole("heading", { name: "Parent dashboard" })).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.queryByText("Parent Portal")).toBeNull();
  expect(fetcher.mock.calls.some(([url]) => String(url).includes("/students/child-b/agreements"))).toBe(true);
});

it("signs out from the unified dashboard", async () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
});
