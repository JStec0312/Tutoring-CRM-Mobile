# DEV web builds and deployments

Related issue: [backend #207](https://github.com/JStec0312/Tutoring-CRM-System/issues/207).

CI runs on push/PR. Builds and deployments are separate manual workflows on `dev`. No workflow runs database migrations.

## Build and deploy

1. Select **Build web**, choose **dev**, then run it. It runs Mobile CI and publishes `ghcr.io/jstec0312/tutoring-crm-system-web:build-<run-id>-<attempt>` without connecting to the VPS.
2. Copy **Build ID** from the successful build summary. Use the full `run-id-attempt` value, for example `123456789-1`.
3. Select **Deploy web**, choose **dev**, enter that ID in `build_id`, and run it.

Deployment requires `DEV_RELEASE_ENABLED=true`. It accepts only a completed, successful Build web run from `dev` in this repository, downloads `web-release-<attempt>`, and checks that its revision matches the build and its digest is valid. The selected digest is passed to the existing VPS dispatcher with migrations fixed to `skip`. It does not rebuild or rerun application tests. New pushes do not change the selected image. The summary records the build ID, attempt, commit, image and result.

The build ID includes the attempt, so rerunning a build does not change an earlier selection. Metadata artifacts are retained for 90 days, subject to repository settings. Missing, expired or deleted metadata stops deployment. Builds from before this change cannot be selected. Keep GHCR image tags so deployed and previous versions remain available.

## Deploy an older build

Use **Deploy web** with the older build's `build_id`. It applies the same checks and deploys that exact image digest while preserving the current API version. The build metadata artifact and image must still be available.

There is no separate rollback workflow or manual rollback command. Automatic recovery remains: if deployment fails readiness, the controller restores the web image that was running before the attempt and reports failure. Database schema and data are not restored.

Update the controllers using `deployment/dev/install.sh` from the backend repository before using this version. It installs the two component controllers and dispatcher without restarting containers. Follow the backend controller update instructions.

## Configuration

The image namespace stays unchanged so the VPS controller and existing images remain valid. In the GHCR package's **Manage Actions access**, grant this repository Write access and preserve backend access. Publishing uses this repository's GITHUB_TOKEN.

Environment `dev` must be restricted to branch `dev`. Keep environment secrets `DEV_SSH_HOST`, `DEV_SSH_KEY`, `DEV_SSH_KNOWN_HOSTS` and variable `DEV_GOOGLE_WEB_CLIENT_ID`. No new secrets are needed. Leave `DEV_RELEASE_ENABLED` unset until deployment prerequisites are ready. Manual workflow files must also exist on the default branch for their buttons to appear.

The controller updates only web, checks HTML and its own revision, and tracks the current web image independently of API. GitHub concurrency groups are repository-local; the VPS lock prevents overlap across repositories. Container recreation can briefly interrupt requests. Verify login and authenticated API operations after deployment; HTML readiness alone does not cover them.

Reference: [GitHub workflow artifacts](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts).
