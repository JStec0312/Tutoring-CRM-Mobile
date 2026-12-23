import { Link } from "expo-router";
import { useRef, useState } from "react";
import { Text } from "react-native";

import { useApi } from "@/shared/api/api-context";
import { FormError } from "@/shared/ui/FormError";
import { FormField, FormScreen, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { requestPasswordReset } from "../api/request-password-reset";
import { getRequestPasswordResetError } from "../models/request-password-reset-error";

export function ForgotPasswordScreen() {
  const api = useApi();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const submitting = useRef(false);

  async function handleRequest() {
    if (submitting.current) return;

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }

    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await requestPasswordReset(api, email);
      setRequested(true);
    } catch (err) {
      setError(getRequestPasswordResetError(err));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <FormScreen title={requested ? "Check your email" : "Reset your password"}>
      {requested ? (
        <Text accessibilityRole="alert" style={formStyles.description}>
          If an active account is associated with this email address, you will receive a link to set a new password.
        </Text>
      ) : (
        <>
          <FormField
            label="Email address"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            maxLength={320}
            returnKeyType="go"
            onSubmitEditing={handleRequest}
            editable={!pending}
          />
          <FormError message={error} />
          <FormSubmit label="Send reset link" pending={pending} onPress={handleRequest} />
        </>
      )}
      {!pending && (
        <Link href="/sign-in" dismissTo style={formStyles.link}>Back to sign in</Link>
      )}
    </FormScreen>
  );
}
