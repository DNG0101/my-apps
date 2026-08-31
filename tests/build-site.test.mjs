import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSite } from '../scripts/build-site.mjs';

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'my-apps-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const dir of ['applications', 'application-icons']) await fs.mkdir(path.join(root, dir));
  for (const file of ['index.html', 'style.css', 'script.js']) await fs.writeFile(path.join(root, file), file === 'index.html' ? '<html><body>Launcher</body></html>' : '');
  await fs.writeFile(path.join(root, 'application-icons/default.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  return root;
}
async function put(root, file, content) { await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true }); await fs.writeFile(path.join(root, file), typeof content === 'string' ? content : JSON.stringify(content)); }
async function app(root, id, files = {}) { await put(root, `applications/${id}/index.html`, '<html><body>Hello</body></html>'); for (const [file, value] of Object.entries(files)) await put(root, `applications/${id}/${file}`, value); }
const registry = root => fs.readFile(path.join(root, '_site/apps.json'), 'utf8').then(JSON.parse);

test('empty library is valid; orphan icons never create cards', async t => {
  const root = await fixture(t); await put(root, 'application-icons/orphan.png', 'image');
  assert.equal((await buildSite({ root })).success, true); assert.deepEqual(await registry(root), []);
  assert.equal(await fs.readFile(path.join(root, '_site/.nojekyll'), 'utf8'), '');
});
test('static nested assets, metadata, case-safe icons and deterministic ordering', async t => {
  const root = await fixture(t);
  await app(root, 'notes', { 'app.json': { name: 'Notes', order: -1 }, 'index.html': '<html><link href="css/style.css"><img src="images/photo.svg"></html>', 'css/style.css': 'body{background:url(../images/photo.svg)}', 'images/photo.svg': '<svg/>', '.env': 'SECRET', 'README.md': 'source documentation' });
  await app(root, 'alpha'); await put(root, 'application-icons/NOTES.svg', '<svg/>');
  assert.equal((await buildSite({ root })).success, true);
  const list = await registry(root); assert.equal(list[0].name, 'Notes'); assert.equal(list[0].icon, 'application-icons/NOTES.svg'); assert.equal(list[0].url, 'applications/notes/');
  await assert.rejects(fs.stat(path.join(root, '_site/applications/notes/.env')));
  await assert.rejects(fs.stat(path.join(root, '_site/applications/notes/README.md')));
  assert.equal(await fs.readFile(path.join(root, 'applications/notes/README.md'), 'utf8'), 'source documentation');
});
test('deleted applications and assets disappear on subsequent successful builds', async t => {
  const root = await fixture(t); await app(root, 'one'); await app(root, 'two'); await buildSite({ root });
  await fs.rm(path.join(root, 'applications/two'), { recursive: true }); await buildSite({ root });
  assert.deepEqual((await registry(root)).map(a => a.id), ['one']); await assert.rejects(fs.stat(path.join(root, '_site/applications/two')));
});
test('strict failure retains last good output; resilient omits broken app', async t => {
  const root = await fixture(t); await app(root, 'good'); await buildSite({ root });
  await app(root, 'bad', { 'index.html': '<html><script src="missing.js"></script></html>' });
  const strict = await buildSite({ root }); assert.equal(strict.success, false); assert.match(strict.errors.join(' '), /Missing local reference/);
  assert.deepEqual((await registry(root)).map(a => a.id), ['good']);
  assert.equal((await buildSite({ root, mode: 'resilient' })).success, true);
  assert.deepEqual((await registry(root)).map(a => a.id), ['good']); await assert.rejects(fs.stat(path.join(root, '_site/applications/bad')));
});
test('all-failed resilient release is blocked unless explicitly allowed', async t => {
  const root = await fixture(t); await app(root, 'bad', { 'index.html': '' });
  assert.equal((await buildSite({ root, mode: 'resilient' })).success, false);
  await put(root, 'build.config.json', { allowEmptyOnFailure: true }); assert.equal((await buildSite({ root, mode: 'resilient' })).success, true);
});
test('hidden and system folders never publish', async t => {
  const root = await fixture(t); await app(root, 'hidden', { 'app.json': { hidden: true } }); await app(root, '.system');
  assert.equal((await buildSite({ root })).success, true); assert.deepEqual(await registry(root), []); await assert.rejects(fs.stat(path.join(root, '_site/applications/hidden')));
});
test('duplicate normalized names both fail', async t => {
  const root = await fixture(t); await app(root, 'my-tool'); await app(root, 'my_tool');
  const report = await buildSite({ root }); assert.equal(report.success, false); assert.equal(report.applications.filter(a => a.status === 'failed').length, 2);
});
test('malformed metadata, invalid output traversal, and source TypeScript fail', async t => {
  const root = await fixture(t); await app(root, 'json', { 'app.json': '{' }); await app(root, 'escape', { 'app.json': { outputDir: '../outside' } }); await app(root, 'raw', { 'index.html': '<html><script src="main.ts"></script></html>', 'main.ts': 'const value: number = 1' });
  const report = await buildSite({ root }); assert.equal(report.success, false); assert.equal(report.applications.filter(a => a.status === 'failed').length, 3);
});
test('root-absolute references require the actual application base', async t => {
  const root = await fixture(t); await app(root, 'tool', { 'index.html': '<html><script src="/my-apps/applications/tool/assets/main.js"></script></html>', 'assets/main.js': '' });
  assert.equal((await buildSite({ root, basePath: '/my-apps/' })).success, true);
  assert.equal((await buildSite({ root, basePath: '/' })).success, false);
});
test('missing icon skip and error policies are explicit', async t => {
  const root = await fixture(t); await app(root, 'tool'); await put(root, 'build.config.json', { missingIcon: 'skip' });
  assert.equal((await buildSite({ root })).success, true); assert.deepEqual(await registry(root), []);
  await put(root, 'build.config.json', { missingIcon: 'error' }); assert.equal((await buildSite({ root })).success, false);
});
test('Vite gets nested base, npm ci, independent working copy, and only built output', async t => {
  const root = await fixture(t); await app(root, 'vite-app', { 'package.json': { scripts: { build: 'tsc && vite build' }, devDependencies: { vite: '7' } }, 'package-lock.json': {}, 'src/main.ts': 'const n: number = 1' });
  const commands = [];
  const executor = async (args, cwd, env) => { commands.push({ args, cwd, env }); if (args[0] === 'run') { await put(cwd, 'dist/index.html', '<html><script src="./assets/main.js"></script></html>'); await put(cwd, 'dist/assets/main.js', 'console.log(1)'); } };
  const report = await buildSite({ root, basePath: '/my-apps/', executor }); assert.equal(report.success, true);
  assert.equal(commands[0].args[0], 'ci'); assert.deepEqual(commands[1].args, ['run', 'build', '--', '--base', '/my-apps/applications/vite-app/']);
  assert.equal(commands[1].env.APP_BASE_PATH, '/my-apps/applications/vite-app/'); assert.ok(commands[1].cwd.includes('.build-work'));
  await assert.rejects(fs.stat(path.join(root, 'applications/vite-app/dist'))); await assert.rejects(fs.stat(path.join(root, '_site/applications/vite-app/src')));
  assert.equal((await registry(root))[0].type, 'vite');
});
test('generic Node export supports explicit nested output and lock safety', async t => {
  const root = await fixture(t); await app(root, 'node-app', { 'package.json': { scripts: { build: 'custom-build' } }, 'app.json': { outputDir: 'dist/client' } });
  assert.equal((await buildSite({ root, executor: async () => { throw new Error('should not install'); } })).success, false);
  await put(root, 'build.config.json', { allowUnlockedInstall: true });
  const calls = []; const executor = async (args, cwd) => { calls.push(args); if (args[0] === 'run') await put(cwd, 'dist/client/index.html', '<html>Exported</html>'); };
  assert.equal((await buildSite({ root, executor })).success, true); assert.equal(calls[0][0], 'install');
});
test('build command failure does not register stale dist output', async t => {
  const root = await fixture(t); await app(root, 'broken', { 'package.json': { scripts: { build: 'custom-build' } }, 'package-lock.json': {}, 'dist/index.html': '<html>Stale</html>' });
  const executor = async args => { if (args[0] === 'run') throw new Error('Build failed'); };
  const report = await buildSite({ root, executor }); assert.equal(report.success, false); assert.match(report.errors.join(' '), /Build failed/);
});
test('ambiguous generated output requires explicit outputDir', async t => {
  const root = await fixture(t); await app(root, 'ambiguous', { 'package.json': { scripts: { build: 'custom-build' } }, 'package-lock.json': {} });
  const executor = async (args, cwd) => { if (args[0] === 'run') { await put(cwd, 'dist/index.html', '<html>One</html>'); await put(cwd, 'public/index.html', '<html>Two</html>'); } };
  assert.equal((await buildSite({ root, executor })).success, false);
});
test('symlinked app fails without copying external files', { skip: process.platform === 'win32' }, async t => {
  const root = await fixture(t); await fs.symlink(os.tmpdir(), path.join(root, 'applications/external'), 'dir');
  assert.equal((await buildSite({ root })).success, false);
});
