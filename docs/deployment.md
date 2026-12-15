# DEV web deployment

Related issue: [backend #197](https://github.com/JStec0312/Tutoring-CRM-System/issues/197).

CI runs on push/PR. Deployment is manual on branch `dev`, through **DEV web release**. It is gated by repository variable `DEV_RELEASE_ENABLED=true`; leave unset until the cutover prerequisites are verified. No database migrations are permitted.

The image name remains `ghcr.io/jstec0312/tutoring-crm-system-web`. This keeps the existing VPS controller's allowed namespace and previous rollback images valid. In that package's **Manage Actions access**, grant this repository Write access. Preserve the existing package and backend access. Publishing continues to use this repository's GITHUB_TOKEN.

Create environment `dev`, restricted to branch `dev`. Configure environment secrets `DEV_SSH_HOST`, `DEV_SSH_KEY`, `DEV_SSH_KNOWN_HOSTS` and variable `DEV_GOOGLE_WEB_CLIENT_ID`. Transfer keys directly into GitHub secrets, never into source or chat. The dedicated deployment key remains restricted by the VPS dispatcher.

The existing server controller updates only `web`, holds the server-wide deployment lock, checks readiness, and keeps independent current/previous API and web images. GitHub concurrency groups are repository-local; the server lock is what prevents overlap across the two repositories. Keep `/opt/tutoringcrm/dev`, project `tutoring-dev`, volumes, proxy and API unchanged.

## Cutover order

1. Verify mobile CI and backend tests from the split checkouts.
2. Verify the running VPS state and preserve current/previous image digests, config and data backups using an administrator session.
3. Configure package access, environment secrets and branch restrictions; verify registry access.
4. Enable `DEV_RELEASE_ENABLED`; deploy web manually with migrations `skip`. Verify login and authenticated API operations, not just HTML.
5. Roll back web and verify the previous revision. Confirm API and database were not restarted. Deploy the desired web revision again.
6. Only after these checks merge the backend removal/API-only workflow. Until then the old web deployment remains available.

Rollback restores the web image, not database state. Do not remove old images. Recreating web may briefly interrupt requests.
