import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  Calendar,
  Edit2,
  Flame,
  FolderPlus,
  Moon,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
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
import { db } from '../database/db';
import {
  DAY_LABELS,
  type DayOfWeek,
  type Habit,
  type HabitCategory,
  type HabitFrequency,
  type HabitLifecycleStatus,
  type HabitStatus,
} from '../types';
import { useAppSettings } from '../hooks/useAppSettings';
import {
  calculateHabitStats,
  computeDailyHabitSummary,
  formatHabitFrequencyLabel,
  getHabitLifecycleStatus,
  isHabitScheduledOnDate,
} from '../services/habitCalculations';
import {
  calculateSleepDurationMinutes,
  formatMinutesToHours,
  formatShortDate,
  getLastNDaysKeys,
  getTodayKey,
  isFutureDateKey,
} from '../utils/date';
import { cn, generateId, round } from '../utils/cn';
import { DateNavigator } from '../components/ui/DateNavigator';
import { ProgressBar } from '../components/ui/ProgressBar';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/ToastProvider';
import {
  HABIT_COLOR_PRESETS,
  HABIT_ICON_OPTIONS,
  HabitIcon,
} from '../components/habits/HabitIcon';
import {
  btnPrimaryClass,
  btnSecondaryClass,
  inputClass,
  labelClass,
} from '../components/ui/FormClasses';

type HabitsTab = 'habits' | 'categories' | 'sleep';

