import { Link } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useApi } from "@/shared/api/api-context";
import { RegistrationRolePicker } from "@/shared/ui/RegistrationRolePicker";
import { FormError } from "@/shared/ui/FormError";
import { FormField, FormScreen, FormSubmit, formStyles } from "@/shared/ui/FormScreen";
import { registerAccount, type RegistrationRole } from "../api/register-account";
import { getRegistrationError } from "../models/registration-error";

export function RegisterScreen() {
  const api = useApi();
  const [role, setRole] = useState<RegistrationRole | null>(null);
  const [email, setEmail] = useState("");
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState(false);
  const submitting = useRef(false);

  async function handleRegister() {
    if (submitting.current) return;

    if (!role) {
      setError("Select an account type.");
      return;
    }

    if (!email.trim() || !userName.trim() || !password.trim()) {
      setError("Enter your email address, username and password.");
      return;
    }

    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await registerAccount(api, role, { email, userName, password });
      setPassword("");
      setRegistered(true);
    } catch (err) {
      setError(getRegistrationError(err));
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (registered) {
    return (
      <FormScreen title="Confirm your email address">
        <Text style={formStyles.description}>
          Your account has been created. Open the link sent to {email.trim()}, then sign in.
        </Text>
        <Link href="/sign-in" dismissTo style={formStyles.link}>Go to sign in</Link>
      </FormScreen>
    );
  }

  return (
    <FormScreen title="Create account">
      <RegistrationRolePicker
        role={role} onChange={setRole} disabled={pending}
        label="Account type" studentLabel="Student" tutorLabel="Tutor" parentLabel="Parent"
      />
      <FormField
        label="Email address"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        maxLength={320}
        editable={!pending}
      />
      <FormField
        label="Username"
        value={userName}
        onChangeText={setUserName}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        maxLength={100}
        editable={!pending}
      />
      <View style={styles.roleGroup}>
        <FormField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          returnKeyType="go"
          onSubmitEditing={handleRegister}
          editable={!pending}
        />
        <Text style={formStyles.description}>
          Use 8 to 128 characters, including lowercase and uppercase letters, a number and a special character.
        </Text>
      </View>
      <FormError message={error} />
      <FormSubmit label="Create account" pending={pending} onPress={handleRegister} />
      {!pending && (
        <Link href="/sign-in" dismissTo style={formStyles.link}>Already have an account? Sign in</Link>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  roleGroup: { gap: 6 },
});
