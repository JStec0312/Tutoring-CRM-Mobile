import { useCallback } from "react";
import { Text } from "react-native";
import type { ApiClient } from "@/shared/api/api-client";
import { useWorkspaceQuery } from "@/shared/models/use-workspace-query";
import { workspaceStyles as ui } from "@/shared/components/ui/workspace-controls";
import { StudentTable, StudentQueryFeedback } from "@/features/student/workspace";
import { getStudentCharges, outstandingByCurrency } from "@/features/student/payments";
import { money, shortDate } from "@/features/tutor/workspace/models/workspace-format";

export function ParentPayments({ studentId, agreementId }: { studentId: string; agreementId: string }) {
  const load = useCallback((api: ApiClient, signal: AbortSignal) =>
    getStudentCharges(api, agreementId, signal, studentId), [agreementId, studentId]);
  const query = useWorkspaceQuery(load);
  let outstanding = "Nothing outstanding";
  if (query.data) {
    outstanding = outstandingByCurrency(query.data).map(([currency, amount]) => money(amount, currency)).join(" + ") || outstanding;
  }
  return <>
    <StudentQueryFeedback {...query} />
    {query.data && <>
      <Text style={ui.body}>Outstanding: {outstanding}</Text>
      <StudentTable label="Student payments" headings={["Lesson", "Amount", "Payment status"]}
        rows={query.data.map(charge => {
          let status = "Unpaid";
          if (charge.paidAtUtc) status = `Paid · ${shortDate(charge.paidAtUtc)}`;
          return { key: charge.chargeId, cells: [shortDate(charge.startsAtUtc), money(charge.amount, charge.currency), status] };
        })} />
    </>}
    {query.data?.length === 0 && <Text style={ui.body}>No charges for this agreement.</Text>}
    <Text style={ui.body}>Payment statuses are recorded by the tutor. Contact the tutor if a record needs correction.</Text>
  </>;
}