export function HabitsPage() {
  const { settings } = useAppSettings();
  const { showToast } = useToast();
  const [tab, setTab] = useState<HabitsTab>('habits');
  const [dateKey, setDateKey] = useState(getTodayKey());

  const habits = useLiveQuery(() => db.habits.orderBy('sortOrder').toArray(), []) ?? [];
  const categories =
    useLiveQuery(() => db.habitCategories.orderBy('sortOrder').toArray(), []) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? [];
  const sleepLogs = useLiveQuery(() => db.sleepLogs.orderBy('date').reverse().toArray(), []) ?? [];

  const isFuture = isFutureDateKey(dateKey);

  // Filters on Habits list
  const [statusFilter, setStatusFilter] = useState<HabitLifecycleStatus | 'all'>('active');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Habit modal
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [habitForm, setHabitForm] = useState({
    name: '',
    description: '',
    categoryId: 'cat-general',
    icon: 'check',
    color: '#2563eb',
    frequency: 'daily' as HabitFrequency,
    specificDays: [1, 2, 3, 4, 5] as DayOfWeek[],
    weeklyTarget: '5',
    intervalDays: '2',
    dailyTargetLabel: '',
    startDate: getTodayKey(),
    endDate: '',
    status: 'active' as HabitLifecycleStatus,
  });

  // Category modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<HabitCategory | null>(null);
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
    color: '#2563eb',
  });

  // Sleep form state for selected date
  const existingSleep = sleepLogs.find((s) => s.date === dateKey);
  const [sleepModalOpen, setSleepModalOpen] = useState(false);
  const [sleepForm, setSleepForm] = useState({
    bedtime: '23:00',
    wakeTime: '07:00',
    quality: '4',
    energy: '4',
    soreness: '2',
    notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'habit' | 'category' | 'sleep';
    id: string;
    label: string;
    warning?: string;
  } | null>(null);

  const weekKeys = useMemo(() => getLastNDaysKeys(7, dateKey), [dateKey]);
  const monthKeys = useMemo(() => getLastNDaysKeys(30, dateKey), [dateKey]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, HabitCategory>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const dailySummary = useMemo(
    () => computeDailyHabitSummary(habits, habitLogs, dateKey, settings),
    [habits, habitLogs, dateKey, settings]
  );

  const weeklyAvg = useMemo(() => {
    const active = habits.filter((h) => getHabitLifecycleStatus(h) === 'active');
    if (active.length === 0) return 0;
    const rates = active.map(
      (h) => calculateHabitStats(h, habitLogs, settings, weekKeys).completionRate
    );
    return round(rates.reduce((a, b) => a + b, 0) / rates.length, 0);
  }, [habits, habitLogs, settings, weekKeys]);

  const monthlyAvg = useMemo(() => {
    const active = habits.filter((h) => getHabitLifecycleStatus(h) === 'active');
    if (active.length === 0) return 0;
    const rates = active.map(
      (h) => calculateHabitStats(h, habitLogs, settings, monthKeys).completionRate
    );
    return round(rates.reduce((a, b) => a + b, 0) / rates.length, 0);
  }, [habits, habitLogs, settings, monthKeys]);

  const filteredHabits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return habits.filter((h) => {
      const lifecycle = getHabitLifecycleStatus(h);
      if (statusFilter !== 'all' && lifecycle !== statusFilter) return false;
      if (categoryFilter !== 'all' && (h.categoryId ?? 'cat-general') !== categoryFilter) {
        return false;
      }
      if (
        q &&
        !h.name.toLowerCase().includes(q) &&
        !(h.description ?? '').toLowerCase().includes(q) &&
        !(h.dailyTargetLabel ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [habits, statusFilter, categoryFilter, searchQuery]);

  const setHabitLogStatus = async (habitId: string, status: HabitStatus) => {
    if (isFuture && status === 'missed') {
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
        return;
      }
      await db.habitLogs.update(existing.id, { status, updatedAt: now });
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

  const openNewHabitModal = () => {
    setEditingHabit(null);
    const defaultCat = categories.find((c) => !c.archived)?.id ?? 'cat-general';
    setHabitForm({
      name: '',
      description: '',
      categoryId: defaultCat,
      icon: 'check',
      color: '#2563eb',
      frequency: 'daily',
      specificDays: [1, 2, 3, 4, 5],
      weeklyTarget: '5',
      intervalDays: '2',
      dailyTargetLabel: '',
      startDate: dateKey,
      endDate: '',
      status: 'active',
    });
    setHabitModalOpen(true);
  };

  const openEditHabitModal = (habit: Habit) => {
    setEditingHabit(habit);
    setHabitForm({
      name: habit.name,
      description: habit.description ?? '',
      categoryId: habit.categoryId ?? 'cat-general',
      icon: habit.icon ?? 'check',
      color: habit.color ?? categoryMap.get(habit.categoryId ?? '')?.color ?? '#2563eb',
      frequency: habit.frequency,
      specificDays: habit.specificDays ?? [1, 2, 3, 4, 5],
      weeklyTarget: String(habit.weeklyTarget ?? 5),
      intervalDays: String(habit.intervalDays ?? 2),
      dailyTargetLabel: habit.dailyTargetLabel ?? '',
      startDate: habit.startDate ?? '',
      endDate: habit.endDate ?? '',
      status: getHabitLifecycleStatus(habit),
    });
    setHabitModalOpen(true);
  };

  const handleSaveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitForm.name.trim()) {
      showToast('Habit name is required.', 'error');
      return;
    }
    if (habitForm.frequency === 'specific_days' && habitForm.specificDays.length === 0) {
      showToast('Select at least one weekday.', 'error');
      return;
    }
    if (habitForm.endDate && habitForm.startDate && habitForm.endDate < habitForm.startDate) {
      showToast('End date cannot be earlier than start date.', 'error');
      return;
    }

    const now = new Date().toISOString();
    const today = getTodayKey();
    const common = {
      name: habitForm.name.trim(),
      description: habitForm.description.trim() || undefined,
      categoryId: habitForm.categoryId || 'cat-general',
      icon: habitForm.icon || 'check',
      color: habitForm.color || '#2563eb',
      frequency: habitForm.frequency,
      specificDays: habitForm.frequency === 'specific_days' ? [...habitForm.specificDays].sort() : undefined,
      weeklyTarget:
        habitForm.frequency === 'weekly' ? Math.max(1, Math.min(7, Number(habitForm.weeklyTarget) || 1)) : undefined,
      intervalDays:
        habitForm.frequency === 'custom_interval' ? Math.max(1, Number(habitForm.intervalDays) || 1) : undefined,
      dailyTargetLabel: habitForm.dailyTargetLabel.trim() || undefined,
      startDate: habitForm.startDate || undefined,
      endDate: habitForm.endDate || undefined,
      status: habitForm.status,
      active: habitForm.status === 'active',
      updatedAt: now,
    };

    if (editingHabit) {
      const scheduleChanged =
        editingHabit.frequency !== common.frequency ||
        JSON.stringify(editingHabit.specificDays ?? []) !== JSON.stringify(common.specificDays ?? []) ||
        editingHabit.intervalDays !== common.intervalDays ||
        editingHabit.startDate !== common.startDate ||
        editingHabit.endDate !== common.endDate;

      // Never touch habitLogs — historical records remain completely intact!
      await db.habits.update(editingHabit.id, {
        ...common,
        ...(scheduleChanged ? { scheduleUpdatedAt: today } : {}),
      });
      showToast(
        scheduleChanged
          ? 'Habit updated. Historical logs preserved.'
          : 'Habit updated.'
      );
    } else {
      await db.habits.add({
        id: generateId(),
        ...common,
        isDefault: false,
        sortOrder: habits.length + 1,
        createdAt: now,
      });
      showToast('Custom habit created.');
    }
    setHabitModalOpen(false);
  };

  const updateHabitLifecycle = async (habit: Habit, status: HabitLifecycleStatus) => {
    await db.habits.update(habit.id, {
      status,
      active: status === 'active',
      updatedAt: new Date().toISOString(),
    });
    const labels: Record<HabitLifecycleStatus, string> = {
      active: 'restored / activated',
      paused: 'paused',
      archived: 'archived (history preserved)',
    };
    showToast(`"${habit.name}" ${labels[status]}.`);
  };

  const openNewCategoryModal = () => {
    setEditingCategory(null);
    setCategoryForm({ name: '', description: '', color: '#2563eb' });
    setCategoryModalOpen(true);
  };

  const openEditCategoryModal = (cat: HabitCategory) => {
    setEditingCategory(cat);
    setCategoryForm({
      name: cat.name,
      description: cat.description ?? '',
      color: cat.color,
    });
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) {
      showToast('Category name is required.', 'error');
      return;
    }
    if (editingCategory) {
      await db.habitCategories.update(editingCategory.id, {
        name: categoryForm.name.trim(),
        description: categoryForm.description.trim() || undefined,
        color: categoryForm.color,
      });
      showToast('Category updated.');
    } else {
      await db.habitCategories.add({
        id: generateId(),
        name: categoryForm.name.trim(),
        description: categoryForm.description.trim() || undefined,
        color: categoryForm.color,
        isDefault: false,
        archived: false,
        sortOrder: categories.length + 1,
        createdAt: new Date().toISOString(),
      });
      showToast('Custom category created.');
    }
    setCategoryModalOpen(false);
  };

  const openSleepModal = () => {
    setSleepForm({
      bedtime: existingSleep?.bedtime ?? '23:00',
      wakeTime: existingSleep?.wakeTime ?? '07:00',
      quality: String(existingSleep?.quality ?? 4),
      energy: String(existingSleep?.energy ?? 4),
      soreness: String(existingSleep?.soreness ?? 2),
      notes: existingSleep?.notes ?? '',
    });
    setSleepModalOpen(true);
  };

  const handleSaveSleep = async (e: React.FormEvent) => {
    e.preventDefault();
    const durationMinutes = calculateSleepDurationMinutes(sleepForm.bedtime, sleepForm.wakeTime);
    const now = new Date().toISOString();
    const payload = {
      date: dateKey,
      bedtime: sleepForm.bedtime,
      wakeTime: sleepForm.wakeTime,
      durationMinutes,
      quality: Number(sleepForm.quality),
      energy: Number(sleepForm.energy),
      soreness: Number(sleepForm.soreness),
      notes: sleepForm.notes.trim() || undefined,
      updatedAt: now,
    };
    if (existingSleep) {
      await db.sleepLogs.update(existingSleep.id, payload);
      showToast(`Sleep updated (${formatMinutesToHours(durationMinutes)}).`);
    } else {
      await db.sleepLogs.add({ id: generateId(), createdAt: now, ...payload });
      showToast(`Sleep logged (${formatMinutesToHours(durationMinutes)}).`);
    }
    setSleepModalOpen(false);
  };

  const sleepAverages = useMemo(() => {
    const weekSet = new Set(getLastNDaysKeys(7, dateKey));
    const monthSet = new Set(getLastNDaysKeys(30, dateKey));
    const wLogs = sleepLogs.filter((s) => weekSet.has(s.date));
    const mLogs = sleepLogs.filter((s) => monthSet.has(s.date));
    return {
      weekAvgMin: wLogs.length
        ? Math.round(wLogs.reduce((a, b) => a + b.durationMinutes, 0) / wLogs.length)
        : 0,
      monthAvgMin: mLogs.length
        ? Math.round(mLogs.reduce((a, b) => a + b.durationMinutes, 0) / mLogs.length)
        : 0,
      weekQuality: wLogs.length
        ? round(wLogs.reduce((a, b) => a + b.quality, 0) / wLogs.length, 1)
        : 0,
    };
  }, [sleepLogs, dateKey]);

  const sleepChartData = useMemo(
    () =>
      getLastNDaysKeys(14, dateKey).map((k) => {
        const s = sleepLogs.find((item) => item.date === k);
        return {
          date: formatShortDate(k),
          hours: s ? round(s.durationMinutes / 60, 1) : 0,
        };
      }),
    [sleepLogs, dateKey]
  );

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'habit') {
      await db.habitLogs.where('habitId').equals(deleteTarget.id).delete();
      await db.habits.delete(deleteTarget.id);
    }
    if (deleteTarget.type === 'category') {
      // Reassign habits safely to General instead of silently deleting them
      await db.habits.where('categoryId').equals(deleteTarget.id).modify({
        categoryId: 'cat-general',
      });
      await db.habitCategories.delete(deleteTarget.id);
    }
    if (deleteTarget.type === 'sleep') await db.sleepLogs.delete(deleteTarget.id);
    showToast(`Deleted ${deleteTarget.label}.`);
    setDeleteTarget(null);
  };

  const countsByStatus = useMemo(() => {
    let active = 0;
    let paused = 0;
    let archived = 0;
    for (const h of habits) {
      const s = getHabitLifecycleStatus(h);
      if (s === 'active') active += 1;
      else if (s === 'paused') paused += 1;
      else archived += 1;
    }
    return { active, paused, archived, all: habits.length };
  }, [habits]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Habits &amp; Sleep
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create custom habits, organise categories, track streaks, and log sleep recovery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/calendar" className={btnSecondaryClass}>
            <Calendar className="w-4 h-4" />
            Habit Calendar
          </Link>
          <DateNavigator dateKey={dateKey} onChange={setDateKey} />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar w-fit max-w-full">
        {(
          [
            ['habits', `Habits (${countsByStatus.active})`],
            ['categories', `Categories (${categories.length})`],
            ['sleep', 'Sleep & Recovery'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer',
              tab === key
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'habits' && (
        <div className="space-y-5">
          {/* Summary cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Daily Completion</p>
              <p className="text-xl font-bold mt-1 tabular-nums text-slate-900 dark:text-white">
                {dailySummary.completionPercent}%
              </p>
              <ProgressBar
                value={dailySummary.completionPercent}
                max={100}
                colorClass="bg-emerald-500"
                className="mt-2"
              />
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Completed / Scheduled</p>
              <p className="text-xl font-bold mt-1 tabular-nums text-slate-900 dark:text-white">
                {dailySummary.completed}{' '}
                <span className="text-sm font-normal text-slate-400">
                  / {dailySummary.totalScheduled}
                </span>
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">7-Day Average</p>
              <p className="text-xl font-bold mt-1 tabular-nums text-slate-900 dark:text-white">
                {weeklyAvg}%
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">30-Day Average</p>
              <p className="text-xl font-bold mt-1 tabular-nums text-slate-900 dark:text-white">
                {monthlyAvg}%
              </p>
            </div>
          </div>

          {/* Search, Filters & Add Button */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search habits..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={cn(inputClass, 'pl-9')}
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={cn(inputClass, 'w-auto')}
                aria-label="Filter by category"
              >
                <option value="all">All categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" onClick={openNewHabitModal} className={btnPrimaryClass}>
              <Plus className="w-4 h-4" />
              New Custom Habit
            </button>
          </div>

          {/* Lifecycle Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['active', `Active (${countsByStatus.active})`],
                ['paused', `Paused (${countsByStatus.paused})`],
                ['archived', `Archived (${countsByStatus.archived})`],
                ['all', `All (${countsByStatus.all})`],
              ] as const
            ).map(([status, label]) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cn(
                  'px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer',
                  statusFilter === status
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredHabits.length === 0 ? (
            <EmptyState
              icon={<Plus className="w-5 h-5" />}
              title="No habits match this filter"
              description="Try changing your filters or create a new custom habit."
              action={
                <button type="button" onClick={openNewHabitModal} className={btnPrimaryClass}>
                  <Plus className="w-4 h-4" />
                  Create Habit
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredHabits.map((habit) => {
                const lifecycle = getHabitLifecycleStatus(habit);
                const cat = categoryMap.get(habit.categoryId ?? 'cat-general');
                const scheduled = isHabitScheduledOnDate(habit, dateKey, settings);
                const log = habitLogs.find((l) => l.habitId === habit.id && l.date === dateKey);
                const logCount = habitLogs.filter((l) => l.habitId === habit.id).length;
                const stats = calculateHabitStats(habit, habitLogs, settings, monthKeys);
                const accent = habit.color || cat?.color || '#2563eb';

                return (
                  <div
                    key={habit.id}
                    className={cn(
                      'card-surface p-4 flex flex-col gap-3',
                      lifecycle !== 'active' && 'opacity-75'
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                          style={{ backgroundColor: `${accent}18` }}
                        >
                          <HabitIcon iconKey={habit.icon} className="w-4 h-4" color={accent} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                              {habit.name}
                            </h3>
                            {cat && (
                              <span
                                className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: `${cat.color}18`,
                                  color: cat.color,
                                }}
                              >
                                {cat.name}
                              </span>
                            )}
                            {lifecycle === 'paused' && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
                                Paused
                              </span>
                            )}
                            {lifecycle === 'archived' && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                Archived
                              </span>
                            )}
                            {lifecycle === 'active' && !scheduled && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                                Not scheduled today
                              </span>
                            )}
                          </div>
                          {habit.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {habit.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <span>{formatHabitFrequencyLabel(habit)}</span>
                            {habit.dailyTargetLabel && (
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                Target: {habit.dailyTargetLabel}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                              <Flame className="w-3.5 h-3.5" />
                              {stats.currentStreak}d streak
                            </span>
                            <span>Best: {stats.longestStreak}d</span>
                            <span>30d: {stats.completionRate}%</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditHabitModal(habit)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                          aria-label={`Edit ${habit.name}`}
                          title="Edit habit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {lifecycle === 'active' ? (
                          <button
                            type="button"
                            onClick={() => void updateHabitLifecycle(habit, 'paused')}
                            className="p-1.5 text-slate-400 hover:text-amber-600 cursor-pointer"
                            aria-label={`Pause ${habit.name}`}
                            title="Pause habit"
                          >
                            <Pause className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void updateHabitLifecycle(habit, 'active')}
                            className="p-1.5 text-slate-400 hover:text-emerald-600 cursor-pointer"
                            aria-label={`Restore ${habit.name}`}
                            title="Activate / Restore"
                          >
                            {lifecycle === 'archived' ? (
                              <ArchiveRestore className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        {lifecycle !== 'archived' && (
                          <button
                            type="button"
                            onClick={() => void updateHabitLifecycle(habit, 'archived')}
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            aria-label={`Archive ${habit.name}`}
                            title="Archive (preserves history)"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              type: 'habit',
                              id: habit.id,
                              label: habit.name,
                              warning:
                                logCount > 0
                                  ? `Warning: This habit has ${logCount} historical log record(s). Deleting permanently removes them. Consider archiving instead to preserve history.`
                                  : undefined,
                            })
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label={`Delete ${habit.name}`}
                          title="Delete permanently"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {lifecycle === 'active' && scheduled && (
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            ['completed', 'Completed', 'bg-emerald-600 text-white border-emerald-600'],
                            ['partial', 'Partial', 'bg-amber-500 text-white border-amber-500'],
                            ['missed', 'Missed', 'bg-rose-600 text-white border-rose-600'],
                            ['skipped', 'Skipped', 'bg-slate-600 text-white border-slate-600'],
                          ] as const
                        ).map(([status, label, activeClass]) => {
                          const disabled = isFuture && status === 'missed';
                          const isSelected = log?.status === status;
                          return (
                            <button
                              key={status}
                              type="button"
                              disabled={disabled}
                              onClick={() => void setHabitLogStatus(habit.id, status)}
                              className={cn(
                                'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                                isSelected
                                  ? activeClass
                                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                              )}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CATEGORIES TAB */}
      {tab === 'categories' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create, edit, or remove custom categories to organise habits and filter your Habit Calendar.
            </p>
            <button type="button" onClick={openNewCategoryModal} className={btnPrimaryClass}>
              <FolderPlus className="w-4 h-4" />
              New Category
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map((cat) => {
              const linkedCount = habits.filter((h) => (h.categoryId ?? 'cat-general') === cat.id).length;
              return (
                <div key={cat.id} className="card-surface p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex items-start gap-3">
                    <span
                      className="w-4 h-4 rounded-full shrink-0 mt-0.5"
                      style={{ backgroundColor: cat.color }}
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {cat.name}
                      </h3>
                      {cat.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {cat.description}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400 mt-1">
                        {linkedCount} habit{linkedCount === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditCategoryModal(cat)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                      aria-label={`Edit ${cat.name}`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {cat.id !== 'cat-general' && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'category',
                            id: cat.id,
                            label: cat.name,
                            warning:
                              linkedCount > 0
                                ? `${linkedCount} habit(s) currently use this category. Deleting it will safely reassign those habits to "General" without deleting any history.`
                                : undefined,
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SLEEP & RECOVERY TAB */}
      {tab === 'sleep' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Selected Night</p>
              <p className="text-xl font-bold mt-1 tabular-nums text-slate-900 dark:text-white">
                {existingSleep ? formatMinutesToHours(existingSleep.durationMinutes) : '—'}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Target: {formatMinutesToHours(settings.sleepTargetMinutes)}
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">7-Day Avg</p>
              <p className="text-xl font-bold mt-1 tabular-nums text-slate-900 dark:text-white">
                {sleepAverages.weekAvgMin ? formatMinutesToHours(sleepAverages.weekAvgMin) : '—'}
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">30-Day Avg</p>
              <p className="text-xl font-bold mt-1 tabular-nums text-slate-900 dark:text-white">
                {sleepAverages.monthAvgMin ? formatMinutesToHours(sleepAverages.monthAvgMin) : '—'}
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Avg Quality (7d)</p>
              <p className="text-xl font-bold mt-1 tabular-nums text-slate-900 dark:text-white">
                {sleepAverages.weekQuality ? `${sleepAverages.weekQuality}/5` : '—'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Manual rating</p>
            </div>
          </div>

          <div className="flex justify-between items-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All quality, energy, and soreness ratings are entered manually.
            </p>
            <button type="button" onClick={openSleepModal} className={btnPrimaryClass}>
              <Moon className="w-4 h-4" />
              {existingSleep ? 'Edit Sleep Log' : 'Log Sleep'}
            </button>
          </div>

          <div className="card-surface p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Sleep Duration (Last 14 Days)
            </h3>
            {sleepLogs.length === 0 ? (
              <EmptyState
                icon={<Moon className="w-5 h-5" />}
                title="No sleep entries recorded yet"
                description="Log bedtime and wake-up time to track sleep duration trends across midnight."
              />
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sleepChartData}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="hours" name="Hours" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {sleepLogs.length > 0 && (
            <div className="card-surface p-4 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Entries</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {sleepLogs.slice(0, 14).map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-xs sm:text-sm">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {s.date} · {formatMinutesToHours(s.durationMinutes)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {s.bedtime} → {s.wakeTime} · Quality {s.quality}/5 · Energy {s.energy}/5 · Soreness {s.soreness}/5
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          type: 'sleep',
                          id: s.id,
                          label: `sleep entry from ${s.date}`,
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT HABIT MODAL */}
      <Modal
        open={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        title={editingHabit ? 'Edit Habit' : 'Create Custom Habit'}
        description="Editing a habit or schedule never alters historical completion logs."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveHabit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className={labelClass}>Habit Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. 10,000 steps"
                value={habitForm.name}
                onChange={(e) => setHabitForm((p) => ({ ...p, name: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Description (optional)</label>
              <input
                type="text"
                placeholder="Short note or reminder"
                value={habitForm.description}
                onChange={(e) => setHabitForm((p) => ({ ...p, description: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Category</label>
              <select
                value={habitForm.categoryId}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  const catColor = categoryMap.get(nextCat)?.color;
                  setHabitForm((p) => ({
                    ...p,
                    categoryId: nextCat,
                    color: catColor ?? p.color,
                  }));
                }}
                className={inputClass}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Optional Target Label</label>
              <input
                type="text"
                placeholder="e.g. 30 min, 3 L, 20 pages"
                value={habitForm.dailyTargetLabel}
                onChange={(e) => setHabitForm((p) => ({ ...p, dailyTargetLabel: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          {/* Icon Picker */}
          <div>
            <label className={labelClass}>Icon</label>
            <div className="flex flex-wrap gap-1.5">
              {HABIT_ICON_OPTIONS.map((opt) => {
                const selected = habitForm.icon === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.label}
                    onClick={() => setHabitForm((p) => ({ ...p, icon: opt.key }))}
                    className={cn(
                      'w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer',
                      selected
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-500/20 text-blue-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                    )}
                  >
                    <opt.Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Accent Color */}
          <div>
            <label className={labelClass}>Colour</label>
            <div className="flex flex-wrap items-center gap-2">
              {HABIT_COLOR_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setHabitForm((p) => ({ ...p, color: hex }))}
                  aria-label={`Select color ${hex}`}
                  className={cn(
                    'w-6 h-6 rounded-full border-2 cursor-pointer transition-transform',
                    habitForm.color === hex
                      ? 'scale-110 border-slate-900 dark:border-white'
                      : 'border-transparent'
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                value={habitForm.color}
                onChange={(e) => setHabitForm((p) => ({ ...p, color: e.target.value }))}
                className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                aria-label="Custom colour"
              />
            </div>
          </div>

          {/* Frequency & Schedule */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Frequency</label>
              <select
                value={habitForm.frequency}
                onChange={(e) =>
                  setHabitForm((p) => ({ ...p, frequency: e.target.value as HabitFrequency }))
                }
                className={inputClass}
              >
                <option value="daily">Daily</option>
                <option value="specific_days">Selected weekdays</option>
                <option value="weekly">Weekly target</option>
                <option value="custom_interval">Custom schedule (every N days)</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Lifecycle Status</label>
              <select
                value={habitForm.status}
                onChange={(e) =>
                  setHabitForm((p) => ({
                    ...p,
                    status: e.target.value as HabitLifecycleStatus,
                  }))
                }
                className={inputClass}
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          {habitForm.frequency === 'weekly' && (
            <div>
              <label className={labelClass}>Times per week</label>
              <input
                type="number"
                min="1"
                max="7"
                value={habitForm.weeklyTarget}
                onChange={(e) => setHabitForm((p) => ({ ...p, weeklyTarget: e.target.value }))}
                className={inputClass}
              />
            </div>
          )}

          {habitForm.frequency === 'custom_interval' && (
            <div>
              <label className={labelClass}>Repeat every N days</label>
              <input
                type="number"
                min="1"
                max="90"
                value={habitForm.intervalDays}
                onChange={(e) => setHabitForm((p) => ({ ...p, intervalDays: e.target.value }))}
                className={inputClass}
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Anchored to the start date below (e.g. every 2 days = alternate days).
              </p>
            </div>
          )}

          {habitForm.frequency === 'specific_days' && (
            <div>
              <label className={labelClass}>Select Weekdays</label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_LABELS.map((lbl, idx) => {
                  const day = idx as DayOfWeek;
                  const active = habitForm.specificDays.includes(day);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() =>
                        setHabitForm((p) => ({
                          ...p,
                          specificDays: active
                            ? p.specificDays.filter((d) => d !== day)
                            : [...p.specificDays, day],
                        }))
                      }
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer',
                        active
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      )}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Start Date</label>
              <input
                type="date"
                value={habitForm.startDate}
                onChange={(e) => setHabitForm((p) => ({ ...p, startDate: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>End Date (optional)</label>
              <input
                type="date"
                value={habitForm.endDate}
                onChange={(e) => setHabitForm((p) => ({ ...p, endDate: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setHabitModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              {editingHabit ? 'Save Changes' : 'Create Habit'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CREATE / EDIT CATEGORY MODAL */}
      <Modal
        open={categoryModalOpen}
        onClose={() => setCategoryModalOpen(false)}
        title={editingCategory ? 'Edit Habit Category' : 'New Habit Category'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div>
            <label className={labelClass}>Category Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Mindfulness"
              value={categoryForm.name}
              onChange={(e) => setCategoryForm((p) => ({ ...p, name: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Description (optional)</label>
            <input
              type="text"
              value={categoryForm.description}
              onChange={(e) => setCategoryForm((p) => ({ ...p, description: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Colour</label>
            <div className="flex flex-wrap items-center gap-2">
              {HABIT_COLOR_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setCategoryForm((p) => ({ ...p, color: hex }))}
                  className={cn(
                    'w-6 h-6 rounded-full border-2 cursor-pointer',
                    categoryForm.color === hex
                      ? 'scale-110 border-slate-900 dark:border-white'
                      : 'border-transparent'
                  )}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                value={categoryForm.color}
                onChange={(e) => setCategoryForm((p) => ({ ...p, color: e.target.value }))}
                className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCategoryModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              {editingCategory ? 'Save Category' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>

      {/* SLEEP MODAL */}
      <Modal
        open={sleepModalOpen}
        onClose={() => setSleepModalOpen(false)}
        title={`Log Sleep (${dateKey})`}
        description="Duration is calculated automatically across midnight."
      >
        <form onSubmit={handleSaveSleep} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Bedtime</label>
              <input
                type="time"
                required
                value={sleepForm.bedtime}
                onChange={(e) => setSleepForm((p) => ({ ...p, bedtime: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Wake-up Time</label>
              <input
                type="time"
                required
                value={sleepForm.wakeTime}
                onChange={(e) => setSleepForm((p) => ({ ...p, wakeTime: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Calculated duration:{' '}
            {formatMinutesToHours(
              calculateSleepDurationMinutes(sleepForm.bedtime, sleepForm.wakeTime)
            )}
          </p>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Quality (1–5)</label>
              <select
                value={sleepForm.quality}
                onChange={(e) => setSleepForm((p) => ({ ...p, quality: e.target.value }))}
                className={inputClass}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Energy (1–5)</label>
              <select
                value={sleepForm.energy}
                onChange={(e) => setSleepForm((p) => ({ ...p, energy: e.target.value }))}
                className={inputClass}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Soreness (1–5)</label>
              <select
                value={sleepForm.soreness}
                onChange={(e) => setSleepForm((p) => ({ ...p, soreness: e.target.value }))}
                className={inputClass}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Recovery Notes</label>
            <textarea
              rows={2}
              value={sleepForm.notes}
              onChange={(e) => setSleepForm((p) => ({ ...p, notes: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSleepModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save Sleep
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Delete entry?"
        description={
          deleteTarget?.warning
            ? deleteTarget.warning
            : `Are you sure you want to delete "${deleteTarget?.label ?? ''}"?`
        }
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
