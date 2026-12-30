// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { WhiteboardEditorProps } from '@/shared/whiteboard/types/whiteboard-editor-props';
import { useWhiteboardAutosave } from '@/shared/whiteboard/hooks/use-whiteboard-autosave';

vi.mock('@excalidraw/excalidraw', () => ({
  CaptureUpdateAction: { NEVER: 'NEVER' },
  hashElementsVersion: (elements: { id: string; version: number }[]) =>
    elements.reduce((hash, element) => hash + element.version + element.id.length, 0),
}));
vi.mock('@/shared/whiteboard/realtime/merge-whiteboard-scenes', async () => {
  const { mergeWhiteboardDeltas } = await import('@/shared/whiteboard/realtime/merge-whiteboard-deltas');
  return { mergeWhiteboardScenes: mergeWhiteboardDeltas };
});

afterEach(() => { cleanup(); vi.useRealTimers(); });

function setup(initialElements: object[] = []) {
  let elements = initialElements;
  let files = {};
  let version = 1;
  const saveChanges = vi.fn().mockImplementation(async ({ elementsJson }: { elementsJson: string }) => ({
    success: true, response: { lessonId: 'lesson', version: ++version, elementsJson, updatedAtUtc: new Date().toISOString() },
  }));
  const uploadImages = vi.fn().mockResolvedValue({ success: true });
  const publishChanges = vi.fn().mockResolvedValue(undefined);
  const editor = {
    getSceneElementsIncludingDeleted: () => elements,
    getFiles: () => files,
    addFiles: vi.fn(),
    updateScene: vi.fn().mockImplementation((update: { elements?: object[] }) => {
      if (update.elements) elements = update.elements;
    }),
  } as unknown as ExcalidrawImperativeAPI;
  const props: WhiteboardEditorProps = {
    lessonId: 'lesson', canEdit: true, initialVersion: 1,
    initialScene: { elements: initialElements as never, files: {} },
    saveScene: vi.fn(), saveChanges, uploadImages, publishChanges,
  };
  const hook = renderHook((current: WhiteboardEditorProps) => useWhiteboardAutosave(editor, current), { initialProps: props });
  return { ...hook, props, editor, saveChanges, uploadImages, publishChanges,
    setElements: (next: object[]) => { elements = next; }, setFiles: (next: object) => { files = next; } };
}

function stroke(id: string, version = 1) {
  return { id, type: 'freedraw', version, versionNonce: version, isDeleted: false };
}

it('sends only changed elements and never includes image data in a patch', async () => {
  const original = stroke('original');
  const test = setup([original]);
  vi.useFakeTimers();
  act(() => { test.result.current.handlePointerDown(); test.setElements([original, stroke('new')]); });
  await act(async () => { test.result.current.handlePointerUp(); });
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(test.saveChanges).toHaveBeenCalledOnce();
  expect(JSON.parse(test.saveChanges.mock.calls[0][0].elementsJson)).toEqual([stroke('new')]);
  expect(test.saveChanges.mock.calls[0][0]).not.toHaveProperty('sceneJson');
  expect(test.uploadImages).not.toHaveBeenCalled();
});

it('uploads a new image before its element, then reuses the upload for later strokes', async () => {
  const test = setup();
  vi.useFakeTimers();
  const image = { id: 'picture', type: 'image', fileId: 'image-file', version: 1, versionNonce: 1, isDeleted: false };
  const file = { id: 'image-file', mimeType: 'image/png', dataURL: 'data:image/png;base64,aGVsbG8=', created: 1 };
  act(() => {
    test.result.current.handlePointerDown();
    test.setFiles({ 'image-file': file });
    test.setElements([image]);
  });
  await act(async () => { test.result.current.handlePointerUp(); });
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(test.uploadImages).toHaveBeenCalledWith({ 'image-file': file });
  expect(test.uploadImages.mock.invocationCallOrder[0]).toBeLessThan(test.saveChanges.mock.invocationCallOrder[0]);
  expect(JSON.stringify(test.saveChanges.mock.calls)).not.toContain('base64');
  act(() => { test.result.current.handlePointerDown(); test.setElements([image, stroke('new')]); });
  await act(async () => { test.result.current.handlePointerUp(); });
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(test.uploadImages).toHaveBeenCalledOnce();
  expect(JSON.parse(test.saveChanges.mock.calls[1][0].elementsJson)).toEqual([stroke('new')]);
});

it('keeps failed changes and retries a transient failure automatically', async () => {
  const test = setup();
  vi.useFakeTimers();
  test.saveChanges.mockResolvedValueOnce({ success: false, status: 0, code: 'Network.Unavailable' });
  act(() => { test.result.current.handlePointerDown(); test.setElements([stroke('unsaved')]); });
  await act(async () => { test.result.current.handlePointerUp(); });
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(test.result.current.status).toBe('error');
  await act(async () => { vi.advanceTimersByTime(2000); });
  expect(test.saveChanges).toHaveBeenCalledTimes(2);
  expect(JSON.parse(test.saveChanges.mock.calls[1][0].elementsJson)).toEqual([stroke('unsaved')]);
  expect(test.result.current.status).toBe('saved');
});

it('publishes a preview during a stroke without waiting for a durable save', async () => {
  const test = setup();
  vi.useFakeTimers();
  act(() => {
    test.result.current.handlePointerDown();
    test.setElements([stroke('draft')]);
    test.result.current.handleChange([stroke('draft')] as never, {});
  });
  await act(async () => { vi.advanceTimersByTime(100); });
  expect(test.publishChanges).toHaveBeenCalledOnce();
  expect(test.saveChanges).not.toHaveBeenCalled();
});

it('includes deletion tombstones in a patch', async () => {
  const original = stroke('removed');
  const test = setup([original]);
  vi.useFakeTimers();
  const removed = { ...original, version: 2, versionNonce: 2, isDeleted: true };
  act(() => { test.result.current.handlePointerDown(); test.setElements([removed]); });
  await act(async () => { test.result.current.handlePointerUp(); });
  await act(async () => { vi.advanceTimersByTime(500); });
  expect(JSON.parse(test.saveChanges.mock.calls[0][0].elementsJson)).toEqual([removed]);
});

it('detects an in-place Excalidraw stroke mutation after an earlier preview', async () => {
  const test = setup();
  vi.useFakeTimers();
  const draft = stroke('draft');
  act(() => {
    test.result.current.trackPointerDown(1);
    test.result.current.handlePointerDown();
    test.setElements([draft]);
    test.result.current.handleChange([draft] as never, {});
  });
  await act(async () => { vi.advanceTimersByTime(100); });
  act(() => {
    draft.version = 2;
    draft.versionNonce = 2;
    test.result.current.handleChange([draft] as never, {});
  });
  await act(async () => { vi.advanceTimersByTime(100); });
  expect(test.publishChanges).toHaveBeenCalledTimes(2);
  expect(JSON.parse(test.publishChanges.mock.calls[1][0])[0].version).toBe(2);
});
