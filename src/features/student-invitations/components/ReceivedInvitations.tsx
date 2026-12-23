import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useApi } from "@/shared/api/api-context";
import { useWorkspaceQuery } from "@/shared/models/use-workspace-query";
import { useWorkspaceMutation } from "@/shared/models/use-workspace-mutation";
import { WorkspaceButton, workspaceStyles as ui } from "@/shared/components/ui/workspace-controls";
import { StudentQueryFeedback } from "@/features/student/workspace";
import { shortDate, timeLabel } from "@/features/tutor/workspace/models/workspace-format";
import { getReceivedInvitations, acceptReceivedInvitation, type ReceivedInvitation } from "../api/received-invitations";

export function ReceivedInvitations({ onAccepted }: { onAccepted?: () => void }) {
  const api = useApi();
  const query = useWorkspaceQuery(getReceivedInvitations);
  const mutation = useWorkspaceMutation();
  const [selected, setSelected] = useState<ReceivedInvitation | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function accept() {
    if (!selected) return;
    const invitation = selected;
    void mutation.run(async () => {
      await acceptReceivedInvitation(api, invitation);
      if (mounted.current) {
        setSelected(null);
        query.reload();
        onAccepted?.();
      }
    });
  }

  return <View style={ui.stack}>
    <Text role="heading" aria-level={2} style={ui.sectionHeading}>Invitations</Text>
    <StudentQueryFeedback {...query} />
    <WorkspaceButton label="Refresh invitations" disabled={query.loading || mutation.busy} onPress={() => {
      setSelected(null);
      mutation.setError("");
      query.reload();
    }} />
    {query.data?.length === 0 && <Text style={ui.body}>No pending invitations.</Text>}
    {query.data?.map(invitation => <View key={`${invitation.type}:${invitation.invitationId}`} style={ui.stack}>
      <Text style={ui.sectionHeading}>{invitation.type} invitation from {invitation.senderName}</Text>
      {invitation.title && <Text style={ui.body}>{invitation.title} · {invitation.subject}</Text>}
      <Text style={ui.body}>Valid until {shortDate(invitation.validUntilUtc)} · {timeLabel(invitation.validUntilUtc)}</Text>
      <WorkspaceButton label={`Review invitation from ${invitation.senderName}`} disabled={mutation.busy}
        onPress={() => { setSelected(invitation); mutation.setError(""); }} />
    </View>)}
    {selected && <View style={ui.stack}>
      <Text style={ui.sectionHeading}>Accept invitation from {selected.senderName}?</Text>
      {selected.type === "Parent" && <Text style={ui.body}>This parent will be able to view your lessons, learning materials and payments. Accept only if you recognize them.</Text>}
      {selected.type === "Tutor" && <Text style={ui.body}>Accepting starts the tutoring agreement shown in this invitation.</Text>}
      <View style={ui.row}>
        <WorkspaceButton primary label="Confirm acceptance" disabled={mutation.busy} onPress={accept} />
        <WorkspaceButton label="Back" disabled={mutation.busy} onPress={() => setSelected(null)} />
      </View>
    </View>}
    {!!mutation.error && <Text role="alert" style={ui.error}>{mutation.error}</Text>}
  </View>;
}
