import type { Transition } from 'motion/react';

/**
 * Palette. index.css declares the same values in its Tailwind `@theme` block (so classes like
 * `bg-table` exist); test/theme.test.ts keeps the two in sync.
 */
export const palette = {
  /** The table by night, from the lamp-lit middle to the dark edge. */
  table: '#333d6b',
  tableDark: '#1f2647',
  tableDeep: '#12162d',
  /** Outlines and hard shadows. */
  ink: '#090b17',
  /** Card faces, and text on the table. */
  paper: '#f4ead0',
  /** Mission dossiers. */
  manila: '#e2bf7d',
  manilaDark: '#b98f4a',
  /** Rubber stamps and warnings. */
  stamp: '#d23a35',
  /** Main buttons and whoever's turn it is. */
  lamp: '#ffc83d',
  success: '#2f8f55',
  muted: '#6d7492',
  suitBlue: '#2465c4',
  suitGreen: '#1f7d45',
  suitYellow: '#a86a00',
  suitPink: '#cc2f79',
} as const;

export const spring = {
  /** Button press. */
  snappy: { type: 'spring', stiffness: 500, damping: 30 },
  /** Card lift, stamps. */
  bouncy: { type: 'spring', stiffness: 320, damping: 16 },
  /** Cards crossing the table. */
  flight: { type: 'spring', stiffness: 220, damping: 24 },
} satisfies Record<string, Transition>;
