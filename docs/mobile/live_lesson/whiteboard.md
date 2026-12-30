# Lesson whiteboard

Related: [System #215](https://github.com/JStec0312/Tutoring-CRM-System/issues/215).

## Flow

1. The authorized client reads `GET /api/lessons/{lessonId}/whiteboard/state`. The scene contains element metadata and an empty `files` object. The editor loads missing images through the lesson-scoped image endpoint and caches their binary data in Excalidraw.
2. A newly inserted PNG/JPEG is uploaded once to `POST /api/lessons/{lessonId}/whiteboard/images`. The request contains that image's `id`, `mimeType`, `dataURL` and `created` values. Uploading the same ID and bytes again is idempotent; an existing ID cannot be replaced with different bytes. Base64 crosses the native bridge only for an image upload/download, never in ordinary element patches.
3. While drawing, changed elements are previewed through SignalR `PreviewElements`, throttled to 100 ms. The peer receives `WhiteboardPreview`. Previews are transient and do not claim that a drawing has been saved.
4. Completed gestures and toolbar edits schedule a durable save after 500 ms. The client compares element `version` and `versionNonce` against acknowledged server state and sends only changes, including `isDeleted` tombstones, to `PATCH /api/lessons/{lessonId}/whiteboard/changes`. Changes are split into bounded batches.
5. The API locks the lesson, checks ownership/editability and image references, merges the batch and persists its metadata snapshot. Higher element versions win; equal versions prefer the lower nonce, matching Excalidraw. Unchanged retries do not increment the board version. The response returns the authoritative values for the submitted IDs; only acknowledged revisions become the save baseline.
6. Committed changes are broadcast as `WhiteboardElementsChanged`. Clients merge every delta, including out-of-order deliveries. A revision gap or reconnect triggers a fresh authorized state read. Physical pointer gestures defer remote rendering until release.
7. Network/server failures retain the local drawing and automatically retry with bounded exponential delay. Validation/read-only failures remain visible and can be retried after correction. The close/leave dirty guard still protects unsaved work.

The technical toolbar and normal connection/saved messages are hidden. **Drawing style** opens Excalidraw's existing panel on demand. Save failures, interrupted connections and read-only state remain visible; a manual retry appears on failure.

## Server storage and limits

Image bytes use the existing `IFileStorage` implementation. `WhiteboardImages` records associate immutable image IDs with a lesson and storage location. Every upload/read checks participant access; only in-progress lessons accept uploads and element changes.

New snapshots contain no inline image data. Existing boards with the old inline-image format are not converted or deleted; the new protocol reports `Lessons.WhiteboardFormatChanged` for them. The old snapshot endpoints are not used by the new client.

Images are restricted to PNG/JPEG, at most 20,000,000 bytes each and 100,000,000 bytes per lesson, also subject to the existing configured upload policy. Client batches stay below 256 KiB/128 elements; the API accepts at most 512 KiB/256 elements per delta. Stored metadata scenes are bounded at 16,000,000 characters.

## Implementation and verification

- `whiteboard-session.tsx` provides authenticated upload, image loading and durable patch callbacks to the shared DOM editor. Session credentials stay outside the WebView.
- `use-whiteboard-autosave.ts` coordinates completed gestures, acknowledged revisions, image uploads and retries.
- `use-whiteboard-sync.ts` handles incremental room joining, previews, committed deltas, cursor presence and recovery.
- `incremental-autosave.test.tsx` covers patch contents, image upload reuse, retries, previews and tombstones. Existing editor tests cover pointer capture and deferred remote rendering.
- Backend `WhiteboardChangesTests` exercise real SQL persistence, authorization, read-only enforcement, large images, idempotency, concurrent edits and WebSocket broadcasts.
