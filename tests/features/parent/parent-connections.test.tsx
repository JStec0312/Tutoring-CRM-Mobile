// @vitest-environment jsdom
import { useEffect } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ParentConnections } from "@/features/parent/connections/components/ParentConnections";
import { ApiProvider } from "@/shared/api/api-context";
import { createApiClient } from "@/shared/api/api-client";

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
vi.mock("@/shared/session/AuthProvider", () => ({ useAuth: () => ({ signOut: vi.fn() }) }));
afterEach(cleanup);

function setup({ students = [], status = 200 }: { students?: { studentId: string; displayName: string }[]; status?: number } = {}) {
  const fetcher = vi.fn(async (_url: RequestInfo | URL, options?: RequestInit) => {
    if (options?.method === "POST") {
      if (status !== 200) return Response.json({ detail: "This student is already connected with this parent." }, { status });
      return Response.json({ invitationId: "invitation", invitationUrl: "https://example.com/parent-invitations/token", validUntilUtc: "2027-01-01" });
    }
    return Response.json(students);
  });
  const api = createApiClient({ baseUrl: "https://api.example.com", fetcher, session: {
    getGeneration: () => 1, assertCurrent: () => {}, getValidAccessToken: async () => "parent-token",
    refreshAfterUnauthorized: async () => null,
  } });
  render(<ApiProvider client={api}><ParentConnections /></ApiProvider>);
  return fetcher;
}

it("shows the empty list and sends an invitation only on submission", async () => {
  const fetcher = setup();
  await screen.findByText("No students connected yet.");
  fireEvent.click(screen.getByRole("button", { name: "Invite student" }));
  expect(screen.getByText("Enter the student's email address.")).toBeTruthy();
  expect(fetcher).toHaveBeenCalledOnce();
  fireEvent.change(screen.getByLabelText("Student email"), { target: { value: " student@example.com " } });
  fireEvent.click(screen.getByRole("button", { name: "Invite student" }));
  await screen.findByText(/Invitation queued for email delivery/);
  const [url, options] = fetcher.mock.calls[1];
  expect(url).toBe("https://api.example.com/api/parents/me/student-invitations");
  expect(JSON.parse(String(options?.body))).toEqual({ email: "student@example.com" });
  expect(screen.getByLabelText("Student email").getAttribute("value")).toBe("");
});

it("shows connected students and refreshes the list", async () => {
  const fetcher = setup({ students: [{ studentId: "student", displayName: "Anna" }] });
  await screen.findByText("Anna");
  expect(screen.getByRole("link", { name: "View lessons, materials and payments" }).getAttribute("href")).toBe("/parent/students/student");
  fireEvent.click(screen.getByRole("button", { name: "Refresh students" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
});

it("keeps the form available after a rejected invitation", async () => {
  setup({ status: 409 });
  await screen.findByText("No students connected yet.");
  fireEvent.change(screen.getByLabelText("Student email"), { target: { value: "student@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Invite student" }));
  await screen.findByText("This student is already connected with this parent.");
  expect(screen.queryByText(/Invitation queued/)).toBeNull();
  expect(screen.getByLabelText("Student email").getAttribute("value")).toBe("student@example.com");
});
