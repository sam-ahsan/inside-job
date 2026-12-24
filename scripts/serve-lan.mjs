// Serves the built app with `wrangler dev` on all interfaces so phones on the same Wi-Fi can join.
import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';

const port = process.env.PORT ?? '8788';
const ips = Object.values(networkInterfaces())
  .flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal)
  .map((i) => i.address);

console.log('\nInside Job is starting. Open on this machine: http://localhost:' + port);
for (const ip of ips) console.log(`  On your phone (same Wi-Fi): http://${ip}:${port}`);
console.log('');

const child = spawn('pnpm', ['--filter', '@inside-job/server', 'exec', 'wrangler', 'dev', '--ip', '0.0.0.0', '--port', port], {
  stdio: 'inherit',
});
child.on('exit', (code) => process.exit(code ?? 0));
