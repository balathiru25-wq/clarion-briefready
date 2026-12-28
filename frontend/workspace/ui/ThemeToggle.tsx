import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '@/frontend/lib/storage';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
      title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
      className="inline-flex h-11 w-11 shrink-0 sm:h-8 sm:w-8 items-center justify-center rounded-[8px] text-[var(--br-muted)] transition-colors duration-150 hover:bg-[var(--br-panel)] hover:text-[var(--br-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--br-violet-fill)]"
    >
      {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
    </button>
  );
}
