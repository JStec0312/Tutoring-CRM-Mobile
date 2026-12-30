import type { WhiteboardScene } from '../types/whiteboard-scene';

// Transport code also runs outside the DOM/WebView, so it must not import Excalidraw at runtime.
export function mergeWhiteboardDeltas(local: WhiteboardScene, remote: WhiteboardScene): WhiteboardScene {
  const elements = new Map((local.elements ?? []).map(element => [element.id, element]));
  for (const incoming of remote.elements ?? []) {
    const previous = elements.get(incoming.id);
    if (previous && (previous.version > incoming.version ||
        (previous.version === incoming.version && previous.versionNonce < incoming.versionNonce))) continue;
    elements.set(incoming.id, incoming);
  }
  const ordered = Array.from(elements.values()).sort((first, second) => {
    const firstIndex = first.index ?? '';
    const secondIndex = second.index ?? '';
    if (firstIndex < secondIndex) return -1;
    if (firstIndex > secondIndex) return 1;
    if (first.id < second.id) return -1;
    if (first.id > second.id) return 1;
    return 0;
  });
  return { elements: ordered, files: { ...local.files, ...remote.files } };
}
