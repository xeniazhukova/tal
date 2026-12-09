import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';

test('production nginx preserves redirects, security headers, and asset caching', {
  skip: spawnSync('nginx', ['-v']).status !== 0 ? 'nginx is not installed' : false,
  timeout: 15_000,
}, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'tal-nginx-'));
  const root = join(dir, 'html');
  const paths = ['about', 'contacts', 'products/ring-relief-white', 'rings', 'earrings', 'bracelets'];
  for (const path of paths) {
    await mkdir(join(root, path), { recursive: true });
    await writeFile(join(root, path, 'index.html'), '<!doctype html><title>Tal</title>' + 'Tal'.repeat(1000));
  }
  await writeFile(join(root, '404.html'), 'Not found');
  await mkdir(join(root, '_astro'));
  await writeFile(join(root, '_astro', 'app.js'), 'export const ready = true;');
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const address = socket.address();
  assert.ok(address && typeof address !== 'string');
  const port = address.port;
  await new Promise<void>((resolve) => socket.close(() => resolve()));
  const template = await readFile(new URL('../nginx.conf.template', import.meta.url), 'utf8');
  const server = template.replace('listen ${PORT}', `listen 127.0.0.1:${port}`).replace('/usr/share/nginx/html', root);
  const config = join(dir, 'nginx.conf');
  await writeFile(config, `pid ${dir}/nginx.pid;\nerror_log stderr;\nevents {}\nhttp { access_log off; ${server} }`);
  const child = spawn('nginx', ['-p', dir, '-c', config, '-g', 'daemon off;'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let errors = '';
  child.stderr.on('data', (data) => { errors += data; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      await once(child, 'exit');
    }
    await rm(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    try { ready = (await fetch(`${base}/about/`)).ok; } catch { /* Wait for this test's server. */ }
    if (ready || child.exitCode !== null) break;
    await setTimeout(50);
  }
  assert.ok(ready, `nginx did not start: ${errors}`);
  const assertSecurityHeaders = (response: Response) => {
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(response.headers.get('x-frame-options'), null);
    assert.equal(response.headers.get('strict-transport-security'), 'max-age=31536000');
    const policy = response.headers.get('content-security-policy')?.split(';').map((directive) => directive.trim());
    for (const directive of ["default-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"]) {
      assert.ok(policy?.includes(directive), `Missing CSP directive: ${directive}`);
    }
    const directives = new Map(policy?.map((directive) => {
      const [name, ...sources] = directive.split(/\s+/);
      return [name, sources];
    }));
    for (const name of ['script-src', 'img-src', 'connect-src', 'child-src', 'frame-src']) {
      for (const source of ["'self'", 'https://mc.yandex.ru', 'https://mc.yandex.com', 'https://mc.webvisor.com', 'https://mc.webvisor.org']) {
        assert.ok(directives.get(name)?.includes(source), `${name} must allow ${source}`);
      }
    }
    assert.ok(directives.get('script-src')?.includes('https://yastatic.net'));
    assert.ok(!directives.get('script-src')?.includes("'unsafe-inline'"));
    assert.ok(!directives.get('script-src')?.includes("'unsafe-eval'"));
    for (const source of ['wss://mc.yandex.ru', 'wss://mc.yandex.com', 'wss://mc.webvisor.com', 'wss://mc.webvisor.org']) {
      assert.ok(directives.get('connect-src')?.includes(source));
    }
    for (const name of ['child-src', 'frame-src']) assert.ok(directives.get(name)?.includes('blob:'));
    assert.ok(directives.get('frame-ancestors')?.includes('https://metrika.yandex.ru'));
    assert.ok(directives.get('frame-ancestors')?.includes('https://metrica.yandex.ru'));
  };
  for (const path of paths) {
    const response = await fetch(`${base}/${path}?q=ring&min=3000`, {
      redirect: 'manual', headers: { Host: 'talstudio.cc', 'X-Forwarded-Proto': 'https' },
    });
    assert.equal(response.status, 301);
    assertSecurityHeaders(response);
    assert.equal(response.headers.get('cache-control'), null);
    const location = response.headers.get('location');
    assert.equal(location, `/${path}/?q=ring&min=3000`);
    assert.equal(new URL(location!, 'https://talstudio.cc').origin, 'https://talstudio.cc');
    const page = await fetch(new URL(location!, base));
    assert.equal(page.status, 200);
    assertSecurityHeaders(page);
    assert.equal(page.headers.get('cache-control'), null);
  }
  for (const path of ['/missing/', '/_astro/missing.js']) {
    const missing = await fetch(`${base}${path}`);
    assert.equal(missing.status, 404);
    assertSecurityHeaders(missing);
    assert.equal(missing.headers.get('cache-control'), null);
  }
  const asset = await fetch(`${base}/_astro/app.js`);
  assert.equal(asset.status, 200);
  assertSecurityHeaders(asset);
  assert.equal(asset.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(await asset.text(), 'export const ready = true;');
  const lastModified = asset.headers.get('last-modified');
  assert.ok(lastModified);
  const cached = await fetch(`${base}/_astro/app.js`, { headers: { 'If-Modified-Since': lastModified } });
  assert.equal(cached.status, 304);
  assertSecurityHeaders(cached);
  assert.equal(cached.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const compressed = await fetch(`${base}/about/`, { headers: { 'Accept-Encoding': 'gzip', Via: '1.1 proxy' } });
  assert.equal(compressed.headers.get('content-encoding'), 'gzip');
  assert.match(compressed.headers.get('vary') ?? '', /Accept-Encoding/i);
  assert.equal(await compressed.text(), '<!doctype html><title>Tal</title>' + 'Tal'.repeat(1000));
});
