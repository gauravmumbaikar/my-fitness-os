import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../database/db';
import { DEFAULT_USER_SETTINGS } from '../database/defaults';
import type { ThemeMode, UserSettings } from '../types';

const THEME_PREF_KEY = 'fitness-os-theme';

export function applyTheme(theme: ThemeMode): void {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', shouldDark);
  try {
    localStorage.setItem(THEME_PREF_KEY, theme);
  } catch {
    // Ignore storage quota errors for lightweight preference
  }
}

export function hydrateInitialTheme(): void {
  try {
    const saved = localStorage.getItem(THEME_PREF_KEY) as ThemeMode | null;
    applyTheme(saved ?? 'light');
  } catch {
    applyTheme('light');
  }
}

export function useAppSettings(): {
  settings: UserSettings;
  isLoading: boolean;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
} {
  const record = useLiveQuery(() => db.userSettings.get('default'), []);
  const settings = record ?? DEFAULT_USER_SETTINGS;

  useEffect(() => {
    applyTheme(settings.theme);
  }, [settings.theme]);

  const updateSettings = async (patch: Partial<UserSettings>) => {
    const current = (await db.userSettings.get('default')) ?? DEFAULT_USER_SETTINGS;
    await db.userSettings.put({
      ...current,
      ...patch,
      id: 'default',
      updatedAt: new Date().toISOString(),
    });
  };

  return {
    settings,
    isLoading: record === undefined,
    updateSettings,
  };
}
