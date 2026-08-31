# Architecture

```mermaid
flowchart TD
  A[Push app source and matching icon] --> B[GitHub Actions tests]
  B --> C[Scan applications directory]
  C --> D[Metadata and name validation]
  D --> E{Application type}
  E -->|Static| F[Copy app preserving structure]
  E -->|Node or Vite| G[Isolated npm install and build]
  G --> H[Locate exported website]
  F --> I[Validate entry point and local references]
  H --> I
  I --> J[Match icons and generate apps.json]
  J --> K{Release policy passes?}
  K -->|Yes| L[Upload _site artifact with .nojekyll]
  K -->|No| M[Diagnostics; retain last deployment]
  L --> N[Separate Pages deployment job]
  N --> O[Launcher loads registry]
  O --> P[Card links to applications/name/]
```

`applications/` is the only discovery source. Non-directory files, hidden folders, node_modules, and system folders are ignored. Templates live outside that directory. Metadata is optional; registries and dependency sets are not shared between apps. Folder modules are normal Git directories, not nested Git repositories or submodules. Copy tracked source, not `.git`; submodules are not automatically initialized.

Each build uses `.build-work/<id>` to protect source from npm/build mutation and `_site-staging` to prevent invalid releases from replacing `_site`. In strict mode any failed app blocks promotion. In resilient mode only successfully copied and validated apps enter the registry. Failed partial copies are removed. Hidden apps are not deployed. This staging mechanism protects against validation failures; it is not a filesystem transaction against power loss.

The registry is a sorted JSON array with `id`, `name`, `description`, `order`, `url`, `icon`, and `type`. URLs are relative to the launcher so the same structure works at a repository base or custom domain. Vite gets the full deployment base, while generic frameworks explicitly consume build environment variables. Metadata is rendered through textContent, never inserted as HTML.

The deploy job depends on the tested build artifact. There are no push-back commits. Pages concurrency serializes releases without canceling an in-flight deployment. Validation runs separately for pushes and pull requests, has no write permissions, and never deploys. Diagnostics remain CI artifacts to avoid exposing build logs on the public site.

The root preview server is for trusted local development, not production. The apps share an HTTP origin: file organization alone does not isolate localStorage, cookies, service workers, or malicious scripts. Independent hosting origins are required for mutually untrusted apps.
