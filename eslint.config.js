import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.wrangler/**',
      'apps/server/public/**',
      'apps/server/worker-configuration.d.ts',
      'e2e/test-results/**',
      'e2e/playwright-report/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    // The engine must be pure and deterministic: no clocks, no ambient randomness, no I/O.
    files: ['packages/engine/src/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'Date', message: 'Engine must not read the clock; pass time in.' },
        { name: 'setTimeout', message: 'Engine must not schedule work.' },
        { name: 'setInterval', message: 'Engine must not schedule work.' },
        { name: 'fetch', message: 'Engine must not do I/O.' },
        { name: 'crypto', message: 'Engine randomness comes from the seed.' },
        { name: 'performance', message: 'Engine must not read the clock.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG in rng.ts.' },
        { object: 'Date', property: 'now', message: 'Engine must not read the clock.' },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date']", message: 'Engine must not read the clock.' },
      ],
    },
  },
  {
    // The Durable Object must not use in-memory timers (they block hibernation); use alarms.
    // Room logic is pure: it returns deadlines and the Durable Object sets the alarm.
    files: ['apps/server/src/**/*.ts', 'packages/room/src/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'setTimeout', message: 'Use DO alarms; setTimeout blocks hibernation.' },
        { name: 'setInterval', message: 'Use DO alarms; setInterval blocks hibernation.' },
      ],
    },
  },
);
