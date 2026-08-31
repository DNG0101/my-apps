# Application name

Replace this document with your app's own README. Existing app READMEs are never overwritten.

## Purpose

Describe what the app does, where its data goes, and any external services it calls.

## Location

- Source: applications/<folder>/
- Icon: application-icons/<folder>.png (SVG, JPG/JPEG, WebP, GIF, ICO also accepted)
- Published route: /my-apps/applications/<folder>/

## Run locally

For build apps: install the documented Node version, run npm ci, then npm run dev. To test the repository deployment, run npm run build and npm run preview from the repository root.

## Build contract

State whether this is static, Vite, or another Node frontend. Document scripts.build, lockfile, exported output directory, and how APP_BASE_PATH is used. Do not include runtime server code as though GitHub Pages could execute it.

## Configuration

Document optional app.json fields, environment variables, browser requirements, external API URLs, permissions, and CORS requirements. Never document real secrets or embed server-side credentials in frontend code.

## Validation checklist

- Entry index.html exists after export; all assets load under the nested app URL.
- Matching icon exists; name and description are accurate.
- No secrets, dependency folders, git metadata, or oversized files in public output.
- Refresh, worker scope, mobile use, and required browser APIs tested.
- Dependency lockfile committed and root npm test / npm run validate pass.

## Known limitations

Describe browser support, offline behavior, storage scope, data loss risks, and external backend requirements.
