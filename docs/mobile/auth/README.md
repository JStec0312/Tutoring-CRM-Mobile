# Mobile authentication

## Account deletion

Both Profile & security screens include a Delete account section. Opening it shows
the permanent effects: profile anonymization, preservation of lesson/billing history
for the other participant, cancellation of future lessons, and disconnection from
video and whiteboard sessions. The red button requires a continuous three-second
hold with visible progress. Release, blur, app/page backgrounding, navigation and
account changes cancel the hold. Keyboard and screen-reader users can instead type
the exact word `DELETE` and activate the confirmation button.

The `features/auth/delete-account` slice sends `DELETE /api/users/me` with
`{"confirmDeletion":true}` through the authenticated shared client. It prevents
duplicate submissions, keeps the session on failure and calls the session manager's
sign-out after success to clear credentials and synchronize browser tabs. Video
disconnection is retried by the backend outbox if LiveKit is unavailable. On
self-hosted LiveKit, a previously issued video token remains valid until expiry;
removing a participant disconnects the current call but does not revoke that token.

## Runtime wiring

- [`src/app/_layout.tsx`](../../../src/app/_layout.tsx) creates one session manager per root mount. It injects a plain HTTP client into the auth API and exposes a separate bearer-authenticated client via `ApiProvider`. Both clients use `EXPO_PUBLIC_API_URL`.
- [`AuthProvider`](../../../src/shared/session/AuthProvider.tsx) starts `restoreSession()` on mount. `useAuth()` subscribes to manager snapshots via `useSyncExternalStore` and exposes `signIn` and `signOut`.
- [`SignInScreen`](../../../src/features/auth/sign-in/components/SignInScreen.tsx) trims email, checks both fields, prevents duplicate submissions and maps API error codes to UI messages.

## Account registration

[RegisterScreen](../../../src/features/auth/register/components/RegisterScreen.tsx) collects the account type, email, username and password. For students, [StudentAgeFields](../../../src/features/auth/register/components/StudentAgeFields.tsx) asks whether the student is 16 or older, with neither answer selected initially. Choosing No reveals the required parent/legal guardian email field. The form checks that the parent email is valid and different from the student's email before submitting; the backend also enforces its own validation.

Registration sends an anonymous request through the shared API client, handles conflicts and password policy errors, and prevents duplicate submission. The API boundary sends age/parent fields only for students, and sends `parentEmail` only for an under-16 declaration. Switching account type resets the student-only fields. A successful `201 Created` uses the backend's `parentalConsentRequired` flag to choose the next instructions:

- Under 16: the student sees the parent email and waits for parental consent. Only the parent receives a verification/consent link; there is no own-email confirmation step for the student.
- Student aged 16 or older, Tutor or Parent: the existing own-email confirmation instructions are shown.

| Account type | Method and endpoint | JSON body |
| --- | --- | --- |
| Student | `POST /api/auth/register/student` | `{ email, userName, password, is16OrOlder, parentEmail? }` |
| Tutor | `POST /api/auth/register/tutor` | `{ email, userName, password }` |
| Parent | `POST /api/auth/register/parent` | `{ email, userName, password }` |

