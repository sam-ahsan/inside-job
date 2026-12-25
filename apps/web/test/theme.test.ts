import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { palette } from '../src/theme';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

describe('theme', () => {
  it('index.css @theme colors match theme.ts', () => {
    const block = /@theme\s*{([^}]*)}/.exec(css)?.[1] ?? '';
    const declared = Object.fromEntries([...block.matchAll(/--color-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]!.trim().toLowerCase()]));
    const expected = Object.fromEntries(Object.entries(palette).map(([k, v]) => [kebab(k), v.toLowerCase()]));
    expect(declared).toEqual(expected);
  });
});
