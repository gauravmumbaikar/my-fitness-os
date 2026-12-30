import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format } from 'date-fns';
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Flame,
  Palette,
  RotateCcw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../../database/db';
import { DEFAULT_CALENDAR_PREFS } from '../../database/defaults';
import type {
  CalendarIndicatorStyle,
  CalendarPreferences,
  HabitStatus,
} from '../../types';
import { useAppSettings } from '../../hooks/useAppSettings';
import {
  calculateHabitStats,
  computeFilteredHabitCalendarDay,
  getHabitLifecycleStatus,
  type HabitCalendarDayState,
} from '../../services/habitCalculations';
import {
  formatDisplayDate,
  formatShortDate,
  getMonthCalendarDateKeys,
  getMonthDateKeys,
  getTodayKey,
  getWeekDateKeys,
  isFutureDateKey,
  parseDateKey,
} from '../../utils/date';
import { cn, generateId, round } from '../../utils/cn';
import { Modal } from '../ui/Modal';
import { HabitIcon } from '../habits/HabitIcon';
import { useToast } from '../ui/ToastProvider';
import { btnPrimaryClass, btnSecondaryClass, inputClass, labelClass } from '../ui/FormClasses';

const FILTER_STORAGE_KEY = 'fitness-os-habit-cal-filters';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface PersistedFilters {
  selectedHabitIds: string[];
  categoryId: string;
  statusFilter: HabitStatus | 'all';
  rangeStart: string;
  rangeEnd: string;
  includeArchived: boolean;
}

const DEFAULT_FILTERS: PersistedFilters = {
  selectedHabitIds: [],
  categoryId: 'all',
  statusFilter: 'all',
  rangeStart: '',
  rangeEnd: '',
  includeArchived: false,
};

