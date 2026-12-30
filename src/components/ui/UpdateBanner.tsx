import { RefreshCw, X } from 'lucide-react';
import { usePwaUpdate } from '../../hooks/usePwaUpdate';

export function UpdateBanner() {
  const { updateAvailable, applyUpdate, dismissUpdate } = usePwaUpdate();

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-4 right-4 lg:left-auto lg:right-6 z-50 max-w-sm mx-auto lg:mx-0 animate-fade-in"
    >
      <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900 dark:bg-blue-600 text-white shadow-xl border border-slate-700/60 dark:border-blue-400/40">
        <RefreshCw className="w-4 h-4 shrink-0 text-blue-300 dark:text-white" />
        <button
          type="button"
          onClick={applyUpdate}
          className="flex-1 text-left text-xs sm:text-sm font-medium leading-snug cursor-pointer"
        >
          Update ready — <span className="underline underline-offset-2">Tap to reload</span>
        </button>
        <button
          type="button"
          onClick={dismissUpdate}
          aria-label="Dismiss update notification"
          className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
