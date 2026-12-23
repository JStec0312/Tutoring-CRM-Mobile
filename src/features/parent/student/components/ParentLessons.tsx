import { useCallback } from "react";
import { Text } from "react-native";
import type { ApiClient } from "@/shared/api/api-client";
import { useWorkspaceQuery } from "@/shared/models/use-workspace-query";
import { workspaceStyles as ui } from "@/shared/components/ui/workspace-controls";
import { StudentTable, StudentQueryFeedback } from "@/features/student/workspace";
import { getStudentLessons } from "@/features/student/lesson";
import { shortDate, timeLabel } from "@/features/tutor/workspace/models/workspace-format";

export function ParentLessons({ studentId, agreementId }: { studentId: string; agreementId: string }) {
  const load = useCallback((api: ApiClient, signal: AbortSignal) =>
    getStudentLessons(api, agreementId, signal, studentId), [agreementId, studentId]);
  const query = useWorkspaceQuery(load);
  return <>
    <StudentQueryFeedback {...query} />
    {query.data && <StudentTable label="Student lessons" headings={["Date and time", "Topic", "Status"]}
      rows={query.data.map(lesson => {
        let status = lesson.status;
        if (lesson.cancellationReason) status += ` · ${lesson.cancellationReason}`;
        return { key: lesson.lessonId, cells: [
          `${shortDate(lesson.startsAtUtc)} · ${timeLabel(lesson.startsAtUtc)}–${timeLabel(lesson.endsAtUtc)}`,
          lesson.plannedTopic ?? lesson.subject, status,
        ] };
      })} />}
    {query.data?.length === 0 && <Text style={ui.body}>No lessons for this agreement.</Text>}
  </>;
}
