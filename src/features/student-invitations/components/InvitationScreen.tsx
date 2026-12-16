import { Link, router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Text } from "react-native";
import { useQueryClient } from "@tanstack/react-query";

import { useApi } from "@/shared/api/api-context";
import { useAuth } from "@/shared/session/AuthProvider";
import { FormError } from "@/shared/ui/FormError";
import { FormScreen, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { FormTextButton } from "@/shared/ui/FormTextButton";
import { acceptInvitation } from "../api/accept-invitation";
import { getInvitationError } from "../models/invitation-error";
import { setPendingInvitation } from "../models/pending-invitation";

export function InvitationScreen({ token }: { token: string }) {
  const api = useApi();
  const { status, roles, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  useFocusEffect(useCallback(() => {
    // A background invitation screen must not clear the return link during sign-in.
    if (status === "authenticated") setPendingInvitation(null);
  }, [status]));

  function authenticate(path: "/sign-in" | "/register") {
    setPendingInvitation(token);
    router.push(path);
  }

  async function handleAccept() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await acceptInvitation(api, token);
      setAccepted(true);
      void queryClient.invalidateQueries();
    } catch (error) {
      setError(getInvitationError(error));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  async function handleSignOut() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await signOut();
    } catch {
      setError("Could not sign out. Please try again.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (!token.trim()) {
    return <FormScreen title="Invalid invitation"><FormError message="Ask your tutor for a new invitation link." /></FormScreen>;
  }

  if (accepted) {
    return <FormScreen title="Invitation accepted">
      <Text accessibilityLiveRegion="polite" style={formStyles.description}>You are now connected with your tutor.</Text>
      <Link href="/student" replace style={formStyles.link}>Go to your student dashboard</Link>
    </FormScreen>;
  }

  return <FormScreen title="Student invitation">
    <Text style={formStyles.description}>Your tutor has invited you to study together. Use the student account with the email address that received this invitation.</Text>
    {status === "anonymous" && <>
      <FormTextButton label="Sign in to continue" onPress={() => authenticate("/sign-in")} />
      <FormTextButton label="Create a student account" onPress={() => authenticate("/register")} />
    </>}
    {status === "restore-error" && <Link href="/session-status" style={formStyles.link}>Restore your session to continue</Link>}
    {status === "authenticated" && <>
      {roles.includes("Student") && <FormSubmit label="Accept invitation" pending={pending} onPress={handleAccept} />}
      {!roles.includes("Student") && <Text style={formStyles.description}>A student account is required to accept this invitation.</Text>}
      <FormTextButton label="Sign out and use another account" disabled={pending} onPress={handleSignOut} />
    </>}
    <FormError message={error} />
  </FormScreen>;
}
