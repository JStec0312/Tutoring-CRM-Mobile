import { useState, useSyncExternalStore } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WorkspaceButton, workspaceStyles as ui } from '@/shared/components/ui/workspace-controls';
import { useWorkspaceQuery } from '@/shared/models/use-workspace-query';
import { useSessionManager } from '@/shared/session/AuthProvider';
import { getDataExport } from '../api/get-data-export';

export function DataExportSection() {
  const manager = useSessionManager();
  const generation = useSyncExternalStore(manager.subscribe, manager.getGeneration, manager.getGeneration);
  return <ExportSection key={generation} />;
}

function ExportSection() {
  const [opened, setOpened] = useState(false);
  return <View style={ui.stack}>
    <Text accessibilityRole="header" style={ui.sectionHeading}>Personal data</Text>
    <Text style={ui.body}>View your exported personal data as JSON.</Text>
    {!opened && <WorkspaceButton label="Export my data" onPress={() => setOpened(true)} />}
    {opened && <>
      <WorkspaceButton label="Close export" onPress={() => setOpened(false)} />
      <ExportPreview />
    </>}
  </View>;
}

function ExportPreview() {
  const query = useWorkspaceQuery(getDataExport);
  return <View style={ui.stack}>
    {query.loading && <Text accessibilityLiveRegion="polite" style={ui.body}>Preparing your export…</Text>}
    {!!query.error && <>
      <Text accessibilityRole="alert" style={ui.error}>{query.error}</Text>
      <WorkspaceButton label="Try again" onPress={query.reload} />
    </>}
    {query.data !== undefined && <ScrollView style={styles.preview} nestedScrollEnabled
      accessibilityLabel="Personal data JSON" tabIndex={0}>
      <Text selectable style={styles.json}>{query.data}</Text>
    </ScrollView>}
  </View>;
}

const styles = StyleSheet.create({
  preview: { maxHeight: 480, borderWidth: 1, borderColor: '#d5d5d5', borderRadius: 8, backgroundColor: '#f5f5f5' },
  json: { padding: 16, color: '#292929', fontSize: 13, lineHeight: 20,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', web: 'monospace' }) },
});
