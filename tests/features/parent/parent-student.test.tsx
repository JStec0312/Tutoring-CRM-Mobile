// @vitest-environment jsdom
import { useEffect } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ApiClient } from "@/shared/api/api-client";
import { ApiProvider } from "@/shared/api/api-context";
import { ApiError } from "@/shared/api/api-error";
import { ParentStudentScreen } from "@/features/parent/student/components/ParentStudentScreen";

const { saveDownload, signOut } = vi.hoisted(() => ({ saveDownload: vi.fn().mockResolvedValue(undefined), signOut: vi.fn().mockResolvedValue(undefined) }));
vi.mock("react-native", () => vi.importActual("react-native-web"));
vi.mock("react-native-safe-area-context", async () => {
  const { View } = await vi.importActual<typeof import("react-native")>("react-native-web");
  return { SafeAreaView: View };
});
vi.mock("expo-router", () => ({
  useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}));
vi.mock("@/shared/session/AuthProvider", () => ({ useAuth: () => ({ signOut }) }));
vi.mock("@/features/tutor/materials/models/save-material-download", () => ({ saveMaterialDownload: saveDownload }));
afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

const agreement = { agreementId: "math", title: "Math agreement", subject: "Mathematics", status: "Active",
  tutorUserName: "tutor-one", hourlyRate: 80, currency: "PLN" };
const second = { ...agreement, agreementId: "english", title: "English agreement", subject: "English", tutorUserName: "tutor-two" };
const lesson = { lessonId: "lesson", tutoringAgreementId: "math", subject: "Mathematics", plannedTopic: "Quadratic equations",
  startsAtUtc: "2026-12-24T10:00:00Z", endsAtUtc: "2026-12-24T11:00:00Z", status: "Scheduled", cancellationReason: null };
const material = { materialId: "worksheet", title: "Worksheet", fileName: "worksheet.pdf", lessonId: "lesson",
  uploadedByTutor: true, sizeBytes: 123, contentType: "application/pdf" };

async function defaults(path: string): Promise<unknown> {
  if (path === "/api/parents/me/students") return [{ studentId: "child-a", displayName: "Anna" }, { studentId: "child-b", displayName: "Piotr" }];
  if (path.endsWith("/agreements")) return [agreement, second];
  if (path.endsWith("/math/lessons")) return [lesson];
  if (path.endsWith("/english/lessons")) return [{ ...lesson, lessonId: "english-lesson", plannedTopic: "English grammar" }];
  if (path.startsWith("/api/learning-materials?")) return [material];
  if (path.endsWith("/charges")) return [
    { chargeId: "paid", lessonId: "paid-lesson", startsAtUtc: lesson.startsAtUtc, amount: 80, currency: "PLN", paidAtUtc: "2026-12-23T12:00:00Z" },
    { chargeId: "unpaid", lessonId: "lesson", startsAtUtc: lesson.startsAtUtc, amount: 25, currency: "EUR", paidAtUtc: null },
  ];
  throw new Error("Unexpected request: " + path);
}
function setup(load = defaults) {
  const get = vi.fn(async (path: string, _options?: unknown) => load(path));
  const download = vi.fn().mockResolvedValue(new ArrayBuffer(4));
  const post = vi.fn();
  const api = { get, download, post } as unknown as ApiClient;
  const element = (id: string) => <ApiProvider client={api}><ParentStudentScreen key={id} studentId={id} /></ApiProvider>;
  const view = render(element("child-a"));
  return { ...view, get, download, post, selectStudent: (id: string) => view.rerender(element(id)) };
}

