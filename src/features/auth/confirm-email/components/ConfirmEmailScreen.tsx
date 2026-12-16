import { Link } from "expo-router";
import { useRef, useState } from "react";
import { Text } from "react-native";

import { useApi } from "@/shared/api/api-context";
import { ApiError } from "@/shared/api/api-error";
import { FormError } from "@/shared/ui/FormError";
import { FormScreen, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { confirmEmail } from "../api/confirm-email";

function getConfirmationError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "Auth.InvalidEmailVerificationToken") {
      return "This confirmation link is invalid, expired or has already been used.";
    }
    if (error.code === "Network.Unavailable") {
      return "Cannot connect to the server. Check your connection and try again.";
    }
  }
  return "Could not confirm your email address. Please try again.";
}

export function ConfirmEmailScreen({ token }: { token: string }) {
  const api = useApi();
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  async function handleConfirm() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await confirmEmail(api, token);
      setConfirmed(true);
    } catch (error) {
      setError(getConfirmationError(error));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (!token.trim()) {
    return (
      <FormScreen title="Invalid confirmation link">
        <FormError message="Open the complete confirmation link from your email." />
      </FormScreen>
    );
  }

  if (confirmed) {
    return (
      <FormScreen title="Email confirmed">
        <Text accessibilityLiveRegion="polite" style={formStyles.description}>Your account is ready. You can now sign in.</Text>
        <Link href="/sign-in" replace style={formStyles.link}>Continue to sign in</Link>
      </FormScreen>
    );
  }

  return (
    <FormScreen title="Confirm your email">
      <Text style={formStyles.description}>Confirm your email address to activate your account.</Text>
      <FormError message={error} />
      <FormSubmit label="Confirm email" pending={pending} onPress={handleConfirm} />
    </FormScreen>
  );
}
