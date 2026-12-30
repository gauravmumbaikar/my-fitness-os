import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import { formatDisplayDate, getTodayKey, shiftDateKey } from '../../utils/date';

interface DateNavigatorProps {
  dateKey: string;
  onChange: (nextDateKey: string) => void;
}

export function DateNavigator({ dateKey, onChange }: DateNavigatorProps) {
  const today = getTodayKey();
  const isToday = dateKey === today;

  return (
    <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1 shadow-xs">
      <button
        type="button"
        onClick={() => onChange(shiftDateKey(dateKey, -1))}
        aria-label="Previous day"
        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <label className="relative inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap">
        <CalendarIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
        <span>{isToday ? 'Today' : formatDisplayDate(dateKey, 'EEE, MMM d')}</span>
        <input
          type="date"
          value={dateKey}
          onChange={(e) => {
            if (e.target.value) onChange(e.target.value);
          }}
          aria-label="Select date"
          className="absolute inset-0 opacity-0 cursor-pointer w-full"
        />
      </label>

      <button
        type="button"
        onClick={() => onChange(shiftDateKey(dateKey, 1))}
        aria-label="Next day"
        className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {!isToday && (
        <button
          type="button"
          onClick={() => onChange(today)}
          className="ml-0.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors"
        >
          Today
        </button>
      )}
    </div>
  );
}
