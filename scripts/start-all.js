import { spawn } from 'node:child_process';

const api = spawn(process.execPath, ['apps/api/src/server.js'], { stdio: 'inherit' });
const worker = spawn(process.execPath, ['apps/worker/src/index.js'], { stdio: 'inherit' });

let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  api.kill(signal);
  worker.kill(signal);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

api.on('exit', (code) => {
  if (!shuttingDown) {
    shutdown('SIGTERM');
    process.exit(code ?? 1);
  }
});

worker.on('exit', (code) => {
  if (!shuttingDown && code !== 0) {
    console.error(`[start-all] worker exited with code ${code}; continuing API process`);
  }
});
