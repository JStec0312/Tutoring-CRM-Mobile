import { Link } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { ActivityIndicator, Text } from "react-native";

import { useApi } from "@/shared/api/api-context";
import { FormError } from "@/shared/ui/FormError";
import { FormScreen, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { FormTextButton } from "@/shared/ui/FormTextButton";
import { decideParentalConsent } from "../api/decide-parental-consent";
import { getParentalConsent } from "../api/get-parental-consent";
import { getParentalConsentError } from "../models/parental-consent-error";

export function ParentalConsentScreen({ token }: { token: string }) {
  const api = useApi();
  const validToken = /^[a-f0-9]{64}$/i.test(token);
  const submitting = useRef(false);
  const decision = useMutation({
    mutationFn: ({ accepted, consentVersion }: { accepted: boolean; consentVersion: string }) =>
      decideParentalConsent(api, token, accepted, consentVersion),
    retry: false,
    gcTime: 0,
  });
  const consent = useQuery({
    queryKey: ["parental-consent", token],
    queryFn: ({ signal }) => getParentalConsent(api, token, signal),
    enabled: validToken && !decision.isSuccess,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const details = consent.data;
  const loading = consent.isPending || consent.isFetching;
  const pending = decision.isPending;
  let error: string | null = null;
  if (consent.error) {
    error = getParentalConsentError(consent.error);
  } else if (decision.error) {
    error = getParentalConsentError(decision.error);
  }

  function handleReload() {
    decision.reset();
    void consent.refetch();
  }

  function handleDecision(accepted: boolean) {
    if (submitting.current || loading || consent.isError || !details) return;
    submitting.current = true;
    decision.mutate({ accepted, consentVersion: details.consentVersion }, {
      onSettled: () => { submitting.current = false; },
    });
  }

  if (!validToken) {
    return (
      <FormScreen title="Invalid consent link">
        <FormError message="Open the complete consent link from the email sent to the parent or legal guardian." />
      </FormScreen>
    );
  }

  if (decision.isSuccess && decision.variables.accepted === true) {
    return (
      <FormScreen title="Consent recorded">
        <Text accessibilityLiveRegion="polite" style={formStyles.description}>
          The student&apos;s account is active. They can now sign in without confirming their own email.
        </Text>
        <Link href="/sign-in" replace style={formStyles.link}>Go to sign in</Link>
      </FormScreen>
    );
  }

  if (decision.isSuccess && decision.variables.accepted === false) {
    return (
      <FormScreen title="Consent declined">
        <Text accessibilityLiveRegion="polite" style={formStyles.description}>
          Your refusal has been recorded. The student&apos;s account remains inactive.
        </Text>
      </FormScreen>
    );
  }

  return (
    <FormScreen title="Parent or legal guardian consent">
      {loading && (
        <>
          <ActivityIndicator accessibilityLabel="Loading consent request" />
          <Text style={formStyles.description}>Loading consent request...</Text>
        </>
      )}
      {details && !loading && !consent.isError && (
        <>
          <Text style={formStyles.description}>Student account: {details.studentEmail}</Text>
          <Text style={formStyles.description}>{details.consentText}</Text>
          <Text style={formStyles.description}>Opening this page does not grant consent. Choose your decision below.</Text>
          <FormSubmit label="I agree" pending={pending} onPress={() => handleDecision(true)} />
          <FormTextButton label="Decline consent" disabled={pending} onPress={() => handleDecision(false)} />
        </>
      )}
      <FormError message={error} />
      {error && !pending && (
        <FormTextButton label="Reload request" onPress={handleReload} />
      )}
    </FormScreen>
  );
}
