import type { Collaborator, SocketId } from "@excalidraw/excalidraw/types";
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { parseScene } from '../api/get-lesson-whiteboard';
import { mergeWhiteboardDeltas } from './merge-whiteboard-deltas';
import type { WhiteboardScene } from '../types/whiteboard-scene';
import type { WhiteboardChangesEvent } from '../types/whiteboard-changes-event';
import type { LessonWhiteboardResponse } from '../types/lesson-whiteboard-response';

import {
  useAuth,
  useSessionManager,
} from '@/shared/session/AuthProvider';

import { createWhiteboardConnection } from './create-whieboard-connection';

type ConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

// Hook to manage the synchronization of the lesson whiteboard using SignalR.
// Returns the current connection status and a function to manually trigger reconnection.
export function useLessonWhiteboardSync(lessonId: string) {
  const session = useSessionManager();
  const queryClient = useQueryClient();
  const [latestUpdate, setLatestUpdate] = useState<
    (Omit<LessonWhiteboardResponse, 'canEdit'> & { scene: ReturnType<typeof parseScene>; generation: number }) | null
  >(null);
  const [preview, setPreview] = useState<{ scene: WhiteboardScene; generation: number; lessonId: string } | null>(null);
  const previewSender = useRef<((elementsJson: string) => Promise<void>) | null>(null);
  const publishChanges = useCallback(async (elementsJson: string) => {
    if (!previewSender.current) throw new Error('Whiteboard.Disconnected');
    await previewSender.current(elementsJson);
  }, []);
  const { isAuthenticated } = useAuth();

  const generation = session.getGeneration();

  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');

  const [collaborators, setCollaborators] = useState(new Map<SocketId, Collaborator>());
  const cursorSender = useRef<{
    move: (x: number, y: number) => void;
    hide: () => void;
  } | null>(null);
  const moveCursor = useCallback((x: number, y: number) => cursorSender.current?.move(x, y), []);
  const hideCursor = useCallback(() => cursorSender.current?.hide(), []);

  const [connectionAttempt, setConnectionAttempt] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    let disposed = false;
    let knownVersion = 0;
    let recoveringGap = false;

    const connection = createWhiteboardConnection(session);

    let timer: ReturnType<typeof setTimeout> | undefined;
    let latestPoint = { x: 0, y: 0 };
    let cursorVisible = false;

    function clearCursors() {
      clearTimeout(timer);
      timer = undefined;
      cursorVisible = false;
      cursorSender.current = null;
      setCollaborators(new Map());
      previewSender.current = null;
    }

    const configuredInterval = Number(process.env.EXPO_PUBLIC_WHITEBOARD_CURSOR_INTERVAL_MS);
    let intervalMs = 1000;
    if (Number.isInteger(configuredInterval) && configuredInterval > 0 && configuredInterval <= 2147483647) {
      intervalMs = configuredInterval;
    }

    function move(x: number, y: number) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      latestPoint = { x, y };
      if (timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        cursorVisible = true;
        void connection.send('MoveCursor', latestPoint.x, latestPoint.y).catch(() => {});
      }, intervalMs);
    }

    function hide() {
      clearTimeout(timer);
      timer = undefined;
      if (!cursorVisible) return;
      cursorVisible = false;
      void connection.send('HideCursor').catch(() => {});
    }

    async function joinLesson() {
      if (disposed) {
        return;
      }

      await connection.invoke('JoinIncrementalLesson', lessonId);
      if (disposed || session.getGeneration() !== generation) {
        return;
      }
      cursorSender.current = { move, hide };
      previewSender.current = async (elementsJson: string) => {
        if (disposed || session.getGeneration() !== generation) throw new Error('Whiteboard.Disconnected');
        await connection.invoke('PreviewElements', elementsJson);
      };
      setPreview(null);
      // Subscribe before joining, then fetch to recover missed updates.
      await queryClient.invalidateQueries({
        queryKey: ['lessons', 'whiteboard', generation, lessonId],
        exact: true,
      });
      knownVersion = Math.max(knownVersion, cachedScene()?.version ?? 0);

      if (!disposed) {
        setConnectionStatus('connected');
      }
    }

    async function stopConnection() {
      try {
        await connection.stop();
      } catch {
        console.warn('Could not stop the whiteboard connection.');
      }
    }

    async function handleConnectionFailure() {
      if (disposed) {
        return;
      }

      clearCursors();
      setConnectionStatus('error');
      await stopConnection();
    }

    async function startConnection() {
      setConnectionStatus('connecting');

      try {
        await connection.start();
        await joinLesson();
      } catch {
        await handleConnectionFailure();
      }
    }

    connection.onreconnecting(() => {
      if (!disposed) {
        clearCursors();
        setConnectionStatus('reconnecting');
      }
    });

    connection.onreconnected(() => {
      void joinLesson().catch(handleConnectionFailure);
    });

    connection.onclose(() => {
      if (!disposed) {
        clearCursors();
        setConnectionStatus('error');
      }
    });

    connection.on('WhiteboardElementsChanged', (update: WhiteboardChangesEvent) => {
      if (disposed || session.getGeneration() !== generation || update.lessonId !== lessonId) {
        return;
      }
      void receiveChanges(update).catch(handleConnectionFailure);
    });

    function cachedScene() {
      return queryClient.getQueryData<{ scene: WhiteboardScene; version: number }>(
        ['lessons', 'whiteboard', generation, lessonId]);
    }

    async function readChanges(elementsJson: string) {
      const scene = parseScene(JSON.stringify({ elements: JSON.parse(elementsJson), files: {} }));
      if (disposed || session.getGeneration() !== generation) return null;
      return scene;
    }

    async function receiveChanges(update: WhiteboardChangesEvent) {
      if (!Number.isSafeInteger(update.version) || update.version < 0) throw new Error('Invalid whiteboard version');
      const scene = await readChanges(update.elementsJson);
      if (!scene) return;
      if (update.version > Math.max(knownVersion, cachedScene()?.version ?? 0) + 1 && !recoveringGap) {
        recoveringGap = true;
        void queryClient.invalidateQueries({
          queryKey: ['lessons', 'whiteboard', generation, lessonId], exact: true,
        }).catch(() => undefined).finally(() => { recoveringGap = false; });
      }
      knownVersion = Math.max(knownVersion, update.version);
      setLatestUpdate(current => {
        let base = cachedScene()?.scene ?? { elements: [], files: {} };
        let version = cachedScene()?.version ?? 0;
        if (current?.generation === generation && current.lessonId === lessonId) {
          base = mergeWhiteboardDeltas(base, current.scene);
          version = Math.max(version, current.version);
        }
        // Broadcasts can arrive out of commit order. Merge every delta, including older ones.
        const merged = mergeWhiteboardDeltas(base, scene);
        return { lessonId, scene: merged, sceneJson: '', generation,
          version: Math.max(version, update.version), updatedAtUtc: update.updatedAtUtc };
      });
    }

    connection.on('WhiteboardPreview', (update: { lessonId: string; elementsJson: string }) => {
      if (disposed || session.getGeneration() !== generation || update.lessonId !== lessonId) return;
      void readChanges(update.elementsJson).then(scene => {
        if (!scene || disposed || session.getGeneration() !== generation) return;
        setPreview(current => {
          let base: WhiteboardScene = { elements: [], files: {} };
          if (current?.generation === generation && current.lessonId === lessonId) base = current.scene;
          return { scene: mergeWhiteboardDeltas(base, scene), lessonId, generation };
        });
      }).catch(handleConnectionFailure);
    });

    connection.on('CursorMoved', (cursor: { participantId: SocketId; x: number; y: number }) => {
      if (disposed || session.getGeneration() !== generation) return;
      setCollaborators(previous => {
        const next = new Map(previous);
        next.set(cursor.participantId, { pointer: { x: cursor.x, y: cursor.y, tool: 'pointer' } });
        return next;
      });
    });

    connection.on('CursorHidden', (participantId: SocketId) => {
      if (disposed || session.getGeneration() !== generation) return;
      setCollaborators(previous => {
        if (!previous.has(participantId)) return previous;
        const next = new Map(previous);
        next.delete(participantId);
        return next;
      });
    });

    void startConnection();

    return () => {
      disposed = true;
      clearCursors();
      void stopConnection();
    };
  }, [
    session,
    queryClient,
    isAuthenticated,
    generation,
    lessonId,
    connectionAttempt,
  ]);

  const reconnect = useCallback(() => {
    setConnectionAttempt((currentAttempt) => currentAttempt + 1);
  }, []);

  let currentUpdate = latestUpdate;
  if (!isAuthenticated || currentUpdate?.generation !== generation || currentUpdate?.lessonId !== lessonId) {
    currentUpdate = null;
  }

  let previewScene: WhiteboardScene | undefined;
  if (preview?.generation === generation && preview.lessonId === lessonId) previewScene = preview.scene;

  return {
    connectionStatus,
    reconnect,
    latestUpdate: currentUpdate,
    collaborators, moveCursor, hideCursor,
    publishChanges,
    previewScene,
  };
}
