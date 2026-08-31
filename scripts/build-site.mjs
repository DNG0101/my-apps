import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.ico'];
const ignored = new Set(['node_modules', '__MACOSX', 'coverage']);
const privateFile = name => name.startsWith('.') || ignored.has(name) || /^(?:README.*|LICENSE.*|package(?:-lock)?\.json|app\.json|.*\.(?:pem|key)|Thumbs\.db)$/i.test(name);
const exists = async p => !!(await fs.stat(p).catch(() => null));
async function json(p, fallback) { try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT' && fallback !== undefined) return fallback; throw new Error(`${path.basename(p)}: ${e.message}`); } }
function inside(root, relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative) || relative.includes('\\')) throw new Error('Output directory must be a relative child path');
  const resolved = path.resolve(root, relative);
  if (!resolved.startsWith(root + path.sep)) throw new Error('Output directory escapes application');
  return resolved;
}
async function walk(root) {
  const files = [];
  for (const item of await fs.readdir(root, { withFileTypes: true })) {
    if (item.isSymbolicLink()) throw new Error(`Symbolic links are not supported: ${item.name}`);
    if (item.name.startsWith('.') || ignored.has(item.name)) continue;
    const p = path.join(root, item.name);
    if (item.isDirectory()) files.push(...await walk(p)); else if (item.isFile()) files.push(p);
  }
  return files;
}
async function copy(source, target, publish = false) {
  await fs.mkdir(target, { recursive: true });
  for (const item of await fs.readdir(source, { withFileTypes: true })) {
    if (item.isSymbolicLink()) throw new Error(`Symbolic links are not supported: ${item.name}`);
    if (item.name.startsWith('.') || ignored.has(item.name) || (publish && privateFile(item.name))) continue;
    const from = path.join(source, item.name), to = path.join(target, item.name);
    if (item.isDirectory()) await copy(from, to, publish); else if (item.isFile()) await fs.copyFile(from, to);
  }
}
function run(args, cwd, env, timeout) {
  return new Promise((resolve, reject) => {
    // Windows requires a shell for npm.cmd; arguments are fixed, never metadata.
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, { cwd, env, shell: process.platform === 'win32', stdio: 'inherit', timeout });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolve() : reject(new Error(`npm ${args.join(' ')} failed (${signal || code})`)));
  });
}
export async function validateOutput(root, base) {
  const entry = await fs.readFile(path.join(root, 'index.html'), 'utf8').catch(() => '');
  if (!/<(?:!doctype\s+html|html|body|main|div|h1)\b/i.test(entry)) throw new Error('Missing or unusable index.html');
  let bytes = 0;
  for (const file of await walk(root)) {
    const size = (await fs.stat(file)).size; bytes += size;
    if (size > 100 * 1024 * 1024) throw new Error(`File exceeds 100 MiB: ${path.relative(root, file)}`);
    if (!/\.(html|css)$/i.test(file)) continue;
    const text = await fs.readFile(file, 'utf8');
    if (/\.html$/i.test(file) && /<base\s/i.test(text)) throw new Error('HTML <base> is unsupported; use relative assets or the supplied APP_BASE_PATH');
    const refs = /\.css$/i.test(file) ? [...text.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/gi)].map(m => m[1]) : [...text.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
    for (let ref of refs) {
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#|\?)/i.test(ref)) continue;
      ref = decodeURIComponent(ref.split(/[?#]/)[0]); if (!ref) continue;
      let target;
      if (ref.startsWith('/')) { if (!ref.startsWith(base)) throw new Error(`Root-absolute reference outside app base: ${ref}`); target = path.resolve(root, ref.slice(base.length)); }
      else target = path.resolve(path.dirname(file), ref);
      if (target !== root && !target.startsWith(root + path.sep)) throw new Error(`Reference escapes app: ${ref}`);
      if (/\.(?:tsx?|jsx)$/i.test(target)) throw new Error(`Uncompiled source reference: ${ref}`);
      let stat = await fs.stat(target).catch(() => null);
      if (stat?.isDirectory()) stat = await fs.stat(path.join(target, 'index.html')).catch(() => null);
      if (!stat?.isFile()) throw new Error(`Missing local reference in ${path.relative(root, file)}: ${ref}`);
    }
  }
  return bytes;
}
function metadata(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('app.json must be an object');
  for (const field of ['name', 'description', 'outputDir']) if (value[field] !== undefined && (typeof value[field] !== 'string' || !value[field].trim())) throw new Error(`app.json ${field} must be a nonempty string`);
  if (value.hidden !== undefined && typeof value.hidden !== 'boolean') throw new Error('hidden must be boolean');
  if (value.order !== undefined && !Number.isFinite(value.order)) throw new Error('order must be finite');
  if (value.type !== undefined && !['static', 'node', 'vite'].includes(value.type)) throw new Error('type must be static, node, or vite');
  return value;
}
export async function buildSite({ root = defaultRoot, mode, basePath = process.env.SITE_BASE_PATH || '/', executor = run } = {}) {
  root = path.resolve(root);
  const config = { mode: 'strict', missingIcon: 'fallback', allowUnlockedInstall: false, allowEmptyOnFailure: false, commandTimeoutMs: 300000, ...await json(path.join(root, 'build.config.json'), {}) };
  config.mode = mode || config.mode;
  if (!['strict', 'resilient'].includes(config.mode)) throw new Error('mode must be strict or resilient');
  if (!['fallback', 'skip', 'error'].includes(config.missingIcon)) throw new Error('missingIcon must be fallback, skip, or error');
  if (!/^\/(?:[a-z\d_.-]+\/)*$/i.test(basePath)) throw new Error('SITE_BASE_PATH must start and end with /');
  if (!Number.isFinite(config.commandTimeoutMs) || config.commandTimeoutMs < 1000) throw new Error('Invalid commandTimeoutMs');
  for (const key of ['allowUnlockedInstall', 'allowEmptyOnFailure']) if (typeof config[key] !== 'boolean') throw new Error(`${key} must be boolean`);
  const output = path.join(root, '_site'), stage = path.join(root, '_site-staging'), work = path.join(root, '.build-work');
  // Cleanup targets are fixed direct children of the repository, never app metadata.
  for (const dir of [stage, work]) { if ((await fs.lstat(dir).catch(() => null))?.isSymbolicLink()) throw new Error('Build directories cannot be symlinks'); await fs.rm(dir, { recursive: true, force: true }); await fs.mkdir(dir); }
  const report = { mode: config.mode, applications: [], warnings: [], errors: [] };
  const registry = [];
  try {
    for (const file of ['index.html', 'style.css', 'script.js']) await fs.copyFile(path.join(root, file), path.join(stage, file));
    await fs.mkdir(path.join(stage, 'applications')); await fs.mkdir(path.join(stage, 'application-icons'));
    await fs.writeFile(path.join(stage, '.nojekyll'), '');
    const iconDir = path.join(root, 'application-icons');
    const iconEntries = await fs.readdir(iconDir, { withFileTypes: true });
    const icons = iconEntries.filter(e => e.isFile() && /^[a-z\d_.-]+$/i.test(e.name) && iconExtensions.includes(path.extname(e.name).toLowerCase())).map(e => e.name).sort();
    function findIcon(id) { return icons.find(f => path.parse(f).name === id) || icons.find(f => path.parse(f).name.toLowerCase() === id.toLowerCase()); }
    async function publishIcon(icon) { await fs.copyFile(path.join(iconDir, icon), path.join(stage, 'application-icons', icon)); }
    if (icons.includes('default.svg')) await publishIcon('default.svg');
    const entries = (await fs.readdir(path.join(root, 'applications'), { withFileTypes: true })).filter(e => !e.name.startsWith('.') && !ignored.has(e.name) && (e.isDirectory() || e.isSymbolicLink())).sort((a, b) => a.name.localeCompare(b.name, 'en'));
    const normalized = id => id.toLowerCase().replaceAll('_', '-');
    const duplicates = new Set(entries.filter(e => entries.filter(other => normalized(other.name) === normalized(e.name)).length > 1).map(e => e.name));
    let publishedCount = 0;
    for (const entry of entries) {
      const id = entry.name, result = { id, status: 'failed' }; report.applications.push(result);
      try {
        if (entry.isSymbolicLink()) throw new Error('Application symlinks are not supported');
        if (!/^[a-z\d][a-z\d_-]*$/i.test(id)) throw new Error('Use letters, digits, hyphens, or underscores in app folder names');
        if (duplicates.has(id)) throw new Error('Duplicate normalized application name');
        const source = path.join(root, 'applications', id);
        const meta = metadata(await json(path.join(source, 'app.json'), {}));
        // Hidden apps are intentionally neither published nor listed.
        if (meta.hidden) { result.status = 'hidden'; continue; }
        let icon = findIcon(id);
        if (!icon) {
          report.warnings.push(`${id}: no matching icon`);
          if (config.missingIcon === 'fallback') icon = findIcon('default');
          if (!icon) { if (config.missingIcon === 'error') throw new Error('Missing application icon'); result.status = 'skipped'; continue; }
        }
        const pkg = await json(path.join(source, 'package.json'), null);
        if (pkg !== null && (typeof pkg !== 'object' || Array.isArray(pkg))) throw new Error('package.json must be an object');
        const buildScript = pkg?.scripts?.build;
        const vite = !!(pkg?.devDependencies?.vite || pkg?.dependencies?.vite);
        const type = meta.type || (buildScript ? (vite ? 'vite' : 'node') : 'static');
        result.type = type;
        const base = `${basePath}applications/${id}/`;
        const appWork = path.join(work, id); await copy(source, appWork);
        let prepared = meta.outputDir ? inside(appWork, meta.outputDir) : appWork;
        if (type !== 'static') {
          if (typeof buildScript !== 'string' || !buildScript.trim()) throw new Error('Build application requires package.json scripts.build');
          if (pkg.packageManager && !pkg.packageManager.startsWith('npm@')) throw new Error('Only npm installs are supported; provide an npm lockfile/export or a static prebuilt app');
          if (!pkg.packageManager && (await exists(path.join(source, 'yarn.lock')) || await exists(path.join(source, 'pnpm-lock.yaml')))) throw new Error('Yarn/pnpm requires an npm-compatible export');
          const env = { ...process.env, APP_BASE_PATH: base, BASE_URL: base, PUBLIC_URL: base, CI: 'true' };
          const locked = await exists(path.join(appWork, 'package-lock.json'));
          if (!locked && !config.allowUnlockedInstall) throw new Error('Missing package-lock.json; commit a lockfile or explicitly allow unlocked installs');
          await executor([locked ? 'ci' : 'install', '--no-audit', '--no-fund'], appWork, env, config.commandTimeoutMs);
          // Remove only known generated directories in the temporary copy, never source/public.
          for (const name of ['dist', 'build', 'out']) await fs.rm(path.join(appWork, name), { recursive: true, force: true });
          const args = ['run', 'build'];
          if (type === 'vite') { if (!/\bvite\s+build\b/.test(buildScript)) throw new Error('Vite scripts.build must invoke vite build so --base can be supplied safely'); args.push('--', '--base', base); }
          await executor(args, appWork, env, config.commandTimeoutMs);
          if (!meta.outputDir) {
            const candidates = [];
            for (const name of ['dist', 'build', 'out', 'public']) if (await exists(path.join(appWork, name, 'index.html'))) candidates.push(name);
            if (candidates.length !== 1) throw new Error(`Expected one output directory, found ${candidates.length}; set app.json outputDir`);
            prepared = inside(appWork, candidates[0]);
          }
        }
        const destination = path.join(stage, 'applications', id);
        await copy(prepared, destination, true);
        result.bytes = await validateOutput(destination, base);
        await publishIcon(icon);
        registry.push({ id, name: meta.name || id.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), description: meta.description || '', order: meta.order || 0, url: `applications/${id}/`, icon: `application-icons/${icon}`, type });
        result.status = 'published'; publishedCount++;
      } catch (error) { result.error = error.message; report.errors.push(`${id}: ${error.message}`); await fs.rm(path.join(stage, 'applications', id), { recursive: true, force: true }); }
    }
    registry.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id, 'en'));
    await fs.writeFile(path.join(stage, 'apps.json'), JSON.stringify(registry, null, 2) + '\n');
    let totalBytes = 0; for (const file of await walk(stage)) totalBytes += (await fs.stat(file)).size;
    if (totalBytes > 1024 ** 3) throw new Error('Site exceeds the 1 GiB size budget');
    if (report.errors.length && (config.mode === 'strict' || (!publishedCount && !config.allowEmptyOnFailure))) throw new Error('Application validation failed; previous output retained');
    if ((await fs.lstat(output).catch(() => null))?.isSymbolicLink()) throw new Error('_site cannot be a symlink');
    await fs.rm(output, { recursive: true, force: true }); await fs.rename(stage, output);
    report.success = true;
  } catch (error) { report.success = false; report.errors.push(error.message); }
  finally {
    await fs.writeFile(path.join(root, 'build-report.json'), JSON.stringify(report, null, 2) + '\n');
    const lines = ['# Application build report', '', `Mode: ${config.mode} | Result: ${report.success ? 'PASS' : 'FAIL'}`, '', ...report.applications.map(a => `- ${a.id}: ${a.status}${a.error ? ` — ${a.error}` : ''}`), '', ...report.warnings.map(w => `Warning: ${w}`), ...report.errors.map(e => `Error: ${e}`)];
    await fs.writeFile(path.join(root, 'build-report.md'), lines.join('\n') + '\n');
    for (const dir of [stage, work]) await fs.rm(dir, { recursive: true, force: true });
  }
  return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const modeArg = process.argv.slice(2).find(arg => arg.startsWith('--mode='));
  try { const report = await buildSite({ mode: modeArg?.slice(7) }); console.log(await fs.readFile(path.join(defaultRoot, 'build-report.md'), 'utf8')); if (!report.success) process.exitCode = 1; }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
