import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format } from 'date-fns';
import { ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { db } from '../database/db';
import type { CalendarDayStatus } from '../types';
import { useAppSettings } from '../hooks/useAppSettings';
import { buildCalendarDayData } from '../services/calendarCalculations';
import {
  formatDisplayDate,
  formatMinutesToHours,
  getMonthCalendarDateKeys,
  getTodayKey,
  getWeekDateKeys,
  parseDateKey,
} from '../utils/date';
import { formatDistance, formatWeight } from '../utils/units';
import { cn } from '../utils/cn';
import { Modal } from '../components/ui/Modal';
import { HabitCalendarView } from '../components/calendar/HabitCalendarView';
import { useToast } from '../components/ui/ToastProvider';
import { btnPrimaryClass, btnSecondaryClass, inputClass, labelClass } from '../components/ui/FormClasses';

const STATUS_DOT: Record<CalendarDayStatus, string> = {
  completed: 'bg-emerald-500',
  partial: 'bg-amber-400',
  missed: 'bg-rose-500',
  rest: 'bg-slate-400 dark:bg-slate-500',
  untracked: 'bg-transparent border border-dashed border-slate-300 dark:border-slate-700',
  future: 'bg-transparent',
};

const STATUS_LABEL: Record<CalendarDayStatus, string> = {
  completed: 'Target completed',
  partial: 'Partially completed',
  missed: 'Missed scheduled activity',
  rest: 'Rest day',
  untracked: 'No data recorded',
  future: 'Future date',
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function CalendarPage() {
  const { settings } = useAppSettings();
  const { showToast } = useToast();
  const todayKey = getTodayKey();
  const todayDate = parseDateKey(todayKey);

  const [mode, setMode] = useState<'habits' | 'overview'>('habits');
  const [view, setView] = useState<'month' | 'week'>('month');
  const [year, setYear] = useState(todayDate.getFullYear());
  const [month, setMonth] = useState(todayDate.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const habits = useLiveQuery(() => db.habits.toArray(), []) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? [];
  const mealLogs = useLiveQuery(() => db.mealLogs.toArray(), []) ?? [];
  const waterLogs = useLiveQuery(() => db.waterLogs.toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.workoutSessions.toArray(), []) ?? [];
  const cardioLogs = useLiveQuery(() => db.cardioLogs.toArray(), []) ?? [];
  const sleepLogs = useLiveQuery(() => db.sleepLogs.toArray(), []) ?? [];
  const measurements = useLiveQuery(() => db.bodyMeasurements.toArray(), []) ?? [];
  const dailyNotes = useLiveQuery(() => db.dailyNotes.toArray(), []) ?? [];

  const ctx = useMemo(
    () => ({
      settings,
      habits,
      habitLogs,
      mealLogs,
      waterLogs,
      sessions,
      cardioLogs,
      sleepLogs,
      measurements,
    }),
    [settings, habits, habitLogs, mealLogs, waterLogs, sessions, cardioLogs, sleepLogs, measurements]
  );

  const displayedKeys = useMemo(() => {
    if (view === 'week') return getWeekDateKeys(todayKey, 1);
    return getMonthCalendarDateKeys(year, month, 1);
  }, [view, year, month, todayKey]);

  const goPrevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const d = parseDateKey(getTodayKey());
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    setSelectedDateKey(getTodayKey());
  };

  useEffect(() => {
    if (!selectedDateKey) return;
    const existing = dailyNotes.find((n) => n.date === selectedDateKey);
    setNoteDraft(existing?.content ?? '');
  }, [selectedDateKey, dailyNotes]);

  const saveDailyNote = async () => {
    if (!selectedDateKey) return;
    await db.dailyNotes.put({
      id: selectedDateKey,
      date: selectedDateKey,
      content: noteDraft.trim(),
      updatedAt: new Date().toISOString(),
    });
    showToast(`Saved note for ${selectedDateKey}.`);
  };

  const selectedDayData = useMemo(
    () => (selectedDateKey ? buildCalendarDayData(selectedDateKey, ctx) : null),
    [selectedDateKey, ctx]
  );

  const selectedMeals = selectedDateKey ? mealLogs.filter((m) => m.date === selectedDateKey) : [];
  const selectedSessions = selectedDateKey ? sessions.filter((s) => s.date === selectedDateKey) : [];
  const selectedCardio = selectedDateKey ? cardioLogs.filter((c) => c.date === selectedDateKey) : [];
  const selectedSleep = selectedDateKey ? sleepLogs.find((s) => s.date === selectedDateKey) : undefined;
  const selectedMeasurement = selectedDateKey
    ? measurements.find((m) => m.date === selectedDateKey)
    : undefined;
  const selectedHabitLogs = selectedDateKey
    ? habitLogs.filter((h) => h.date === selectedDateKey)
    : [];

  const yearOptions = Array.from({ length: 11 }, (_, i) => todayDate.getFullYear() - 5 + i);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Calendar
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track habits across month, week, and year views or review full daily fitness summaries.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          {(
            [
              ['habits', 'Habit Calendar'],
              ['overview', 'Fitness Overview'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setMode(k)}
              className={cn(
                'px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer',
                mode === k
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              )}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {mode === 'habits' ? (
        <HabitCalendarView />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {(['month', 'week'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer',
                    view === v
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500'
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
            <button type="button" onClick={goToday} className={btnSecondaryClass}>
              Today
            </button>
          </div>

          {view === 'month' && (
            <div className="flex items-center justify-between gap-3 card-surface px-4 py-3">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2">
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className={cn(inputClass, 'w-auto font-semibold')}
                  aria-label="Select month"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className={cn(inputClass, 'w-auto font-semibold')}
                  aria-label="Select year"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}

          <div className="card-surface p-3 sm:p-5">
            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {displayedKeys.map((key) => {
                const dObj = parseDateKey(key);
                const inCurrentMonth = view === 'week' || dObj.getMonth() === month;
                const info = buildCalendarDayData(key, ctx);
                const isToday = key === todayKey;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDateKey(key)}
                    className={cn(
                      'min-h-[64px] sm:min-h-[82px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer',
                      inCurrentMonth
                        ? 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500/60'
                        : 'bg-slate-50/50 dark:bg-slate-900/30 border-transparent opacity-45',
                      isToday && 'ring-2 ring-blue-500 border-blue-500'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={cn(
                          'text-xs font-semibold tabular-nums',
                          isToday ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-200'
                        )}
                      >
                        {format(dObj, 'd')}
                      </span>
                      <span
                        className={cn('w-2.5 h-2.5 rounded-full shrink-0', STATUS_DOT[info.status])}
                        title={STATUS_LABEL[info.status]}
                      />
                    </div>

                    {info.hasAnyRecord && (
                      <div className="hidden sm:flex flex-wrap gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                        {info.gymCompleted && (
                          <span className="px-1 rounded bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300">
                            Gym
                          </span>
                        )}
                        {info.morningCompleted && (
                          <span className="px-1 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            AM
                          </span>
                        )}
                        {info.calories > 0 && (
                          <span className="tabular-nums">{info.calories}</span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
              {(['completed', 'partial', 'missed', 'rest', 'untracked', 'future'] as CalendarDayStatus[]).map(
                (s) => (
                  <div key={s} className="flex items-center gap-1.5">
                    <span className={cn('w-2.5 h-2.5 rounded-full', STATUS_DOT[s])} />
                    <span>{STATUS_LABEL[s]}</span>
                  </div>
                )
              )}
            </div>
          </div>

          <Modal
            open={Boolean(selectedDateKey)}
            onClose={() => setSelectedDateKey(null)}
            title={selectedDateKey ? formatDisplayDate(selectedDateKey) : ''}
            description={selectedDayData ? STATUS_LABEL[selectedDayData.status] : ''}
            maxWidthClass="max-w-2xl"
          >
            {selectedDayData && (
              <div className="space-y-4 text-sm">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                  <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500">
                    1. Nutrition &amp; Water
                  </h3>
                  <p className="tabular-nums">
                    Calories: <strong>{selectedDayData.calories}</strong> / {settings.calorieTarget} kcal ·
                    Protein: <strong>{selectedDayData.protein}g</strong> / {settings.proteinTargetG}g ·
                    Water: <strong>{selectedDayData.waterMl} ml</strong>
                  </p>
                  <p className="text-xs text-slate-500">{selectedMeals.length} meal entry(s) recorded</p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                  <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500">
                    2. Gym Workouts
                  </h3>
                  {selectedSessions.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {selectedDayData.isRestDay ? 'Scheduled rest day' : 'No gym workout recorded'}
                    </p>
                  ) : (
                    selectedSessions.map((s) => (
                      <p key={s.id}>
                        <strong>{s.title}</strong> — {s.status} ({s.durationMinutes} min)
                      </p>
                    ))
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                  <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500">
                    3. Morning Exercise
                  </h3>
                  {selectedCardio.length === 0 ? (
                    <p className="text-xs text-slate-500">No morning exercise recorded</p>
                  ) : (
                    selectedCardio.map((c) => (
                      <p key={c.id} className="capitalize">
                        <strong>{c.activityType}</strong> — {c.status} ({c.durationMinutes} min
                        {c.distanceKm !== undefined
                          ? `, ${formatDistance(c.distanceKm, settings.distanceUnit)}`
                          : ''}
                        )
                      </p>
                    ))
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                  <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500">
                    4. Habit Completion
                  </h3>
                  {selectedHabitLogs.length === 0 ? (
                    <p className="text-xs text-slate-500">No habit entries recorded</p>
                  ) : (
                    <ul className="space-y-0.5 text-xs">
                      {selectedHabitLogs.map((hl) => {
                        const h = habits.find((item) => item.id === hl.habitId);
                        return (
                          <li key={hl.id}>
                            {h?.name ?? 'Habit'}: <strong className="capitalize">{hl.status}</strong>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                  <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500">
                    5. Weight &amp; Measurements
                  </h3>
                  {selectedMeasurement ? (
                    <p className="tabular-nums">
                      Weight: <strong>{formatWeight(selectedMeasurement.weightKg, settings.weightUnit)}</strong>
                      {selectedMeasurement.waistCm !== undefined
                        ? ` · Waist: ${selectedMeasurement.waistCm} cm`
                        : ''}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500">No measurement recorded</p>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 space-y-1">
                  <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500">
                    6. Sleep &amp; Recovery
                  </h3>
                  {selectedSleep ? (
                    <p className="tabular-nums">
                      <strong>{formatMinutesToHours(selectedSleep.durationMinutes)}</strong> (
                      {selectedSleep.bedtime} → {selectedSleep.wakeTime}) · Quality {selectedSleep.quality}
                      /5 · Energy {selectedSleep.energy}/5
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500">No sleep entry recorded</p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className={labelClass}>7. Daily Notes</label>
                  <textarea
                    rows={3}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Write observations, energy, PRs, or reminders for this day..."
                    className={inputClass}
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void saveDailyNote()}
                      className={btnPrimaryClass}
                    >
                      <Save className="w-4 h-4" />
                      Save Note
                    </button>
                  </div>
                </div>
              </div>
            )}
          </Modal>
        </div>
      )}
    </div>
  );
}
