import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { buildSite } from './build-site.mjs';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'my-apps-integration-'));
try {
  for (const file of ['index.html', 'style.css', 'script.js', 'build.config.json']) await fs.copyFile(path.join(repo, file), path.join(root, file));
  await fs.cp(path.join(repo, 'application-icons'), path.join(root, 'application-icons'), { recursive: true });
  await fs.mkdir(path.join(root, 'applications'));
  await fs.cp(path.join(repo, 'templates/static'), path.join(root, 'applications/static-tool'), { recursive: true });
  await fs.cp(path.join(repo, 'templates/vite-typescript'), path.join(root, 'applications/vite-counter'), { recursive: true });
  const result = await buildSite({ root, basePath: '/test-repository/' });
  assert.equal(result.success, true, JSON.stringify(result));
  const registry = JSON.parse(await fs.readFile(path.join(root, '_site/apps.json'), 'utf8'));
  assert.equal(registry.length, 2);
  assert.equal(registry.find(app => app.id === 'vite-counter').type, 'vite');
  const html = await fs.readFile(path.join(root, '_site/applications/vite-counter/index.html'), 'utf8');
  assert.ok(html.includes('/test-repository/applications/vite-counter/assets/'));
  console.log('Real static and Vite/TypeScript integration builds passed.');
} finally { await fs.rm(root, { recursive: true, force: true }); }
