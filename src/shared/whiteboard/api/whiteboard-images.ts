import type { ApiClient } from '@/shared/api/api-client';
import type { BinaryFiles, BinaryFileData } from '@excalidraw/excalidraw/types';

export async function uploadWhiteboardImages(api: ApiClient, lessonId: string, files: BinaryFiles, assertActive: () => void) {
  for (const file of Object.values(files)) {
    assertActive();
    await api.post(`/api/lessons/${encodeURIComponent(lessonId)}/whiteboard/images`, file);
    assertActive();
  }
}

export async function loadWhiteboardImages(api: ApiClient, lessonId: string, ids: string[],
  assertActive: () => void): Promise<BinaryFiles> {
  const files: BinaryFiles = {};
  for (const id of ids) {
    assertActive();
    const file = await api.get<BinaryFileData>(
      `/api/lessons/${encodeURIComponent(lessonId)}/whiteboard/images/${encodeURIComponent(id)}`);
    assertActive();
    if (file.id !== id || !['image/png', 'image/jpeg'].includes(file.mimeType) ||
        typeof file.dataURL !== 'string' || !file.dataURL.startsWith(`data:${file.mimeType};base64,`)) {
      throw new Error('The whiteboard image has an invalid format.');
    }
    files[file.id] = file;
  }
  return files;
}
