import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';

export function elementRevision(element: ExcalidrawElement) {
  return `${element.version}:${element.versionNonce}`;
}

export function changedElements(elements: readonly ExcalidrawElement[], acknowledged: readonly ExcalidrawElement[]) {
  return changesSince(elements, elementRevisions(acknowledged));
}

export function elementRevisions(elements: readonly ExcalidrawElement[]) {
  return new Map(elements.map(element => [element.id, elementRevision(element)]));
}

export function changesSince(elements: readonly ExcalidrawElement[], revisions: ReadonlyMap<string, string>) {
  return elements.filter(element => revisions.get(element.id) !== elementRevision(element));
}

// Stay below the hub limit, including JSON escaping and the native bridge envelope.
export function batchElementChanges(elements: readonly ExcalidrawElement[]) {
  const batches: string[] = [];
  let batch: string[] = [];
  let bytes = 2;
  const encoder = new TextEncoder();
  for (const element of elements) {
    const json = JSON.stringify(element);
    const size = encoder.encode(json).byteLength + 1;
    if (size > 256 * 1024) throw new Error('Whiteboard.ElementTooLarge');
    if (batch.length >= 128 || bytes + size > 256 * 1024) {
      batches.push(`[${batch.join(',')}]`);
      batch = [];
      bytes = 2;
    }
    batch.push(json);
    bytes += size;
  }
  if (batch.length > 0) batches.push(`[${batch.join(',')}]`);
  return batches;
}
