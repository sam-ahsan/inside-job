import { create } from 'zustand';
import { useReducedMotion } from 'motion/react';
import { playCue, unlockAudio } from '../lib/sound';
import { storage } from '../lib/storage';

interface Prefs {
  sound: boolean;
  /** In-game reduced motion, on top of the OS setting. */
  reducedMotion: boolean;
  setSound(v: boolean): void;
  setReducedMotion(v: boolean): void;
}

export const usePrefs = create<Prefs>((set) => ({
  sound: storage.pref('sound'),
  reducedMotion: storage.pref('reducedMotion'),
  setSound(sound) {
    storage.setPref('sound', sound);
    set({ sound });
    if (sound) playCue('turn');
  },
  setReducedMotion(reducedMotion) {
    storage.setPref('reducedMotion', reducedMotion);
    set({ reducedMotion });
  },
}));

// With sound left on from last time, the first tap anywhere lets it start.
addEventListener('pointerdown', () => usePrefs.getState().sound && unlockAudio(), { once: true });

export function useCalm(): boolean {
  const os = useReducedMotion();
  const pref = usePrefs((p) => p.reducedMotion);
  return !!os || pref;
}
