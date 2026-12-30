import { useCallback, useEffect, useRef, useState } from 'react';
import { CaptureUpdateAction, hashElementsVersion } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import { mergeWhiteboardScenes } from '../realtime/merge-whiteboard-scenes';
import type { WhiteboardEditorProps } from '../types/whiteboard-editor-props';
import type { WhiteboardScene } from '../types/whiteboard-scene';
import type { WhiteboardSaveResult } from '../types/whiteboard-save-result';
import { batchElementChanges, changedElements, changesSince, elementRevisions } from '../realtime/whiteboard-element-changes';

type SaveError = { status: number; code: string };

export function useWhiteboardAutosave(editorApi: ExcalidrawImperativeAPI | null, props: WhiteboardEditorProps) {
  const { initialScene, initialVersion, canEdit, saveScene, refreshScene, onDirtyChange } = props;
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<SaveError | null>(null);
  const server = useRef({ scene: initialScene, version: initialVersion });
  const appliedVersion = useRef(initialVersion);
  const mounted = useRef(false);
  const editable = useRef(canEdit);
  const drawing = useRef(false);
  const pointers = useRef(new Set<number>());
  const beforeDrawing = useRef<string | null>(null);
  const beforeDrawingHash = useRef<number | null>(null);
  const observedScene = useRef<string | null>(null);
  const observedContent = useRef<{ hash: number; files: WhiteboardScene['files'] } | null>(null);
  const pending = useRef<{ json: string; revision: number } | null>(null);
  const revision = useRef(0);
  const saving = useRef(false);
  const paused = useRef(false);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const readOnly = error?.code === 'Lessons.WhiteboardReadOnly';
  const uploadedImages = useRef(new Set(Object.keys(initialScene.files ?? {})));
  const preview = useRef(props.previewScene);
  const remotePending = useRef(false);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastPreview = useRef(elementRevisions(initialScene.elements ?? []));
  const sendingPreview = useRef(false);
  const loadingImages = useRef(false);
  const retryAttempt = useRef(0);

  useEffect(() => { editable.current = canEdit; }, [canEdit]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current = null;
      clearTimeout(timer.current);
      clearTimeout(previewTimer.current);
    };
  }, []);

  function reportDirty(value: boolean) {
    if (dirty.current === value) return;
    dirty.current = value;
    void onDirtyChange?.(value).catch(() => undefined);
  }

  function getSceneJson() {
    if (!editorApi) return null;
    return serializeScene({ elements: editorApi.getSceneElementsIncludingDeleted(), files: editorApi.getFiles() });
  }

  function serializeScene(scene: WhiteboardScene) {
    if (props.saveChanges) return JSON.stringify({ elements: scene.elements, files: {} });
    return JSON.stringify(scene);
  }

  async function persistScene(scene: WhiteboardScene): Promise<WhiteboardSaveResult> {
    if (!props.saveChanges) {
      if (!saveScene) return { success: false, status: 0, code: 'Whiteboard.SaveUnavailable' };
      return saveScene({ sceneJson: JSON.stringify(scene), expectedVersion: server.current.version });
    }
    const files = editorApi?.getFiles() ?? {};
    const needed: NonNullable<WhiteboardScene['files']> = {};
    for (const element of scene.elements ?? []) {
      if (element.type === 'image' && !element.isDeleted && element.fileId && !uploadedImages.current.has(element.fileId)) {
        const file = files[element.fileId];
        if (!file) return { success: false, status: 400, code: 'Lessons.WhiteboardImageNotFound' };
        needed[element.fileId] = file;
      }
    }
    if (Object.keys(needed).length > 0) {
      if (!props.uploadImages) return { success: false, status: 0, code: 'Whiteboard.ImageUploadUnavailable' };
      const upload = await props.uploadImages(needed);
      if (!upload.success) return upload;
      if (!mounted.current) return { success: false, status: 0, code: 'Whiteboard.Disposed' };
      for (const id of Object.keys(needed)) uploadedImages.current.add(id);
    }
    const changes = changedElements(scene.elements ?? [], server.current.scene.elements ?? []);
    const accepted: NonNullable<WhiteboardScene['elements']>[number][] = [];
    let response = { lessonId: props.lessonId, version: server.current.version, updatedAtUtc: new Date().toISOString(), elementsJson: '[]' };
    for (const elementsJson of batchElementChanges(changes)) {
      const result = await props.saveChanges({ elementsJson });
      if (!result.success) return result;
      response = { ...result.response, elementsJson: result.response.elementsJson ?? elementsJson };
      accepted.push(...JSON.parse(response.elementsJson));
    }
    return { success: true, response: { ...response, elementsJson: JSON.stringify(accepted) } };
  }

  async function publishPreview() {
    if (!editorApi || !props.publishChanges || !editable.current || sendingPreview.current || !mounted.current) return;
    sendingPreview.current = true;
    const elements = editorApi.getSceneElementsIncludingDeleted();
    const revisions = elementRevisions(elements);
    const changes = changesSince(elements, lastPreview.current).filter(element =>
      element.type !== 'image' || element.isDeleted || (element.fileId && uploadedImages.current.has(element.fileId)));
    try {
      for (const batch of batchElementChanges(changes)) await props.publishChanges(batch);
      if (mounted.current) lastPreview.current = revisions;
    } catch {
      // Durable saves retain these changes and can recover without a live connection.
    } finally {
      sendingPreview.current = false;
    }
  }

  function schedulePreview() {
    if (!props.publishChanges || previewTimer.current !== undefined) return;
    previewTimer.current = setTimeout(() => {
      previewTimer.current = undefined;
      void publishPreview();
    }, 100);
  }

  const applyServerScene = useCallback(() => {
    if (!editorApi || drawing.current || pointers.current.size > 0 ||
        (!remotePending.current && appliedVersion.current >= server.current.version)) return;
    const startedAt = Date.now();
    let merged = mergeWhiteboardScenes({
      elements: editorApi.getSceneElementsIncludingDeleted(), files: editorApi.getFiles(),
    }, server.current.scene);
    if (preview.current) merged = mergeWhiteboardScenes(merged, preview.current);
    const missingImages = new Set<string>();
    for (const element of merged.elements ?? []) {
      if (element.type === 'image' && !element.isDeleted && element.fileId && !merged.files?.[element.fileId]) {
        missingImages.add(element.fileId);
      }
    }
    if (missingImages.size > 0 && props.loadImages) {
      if (loadingImages.current) return;
      loadingImages.current = true;
      void props.loadImages(Array.from(missingImages)).then(files => {
        if (!mounted.current) return;
        editorApi.addFiles(Object.values(files));
        for (const id of Object.keys(files)) uploadedImages.current.add(id);
        loadingImages.current = false;
        remotePending.current = true;
        applyServerScene();
      }).catch(() => {
        loadingImages.current = false;
        if (mounted.current) {
          setError({ status: 0, code: 'Whiteboard.ImageDownloadFailed' });
          setStatus('error');
        }
      });
      return;
    }
    // updateScene emits onChange too; receiving a remote scene is not a local edit.
    observedScene.current = serializeScene(merged);
    remotePending.current = false;
    lastPreview.current = elementRevisions(merged.elements ?? []);
    appliedVersion.current = server.current.version;
    editorApi.addFiles(Object.values(merged.files ?? {}));
    editorApi.updateScene({ elements: merged.elements, captureUpdate: CaptureUpdateAction.NEVER });
    if (process.env.NODE_ENV === 'development') {
      console.info(`[whiteboard] Applied version ${server.current.version} in ${Date.now() - startedAt}ms`);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The callback reads scene refs; serialization follows the editor's fixed save mode.
  }, [editorApi, Boolean(props.saveChanges), props.loadImages]);

  useEffect(() => {
    if (props.saveChanges) {
      server.current = { scene: mergeWhiteboardScenes(server.current.scene, initialScene),
        version: Math.max(initialVersion, server.current.version) };
      remotePending.current = true;
      for (const id of Object.keys(initialScene.files ?? {})) uploadedImages.current.add(id);
      for (const element of initialScene.elements ?? []) {
        if (element.type === 'image' && element.fileId) uploadedImages.current.add(element.fileId);
      }
    } else if (initialVersion > server.current.version) {
      server.current = { scene: initialScene, version: initialVersion };
    }
    applyServerScene();
  }, [initialScene, initialVersion, applyServerScene, props.saveChanges]);

  useEffect(() => {
    preview.current = props.previewScene;
    if (!props.previewScene) return;
    for (const element of props.previewScene.elements ?? []) {
      if (element.type === 'image' && element.fileId) uploadedImages.current.add(element.fileId);
    }
    remotePending.current = true;
    applyServerScene();
  }, [props.previewScene, applyServerScene]);

  async function savePendingScenes() {
    if (saving.current) return;
    saving.current = true;
    setStatus('saving');
    setError(null);
    let conflictRetries = 0;
    try {
      while (mounted.current && editable.current && pending.current) {
        setStatus('saving');
        const snapshot = pending.current;
        const preparedAt = Date.now();
        const sceneToSave = mergeWhiteboardScenes(JSON.parse(snapshot.json) as WhiteboardScene, server.current.scene);
        pending.current = null;
        let failure: SaveError;
        try {
          const sceneJson = JSON.stringify(sceneToSave);
          const sentAt = Date.now();
          const result = await persistScene(sceneToSave);
          if (process.env.NODE_ENV === 'development') {
            console.info(`[whiteboard] Save: prepare ${sentAt - preparedAt}ms, bridge + HTTP ${Date.now() - sentAt}ms, ${sceneJson.length} characters`);
          }
          if (!mounted.current) return;
          if (result.success) {
            if (props.saveChanges) {
              const accepted = { elements: JSON.parse(result.response.elementsJson ?? '[]'), files: {} };
              server.current = { scene: mergeWhiteboardScenes(server.current.scene, accepted),
                version: Math.max(server.current.version, result.response.version) };
              remotePending.current = true;
            } else if (result.response.version > server.current.version) {
              server.current = { scene: sceneToSave, version: result.response.version };
            }
            applyServerScene();
            conflictRetries = 0;
            retryAttempt.current = 0;
            if (!pending.current && !drawing.current && revision.current === snapshot.revision) reportDirty(false);
            if (!pending.current) setStatus('saved');
            continue;
          }
          failure = result;
        } catch (error) {
          let code = 'Whiteboard.SaveFailed';
          if (error instanceof Error && error.message === 'Whiteboard.ElementTooLarge') code = error.message;
          failure = { status: 0, code };
        }
        if (!mounted.current) return;
        if (failure.status === 409 && refreshScene && conflictRetries < 2) {
          conflictRetries += 1;
          try {
            const latest = await refreshScene();
            if (!mounted.current) return;
            if (latest && !latest.canEdit) {
              failure = { status: 403, code: 'Lessons.WhiteboardReadOnly' };
              editable.current = false;
            } else if (latest) {
              if (latest.version > server.current.version) server.current = { scene: latest.scene, version: latest.version };
              if (!pending.current) pending.current = snapshot;
              applyServerScene();
              continue;
            }
          } catch {
            // The local drawing stays open when refresh fails.
          }
        }
        paused.current = true;
        if (failure.code === 'Lessons.WhiteboardReadOnly') editable.current = false;
        if (!pending.current) pending.current = snapshot;
        setError(failure);
        setStatus('error');
        if (props.saveChanges && (failure.status === 0 || failure.status >= 500) && failure.code !== 'Whiteboard.ElementTooLarge') {
          retryAttempt.current += 1;
          const delay = Math.min(30_000, 1000 * 2 ** Math.min(retryAttempt.current, 5));
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            if (!mounted.current || !editable.current) return;
            const latest = getSceneJson();
            if (latest !== null) {
              paused.current = false;
              queueSave(latest);
            }
          }, delay);
        }
        break;
      }
    } finally {
      saving.current = false;
    }
  }

  function queueSave(json: string) {
    if (!mounted.current || !editable.current || readOnly) return;
    pending.current = { json, revision: revision.current };
    reportDirty(true);
    void savePendingScenes();
  }

  function handleSave() {
    const json = getSceneJson();
    if (json === null || readOnly) return;
    clearTimeout(timer.current);
    paused.current = false;
    remotePending.current = true;
    applyServerScene();
    queueSave(json);
  }

  function handleChange(elements: WhiteboardScene['elements'], files: WhiteboardScene['files']) {
    const hash = hashElementsVersion(elements ?? []);
    // Excalidraw updates every pointer move. Serialize the completed stroke on release.
    if (drawing.current) {
      if (editable.current && !readOnly && hash !== beforeDrawingHash.current) {
        reportDirty(true);
        schedulePreview();
      }
      return;
    }
    if (observedContent.current?.hash === hash && observedContent.current.files === files) {
      return;
    }
    observedContent.current = { hash, files };
    const json = serializeScene({ elements, files });
    if (observedScene.current === json) return;
    const previous = observedScene.current;
    observedScene.current = json;
    if (previous === null || !editable.current || readOnly) return;
    revision.current += 1;
    reportDirty(true);
    schedulePreview();
    clearTimeout(timer.current);
    // Also saves toolbar actions (undo, delete, color changes) without a canvas gesture.
    if (!drawing.current && !paused.current) timer.current = setTimeout(() => queueSave(json), 500);
  }

  function handlePointerDown() {
    if (drawing.current) return;
    clearTimeout(timer.current);
    drawing.current = true;
    beforeDrawing.current = getSceneJson();
    beforeDrawingHash.current = hashElementsVersion(editorApi?.getSceneElementsIncludingDeleted() ?? []);
  }

  function handlePointerUp() {
    if (!drawing.current || pointers.current.size > 0) return;
    queueMicrotask(() => {
      // Excalidraw finalizes its element after its own pointer-up callback.
      if (!mounted.current || !drawing.current || pointers.current.size > 0) return;
      const previous = beforeDrawing.current;
      beforeDrawing.current = null;
      drawing.current = false;
      const completed = getSceneJson();
      void publishPreview();
      applyServerScene();
      if (previous !== null && completed !== null && completed !== previous && editable.current) {
        revision.current += 1;
        reportDirty(true);
        if (!paused.current) {
          if (props.saveChanges) {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => queueSave(completed), 500);
          } else {
            queueSave(completed);
          }
        }
      }
    });
  }

  function trackPointerDown(pointerId: number) {
    if (pointers.current.size === 0) {
      lastPreview.current = elementRevisions(editorApi?.getSceneElementsIncludingDeleted() ?? []);
    }
    pointers.current.add(pointerId);
  }

  function trackPointerUp(pointerId: number) {
    if (!pointers.current.delete(pointerId)) return;
    handlePointerUp();
  }

  function cancelPointer(pointerId: number) {
    if (!pointers.current.delete(pointerId)) return;
    handlePointerUp();
  }

  return { status, error, readOnly, handleSave, handleChange, handlePointerDown, handlePointerUp, trackPointerDown, trackPointerUp, cancelPointer };
}
