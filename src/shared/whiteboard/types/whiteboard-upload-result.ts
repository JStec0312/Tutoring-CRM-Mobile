export type WhiteboardUploadResult =
  | { success: true }
  | { success: false; status: number; code: string };
