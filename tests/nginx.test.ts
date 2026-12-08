import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';

test('production nginx preserves the public origin and query in directory redirects', {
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
  for (const path of paths) {
    const response = await fetch(`${base}/${path}?q=ring&min=3000`, {
      redirect: 'manual', headers: { Host: 'talstudio.cc', 'X-Forwarded-Proto': 'https' },
    });
    assert.equal(response.status, 301);
    const location = response.headers.get('location');
    assert.equal(location, `/${path}/?q=ring&min=3000`);
    assert.equal(new URL(location!, 'https://talstudio.cc').origin, 'https://talstudio.cc');
    assert.equal((await fetch(new URL(location!, base))).status, 200);
  }
  assert.equal((await fetch(`${base}/missing/`)).status, 404);
  const compressed = await fetch(`${base}/about/`, { headers: { 'Accept-Encoding': 'gzip', Via: '1.1 proxy' } });
  assert.equal(compressed.headers.get('content-encoding'), 'gzip');
  assert.match(compressed.headers.get('vary') ?? '', /Accept-Encoding/i);
  assert.equal(await compressed.text(), '<!doctype html><title>Tal</title>' + 'Tal'.repeat(1000));
});