it("opens lessons for the selected child and agreement without mutation actions", async () => {
  const { get, post } = setup();
  await screen.findByText("Quadratic equations");
  expect(screen.getByRole("heading", { name: "Anna" })).toBeTruthy();
  expect(get).toHaveBeenCalledWith("/api/parents/me/students/child-a/agreements/math/lessons", expect.anything());
  expect(screen.queryByRole("button", { name: /Cancel lesson|Upload material|Mark paid/ })).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it("reuses the material list and authenticated download action", async () => {
  const { get, download, post } = setup();
  await screen.findByText("Quadratic equations");
  fireEvent.click(screen.getByRole("button", { name: "Materials" }));
  await screen.findByText("Worksheet");
  expect(get).toHaveBeenCalledWith("/api/learning-materials?tutoringAgreementId=math", expect.anything());
  fireEvent.click(screen.getByRole("button", { name: "Download worksheet.pdf" }));
  await waitFor(() => expect(saveDownload).toHaveBeenCalledWith(material, expect.any(ArrayBuffer)));
  expect(download).toHaveBeenCalledWith("/api/learning-materials/worksheet/download");
  expect(post).not.toHaveBeenCalled();
});

it("shows paid and unpaid charges with outstanding totals by currency", async () => {
  const { get, post } = setup();
  await screen.findByText("Quadratic equations");
  fireEvent.click(screen.getByRole("button", { name: "Payments" }));
  await screen.findByText("Unpaid");
  expect(screen.getByText(/^Paid ·/)).toBeTruthy();
  expect(screen.getByText(/Outstanding:.*25.*EUR|Outstanding:.*EUR.*25/)).toBeTruthy();
  expect(get).toHaveBeenCalledWith("/api/parents/me/students/child-a/agreements/math/charges", expect.anything());
  expect(post).not.toHaveBeenCalled();
});

it("ignores a stale lesson response after switching agreements", async () => {
  let finish!: (value: unknown) => void;
  const pending = new Promise<unknown>(resolve => { finish = resolve; });
  const { get } = setup(path => {
    if (path.endsWith("/math/lessons")) return pending;
    return defaults(path);
  });
  await waitFor(() => expect(get).toHaveBeenCalledWith(expect.stringContaining("/math/lessons"), expect.anything()));
  fireEvent.click(screen.getByRole("button", { name: "tutor-one / Mathematics" }));
  fireEvent.click(screen.getByRole("button", { name: "tutor-two / English" }));
  await screen.findByText("English grammar");
  await act(async () => finish([lesson]));
  expect(screen.queryByText("Quadratic equations")).toBeNull();
});

it("clears old student data while the next student loads", async () => {
  const { selectStudent, get } = setup();
  await screen.findByText("Quadratic equations");
  selectStudent("child-b");
  expect(screen.queryByRole("heading", { name: "Anna" })).toBeNull();
  await screen.findByRole("heading", { name: "Piotr" });
  await waitFor(() => expect(get).toHaveBeenCalledWith("/api/parents/me/students/child-b/agreements/math/lessons", expect.anything()));
});

it("handles an empty agreement list", async () => {
  setup(path => {
    if (path.endsWith("/agreements")) return Promise.resolve([]);
    return defaults(path);
  });
  await screen.findByText("This student has no tutoring agreements.");
  expect(screen.queryByRole("button", { name: "Lessons" })).toBeNull();
});

it("supports retry after the agreement read fails", async () => {
  let failed = false;
  setup(path => {
    if (path.endsWith("/agreements") && !failed) {
      failed = true;
      return Promise.reject(new ApiError(404, "Students.NotFound", { detail: "This student is unavailable." }));
    }
    return defaults(path);
  });
  await screen.findByText("This student is unavailable.");
  expect(screen.queryByRole("button", { name: "Lessons" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("Quadratic equations");
});

it("shows empty states for lessons, materials and charges", async () => {
  setup(path => {
    if (path.endsWith("/lessons") || path.endsWith("/charges") || path.startsWith("/api/learning-materials?")) return Promise.resolve([]);
    return defaults(path);
  });
  await screen.findByText("No lessons for this agreement.");
  fireEvent.click(screen.getByRole("button", { name: "Materials" }));
  await screen.findByText("No shared materials for this agreement.");
  fireEvent.click(screen.getByRole("button", { name: "Payments" }));
  await screen.findByText("No charges for this agreement.");
});

it("can sign out directly from the student overview", async () => {
  setup();
  await screen.findByRole("heading", { name: "Anna" });
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() => expect(signOut).toHaveBeenCalledOnce());
});
