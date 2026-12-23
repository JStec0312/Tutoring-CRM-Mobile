import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { workspaceStyles as ui } from "@/shared/components/ui/workspace-controls";
import { StudentPage } from "@/features/student/workspace";
import { ParentStudentDetails } from "../../student/components/ParentStudentDetails";
import { ParentStudentPicker } from "./ParentStudentPicker";
import { useApi } from "@/shared/api/api-context";
import { SignOutButton } from "@/shared/components/ui/SignOutButton";
import { useWorkspaceQuery, errorMessage } from "@/shared/models/use-workspace-query";
import { FormField, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { FormError } from "@/shared/ui/FormError";
import { FormTextButton } from "@/shared/ui/FormTextButton";
import { shortDate, timeLabel } from "@/features/tutor/workspace/models/workspace-format";
import { getParentDashboard, inviteStudent } from "../api/parent-connections";

export function ParentConnections({ initialStudentId }: { initialStudentId?: string }) {
  const api = useApi();
  const dashboard = useWorkspaceQuery(getParentDashboard);
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId);
  const [showInvite, setShowInvite] = useState(false);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function handleInvite() {
    if (submitting.current) return;
    if (!email.trim()) {
      setError("Enter the student's email address.");
      return;
    }
    submitting.current = true;
    setPending(true);
    setError(null);
    setSent(false);
    try {
      await inviteStudent(api, email);
      if (mounted.current) {
        setSent(true);
        setEmail("");
        setShowInvite(false);
        dashboard.reload();
      }
    } catch (error) {
      if (mounted.current) setError(errorMessage(error));
    } finally {
      submitting.current = false;
      if (mounted.current) setPending(false);
    }
  }

  let student = dashboard.data?.students.find(item => item.studentId === selectedStudentId);
  if (!student) student = dashboard.data?.students[0];

  return <SafeAreaView style={{ flex: 1 }}><StudentPage title="Parent dashboard">
    <View style={ui.row}>
      <SignOutButton />
      {!showInvite && <FormTextButton label="Invite student" onPress={() => {
        setError(null);
        setSent(false);
        setShowInvite(true);
      }} />}
      <FormTextButton label="Refresh dashboard" onPress={dashboard.reload} disabled={dashboard.loading || pending} />
    </View>
    {dashboard.loading && <Text accessibilityLiveRegion="polite">Loading dashboard…</Text>}
    <FormError message={dashboard.error ?? null} />
    {sent && <Text accessibilityLiveRegion="polite">Invitation created.</Text>}
    {showInvite && <>
      <Text style={formStyles.description}>Invite a registered student. They will confirm the connection using their account.</Text>
      <FormField label="Student email" value={email} onChangeText={setEmail} keyboardType="email-address"
        autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={320} editable={!pending} />
      <FormError message={error} />
      <FormSubmit label="Send invitation" pending={pending} onPress={handleInvite} />
      <FormTextButton label="Cancel" disabled={pending} onPress={() => { setShowInvite(false); setError(null); }} />
    </>}
    {student && dashboard.data && <>
      <ParentStudentPicker students={dashboard.data.students} selected={student} onSelect={setSelectedStudentId} />
      <ParentStudentDetails key={student.studentId} studentId={student.studentId} />
    </>}
    {!!dashboard.data?.invitations.length && <Text accessibilityRole="header" style={formStyles.description}>Pending invitations</Text>}
    {dashboard.data?.invitations.map(invitation => <View key={invitation.invitationId}>
      <Text>{invitation.email}</Text>
      <Text style={formStyles.description}>Pending · Valid until {shortDate(invitation.validUntilUtc)} · {timeLabel(invitation.validUntilUtc)}</Text>
    </View>)}
  </StudentPage></SafeAreaView>;
}
