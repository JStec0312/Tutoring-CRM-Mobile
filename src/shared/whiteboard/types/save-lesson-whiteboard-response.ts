export type SaveLessonWhiteboardResponse = {
  lessonId: string;
  version: number;
  updatedAtUtc: string;
  elementsJson?: string;
};
