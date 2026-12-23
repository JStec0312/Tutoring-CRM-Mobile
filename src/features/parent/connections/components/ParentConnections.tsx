import { useEffect, useRef, useState } from "react";
import { Link } from "expo-router";
import { Text, View } from "react-native";
import { useApi } from "@/shared/api/api-context";
import { SignOutButton } from "@/shared/components/ui/SignOutButton";
import { useWorkspaceQuery, errorMessage } from "@/shared/models/use-workspace-query";
import { FormField, FormScreen, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { FormError } from "@/shared/ui/FormError";
import { FormTextButton } from "@/shared/ui/FormTextButton";
import { getLinkedStudents, inviteStudent } from "../api/parent-connections";

export function ParentConnections() {
  const api = useApi();
  const students = useWorkspaceQuery(getLinkedStudents);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const mounted = useRef(true);
  // The dashboard is remounted for each session; ignore completed requests after unmount.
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
      }
    } catch (error) {
      if (mounted.current) setError(errorMessage(error));
    } finally {
      submitting.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return <FormScreen title="Parent Portal">
    <Text accessibilityRole="header" style={formStyles.description}>Connected students</Text>
    {students.loading && <Text accessibilityLiveRegion="polite">Loading students…</Text>}
    <FormError message={students.error ?? null} />
    <FormTextButton label="Refresh students" onPress={students.reload} disabled={students.loading} />
    {students.data?.length === 0 && <Text style={formStyles.description}>No students connected yet.</Text>}
    {students.data?.map(student => <View key={student.studentId}>
      <Text>{student.displayName}</Text>
      <Link href={{ pathname: "/parent/students/[studentId]", params: { studentId: student.studentId } }}>
        View lessons, materials and payments
      </Link>
    </View>)}
    <Text style={formStyles.description}>Invite a registered student. The connection is created only after they accept using the invited account.</Text>
    <FormField label="Student email" value={email} onChangeText={setEmail} keyboardType="email-address"
      autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={320} editable={!pending} />
    <FormError message={error} />
    {sent && <Text accessibilityLiveRegion="polite">Invitation queued for email delivery. Ask the student to open the link and accept it.</Text>}
    <FormSubmit label="Invite student" pending={pending} onPress={handleInvite} />
    <SignOutButton />
  </FormScreen>;
}
