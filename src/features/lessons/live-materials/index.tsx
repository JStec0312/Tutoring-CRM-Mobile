import { getDocumentAsync, type DocumentPickerAsset } from 'expo-document-picker';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import type { ApiClient } from '@/shared/api/api-client';
import { useApi } from '@/shared/api/api-context';
import { WorkspaceButton, WorkspaceCard, WorkspaceField, workspaceStyles as ui } from '@/shared/components/ui/workspace-controls';
import { useWorkspaceQuery } from '@/shared/models/use-workspace-query';
import { useWorkspaceMutation } from '@/shared/models/use-workspace-mutation';
import { getMaterials, uploadMaterial } from '@/features/tutor/materials';
import { MaterialDownloadButton, validateMaterial } from '@/features/student/materials';

export function LiveLessonMaterials({ agreementId, lessonId }: { agreementId: string; lessonId: string }) {
  const api = useApi();
  const load = useCallback((client: ApiClient, signal: AbortSignal) => getMaterials(client, agreementId, signal), [agreementId]);
  const query = useWorkspaceQuery(load);
  const mutation = useWorkspaceMutation();
  const [title, setTitle] = useState('');
  const [asset, setAsset] = useState<DocumentPickerAsset>();
  const [uploaded, setUploaded] = useState(false);
  const materials = query.data?.filter(material => !material.lessonId || material.lessonId === lessonId) ?? [];

  async function chooseFile() {
    const result = await getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], base64: false, copyToCacheDirectory: true });
    if (result.canceled) return;
    const picked = result.assets[0];
    setAsset(undefined);
    setUploaded(false);
    const error = validateMaterial(picked);
    if (error) {
      mutation.setError(error);
      return;
    }
    setAsset(picked);
  }

  async function upload() {
    if (!asset || !title.trim()) return;
    setUploaded(false);
    await uploadMaterial(api, agreementId, title.trim(), asset, lessonId);
    setAsset(undefined);
    setTitle('');
    setUploaded(true);
    query.reload();
  }

  let chooseLabel = 'Choose file';
  if (asset) chooseLabel = 'Choose another file';
  let uploadLabel = 'Upload material';
  if (mutation.busy) uploadLabel = 'Preparing…';

  return <View style={ui.stack}>
    <Text accessibilityRole="header" style={ui.sectionHeading}>Materials</Text>
    <Text style={ui.body}>PDF / JPG / PNG · Up to 20 MB. Files are attached to this lesson.</Text>
    <WorkspaceField label="Material title" value={title} onChangeText={setTitle} maxLength={200} editable={!mutation.busy} />
    {asset && <Text style={ui.body}>{asset.name}</Text>}
    <View style={ui.row}>
      <WorkspaceButton label={chooseLabel} disabled={mutation.busy} onPress={() => void mutation.run(chooseFile)} />
      <WorkspaceButton primary label={uploadLabel} disabled={mutation.busy || !asset || !title.trim()}
        onPress={() => void mutation.run(upload)} />
    </View>
    {!!mutation.error && <Text accessibilityRole="alert" style={ui.error}>{mutation.error}</Text>}
    {uploaded && <Text accessibilityLiveRegion="polite" style={ui.body}>Material uploaded.</Text>}
    <WorkspaceButton label="Refresh materials" disabled={query.loading} onPress={query.reload} />
    {query.loading && <Text style={ui.body}>Loading materials…</Text>}
    {!!query.error && <Text accessibilityRole="alert" style={ui.error}>{query.error}</Text>}
    {query.data && !materials.length && <Text style={ui.body}>No shared materials for this lesson.</Text>}
    {materials.map(material => <View key={material.materialId} style={ui.stack}>
      <WorkspaceCard title={material.title} detail={material.fileName} />
      <MaterialDownloadButton material={material} />
    </View>)}
  </View>;
}
