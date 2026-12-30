import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { Excalidraw } from '@excalidraw/excalidraw';
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from '@excalidraw/excalidraw/types';
import type { WhiteboardEditorProps } from '../types/whiteboard-editor-props';
import { useWhiteboardAutosave } from '../hooks/use-whiteboard-autosave';

export function WhiteboardEditorCanvas(props: WhiteboardEditorProps) {
  const { lessonId, initialScene, canEdit, collaborators, moveCursor, hideCursor, onReady } = props;
  const [scene] = useState(() => ({
    ...initialScene,
    appState: {
      activeTool: { type: 'freedraw' as const, locked: true, lastActiveTool: null, customType: null },
      penMode: false,
    },
    scrollToContent: true,
  }));
  const [editorApi, setEditorApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [drawingStyleVisible, setDrawingStyleVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const cursorTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestPointer = useRef({ x: 0, y: 0 });
  const actions = useRef({ moveCursor, hideCursor, onReady });
  const save = useWhiteboardAutosave(editorApi, props);

  useEffect(() => {
    actions.current = { moveCursor, hideCursor, onReady };
  }, [moveCursor, hideCursor, onReady]);

  const clearCursor = useCallback(() => {
    clearTimeout(cursorTimer.current);
    cursorTimer.current = undefined;
    void actions.current.hideCursor?.().catch(() => undefined);
  }, []);

  function handlePointerUpdate({ pointer }: Parameters<NonNullable<ExcalidrawProps['onPointerUpdate']>>[0]) {
    if (!actions.current.moveCursor) return;
    latestPointer.current = { x: pointer.x, y: pointer.y };
    if (cursorTimer.current !== undefined) return;

    // Limit calls before crossing the native/WebView bridge.
    cursorTimer.current = setTimeout(() => {
      cursorTimer.current = undefined;
      const { x, y } = latestPointer.current;
      void actions.current.moveCursor?.(x, y).catch(() => undefined);
    }, 100);
  }

  useEffect(() => {
    if (editorApi && collaborators) editorApi.updateScene({ collaborators: new Map(collaborators) });
  }, [editorApi, collaborators]);

  useEffect(() => {
    if (editorApi) void actions.current.onReady?.().catch(() => undefined);
  }, [editorApi]);

  useEffect(() => {
    const dialog = containerRef.current?.closest('dialog');
    dialog?.addEventListener('close', clearCursor);
    window.addEventListener('blur', clearCursor);
    return () => {
      dialog?.removeEventListener('close', clearCursor);
      window.removeEventListener('blur', clearCursor);
      clearCursor();
    };
  }, [clearCursor]);
  const { trackPointerUp, cancelPointer } = save;
  useEffect(() => {
    // Capture can move between elements while the pen is still down.
    // Only actual release/cancellation ends the gesture, including outside the canvas.
    function release(event: PointerEvent) { trackPointerUp(event.pointerId); }
    function cancel(event: PointerEvent) { cancelPointer(event.pointerId); }
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', cancel, true);
    return () => {
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', cancel, true);
    };
  }, [trackPointerUp, cancelPointer]);

  function handleEditorKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof HTMLElement) ||
        target.closest('input, textarea, select, [contenteditable="true"]') ||
        event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const key = event.key.toLowerCase();
    const isTextShortcut = key === 't' || key === '8';
    const isLaserShortcut = key === 'k';
    const isCanvasEnter = key === 'enter' &&
      (target instanceof HTMLCanvasElement || target.classList.contains('excalidraw'));
    if (isTextShortcut || isLaserShortcut || isCanvasEnter) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  const handlePaste: ExcalidrawProps['onPaste'] = (data) => {
    if (data.text || data.elements?.some(element => element.type === 'text')) {
      return false;
    }
    return true;
  };

  function handleEditorDoubleClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLCanvasElement) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function toggleDrawingStyle() {
    if (!editorApi || !canEdit || save.readOnly) return;

    let openMenu: 'shape' | null = 'shape';
    if (drawingStyleVisible) openMenu = null;
    setDrawingStyleVisible(openMenu === 'shape');
    editorApi.updateScene({ appState: { openMenu, openPopup: null } });
  }


  let saveLabel = 'Save whiteboard';
  if (save.status === 'saving') saveLabel = 'Saving…';

  let errorMessage = '';
  if (save.error) {
    errorMessage = 'Could not save the whiteboard. Your local drawing is still open.';
    if (save.error.status === 409) {
      errorMessage = 'The whiteboard changed on the server. Your local drawing is preserved. Automatic merging could not finish. Try saving again.';
    } else if (save.readOnly) {
      errorMessage = 'The lesson has ended. The whiteboard can no longer be saved.';
    } else if (save.error.code === 'Lessons.WhiteboardImageQuotaExceeded') {
      errorMessage = 'This lesson has reached its image storage limit. Your drawing is still open.';
    } else if (save.error.code === 'Lessons.InvalidWhiteboardImage') {
      errorMessage = 'Use a PNG or JPEG image. Your drawing is still open.';
    } else if (save.error.code === 'LearningMaterials.UploadTooLarge') {
      errorMessage = 'The image is too large. Use an image smaller than 20 MB. Your drawing is still open.';
    } else if (save.error.code === 'Whiteboard.ElementTooLarge') {
      errorMessage = 'This stroke is too large to synchronize. Use shorter strokes. Your drawing is still open.';
    } else if (save.error.code === 'Whiteboard.ImageDownloadFailed') {
      errorMessage = 'Could not load a whiteboard image. Check your connection and try again.';
    }
  }

  return <div className="lesson-whiteboard-content">
    {canEdit && !save.readOnly && <button type="button"
      className="lesson-whiteboard-button lesson-whiteboard-style-toggle"
      aria-pressed={drawingStyleVisible} disabled={!editorApi}
      onClick={toggleDrawingStyle}>Drawing style</button>}
    {(errorMessage || save.status === 'saving' || !canEdit || save.readOnly) &&
      <div className="lesson-whiteboard-save-status">
        {errorMessage && <span role="alert">{errorMessage}</span>}
        {save.status === 'saving' && <span role="status">Saving…</span>}
        {(!canEdit || save.readOnly) && <span>Read-only whiteboard.</span>}
        {errorMessage && canEdit && !save.readOnly && <button type="button" className="lesson-whiteboard-button"
          disabled={!editorApi || save.status === 'saving'} onClick={save.handleSave}>{saveLabel}</button>}
      </div>}
    <div className="lesson-whiteboard-editor" ref={containerRef}
      data-drawing-style-visible={drawingStyleVisible}
      onKeyDownCapture={handleEditorKeyDown}
      onDoubleClickCapture={handleEditorDoubleClick}
      onPointerDownCapture={event => save.trackPointerDown(event.pointerId)}
      onPointerUpCapture={event => save.trackPointerUp(event.pointerId)}
      onPointerCancel={event => {
        save.cancelPointer(event.pointerId);
        clearCursor();
      }}
      onPointerLeave={clearCursor}
    >
      <Excalidraw
        name={lessonId}
        excalidrawAPI={setEditorApi}
        initialData={scene}
        UIOptions={{
          canvasActions: {
            loadScene: false,
            saveToActiveFile: false,
            saveAsImage: false,
            export: false,
          },
        }}
        viewModeEnabled={!canEdit || save.readOnly}
        onPaste={handlePaste}
        onLinkOpen={(_element, event) => event.preventDefault()}
        onChange={(elements, appState, files) => {
          setDrawingStyleVisible(appState.openMenu === 'shape');
          save.handleChange(elements, files);
        }}
        onPointerDown={save.handlePointerDown}
        onPointerUp={save.handlePointerUp}
        onPointerUpdate={handlePointerUpdate}
      />
    </div>
  </div>;
}
