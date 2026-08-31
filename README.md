# My apps

One repository. Independent applications. An automatically generated home for all of them.

The launcher discovers **only valid, visible app folders inside `applications/`**. Icons never create app entries. Add, update, or delete an app folder and push: GitHub Actions rebuilds the registry and publishes the result. You never edit application cards or `apps.json`.

Repository: https://github.com/DNG0101/my-apps  
Expected Pages address after the first successful deployment: https://dng0101.github.io/my-apps/

## Start here

1. Open **Settings → Pages → Build and deployment → Source → GitHub Actions** once.
2. Put your app in `applications/my-tool/` with its own `index.html`, or its own `package.json` and build script.
3. Put its icon at `application-icons/my-tool.png` (SVG, JPG, JPEG, WebP, GIF, and ICO also work).
4. Commit and push to `main`. Open **Actions → Deploy Pages** for the result.
5. The card, name, and icon all open `applications/my-tool/` under the Pages address.

No real applications are bundled. The first deployment shows an honest empty library. Copy templates from `templates/` when you need them; templates are not discovered automatically.

## Repository layout

```text
index.html / style.css / script.js     Launcher
applications/<folder>/               Independent application source
application-icons/<folder>.<ext>       Exact-name icon (case-insensitive fallback)
build.config.json                     Deployment policy
scripts/build-site.mjs                Scanner, builder, validator, registry generator
scripts/preview.mjs                   Local preview server
tests/                               Automated integration and safety tests
templates/                           Static and Vite/TypeScript starters
docs/                                Architecture and developer guides
.github/workflows/                    Validation and Pages deployment
_site/                               Generated artifact; never committed
```

## Static apps

```text
applications/my-tool/
  index.html
  style.css
  script.js
  images/
```

Single HTML files, flat files, and nested assets all work. Keep references relative (`./style.css`, `images/photo.png`), or explicitly include the full application base path. Do not use `/assets/...`: that points outside your app on project Pages.

## Build-based apps

Each app has separate dependencies. Commit its `package-lock.json` and a `scripts.build` entry in its own `package.json`. The orchestrator installs and builds in a temporary copy, using **npm ci**, without modifying application source or sharing node_modules.

Vite apps are recognized by their Vite dependency. A standard `vite build` script (including `tsc && vite build`) receives `--base /my-apps/applications/<folder>/`. Other static frontend builders receive `APP_BASE_PATH`, `BASE_URL`, and `PUBLIC_URL`; their framework configuration must use the appropriate value. The system never pretends an arbitrary server app is deployable.

Exactly one of `dist`, `build`, `out`, or `public` must contain generated `index.html`. If output is custom or ambiguous, set `outputDir` in `app.json`. For example, Angular may use `dist/tool/browser`. `public` is suitable only if your build actually exports its complete website there.

## Optional metadata

```json
{
  "name": "Document Scanner",
  "description": "Scan and export documents in your browser.",
  "order": 10,
  "hidden": false,
  "outputDir": "dist"
}
```

Leave `outputDir` out for ordinary static apps. `type` can optionally be `static`, `node`, or `vite`. `hidden: true` means **neither deployed nor listed**. Folder names allow letters, digits, hyphens, and underscores; use lowercase hyphenated names. Case-insensitive names and underscore/hyphen equivalents may not collide. Display names default to title-cased folder names; use metadata for acronyms.

Icons match exact folder names first, then case-insensitively; ties use lexicographic order. An unmatched icon produces a warning and uses `default.svg`. Configure `missingIcon` as `skip` to omit iconless apps, or `error` to fail them. Under `fallback`, an app is skipped if no default icon exists. Orphan icons never appear in the registry.

## Build and test locally

Install Node.js 22 or newer (CI uses Node 24). The root project has no third-party dependencies.

```sh
npm test
npm run build
npm run preview
```

Open http://127.0.0.1:4173. Do not open root `index.html` using `file://`: its registry is produced in `_site` during the build.

## Strict and resilient modes

`build.config.json` defaults to **strict**: one invalid app fails the release, retains the previous local output, and prevents GitHub Pages from receiving a new artifact. A previously deployed site remains live. No deployment system can guarantee that infrastructure or network services never fail.

Set `mode` to `resilient`, or run `npm run build:resilient`, to publish passing apps and omit failed ones. Failures remain visible in diagnostics. To avoid accidentally replacing a library with an empty one, resilient mode still fails when all attempted apps fail. `allowEmptyOnFailure: true` explicitly opts out. An intentionally empty `applications/` folder is valid in either mode.

`npm run validate` is always strict, including pull requests, regardless of deployment policy. Missing-icon fallback remains a warning. `allowUnlockedInstall: true` permits `npm install` for apps without lockfiles, but loses reproducibility; the default is false. Build/install commands time out after five minutes each; the workflow has a 30-minute build limit.

Check `build-report.md`, `build-report.json`, or the workflow summary for each app's status. Reports are downloadable workflow artifacts, not published site content. Registry data is generated into the Pages artifact, never committed back, so there are no self-commit loops.

## Updating and removing apps

Replace an app's files, update its lockfile if dependencies change, and push. To remove it, delete its `applications/<folder>/` directory and push; you may also delete its icon. A fresh output is constructed every time, so removed apps and files do not survive in the next deployment. If strict validation fails elsewhere, removal takes effect only after a successful release.

## Safety and limitations

Application folders isolate files and build directories, **not security boundaries**. All apps share the site's origin, browser storage, and trust. Build scripts run code with runner network access. Only accept trusted code; review pull requests before allowing runs. Do not add secrets to source, frontend variables, or generated assets. The build job has read-only repository access, no persisted checkout credentials, and no deployment token. Only the separate deployment job gets Pages/OIDC permissions.

Symlinks are rejected. Hidden files, node_modules, key files, package metadata, app metadata, and README files are excluded from published app copies. Existing source READMEs are untouched. This is a conservative exclusion policy, not a secret scanner: review the artifact yourself. Non-hidden development files in a static app may be published; use `outputDir` to define a precise public directory.

Validation checks HTML/CSS literal local references and usable entry points, but cannot prove runtime API, JavaScript import, dynamically computed URL, or browser-feature correctness. Hash routing is recommended for SPAs. Service workers must remain scoped to their app. GitHub Pages cannot run backend servers, databases, PHP, Spring Boot, or SSR.

The build rejects files over 100 MiB and sites over 1 GiB. Use external hosting/CDNs for large media. Git LFS is not a workaround for GitHub Pages assets. Browser permissions, CORS, HTTPS, and API availability still apply.

Read [Architecture](docs/ARCHITECTURE.md), [Deployment](docs/DEPLOYMENT.md), [Compatibility](docs/APPLICATION_COMPATIBILITY.md), and the [Application README template](docs/APPLICATION_TEMPLATE_README.md).
