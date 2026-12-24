import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark';
export type FontSize = 'small' | 'medium' | 'large';
export type FlowMode = 'none' | 'current' | 'electron';

interface Settings {
  theme: Theme;
  fontSize: FontSize;
  flow: FlowMode;
  animationPlaying: boolean;
  animationSpeed: number;
  showPotential: boolean;
  showVoltage: boolean;
  showCurrent: boolean;
  showPower: boolean;
  leftWidth: number;
  rightWidth: number;
  bottomHeight: number;
  leftOpen: boolean;
  rightOpen: boolean;
  bottomOpen: boolean;
  update: (values: Partial<Omit<Settings, 'update'>>) => void;
}

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      theme: 'light',
      fontSize: 'medium',
      flow: 'current',
      animationPlaying: !reducedMotion(),
      animationSpeed: 1,
      showPotential: true,
      showVoltage: false,
      showCurrent: false,
      showPower: false,
      leftWidth: 220,
      rightWidth: 370,
      bottomHeight: 230,
      leftOpen: true,
      rightOpen: true,
      bottomOpen: true,
      update: (values) => set(values),
    }),
    { name: 'electron-lab-settings', version: 1 },
  ),
);
