import { Link } from "expo-router";
import { useRef, useState } from "react";
import { Text } from "react-native";

import { useApi } from "@/shared/api/api-context";
import { FormError } from "@/shared/ui/FormError";
import { FormField, FormScreen, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { resetPassword } from "../api/reset-password";
import { getResetPasswordError } from "../models/reset-password-error";

export function ResetPasswordScreen({ token }: { token: string }) {
  const api = useApi();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ReturnType<typeof getResetPasswordError> | null>(null);
  const [completed, setCompleted] = useState(false);
  const submitting = useRef(false);

  async function handleReset() {
    if (submitting.current) return;

    if (!password.trim() || password !== confirmation) {
      setError({
        message: password.trim() ? "Passwords must match." : "Enter a new password.",
      });
      return;
    }

    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await resetPassword(api, token, password);
      setPassword("");
      setConfirmation("");
      setCompleted(true);
    } catch (err) {
      setError(getResetPasswordError(err));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (!token || error?.invalidLink) {
    return (
      <FormScreen title="Link unavailable">
        <FormError message={error?.message ?? "Open the complete link from your email."} />
        <Link href="/forgot-password" replace style={formStyles.link}>Request a new link</Link>
      </FormScreen>
    );
  }

  if (completed) {
    return (
      <FormScreen title="Password changed">
        <Link href="/sign-in" replace style={formStyles.link}>Go to sign in</Link>
      </FormScreen>
    );
  }

  return (
    <FormScreen title="Set a new password">
      <FormField
        label="New password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        editable={!pending}
      />
      <Text style={formStyles.description}>
        Use 8 to 128 characters, including lowercase and uppercase letters, a number and a special character.
      </Text>
      <FormField
        label="Confirm new password"
        value={confirmation}
        onChangeText={setConfirmation}
        secureTextEntry
        autoComplete="new-password"
        returnKeyType="go"
        onSubmitEditing={handleReset}
        editable={!pending}
      />
      <FormError message={error?.message ?? null} />
      <FormSubmit label="Save new password" pending={pending} onPress={handleReset} />
    </FormScreen>
  );
}
