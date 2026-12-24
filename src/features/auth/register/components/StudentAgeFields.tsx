import { Pressable, StyleSheet, Text, View } from "react-native";

import { FormField, formStyles } from "@/shared/ui/FormScreen";

type Props = {
  is16OrOlder: boolean | null;
  onAgeChange: (value: boolean) => void;
  parentEmail: string;
  onParentEmailChange: (value: string) => void;
  disabled: boolean;
};

export function StudentAgeFields({ is16OrOlder, onAgeChange, parentEmail, onParentEmailChange, disabled }: Props) {
  const choices = [{ value: true, label: "Yes" }, { value: false, label: "No" }];

  return (
    <View style={styles.group}>
      <Text style={styles.label}>Are you 16 or older?</Text>
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel="Are you 16 or older?">
        {choices.map(choice => (
          <Pressable
            key={choice.label}
            accessibilityRole="radio"
            accessibilityLabel={choice.label}
            aria-checked={is16OrOlder === choice.value}
            accessibilityState={{ checked: is16OrOlder === choice.value, disabled }}
            disabled={disabled}
            onPress={() => onAgeChange(choice.value)}
            style={[styles.choice, is16OrOlder === choice.value && styles.selected]}
          >
            <Text style={styles.label}>{choice.label}</Text>
          </Pressable>
        ))}
      </View>
      {is16OrOlder === false && (
        <>
          <FormField
            label="Parent or legal guardian email"
            value={parentEmail}
            onChangeText={onParentEmailChange}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            maxLength={320}
            editable={!disabled}
          />
          <Text style={formStyles.description}>
            We will send your parent or legal guardian a consent request. They must accept it before you can sign in.
            You do not need to confirm your own email.
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    minHeight: 48, justifyContent: "center", paddingHorizontal: 16,
    borderWidth: 1, borderColor: "#94a3b8", borderRadius: 8,
  },
  selected: { borderColor: "#1d4ed8", backgroundColor: "#eff6ff" },
  label: { color: "#0f172a", fontSize: 15, fontWeight: "600" },
});
