import { cpSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

// Keep the static public export usable after adding dynamic portal routes.
const root = resolve(import.meta.dirname, '..');
const stagingParent = join(root, '.mcs-demo');
mkdirSync(stagingParent, { recursive: true });
const staging = mkdtempSync(join(stagingParent, 'public-export-'));
try {
  for (const path of ['package.json', 'package-lock.json', 'tsconfig.json', 'next.config.ts', 'postcss.config.mjs', 'src', 'content', 'public']) {
    cpSync(join(root, path), join(staging, path), { recursive: true, filter: file => !['src/app/auth', 'src/app/community', 'src/proxy.ts'].some(excluded => file.startsWith(join(root, excluded))) });
  }
  symlinkSync(join(root, 'node_modules'), join(staging, 'node_modules'), 'dir');
  const result = spawnSync(process.execPath, [join(staging, 'node_modules/next/dist/bin/next'), 'build', '--webpack'], {
    cwd: staging, stdio: 'inherit', env: { ...process.env, MCS_STATIC_PREVIEW: '1', MCS_DEMO_MODE: '', MCS_PUBLIC_LAUNCH: '' },
  });
  if (result.status === 0) {
    rmSync(join(root, 'out'), { recursive: true, force: true });
    renameSync(join(staging, 'out'), join(root, 'out'));
  } else process.exitCode = result.status ?? 1;
} finally {
  rmSync(staging, { recursive: true, force: true });
}
