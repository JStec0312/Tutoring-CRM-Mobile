# Active lesson materials

Tracked in [System #21 — US-021](https://github.com/JStec0312/Tutoring-CRM-System/issues/21), related to [#173 — Current lesson tab](https://github.com/JStec0312/Tutoring-CRM-System/issues/173).

The Materials tab renders `LiveLessonMaterials` inside the active room for Tutors and Students. For a manually added student without an account, the Tutor can use materials while Video and Whiteboard remain hidden.

Participants can choose a PDF, JPG or PNG up to 20 MB, enter a title and upload without leaving the room. `POST /api/learning-materials` receives multipart fields `Title`, `TutoringAgreementId`, `LessonId` and `File`. The active lesson supplies both context IDs. Existing backend participant authorization and file validation apply.

After upload the form clears and the list reloads. The list includes files attached to the current lesson and files with no lesson in the same agreement. Other lessons are excluded. Download uses the existing authenticated download API and platform save adapter. Refresh materials reloads the list; other participants' uploads are not pushed automatically.

Loading, empty, retry via Refresh materials, validation and upload errors appear inline. Duplicate upload submissions are blocked. Existing video and whiteboard panels remain mounted when switching tabs.

Validation: 8 tests passed across live-materials and tutor live-lesson-screen suites, including multipart context, invalid file rejection, list filtering and the student-without-account room. ESLint passed. Browser and native device checks were not run.
