import { defineConfig } from 'vitest/config';
import { cloudflareTest } from '@cloudflare/vitest-plugin';

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      // Timeouts run at 1/100 of real time, so a finished trick shows for 40 ms.
      miniflare: { bindings: { TIMER_SCALE: '0.01' } },
    }),
  ],
  test: { testTimeout: 30_000 },
});
