import type { BinaryFiles, Collaborator, SocketId } from '@excalidraw/excalidraw/types';
import type { WhiteboardChanges } from './whiteboard-changes';
import type { WhiteboardUploadResult } from './whiteboard-upload-result';
import type { LessonWhiteboardProps } from './lesson-whiteboard-props';
import type { WhiteboardScene } from './whiteboard-scene';
import type { SaveLessonWhiteboardRequest } from './save-lesson-whiteboard-request';
import type { WhiteboardSaveResult } from './whiteboard-save-result';

export type WhiteboardEditorProps = LessonWhiteboardProps & {
  initialScene: WhiteboardScene;
  initialVersion: number;
  canEdit: boolean;
  collaborators?: [SocketId, Collaborator][];
  saveScene?: (request: SaveLessonWhiteboardRequest) => Promise<WhiteboardSaveResult>;
  saveChanges?: (request: WhiteboardChanges) => Promise<WhiteboardSaveResult>;
  uploadImages?: (files: BinaryFiles) => Promise<WhiteboardUploadResult>;
  loadImages?: (fileIds: string[]) => Promise<BinaryFiles>;
  publishChanges?: (elementsJson: string) => Promise<void>;
  previewScene?: WhiteboardScene;
  refreshScene?: () => Promise<{ scene: WhiteboardScene; version: number; canEdit: boolean } | null>;
  moveCursor?: (x: number, y: number) => Promise<void>;
  hideCursor?: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => Promise<void>;
  onReady?: () => Promise<void>;
};
