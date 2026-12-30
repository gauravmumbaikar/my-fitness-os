import { cn } from '../../utils/cn';

interface ProgressBarProps {
  value: number;
  max: number;
  colorClass?: string;
  heightClass?: string;
  className?: string;
}

export function ProgressBar({
  value,
  max,
  colorClass = 'bg-blue-600 dark:bg-blue-500',
  heightClass = 'h-2',
  className,
}: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className={cn(
        'w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden',
        heightClass,
        className
      )}
    >
      <div
        className={cn('h-full rounded-full transition-all duration-500 ease-out', colorClass)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
