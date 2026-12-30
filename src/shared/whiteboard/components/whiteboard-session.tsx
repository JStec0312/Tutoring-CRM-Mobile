import { useCallback, useEffect, useMemo } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/shared/api/api-error';
import { useApi } from '@/shared/api/api-context';
import type { BinaryFiles } from '@excalidraw/excalidraw/types';
import { loadWhiteboardImages, uploadWhiteboardImages } from '../api/whiteboard-images';
import { useSessionManager } from '@/shared/session/AuthProvider';
import type { WhiteboardChanges } from '../types/whiteboard-changes';
import type { WhiteboardUploadResult } from '../types/whiteboard-upload-result';
import type { SaveLessonWhiteboardResponse } from '../types/save-lesson-whiteboard-response';
import { WorkspaceButton } from '@/shared/components/ui/workspace-controls';
import { useLessonWhiteboard } from '../hooks/use-lesson-whiteboard';
import { useLessonWhiteboardSync } from '../realtime/use-whiteboard-sync';
import type { LessonWhiteboardProps } from '../types/lesson-whiteboard-props';
import type { WhiteboardSaveResult } from '../types/whiteboard-save-result';
import { WhiteboardEditor } from './whiteboard-editor';
import { mergeWhiteboardDeltas } from '../realtime/merge-whiteboard-deltas';

type Props = LessonWhiteboardProps & {
  onDirtyChange?: (dirty: boolean) => Promise<void>;
};

export function WhiteboardSession({ lessonId, onDirtyChange }: Props) {
  const api = useApi();
  const session = useSessionManager();
  const generation = session.getGeneration();
  const assertActive = useCallback(() => session.assertCurrent(generation), [session, generation]);
  const query = useLessonWhiteboard(lessonId); // downloading the whiteboard data for the lesson
  const sync = useLessonWhiteboardSync(lessonId); // setting up real-time synchronization for the whiteboard
  const { moveCursor, hideCursor } = sync; // extracting cursor control functions from the sync object
  const collaborators = useMemo(() => Array.from(sync.collaborators ?? []), [sync.collaborators]); // memoizing the list of collaborators to avoid unnecessary re-renders
  const serverState = useMemo(() => {
    if (!query.data || !sync.latestUpdate) return query.data;
    const merged = mergeWhiteboardDeltas(query.data.scene, sync.latestUpdate.scene);
    return { ...query.data, version: Math.max(query.data.version, sync.latestUpdate.version),
      scene: { elements: merged.elements, files: {} } };
  }, [query.data, sync.latestUpdate]);

  const saveChanges = useCallback(async (request: WhiteboardChanges): Promise<WhiteboardSaveResult> => {
    try {
      assertActive();
      const response = await api.patch<SaveLessonWhiteboardResponse>(
        `/api/lessons/${encodeURIComponent(lessonId)}/whiteboard/changes`, request);
      assertActive();
      return { success: true, response };
    } catch (error) {
      if (error instanceof ApiError) return { success: false, status: error.status, code: error.code };
      return { success: false, status: 0, code: 'Whiteboard.SaveFailed' };
    }
  }, [api, lessonId, assertActive]);

  const uploadImages = useCallback(async (files: BinaryFiles): Promise<WhiteboardUploadResult> => {
    try {
      await uploadWhiteboardImages(api, lessonId, files, assertActive);
      return { success: true };
    } catch (error) {
      if (error instanceof ApiError) return { success: false, status: error.status, code: error.code };
      return { success: false, status: 0, code: 'Whiteboard.ImageUploadFailed' };
    }
  }, [api, lessonId, assertActive]);

  const loadImages = useCallback(async (ids: string[]): Promise<BinaryFiles> => {
    return loadWhiteboardImages(api, lessonId, ids, assertActive);
  }, [api, lessonId, assertActive]);

  const { refetch } = query;
  const refreshScene = useCallback(async () => {
    const result = await refetch();
    if (result.error || !result.data) {
      return null;
    }
    return { scene: result.data.scene, version: result.data.version, canEdit: result.data.canEdit };
  }, [refetch]);

  const sendCursor = useCallback(async (x: number, y: number) => {
    moveCursor?.(x, y);
  }, [moveCursor]);

  const clearCursor = useCallback(async () => {
    hideCursor?.();
  }, [hideCursor]);

  const { reconnect } = sync;
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        // Rejoin fetches the latest scene, including changes missed in the background.
        reconnect();
      } else {
        hideCursor?.();
      }
    });
    return () => subscription.remove();
  }, [reconnect, hideCursor]);

  if (query.isPending) {
    return <Text style={styles.message}>Loading whiteboard…</Text>;
  }

  if (!query.data || !serverState) {
    return <View style={styles.message}>
      <Text accessibilityRole="alert">Could not load the whiteboard.</Text>
      <WorkspaceButton label="Try again" disabled={query.isFetching} onPress={() => { void refetch(); }} />
    </View>;
  }

  let connectionMessage = 'Connecting to the whiteboard…';
  if (sync.connectionStatus === 'connected') {
    connectionMessage = 'Connected to the whiteboard.';
  } else if (sync.connectionStatus === 'reconnecting') {
    connectionMessage = 'Connection interrupted. Reconnecting…';
  } else if (sync.connectionStatus === 'error') {
    connectionMessage = 'Could not connect to the whiteboard.';
  }

  return <View style={styles.session}>
    {query.isRefetchError && <Text accessibilityLiveRegion="polite" style={styles.message}>
      Could not refresh the whiteboard. Your current drawing is still open.
    </Text>}
    {sync.connectionStatus !== 'connected' && sync.connectionStatus !== 'connecting' &&
      <Text accessibilityLiveRegion="polite" style={styles.message}>{connectionMessage}</Text>}
    {sync.connectionStatus === 'error' && <WorkspaceButton label="Reconnect" onPress={sync.reconnect} />}
    <WhiteboardEditor
      lessonId={lessonId}
      initialScene={serverState.scene}
      initialVersion={serverState.version}
      canEdit={query.data.canEdit}
      collaborators={collaborators}
      saveChanges={saveChanges}
      uploadImages={uploadImages}
      loadImages={loadImages}
      publishChanges={sync.publishChanges}
      previewScene={sync.previewScene}
      refreshScene={refreshScene}
      moveCursor={sendCursor}
      hideCursor={clearCursor}
      onDirtyChange={onDirtyChange}
    />
  </View>;
}

const styles = StyleSheet.create({
  session: { flex: 1, minHeight: 0, minWidth: 0 },
  message: { paddingHorizontal: 12, paddingVertical: 6, color: '#292929' },
});