See [US-001](https://github.com/JStec0312/Tutoring-CRM-System/blob/dev/docs/technical_docs/backend_docs/user_stories/us_001/README.md) and [System #214](https://github.com/JStec0312/Tutoring-CRM-System/issues/214) for the backend validation, persistence and activation paths. Google registration keeps its existing separate flow.

The confirmation email opens `/confirm-email?token=...` in the frontend. The public page lets the user confirm the address with an anonymous `GET /api/auth/email/confirm?token=...`, then shows a sign-in link. Invalid/expired links and network errors are shown on the page. Local links use `http://localhost:8081`; Dev VPS links use `https://dev.tutoringcrm.pl`. Related issues: [System #200](https://github.com/JStec0312/Tutoring-CRM-System/issues/200) and [Mobile #1](https://github.com/JStec0312/Tutoring-CRM-Mobile/issues/1).

## Parental consent for student registration

The parent's email opens the public `/parental-consent?token=...` route. [ParentalConsentScreen](../../../src/features/auth/parental-consent/components/ParentalConsentScreen.tsx) works without a parent account and is outside the anonymous-only registration guard. Malformed or missing tokens are rejected locally without an HTTP request.

The page uses TanStack Query `useQuery` to read `GET /api/auth/parental-consent?token=...` with `auth: false`. It displays the student email and the consent text/version supplied by the backend. Loading the page sends no decision. The request uses the query's abort signal, is keyed by token, disables automatic retries and focus refetches, and has `gcTime: 0` so unused cached requests are removed. A route token change remounts the screen and cancels the obsolete read.

Only I agree or Decline consent calls the separate `useMutation`, posting `{ token, accepted, consentVersion }` to `/api/auth/parental-consent/decision` with `auth: false`. The displayed version is submitted unchanged, and `accepted: false` is sent explicitly on refusal. Decisions have automatic retries disabled. Both buttons are blocked during a decision, with an additional synchronous guard against duplicate clicks. These public requests neither attach a bearer token nor sign in the parent or student.

Acceptance shows that the student's account is active and that the student can sign in. Refusal shows that the account remains inactive. Invalid, expired, used or changed requests, missing server consent fields and network errors never show success. Reload request reads the current consent text/version again without posting a decision. A refetching or failed read does not expose decision buttons using stale text.

The backend's `ParentalConsent:ConfirmationUrl` must point to this frontend route: Local uses `http://localhost:8081/parental-consent`, Dev uses `https://dev.tutoringcrm.pl/parental-consent`. Deploy the API migration/backend and the updated web client together; the local frontend source does not deploy either service. These consent links are independent of parent/student access invitations and do not grant the parent access to student data.

[Registration screen tests](../../../tests/features/auth/register/register-screen.test.tsx) cover the required age answer, parent email checks, exclusive verification instructions, account-type switching and duplicate submission. [Consent screen tests](../../../tests/features/auth/parental-consent.test.tsx) cover read-only opening, explicit acceptance/refusal, loaded text version, malformed/expired links, reload after errors, duplicate decisions and stale reads. These tests use HTTP fixtures and do not verify deployed API/SMTP delivery or native devices.

## Password recovery

From `/sign-in`, open `/forgot-password` and submit the account email. The app sends `POST /api/auth/password-reset/request` with `{ email }` and shows the same confirmation for any `204 No Content` response. The emailed link opens `/reset-password?token=...`, where the app sends `POST /api/auth/password-reset` with `{ token, newPassword }`. Both requests are anonymous. An invalid or expired link offers a new request.

The backend reads `PasswordReset:ResetUrl` from environment-specific settings: `appsettings.Local.json` uses `http://localhost:8081/reset-password` and `appsettings.Dev.json` uses `https://dev.tutoringcrm.pl/reset-password`. Custom deployments can override it with `PasswordReset__ResetUrl`. See [US-004](https://github.com/JStec0312/Tutoring-CRM-System/blob/dev/docs/technical_docs/backend_docs/user_stories/us_004/README.md) for token handling.

## HTTP contract

The session operations below use `POST` with `auth: false` to skip bearer injection.

| Operation | Web | Android and iOS |
| --- | --- | --- |
| Sign in | `/api/auth/login` with `{ email, password }` | `/api/auth/mobile/login` with `{ email, password }` |
| Refresh | `/api/auth/refresh` with a cookie and no JSON body | `/api/auth/mobile/refresh` with `{ refreshToken }` |
| Sign out | `/api/auth/sign-out` with a cookie and no JSON body | `/api/auth/mobile/sign-out` with `{ refreshToken }` |

[`session-api.ts`](../../../src/shared/session/session-api.ts) validates `accessToken` and `expiresAt` from login and refresh responses. Native responses also require `refreshToken` and `refreshTokenExpiresAt`. Expiry values must be valid future timestamps.

The authenticated client attaches a bearer token and captures the session generation. It checks the generation after obtaining the token, receiving headers, reading the body and refreshing. An obsolete request throws `SessionChangedError`. A protected `401` passes the failed bearer token to the manager, which shares any in-flight refresh or returns an already rotated token. The client retries once with the same method, JSON body and abort signal. A second `401` returns `ApiError`. A `403`, network failure, cancellation or `auth: false` request skips this recovery path.

## Session lifecycle

- The [session manager](../../../src/shared/session/session-manager.ts) keeps the access token in memory. Native stores the refresh token in Expo SecureStore and saves each rotated token before publishing `authenticated`. Web uses `credentials: "include"` and the backend's HttpOnly cookie.
- Restore starts in `restoring`. Native without a stored refresh token, or a rejected refresh with `401` or an invalid session payload, moves to `anonymous`. Other restore failures publish `restore-error`, which exposes a retry action.
- `getValidAccessToken()` refreshes on demand when the access token has 30 seconds or less remaining. The manager shares in-flight restore and refresh promises, serializes credential mutations and uses a session generation counter to prevent stale work from restoring a cleared session. On web, mutations also use an exclusive Web Lock shared by tabs on the same origin.
- Sign-out clears in-memory auth immediately. The queued operation persists a pending marker, requests server revocation and clears stored credentials and the marker on success. Native restore and the next sign-in retry an interrupted sign-out if the marker is set.
- Web tabs use a [storage event](../../../src/shared/session/session-sync.web.ts) containing only an event ID and type. Sign-in publishes after the backend sets the cookie while the originating tab holds the Web Lock. Other tabs discard their in-memory session and restore from that cookie. Sign-out publishes immediately, invalidating any earlier restore and clearing other tabs without another sign-out request. The manager also reads the latest event under the Web Lock because event delivery is asynchronous.

## Route guards

| Session state | Available routes |
| --- | --- |
| `restoring`, `restore-error` | `/session-status` |
| `anonymous` | `/sign-in`, `/register` |
| `authenticated` | `/` routes a Tutor to `/tutor` and a Student to `/student` and a Parent to `/parent` |
| Any session state after restoration | `/forgot-password`, `/reset-password`, `/confirm-email`, `/parental-consent` |

The session manager exposes the `role` claim from the backend access token through `useAuth().roles`. It reads the claim on sign-in, restore and refresh, and clears roles on session reset. The root route uses [`getPortalRoute`](../../../src/shared/session/portal-route.ts) to select a portal. The helper rejects accounts with multiple portal roles. When the helper returns no route, `/` shows the unsupported-portal screen. Both web and native layouts allow the Parent route only for the Parent portal. The parent portal includes a registered-student invitation form, connected students, refresh and sign-out. The student confirms the connection through `/parent-invitations/{token}` using the shared invitation screen. Connected students open read-only lesson, material and payment views in [US-075](https://github.com/JStec0312/Tutoring-CRM-System/issues/213). Parent registration also works through the shared Google registration form.

The root waits for session restoration before mounting the navigator, which preserves the requested URL. Restoration errors go to `/session-status`. After restoration, the fallback is `/sign-in` for anonymous users and `/` for authenticated users. The password recovery routes are public, and the `(auth)` directory contributes no URL segment.

The authenticated app layout guards the entire `(tutor)` group. Its child routes share the [tutor workspace layout](../tutor-workspace/README.md#code-structure).

## Local verification

Set `EXPO_PUBLIC_API_URL` to the backend origin in `mobile/.env.local`. From `mobile`, run:

```sh
npm ci
npx tsc --noEmit
npx vitest run
npx expo start --web
```

The Vitest suite covers platform-specific session API requests, native response validation, stale responses, concurrent `401` recovery, cancellation and sign-in/sign-out across simulated tabs. See the [target mobile architecture](../architecture/README.md) for the broader design.

See [Google session exchange](google-session-exchange.md) for client token handling, UI and tests.

## Personal data export

Tutor and Student Profile & security pages include **Export my data**. The shared `features/auth/data-export` slice calls `GET /api/auth/data-export` through the authenticated API client. The client parses the JSON attachment response and the slice formats it for a selectable, scrollable inline preview. Closing the preview clears its state and aborts pending requests. Session generation changes remount the section so the next account cannot see the previous export. Nothing is stored in browser or device storage.

Loading and errors appear on the page; failed requests can be retried. The response is displayed as text, never HTML. Backend scope: [US-074](https://github.com/JStec0312/Tutoring-CRM-System/issues/208).

## Parent connections (US-075)

The parent sends `{ email }` to `POST /api/parents/me/student-invitations`. The recipient must already have an active registered Student account. The success state confirms queued email delivery; a link alone does not create a connection.

`/parent-invitations/{token}` preserves the invitation kind and token during sign-in. The invited student previews the parent's username through `GET /api/parent-invitations/{token}` and explicitly confirms with `POST /api/parent-invitations/{token}/accept`. The screen reuses the student invitation component and shows invalid, expired, used and wrong-recipient errors. Preview requests are cancelled on blur; the route remounts on session changes.

`GET /api/parents/me/students` supplies the connected-student list. The parent dashboard remounts for each session, reuses workspace loading/error handling and provides a refresh action. Existing Student and Tutor routes remain protected. The single dashboard at `/parent` selects a connected student, then a tutoring agreement and the Lessons, Materials or Payments section inline. The first accessible student is selected by default. Previous `/parent/students/{studentId}` URLs redirect to this dashboard with the student selection. It reuses Student API adapters, agreement selection, responsive tables, query feedback and authenticated file download. It shows lesson dates/topics/statuses, shared materials, paid/unpaid lesson charges and outstanding totals by currency. Student changes remount the inline details and cancel previous requests; session changes remount the dashboard. Agreement changes cancel and discard prior section requests. Parent read routes recheck the link on the server, and all mutation endpoints remain protected.

## Received student invitations (#201)

The student overview and Notifications page both show the shared `ReceivedInvitations` component. It requests `GET /api/students/me/invitations` and displays pending Tutor/Parent invitations, sender usernames, optional agreement details and validity dates. No email token is exposed to the inbox.

Review is separate from acceptance. Parent review explains access to lessons, materials and payments. Confirmation sends `POST /api/students/me/invitations/{invitationId}/accept` with `{ type: "Tutor" }` or `{ type: "Parent" }`; the server rechecks the signed-in recipient and reuses the existing acceptance handlers. Success refreshes the inbox and the student overview; failures keep the review and show an error. Repeated clicks are blocked while a request is pending. Loading, empty, retry and manual refresh states are supported.

Overview and Notifications routes remount when the session generation changes. Existing email-link invitation routes remain available. Related: [System #201](https://github.com/JStec0312/Tutoring-CRM-System/issues/201), [US-006](https://github.com/JStec0312/Tutoring-CRM-System/blob/dev/docs/technical_docs/backend_docs/user_stories/us_006/README.md) and [US-075](https://github.com/JStec0312/Tutoring-CRM-System/issues/213).

## Interface language

Application interface text is in English, including registration, password recovery, validation feedback, portal errors and sign-out. Tracked in [client issue #2](https://github.com/JStec0312/Tutoring-CRM-Mobile/issues/2).

## Parent dashboard actions

The parent dashboard combines `GET /api/parents/me/students` with `GET /api/parents/me/student-invitations`. Empty results leave the content area empty, with Invite student, refresh and Sign out actions available. The invitation form opens on demand. Sending an invitation closes the form and refreshes the pending list; errors preserve the form. Pending entries show the recipient email and expiry. Sign out remains in the same dashboard header when a student is selected. Parent dashboard work is tracked in [System #213](https://github.com/JStec0312/Tutoring-CRM-System/issues/213).

Manual web verification confirmed the on-demand parent invitation form and sign-out directly from the linked-student read screen. Newly added backend handlers require a full API restart to refresh MediatR registration when hot reload retains the existing host.

## One parent dashboard

`/parent` owns student selection, agreement selection, all three read sections, invitations, pending invitations and sign-out. `ParentStudentDetails` renders content inside the dashboard and has no separate page title, navigation or sign-out controls. Switching the student uses a component key to reset its selection and prevent stale responses from showing for the next student. The old student route is a redirect for existing links.
