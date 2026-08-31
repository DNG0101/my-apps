# Deployment

## One-time setup

1. Create `my-apps` under your GitHub account. Public repositories work with free GitHub Pages; private-repository availability depends on your plan. The generated code contains no private user content.
2. Push this project to `main`, including `.github/workflows`.
3. In **Settings → Pages**, choose **GitHub Actions** as the source.
4. Open **Actions → Deploy Pages → Run workflow** if the initial push ran before Pages was enabled.
5. Inspect both the build and deploy jobs; the green deployment includes the live URL.

Official references: [Custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), and [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## Workflow behavior

`deploy-pages.yml` runs on main pushes and manual dispatch. Tests run first. `configure-pages` supplies the website base path, then the orchestrator builds `_site`. Only a successful build reaches `upload-pages-artifact` and the separate `deploy-pages` job. The final artifact includes `.nojekyll` and no dependency directories. Official Pages action versions follow GitHub's published examples; Dependabot checks action updates monthly.

Permissions are restricted per job: `contents: read` for building; `pages: write` and `id-token: write` only for deploying. Checkout does not retain credentials. GitHub's `github-pages` environment tracks the deployment URL. In repository settings, restrict that environment to the `main` branch, and consider branch protection with the validation check required.

`validate.yml` runs on every push, pull request, and manual dispatch. It enforces strict mode at a nested repository path. It does not rely on Pages being enabled and never has deployment privileges. Do not switch to `pull_request_target` to build untrusted contributions. Fork approvals may require a maintainer's action; do not bypass those safeguards.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Configure Pages returns 404 | Enable Pages with GitHub Actions in Settings; confirm plan and repository access. |
| Install fails | Commit an in-sync package-lock.json inside that app; check Node compatibility and package availability. |
| Vite source appears instead of UI | Ensure scripts.build runs vite build; do not mark source as static. |
| Assets return 404 | Remove root-absolute paths, configure APP_BASE_PATH, and read local-reference diagnostics. |
| Ambiguous output | Set app.json outputDir to the exported directory. |
| App is absent | Check hidden, missing-icon policy, skipped status, and resilient-mode failures. |
| Deployment permission error | Check Pages source, workflow permissions, environment rules, and organization Actions policy. |
| Refreshing a SPA route returns 404 | Use hash routing or pre-render actual route files; Pages has no arbitrary rewrite rules. |
| Old app still visible | Confirm the latest deployment succeeded; strict failures intentionally retain the previous site. |

Open a workflow run, inspect the summary, and download `deployment-diagnostics` or `validation-diagnostics`. Fix source, then push; or use **Re-run failed jobs** for transient infrastructure errors. Never switch to resilient mode just to hide an unexplained failure.

To roll back, revert the offending source commit on main and let CI build a new artifact. Previous successful Pages deployments remain live when a build fails, but service availability cannot be guaranteed. An Actions green check proves a completed deployment, not every app's runtime behavior.

## Custom domains

Configure the custom domain and DNS through **Settings → Pages**, then enable HTTPS when available. The deploy workflow derives the appropriate base from configure-pages; rebuild after changing domain settings. Generic app builders must honor APP_BASE_PATH. Validation intentionally also tests a nested path to preserve portability. Custom domains, DNS, certificates, and secrets are not created automatically by this repository.
