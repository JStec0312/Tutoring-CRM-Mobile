# Student invitation links

Client issue: [#1](https://github.com/JStec0312/Tutoring-CRM-Mobile/issues/1). API issue: [#200](https://github.com/JStec0312/Tutoring-CRM-System/issues/200).

The public `/invitations/{token}` route opens in the shared Expo web/native client. The email link uses the frontend origin configured by the API's `StudentInvitations__FrontendBaseUrl` setting; use `http://localhost:8081` for local Expo web and the public HTTPS web origin for deployed environments.

1. Open the invitation email link.
2. Sign in with the invited student email, or create a Student account using that email. After email confirmation, return to the original browser tab and sign in.
3. The app returns to the invitation. Select **Accept invitation** to send an authenticated `POST /api/student-invitations/{token}/accept`.
4. Open the student dashboard after success. Student queries are invalidated so the new agreement is loaded.

Opening the page never accepts an invitation. Invalid, expired, used, wrong-recipient and network errors are shown on the page. A tutor must switch to a student account. The server verifies the recipient email and invitation status.

The invitation is retained during authentication in memory on native and in per-tab `sessionStorage` on web, with an in-memory fallback when storage is blocked. It is cleared when the authenticated invitation page gains focus. Reopen the email link if the tab/app was closed during registration. The Caddy SPA fallback already serves direct `/invitations/{token}` web links.
