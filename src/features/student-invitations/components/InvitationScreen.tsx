import { Link, router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Text } from "react-native";
import { useQueryClient } from "@tanstack/react-query";

import { useApi } from "@/shared/api/api-context";
import { useAuth } from "@/shared/session/AuthProvider";
import { FormError } from "@/shared/ui/FormError";
import { FormScreen, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { FormTextButton } from "@/shared/ui/FormTextButton";
import { acceptInvitation, getParentInvitation } from "../api/accept-invitation";
import { getInvitationError } from "../models/invitation-error";
import { setPendingInvitation } from "../models/pending-invitation";

export function InvitationScreen({ token, kind = "student" }: { token: string; kind?: "student" | "parent" }) {
  const api = useApi();
  const { status, roles, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const [parentName, setParentName] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    if (kind !== "parent" || status !== "authenticated" || !roles.includes("Student") || !token.trim()) return;
    const controller = new AbortController();
    setParentName(null);
    setError(null);
    setPreviewLoading(true);
    void getParentInvitation(api, token, controller.signal)
      .then(result => { if (!controller.signal.aborted) setParentName(result.parentName); })
      .catch(error => { if (!controller.signal.aborted) setError(getInvitationError(error)); })
      .finally(() => { if (!controller.signal.aborted) setPreviewLoading(false); });
    return () => controller.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- A new attempt retries the preview while this screen is focused.
  }, [api, kind, status, roles, token, previewAttempt]));

  useFocusEffect(useCallback(() => {
    // A background invitation screen must not clear the return link during sign-in.
    if (status === "authenticated") setPendingInvitation(null);
  }, [status]));

  function authenticate(path: "/sign-in" | "/register") {
    setPendingInvitation(token, kind);
    router.push(path);
  }

  async function handleAccept() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await acceptInvitation(api, token, kind);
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

  let title = "Student invitation";
  let description = "Your tutor has invited you to study together. Use the student account with the email address that received this invitation.";
  let successMessage = "You are now connected with your tutor.";
  if (kind === "parent") {
    title = "Parent connection invitation";
    description = "A parent wants to connect with your student account. Use the email address that received this invitation. Accept only if you recognize the parent. This connection will allow access to your lessons, materials and payments when those views become available.";
    successMessage = "You are now connected with your parent.";
  }

  if (!token.trim()) {
    return <FormScreen title="Invalid invitation"><FormError message="Ask the sender for a new invitation link." /></FormScreen>;
  }

  if (accepted) {
    return <FormScreen title="Invitation accepted">
      <Text accessibilityLiveRegion="polite" style={formStyles.description}>{successMessage}</Text>
      <Link href="/student" replace style={formStyles.link}>Go to your student dashboard</Link>
    </FormScreen>;
  }

  return <FormScreen title={title}>
    <Text style={formStyles.description}>{description}</Text>
    {status === "anonymous" && <>
      <FormTextButton label="Sign in to continue" onPress={() => authenticate("/sign-in")} />
      <FormTextButton label="Create a student account" onPress={() => authenticate("/register")} />
    </>}
    {status === "restore-error" && <Link href="/session-status" style={formStyles.link}>Restore your session to continue</Link>}
    {status === "authenticated" && <>
      {previewLoading && <Text accessibilityLiveRegion="polite">Loading invitation…</Text>}
      {kind === "parent" && parentName && <Text style={formStyles.description}>Parent: {parentName}</Text>}
      {kind === "parent" && roles.includes("Student") && !parentName && !previewLoading && <FormTextButton label="Retry invitation" onPress={() => setPreviewAttempt(value => value + 1)} />}
      {roles.includes("Student") && (kind === "student" || parentName !== null) && <FormSubmit label="Accept invitation" pending={pending} onPress={handleAccept} />}
      {!roles.includes("Student") && <Text style={formStyles.description}>A student account is required to accept this invitation.</Text>}
      <FormTextButton label="Sign out and use another account" disabled={pending} onPress={handleSignOut} />
    </>}
    <FormError message={error} />
  </FormScreen>;
}
