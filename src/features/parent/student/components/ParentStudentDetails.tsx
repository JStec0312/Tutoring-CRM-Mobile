import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import type { ApiClient } from "@/shared/api/api-client";
import { WorkspaceButton, workspaceStyles as ui } from "@/shared/components/ui/workspace-controls";
import { useWorkspaceQuery } from "@/shared/models/use-workspace-query";
import { AgreementPicker, StudentQueryFeedback } from "@/features/student/workspace";
import { getStudentAgreements } from "@/features/student/tutors";
import { ParentLessons } from "./ParentLessons";
import { ParentMaterials } from "./ParentMaterials";
import { ParentPayments } from "./ParentPayments";

type ViewName = "lessons" | "materials" | "payments";

export function ParentStudentDetails({ studentId }: { studentId: string }) {
  const [selectedId, setSelectedId] = useState<string>();
  const [view, setView] = useState<ViewName>("lessons");
  const load = useCallback((api: ApiClient, signal: AbortSignal) =>
    getStudentAgreements(api, signal, studentId), [studentId]);
  const query = useWorkspaceQuery(load);
  let agreement = query.data?.find(item => item.agreementId === selectedId);
  if (!agreement) agreement = query.data?.[0];
  return <View style={ui.stack}>
    <StudentQueryFeedback {...query} />
    {query.data && <AgreementPicker agreements={query.data} selected={agreement?.agreementId}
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
  </View>;
}
