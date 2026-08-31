# Application compatibility

| Application or asset | Support |
|---|---|
| Single HTML / HTML, CSS, JS | Yes, with usable index.html |
| Flat and nested assets, JSON, fonts, SVG | Yes; preserve relative references |
| Images, video, audio | Yes, subject to file, site, bandwidth, and browser limits |
| WebAssembly | Yes for browser-compatible modules; threads needing isolation headers may not work |
| Web Workers | Yes; URLs must remain inside the app path |
| Service Workers | Conditional: HTTPS, correct scope, stale-cache handling |
| Vite and TypeScript | Yes through npm build; compiled output only |
| React / Vue / Svelte with Vite | Yes if the result is fully static |
| Generic npm frontend | Yes with scripts.build and exported index.html |
| Angular | Conditional: static outputDir and framework base-href configuration |
| Next.js static export | Conditional: configure export, basePath and exported out directory |
| Next.js SSR / server components needing a server | No runtime server on Pages |
| Node / Python / Spring Boot / PHP backend | No; host separately |
| Database / WebSocket server / TCP or UDP listener | No; use an external service |
| External REST or WebSocket client | Conditional: HTTPS/WSS, CORS, auth, backend availability |
| Browser-only APIs | Conditional on browser, permissions, secure context, user gesture |
| Yarn / pnpm / Bun-only builds | Not installed automatically; supply an npm-compatible lockfile or prebuilt static export |

## Packaging contract

Keep app dependencies local. Standard npm apps include package.json and package-lock.json. npm ci enforces the lock. Unlocked npm install is possible only with an explicit root policy opt-in. Install lifecycle scripts are allowed because legitimate builders need them: app source and dependencies must be trusted. Private package registries need separately configured credentials; this project does not provision them.

Output auto-detection checks dist, build, out, public, requiring exactly one index.html candidate. Set app.json outputDir for nested or ambiguous exports. Public is not assumed to be a compiled directory if another candidate exists. For prebuilt applications, use type: static and outputDir pointing to the committed export; choose a directory not ignored by .gitignore, such as `site`.

Vite builds with the nested application base via its documented [base build option](https://vite.dev/guide/build.html#public-base-path). Standard Vite build scripts support trailing --base arguments. Complex wrappers must be adapted or classified as node and read APP_BASE_PATH in their own configuration. Other frameworks are not automatically rewritten: configure their base path explicitly. For React Router use HashRouter, or provide static files for every route; a basename alone does not fix Pages refresh 404s.

HTML/CSS validation checks quoted src/href/poster and CSS url() local references, including root-absolute paths, before registry inclusion. Relative links outside the app are rejected; use full HTTPS URLs for intentional links to other apps/sites. HTML base elements are rejected. This conservative check is not a full browser parser and does not validate srcset, JavaScript-computed fetches/imports, remote URLs, or API responses. Test those manually. Browser runtime or accessibility perfection is not implied by a passing build.

Service workers must register inside applications/<id>/ and keep their scope there. Do not use root scope or cache other apps. All apps share browser storage and origin, so namespace keys. Workers, manifests, fonts, WASM, and media need valid subpath URLs. APIs like camera, microphone, filesystem, Bluetooth, or clipboard can need explicit user gestures and browser permissions. Pure Pages cannot implement a local LAN server or arbitrary inbound socket listener.

The artifact excludes hidden files, node_modules, README/LICENSE, package/app metadata, and .pem/.key files. It does not remove every potentially sensitive file; review exported data. Files larger than 100 MiB and total sites over 1 GiB fail the build's conservative size gate. Serve large downloads from an external CDN. Git LFS pointers are not deployable media and Pages does not support Git LFS hosting.
