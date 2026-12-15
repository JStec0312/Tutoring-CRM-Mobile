## Frontend session exchange

[SignInForm](https://github.com/JStec0312/Tutoring-CRM-Mobile/blob/dev/src/features/auth/sign-in/components/SignInForm.tsx)
exchanges the Google ID token through [sign-in-with-google](https://github.com/JStec0312/Tutoring-CRM-Mobile/blob/dev/src/features/auth/sign-in/api/sign-in-with-google.ts).
The response parser validates the status and required session or continuation fields.
Native requests send `useNativeSession: true`; browser requests retain the existing
refresh-cookie transport. Successful responses enter the shared session manager,
which serializes credential changes, finishes pending sign-out, stores native refresh
credentials, synchronizes browser tabs, and updates roles for portal routing.
Password sign-in uses the same session acceptance path.

The sign-in screen uses the Google-branded button from the native SDK on Android
and iOS. Its `signInBehavior="none"` delegates presses to the existing challenge
and nonce flow; the button does not start a separate sign-in request. Web uses the
unmodified light button PNG from [Google's official asset bundle](https://developers.google.com/static/identity/images/signin-assets.zip),
stored in `public/images/google-sign-in-light.png`, preserving its aspect
ratio and providing an accessible button label. Both variants block presses while
an authentication operation is pending.

The Google ID token stays in a local variable only while the exchange is running.
It is not retained in a ref, UI, or browser storage. Cancellation does not call the
exchange endpoint. Invalid credentials, inactive accounts, unavailable verification,
network failures, and rate limiting produce English messages and allow retrying.
`linkRequired` opens `/link-google`, while `registrationRequired` opens
`/register-google`. Both use the in-memory
[GoogleContinuationProvider](https://github.com/JStec0312/Tutoring-CRM-Mobile/blob/dev/src/features/auth/sign-in/models/GoogleContinuationProvider.tsx).
The status distinguishes the continuation purpose. Tokens never go in route params
or browser storage and are removed on expiry, cancellation, or completion.
Refreshing the page requires starting Google sign-in again.

Frontend tests cover both session transports, continuation results, malformed and
expired responses, API errors, and sign-out during token exchange. Google SDK tests
use mocks; they do not establish that live Google consent or native builds work.

### Frontend account linking and registration

[GoogleLinkScreen](https://github.com/JStec0312/Tutoring-CRM-Mobile/blob/dev/src/features/auth/google-link/components/GoogleLinkScreen.tsx)
reuses the shared password form to authenticate to the matching CRM account. The
backend returns the Google-verified `email` with `linkRequired`; the screen displays
this fixed address and asks only for the CRM password. The email input is omitted,
and the address stays in the in-memory continuation. It remains available after authentication and requires explicit **Connect Google
account** confirmation before sending `/api/auth/google/link` with the current CRM
bearer token. Success clears the continuation and opens the existing session's
portal. Cancelling after password sign-in keeps the CRM session; cancelling before
sign-in returns to the sign-in page. There is no account-switch action on this screen.
The confirmation text uses `aria-live="polite"`, supported by React Native on
Android and web; `accessibilityRole="status"` is not supported by Android.

[GoogleRegistrationScreen](https://github.com/JStec0312/Tutoring-CRM-Mobile/blob/dev/src/features/auth/google-register/components/GoogleRegistrationScreen.tsx)
contains a separate registration form requiring a Student/Tutor role and username.
It does not collect email or password: the backend reads the Google-verified email
from the continuation. Optional profile fields are omitted at this stage.
[registerWithGoogle](https://github.com/JStec0312/Tutoring-CRM-Mobile/blob/dev/src/features/auth/google-register/api/register-with-google.ts)
sends the continuation and form data to `/api/auth/google/register` anonymously,
with `useNativeSession: true` on native platforms. The returned `signedIn` response
is validated and accepted through the shared session manager, including native
refresh-token storage and browser refresh cookies, then the role portal opens.

The role picker is shared with password registration. Pending operations block
duplicate submissions and cancellation. Expired, missing, or wrong-purpose
continuations cannot submit. Username conflicts and network/API errors display
English messages and permit retrying while the continuation remains valid.

[Frontend interaction tests](https://github.com/JStec0312/Tutoring-CRM-Mobile/blob/dev/tests/features/auth/sign-in/google-continuation-flow.test.tsx)
cover routing, consent, linking with the fixed verified email and no email input,
registration, role selection, validation, retries,
expiry, cancellation, and duplicate submissions with controlled HTTP responses.
[Registration API tests](https://github.com/JStec0312/Tutoring-CRM-Mobile/blob/dev/tests/features/auth/google-register/register-with-google.test.ts)
cover role mapping, both session transports, response validation, and backend errors.
These tests use Google SDK mocks and do not establish live Google/database behavior.

