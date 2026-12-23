import { useCallback, useState } from "react";
import { Link } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ApiClient } from "@/shared/api/api-client";
import { SignOutButton } from "@/shared/components/ui/SignOutButton";
import { WorkspaceButton, workspaceStyles as ui } from "@/shared/components/ui/workspace-controls";
import { useWorkspaceQuery } from "@/shared/models/use-workspace-query";
import { AgreementPicker, StudentPage, StudentQueryFeedback } from "@/features/student/workspace";
import { getStudentAgreements } from "@/features/student/tutors";
import { getLinkedStudents } from "../../connections/api/parent-connections";
import { ParentLessons } from "./ParentLessons";
import { ParentMaterials } from "./ParentMaterials";
import { ParentPayments } from "./ParentPayments";

type ViewName = "lessons" | "materials" | "payments";

export function ParentStudentScreen({ studentId }: { studentId: string }) {
  const [selectedId, setSelectedId] = useState<string>();
  const [view, setView] = useState<ViewName>("lessons");
  const load = useCallback(async (api: ApiClient, signal: AbortSignal) => {
    const [students, agreements] = await Promise.all([
      getLinkedStudents(api, signal), getStudentAgreements(api, signal, studentId),
    ]);
    const student = students.find(item => item.studentId === studentId);
    if (!student) throw new Error("This student is no longer connected.");
    return { student, agreements };
  }, [studentId]);
  const query = useWorkspaceQuery(load);
  let agreement = query.data?.agreements.find(item => item.agreementId === selectedId);
  if (!agreement) agreement = query.data?.agreements[0];
  let title = "Student overview";
  if (query.data) title = query.data.student.displayName;

  return <SafeAreaView style={{ flex: 1 }}><StudentPage title={title}>
    <View style={ui.row}>
      <Link href="/parent">Back to parent portal</Link>
      <SignOutButton />
    </View>
    <Text style={ui.body}>View lessons, learning materials and payments for this student. Changes are managed by the student and tutor.</Text>
    <StudentQueryFeedback {...query} />
    {query.data && <AgreementPicker agreements={query.data.agreements} selected={agreement?.agreementId}
      onSelect={setSelectedId} emptyMessage="This student has no tutoring agreements." />}
    {agreement && <>
      <Text style={ui.sectionHeading}>{agreement.title} · {agreement.status}</Text>
      <View style={ui.row}>
        <WorkspaceButton label="Lessons" primary={view === "lessons"} onPress={() => setView("lessons")} />
        <WorkspaceButton label="Materials" primary={view === "materials"} onPress={() => setView("materials")} />
        <WorkspaceButton label="Payments" primary={view === "payments"} onPress={() => setView("payments")} />
      </View>
      {view === "lessons" && <ParentLessons key={`${studentId}:${agreement.agreementId}`} studentId={studentId} agreementId={agreement.agreementId} />}
      {view === "materials" && <ParentMaterials key={`${studentId}:${agreement.agreementId}`} agreementId={agreement.agreementId} tutorName={agreement.tutorUserName} />}
      {view === "payments" && <ParentPayments key={`${studentId}:${agreement.agreementId}`} studentId={studentId} agreementId={agreement.agreementId} />}
    </>}
  </StudentPage></SafeAreaView>;
}
