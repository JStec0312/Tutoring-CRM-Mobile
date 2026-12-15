# Tutoring CRM — mobile and web

Expo application for Android, iOS and web. Backend, API contracts, shared domain documentation and existing issues remain in [Tutoring-CRM-System](https://github.com/JStec0312/Tutoring-CRM-System).

## Local development

Use Node.js 24 and npm. Clone this repository as `TutoringCRM/mobile` next to `TutoringCRM/webapi`; the parent folder is not a Git repository. Copy `.env.example` to `.env.local`, configure the API URLs and public Google OAuth client IDs, then run:

```sh
npm ci
npx expo start --web
```

Use a reachable LAN API URL for a physical phone. Native video calls require a development build, not Expo Go; see [video calls](docs/mobile/live_lesson/video-calls.md).

```sh
npm run lint
npx tsc --noEmit
npx vitest run
npm run export:web:dev
npm run export:android
npm run export:ios
```

`export:web:dev` intentionally targets https://dev.tutoringcrm.pl. The API contract is owned by the backend repository; local OpenAPI is available only in the backend Local environment. This extraction changes no HTTP endpoint or DTO.

## Documentation and ownership

- [Architecture](docs/mobile/architecture/README.md)
- [Authentication](docs/mobile/auth/README.md)
- [Tutor workspace](docs/mobile/tutor-workspace/README.md)
- [Student workspace](docs/technical_docs/frontend_docs/student-workspace.md)
- [Lessons](docs/technical_docs/frontend_docs/lessons.md)
- [DEV deployment and cutover](docs/deployment.md)

New client issues belong here. Existing issues and their URLs remain in the backend repository. Cross-repository commits reference `JStec0312/Tutoring-CRM-System#197` for this migration.

## History

Extracted from backend `dev` at `610c6c2b3ba93d10c55c9c100781e477cd593b4f` using git-filter-repo, selecting `mobile/`, `docs/mobile/` and `docs/technical_docs/frontend_docs/`, then moving `mobile/` to the repository root. Relevant commits retain their authors, dates and messages; commit IDs change because their trees change. Backend history is untouched. Old feature branches remain in the original repository.