function loadSavedFilters(): PersistedFilters {
  try {
    const raw = localStorage.getItem(FILTER_STORAGE_KEY);
    if (!raw) return DEFAULT_FILTERS;
    return { ...DEFAULT_FILTERS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function HabitCalendarView() {
  const { settings, updateSettings } = useAppSettings();
  const { showToast } = useToast();
  const todayKey = getTodayKey();
  const todayDate = parseDateKey(todayKey);

  const [view, setView] = useState<'month' | 'week' | 'year'>('month');
  const [year, setYear] = useState(todayDate.getFullYear());
  const [month, setMonth] = useState(todayDate.getMonth());
  const [weekAnchor, setWeekAnchor] = useState(todayKey);
  const [filters, setFilters] = useState<PersistedFilters>(loadSavedFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const habits = useLiveQuery(() => db.habits.orderBy('sortOrder').toArray(), []) ?? [];
  const categories =
    useLiveQuery(() => db.habitCategories.orderBy('sortOrder').toArray(), []) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? [];

  const prefs: CalendarPreferences = {
    ...DEFAULT_CALENDAR_PREFS,
    ...(settings.calendarPrefs ?? {}),
  };

  useEffect(() => {
    try {
      localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filters));
    } catch {
      // ignore quota errors
    }
  }, [filters]);

  const filteredHabits = useMemo(() => {
    return habits.filter((h) => {
      const life = getHabitLifecycleStatus(h);
      if (!filters.includeArchived && life === 'archived') return false;
      if (filters.categoryId !== 'all' && (h.categoryId ?? 'cat-general') !== filters.categoryId) {
        return false;
      }
      if (filters.selectedHabitIds.length > 0 && !filters.selectedHabitIds.includes(h.id)) {
        return false;
      }
      return true;
    });
  }, [habits, filters]);

  const activeFilterCount =
    (filters.selectedHabitIds.length > 0 ? 1 : 0) +
    (filters.categoryId !== 'all' ? 1 : 0) +
    (filters.statusFilter !== 'all' ? 1 : 0) +
    (filters.rangeStart ? 1 : 0) +
    (filters.rangeEnd ? 1 : 0) +
    (filters.includeArchived ? 1 : 0);

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    showToast('Calendar filters cleared.', 'info');
  };

  const toggleHabitSelection = (habitId: string) => {
    setFilters((prev) => ({
      ...prev,
      selectedHabitIds: prev.selectedHabitIds.includes(habitId)
        ? prev.selectedHabitIds.filter((id) => id !== habitId)
        : [...prev.selectedHabitIds, habitId],
    }));
  };

  const stateColor = (state: HabitCalendarDayState): string => {
    if (state === 'completed') return prefs.completedColor;
    if (state === 'partial') return prefs.partialColor;
    if (state === 'missed') return prefs.missedColor;
    if (state === 'skipped') return prefs.skippedColor;
    if (state === 'rest') return prefs.restColor;
    return 'transparent';
  };

  const isInDateRange = (dateKey: string): boolean => {
    if (filters.rangeStart && dateKey < filters.rangeStart) return false;
    if (filters.rangeEnd && dateKey > filters.rangeEnd) return false;
    return true;
  };

  const displayedKeys = useMemo(() => {
    if (view === 'week') return getWeekDateKeys(weekAnchor, 1);
    return getMonthCalendarDateKeys(year, month, 1);
  }, [view, year, month, weekAnchor]);

  const shiftPeriod = (dir: -1 | 1) => {
    if (view === 'year') {
      setYear((y) => y + dir);
    } else if (view === 'week') {
      const d = parseDateKey(weekAnchor);
      d.setDate(d.getDate() + dir * 7);
      setWeekAnchor(format(d, 'yyyy-MM-dd'));
    } else {
      if (dir === -1 && month === 0) {
        setMonth(11);
        setYear((y) => y - 1);
      } else if (dir === 1 && month === 11) {
        setMonth(0);
        setYear((y) => y + 1);
      } else {
        setMonth((m) => m + dir);
      }
    }
  };

  const goToday = () => {
    const d = parseDateKey(todayKey);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    setWeekAnchor(todayKey);
    setSelectedDateKey(todayKey);
  };

  const updatePrefs = async (patch: Partial<CalendarPreferences>) => {
    await updateSettings({
      calendarPrefs: { ...prefs, ...patch },
    });
  };

  const setLogStatusForDate = async (habitId: string, dateKey: string, status: HabitStatus) => {
    if (isFutureDateKey(dateKey) && status === 'missed') {
      showToast('Future dates cannot be marked as missed.', 'info');
      return;
    }
    const existing = await db.habitLogs
      .where('[habitId+date]')
      .equals([habitId, dateKey])
      .first();
    const now = new Date().toISOString();
    if (existing) {
      if (existing.status === status) {
        await db.habitLogs.delete(existing.id);
      } else {
        await db.habitLogs.update(existing.id, { status, updatedAt: now });
      }
    } else {
      await db.habitLogs.add({
        id: generateId(),
        habitId,
        date: dateKey,
        status,
        updatedAt: now,
      });
    }
  };

  // Period trend chart (uses actual filtered logs)
  const trendData = useMemo(() => {
    const keys =
      view === 'year'
        ? Array.from({ length: 12 }, (_, mIdx) => {
            const mKeys = getMonthDateKeys(year, mIdx).filter(isInDateRange);
            let sumPct = 0;
            let activeDays = 0;
            for (const k of mKeys) {
              const info = computeFilteredHabitCalendarDay(
                k,
                filteredHabits,
                habitLogs,
                settings,
                filters.statusFilter
              );
              if (info.loggedCount > 0) {
                sumPct += info.completionPercent;
                activeDays += 1;
              }
            }
            return {
              label: SHORT_MONTHS[mIdx],
              completion: activeDays > 0 ? round(sumPct / activeDays, 0) : 0,
            };
          })
        : displayedKeys
            .filter((k) => (view === 'week' ? true : parseDateKey(k).getMonth() === month))
            .filter(isInDateRange)
            .map((k) => {
              const info = computeFilteredHabitCalendarDay(
                k,
                filteredHabits,
                habitLogs,
                settings,
                filters.statusFilter
              );
              return {
                label: formatShortDate(k),
                completion: info.completionPercent,
              };
            });
    return keys;
  }, [view, year, month, displayedKeys, filteredHabits, habitLogs, settings, filters.statusFilter, filters.rangeStart, filters.rangeEnd]);

  // Streaks for currently filtered habits
  const streakSummary = useMemo(() => {
    return filteredHabits.map((h) => ({
      habit: h,
      stats: calculateHabitStats(h, habitLogs, settings),
    }));
  }, [filteredHabits, habitLogs, settings]);

  const selectedDayInfo = useMemo(() => {
    if (!selectedDateKey) return null;
    return computeFilteredHabitCalendarDay(
      selectedDateKey,
      filteredHabits,
      habitLogs,
      settings,
      'all'
    );
  }, [selectedDateKey, filteredHabits, habitLogs, settings]);

  const renderIndicator = (state: HabitCalendarDayState, pct: number) => {
    const color = stateColor(state);
    if (state === 'future') return null;
    if (state === 'untracked') {
      return (
        <span className="w-2.5 h-2.5 rounded-full border border-dashed border-slate-300 dark:border-slate-700 shrink-0" />
      );
    }
    if (prefs.indicatorStyle === 'bar') {
      return (
        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1">
          <div
            className="h-full rounded-full"
            style={{ width: `${state === 'completed' ? 100 : Math.max(25, pct)}%`, backgroundColor: color }}
          />
        </div>
      );
    }
    if (prefs.indicatorStyle === 'ring') {
      return (
        <span
          className="w-3 h-3 rounded-full border-2 shrink-0"
          style={{ borderColor: color }}
        />
      );
    }
    if (prefs.indicatorStyle === 'badge') {
      return (
        <span
          className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full text-white capitalize"
          style={{ backgroundColor: color }}
        >
          {state === 'completed' ? 'Done' : state === 'partial' ? `${pct}%` : state}
        </span>
      );
    }
    return (
      <span
        className="w-2.5 h-2.5 rounded-full shrink-0"
        style={{ backgroundColor: color }}
      />
    );
  };

  const yearOptions = Array.from({ length: 11 }, (_, i) => todayDate.getFullYear() - 5 + i);

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(['month', 'week', 'year'] as const).map((v) => (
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((p) => !p)}
            className={cn(
              btnSecondaryClass,
              activeFilterCount > 0 && 'border-blue-500 text-blue-600 dark:text-blue-400'
            )}
          >
            <Filter className="w-4 h-4" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className={btnSecondaryClass}
              title="Reset all filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCustomize(true)}
            className={btnSecondaryClass}
          >
            <Palette className="w-4 h-4" />
            Colours
          </button>
          <button type="button" onClick={goToday} className={btnSecondaryClass}>
            Today
          </button>
        </div>
      </div>

      {/* Collapsible Multi-Filter Panel */}
      {showFilters && (
        <div className="card-surface p-4 space-y-4 animate-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className={labelClass}>Category</label>
              <select
                value={filters.categoryId}
                onChange={(e) => setFilters((p) => ({ ...p, categoryId: e.target.value }))}
                className={inputClass}
              >
                <option value="all">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Completion Status</label>
              <select
                value={filters.statusFilter}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, statusFilter: e.target.value as HabitStatus | 'all' }))
                }
                className={inputClass}
              >
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="partial">Partially completed</option>
                <option value="missed">Missed</option>
                <option value="skipped">Skipped</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>From Date</label>
              <input
                type="date"
                value={filters.rangeStart}
                onChange={(e) => setFilters((p) => ({ ...p, rangeStart: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>To Date</label>
              <input
                type="date"
                value={filters.rangeEnd}
                onChange={(e) => setFilters((p) => ({ ...p, rangeEnd: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Select Specific Habits ({filters.selectedHabitIds.length === 0 ? 'All' : filters.selectedHabitIds.length})
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.includeArchived}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, includeArchived: e.target.checked }))
                  }
                />
                Include archived
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {habits
                .filter((h) => filters.includeArchived || getHabitLifecycleStatus(h) !== 'archived')
                .filter(
                  (h) =>
                    filters.categoryId === 'all' ||
                    (h.categoryId ?? 'cat-general') === filters.categoryId
                )
                .map((h) => {
                  const selected = filters.selectedHabitIds.includes(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => toggleHabitSelection(h.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer transition-colors',
                        selected
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                      )}
                    >
                      <HabitIcon iconKey={h.icon} className="w-3 h-3" />
                      {h.name}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Period Navigation */}
      <div className="card-surface px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftPeriod(-1)}
          aria-label="Previous period"
          className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          {view === 'month' && (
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
          )}
          {view === 'week' && (
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Week of {formatDisplayDate(displayedKeys[0], 'MMM d, yyyy')}
            </span>
          )}
          {view !== 'week' && (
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
          )}
        </div>

        <button
          type="button"
          onClick={() => shiftPeriod(1)}
          aria-label="Next period"
          className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* MONTH & WEEK VIEW */}
      {view !== 'year' && (
        <div className="card-surface p-3 sm:p-5">
          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {displayedKeys.map((key) => {
              const dObj = parseDateKey(key);
              const inMonth = view === 'week' || dObj.getMonth() === month;
              const inRange = isInDateRange(key);
              const isToday = key === todayKey;
              const info = computeFilteredHabitCalendarDay(
                key,
                filteredHabits,
                habitLogs,
                settings,
                filters.statusFilter
              );

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDateKey(key)}
                  className={cn(
                    'min-h-[64px] sm:min-h-[84px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer',
                    inMonth && inRange
                      ? 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:border-blue-400'
                      : 'bg-slate-50/50 dark:bg-slate-900/30 border-transparent opacity-40',
                    isToday && 'ring-2 ring-blue-500 border-blue-500'
                  )}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span
                      className={cn(
                        'text-xs font-semibold tabular-nums',
                        isToday ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-200'
                      )}
                    >
                      {format(dObj, 'd')}
                    </span>
                    {prefs.indicatorStyle !== 'bar' &&
                      renderIndicator(info.state, info.completionPercent)}
                  </div>

                  {prefs.indicatorStyle === 'bar' && renderIndicator(info.state, info.completionPercent)}

                  <div className="w-full flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {prefs.showPercentage && info.loggedCount > 0 ? (
                      <span className="font-medium">{info.completionPercent}%</span>
                    ) : info.isRestDay && !info.isFuture && info.loggedCount === 0 ? (
                      <span className="hidden sm:inline">Rest</span>
                    ) : (
                      <span />
                    )}
                    {info.loggedCount > 0 && (
                      <span className="hidden sm:inline">
                        {info.completed}/{info.scheduledCount || info.loggedCount}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Customisable Legend */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
            {(
              [
                ['Completed', prefs.completedColor],
                ['Partial', prefs.partialColor],
                ['Missed', prefs.missedColor],
                ['Skipped', prefs.skippedColor],
                ['Rest day', prefs.restColor],
              ] as const
            ).map(([label, color]) => (
              <div key={label} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                <span>{label}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border border-dashed border-slate-300 dark:border-slate-600" />
              <span>No data</span>
            </div>
          </div>
        </div>
      )}

      {/* YEAR VIEW (12 mini heatmaps) */}
      {view === 'year' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SHORT_MONTHS.map((mName, mIdx) => {
            const mKeys = getMonthDateKeys(year, mIdx);
            return (
              <div key={mName} className="card-surface p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setMonth(mIdx);
                      setView('month');
                    }}
                    className="text-xs font-semibold text-slate-900 dark:text-white hover:text-blue-600 cursor-pointer"
                  >
                    {mName} {year}
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {mKeys.map((key) => {
                    const info = computeFilteredHabitCalendarDay(
                      key,
                      filteredHabits,
                      habitLogs,
                      settings,
                      filters.statusFilter
                    );
                    const inRange = isInDateRange(key);
                    const bg =
                      info.state === 'future' || info.state === 'untracked'
                        ? undefined
                        : stateColor(info.state);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedDateKey(key)}
                        title={`${key}: ${info.state}${info.loggedCount > 0 ? ` (${info.completionPercent}%)` : ''}`}
                        className={cn(
                          'aspect-square rounded-[4px] border border-slate-200/70 dark:border-slate-800 cursor-pointer transition-transform hover:scale-110',
                          !inRange && 'opacity-25',
                          !bg && 'bg-slate-100 dark:bg-slate-800/60'
                        )}
                        style={bg ? { backgroundColor: bg, borderColor: bg } : undefined}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Streaks & Completion Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-surface p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Completion Trend ({view === 'year' ? year : view === 'month' ? MONTH_NAMES[month] : 'Week'})
          </h3>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar
                  dataKey="completion"
                  name="Completion %"
                  fill={prefs.completedColor}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Habit-Specific Streaks ({streakSummary.length})
          </h3>
          {streakSummary.length === 0 ? (
            <p className="text-xs text-slate-500">No habits match your current filters.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto pr-1">
              {streakSummary.map(({ habit, stats }) => (
                <div key={habit.id} className="py-2 flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <HabitIcon iconKey={habit.icon} className="w-3.5 h-3.5 shrink-0" color={habit.color} />
                    <span className="font-medium truncate">{habit.name}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                      <Flame className="w-3 h-3" /> {stats.currentStreak}d
                    </span>
                    <span className="text-slate-500">Best {stats.longestStreak}d</span>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      {stats.completionRate}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* DATE DETAIL MODAL */}
      <Modal
        open={Boolean(selectedDateKey)}
        onClose={() => setSelectedDateKey(null)}
        title={selectedDateKey ? formatDisplayDate(selectedDateKey) : ''}
        description={
          selectedDayInfo
            ? selectedDayInfo.isFuture
              ? 'Future date — cannot be marked missed'
              : `${selectedDayInfo.completionPercent}% completion · ${selectedDayInfo.completed} completed, ${selectedDayInfo.partial} partial, ${selectedDayInfo.missed} missed, ${selectedDayInfo.skipped} skipped`
            : ''
        }
        maxWidthClass="max-w-xl"
      >
        {selectedDateKey && selectedDayInfo && (
          <div className="space-y-3">
            {selectedDayInfo.items.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                {selectedDayInfo.isRestDay
                  ? 'Scheduled rest day with no matching habits.'
                  : 'No habits scheduled or recorded for this date with the current filters.'}
              </p>
            ) : (
              selectedDayInfo.items.map(({ habit, status }) => (
                <div
                  key={habit.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <HabitIcon iconKey={habit.icon} className="w-4 h-4 shrink-0" color={habit.color} />
                      <span className="text-sm font-medium truncate">{habit.name}</span>
                    </div>
                    <span className="text-xs capitalize text-slate-500">
                      {status ?? (selectedDayInfo.isFuture ? 'Scheduled' : 'Unlogged')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['completed', 'Completed', prefs.completedColor],
                        ['partial', 'Partial', prefs.partialColor],
                        ['missed', 'Missed', prefs.missedColor],
                        ['skipped', 'Skipped', prefs.skippedColor],
                      ] as const
                    ).map(([s, lbl, hex]) => {
                      const active = status === s;
                      const disabled = selectedDayInfo.isFuture && s === 'missed';
                      return (
                        <button
                          key={s}
                          type="button"
                          disabled={disabled}
                          onClick={() => void setLogStatusForDate(habit.id, selectedDateKey, s)}
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                            active
                              ? 'text-white border-transparent'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          )}
                          style={active ? { backgroundColor: hex } : undefined}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>

      {/* CUSTOMISE COLOURS & INDICATORS MODAL */}
      <Modal
        open={showCustomize}
        onClose={() => setShowCustomize(false)}
        title="Customise Calendar Colours & Indicators"
        description="Preferences are saved locally and included in your JSON backup."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ['completedColor', 'Completed'],
                ['partialColor', 'Partially completed'],
                ['missedColor', 'Missed'],
                ['skippedColor', 'Skipped'],
                ['restColor', 'Rest day'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <span className="text-xs font-medium">{label}</span>
                <input
                  type="color"
                  value={prefs[key]}
                  onChange={(e) => void updatePrefs({ [key]: e.target.value })}
                  className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                  aria-label={`${label} colour`}
                />
              </div>
            ))}
          </div>

          <div>
            <label className={labelClass}>Indicator Style</label>
            <div className="grid grid-cols-4 gap-2">
              {(['dot', 'bar', 'ring', 'badge'] as CalendarIndicatorStyle[]).map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => void updatePrefs({ indicatorStyle: style })}
                  className={cn(
                    'py-2 rounded-xl text-xs font-medium border capitalize cursor-pointer',
                    prefs.indicatorStyle === style
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  )}
                >
                  {style}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.showPercentage}
              onChange={(e) => void updatePrefs({ showPercentage: e.target.checked })}
            />
            Show daily completion percentage on dates
          </label>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => void updatePrefs(DEFAULT_CALENDAR_PREFS)}
              className={btnSecondaryClass}
            >
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={() => setShowCustomize(false)}
              className={btnPrimaryClass}
            >
              Done
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
