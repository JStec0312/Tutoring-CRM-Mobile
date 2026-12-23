import { Button } from "react-native";

import { useAuth } from "@/shared/session/AuthProvider";

export function SignOutButton() {
  const { signOut } = useAuth();

  async function handleSignOut() {
    try {
      await signOut();
    } catch {
      console.warn("Could not sign out on the server.");
    }
  }

  return <Button title="Sign out" onPress={handleSignOut} />;
}
