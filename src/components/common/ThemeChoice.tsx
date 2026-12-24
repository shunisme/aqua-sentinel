import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ThemeMode } from '../../types';

const MODES: Array<[ThemeMode, string]> = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']];

export const ThemeChoice: React.FC = () => {
  const { themeMode, setThemeMode } = useApp();
  return (
    <div className="segmented grid grid-cols-3" role="group" aria-label="Appearance">
      {MODES.map(([id, name]) => (
        <button key={id} aria-pressed={themeMode === id} title={id === 'auto' ? 'Same as your device' : undefined} onClick={() => setThemeMode(id)}>{name}</button>
      ))}
    </div>
  );
};

/** One button for pages without an account menu. */
export const ThemeButton: React.FC = () => {
  const { setThemeMode } = useApp();
  return (
    <button
      type="button"
      aria-label="Switch between light and dark"
      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-ink-2 hover:bg-raised hover:text-ink"
      onClick={() => setThemeMode(document.documentElement.classList.contains('dark') ? 'light' : 'dark')}
    >
      <Moon className="h-[18px] w-[18px] dark:hidden" strokeWidth={1.5} />
      <Sun className="hidden h-[18px] w-[18px] dark:block" strokeWidth={1.5} />
    </button>
  );
};
