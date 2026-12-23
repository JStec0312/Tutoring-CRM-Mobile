import { Button, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/shared/session/AuthProvider";

export function UnsupportedPortalScreen() {
  const { signOut } = useAuth();

  async function handleSignOut() {
    try {
      await signOut();
    } catch {
      console.warn("Could not sign out on the server.");
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, justifyContent: "center", padding: 24, gap: 12 }}>
      <Text accessibilityRole="alert">Cannot select a portal for this account.</Text>
      <Button title="Sign out" onPress={handleSignOut} />
    </SafeAreaView>
  );
}
