import { useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApi } from '@/shared/api/api-context';
import { WorkspaceButton, WorkspaceField, workspaceStyles as ui } from '@/shared/components/ui/workspace-controls';
import { useWorkspaceMutation } from '@/shared/models/use-workspace-mutation';
import { useSessionManager } from '@/shared/session/AuthProvider';
import { deleteAccount } from '../api/delete-account';
import { useHoldToConfirm } from '../hooks/use-hold-to-confirm';

export function DeleteAccountSection() {
  const manager = useSessionManager();
  const generation = useSyncExternalStore(manager.subscribe, manager.getGeneration, manager.getGeneration);
  return <AccountDeletion key={generation} generation={generation} />;
}

function AccountDeletion({ generation }: { generation: number }) {
  const api = useApi();
  const manager = useSessionManager();
  const mutation = useWorkspaceMutation();
  const submitted = useRef(false);
  const [opened, setOpened] = useState(false);
  const [typedConfirmation, setTypedConfirmation] = useState(false);
  const [confirmation, setConfirmation] = useState('');

  function submit() {
    if (submitted.current) return;
    submitted.current = true;
    void mutation.run(async () => {
      try {
        manager.assertCurrent(generation);
        await deleteAccount(api);
        manager.assertCurrent(generation);
        // signOut immediately clears local UI and synchronizes other browser tabs.
        await manager.signOut().catch(() => undefined);
      } finally {
        submitted.current = false;
      }
    });
  }

  return <View style={[ui.stack, styles.section]}>
    <Text accessibilityRole="header" style={ui.sectionHeading}>Delete account</Text>
    {!opened && <WorkspaceButton label="Delete my account" onPress={() => setOpened(true)} />}
    {opened && <>
      <Text style={ui.body}>
        This permanently closes your account and removes your personal profile. The other participant keeps
        lesson and billing history with your name replaced by “Deleted user”. Future lessons are cancelled
        and active video and whiteboard connections are closed. This cannot be undone.
      </Text>
      {!!mutation.error && <Text accessibilityRole="alert" style={ui.error}>{mutation.error}</Text>}
      {!typedConfirmation && <>
        <Text style={ui.body}>Hold the button for 3 seconds to confirm. Release early to cancel.</Text>
        <HoldToDelete disabled={mutation.busy} onConfirm={submit} />
        <WorkspaceButton label="Use typed confirmation instead" disabled={mutation.busy}
          onPress={() => setTypedConfirmation(true)} />
      </>}
      {typedConfirmation && <>
        <WorkspaceField label="Type DELETE to confirm" value={confirmation} onChangeText={setConfirmation}
          autoCapitalize="characters" autoCorrect={false} maxLength={6} editable={!mutation.busy} />
        <WorkspaceButton label={mutation.busy ? 'Deleting…' : 'Permanently delete account'}
          disabled={mutation.busy || confirmation !== 'DELETE'} onPress={submit} />
      </>}
      <WorkspaceButton label="Cancel deletion" disabled={mutation.busy} onPress={() => {
        setOpened(false);
        setTypedConfirmation(false);
        setConfirmation('');
        mutation.setError('');
      }} />
    </>}
  </View>;
}

function HoldToDelete({ disabled, onConfirm }: { disabled: boolean; onConfirm: () => void }) {
  const hold = useHoldToConfirm(onConfirm, disabled);
  let label = 'Hold for 3 seconds to delete account';
  if (disabled) {
    label = 'Deleting…';
  } else if (hold.progress > 0) {
    label = `Keep holding… ${Math.ceil(3 * (1 - hold.progress))}`;
  }

  return <View style={{ gap: 8 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Hold for 3 seconds to delete account"
      accessibilityHint="Release early to cancel. Typed confirmation is also available."
      accessibilityState={{ disabled, busy: disabled }} disabled={disabled}
      onPressIn={hold.start} onPressOut={hold.cancel} onBlur={hold.cancel} onHoverOut={hold.cancel}
      onTouchCancel={hold.cancel} pressRetentionOffset={0}
      style={[styles.holdButton, disabled && styles.disabled]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
    <View accessibilityRole="progressbar" accessibilityLabel="Account deletion confirmation"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hold.progress * 100)} style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${hold.progress * 100}%` }]} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, borderTopColor: '#d5d5d5', paddingTop: 20 },
  holdButton: { backgroundColor: '#9d2525', borderRadius: 8, minHeight: 48, padding: 12,
    alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 14, lineHeight: 20, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  progressTrack: { height: 6, backgroundColor: '#eedddd', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#9d2525' },
});
