import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.join(rootDir, 'server');
const clientDir = path.join(rootDir, 'client');

function startProcess(label, command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    shell: false,
  });

  child.on('error', (err) => {
    console.error(`[${label}] Gagal menjalankan proses:`, err.message);
  });

  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${label}] Berhenti dengan kode ${code}`);
    }
  });

  return child;
}

console.log('Menjalankan Backend (port 4000) dan Frontend (port 5173)...');

const serverProc = startProcess(
  'SERVER',
  process.execPath,
  [path.join(serverDir, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'watch', 'src/index.ts'],
  serverDir
);
const clientProc = startProcess(
  'CLIENT',
  process.execPath,
  ['./node_modules/vite/bin/vite.js'],
  clientDir
);

function shutdown() {
  serverProc.kill();
  clientProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
