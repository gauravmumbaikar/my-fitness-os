import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Edit2, Flame, Moon, Plus, Trash2 } from 'lucide-react';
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
  type HabitFrequency,
  type HabitStatus,
} from '../types';
import { useAppSettings } from '../hooks/useAppSettings';
import {
  calculateHabitStats,
  computeDailyHabitSummary,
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
  btnPrimaryClass,
  btnSecondaryClass,
  inputClass,
  labelClass,
} from '../components/ui/FormClasses';

type HabitsTab = 'habits' | 'sleep';

export function HabitsPage() {
  const { settings } = useAppSettings();
  const { showToast } = useToast();
  const [tab, setTab] = useState<HabitsTab>('habits');
  const [dateKey, setDateKey] = useState(getTodayKey());

  const habits = useLiveQuery(() => db.habits.orderBy('sortOrder').toArray(), []) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? [];
  const sleepLogs = useLiveQuery(() => db.sleepLogs.orderBy('date').reverse().toArray(), []) ?? [];

  const isFuture = isFutureDateKey(dateKey);

  // Habit modal
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [habitForm, setHabitForm] = useState({
    name: '',
    description: '',
    frequency: 'daily' as HabitFrequency,
    specificDays: [1, 2, 3, 4, 5] as DayOfWeek[],
    weeklyTarget: '5',
    active: true,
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
    type: 'habit' | 'sleep';
    id: string;
    label: string;
  } | null>(null);

  const weekKeys = useMemo(() => getLastNDaysKeys(7, dateKey), [dateKey]);
  const monthKeys = useMemo(() => getLastNDaysKeys(30, dateKey), [dateKey]);

  const dailySummary = useMemo(
    () => computeDailyHabitSummary(habits, habitLogs, dateKey, settings),
    [habits, habitLogs, dateKey, settings]
  );

  const weeklyAvg = useMemo(() => {
    const active = habits.filter((h) => h.active);
    if (active.length === 0) return 0;
    const rates = active.map(
      (h) => calculateHabitStats(h, habitLogs, settings, weekKeys).completionRate
    );
    return round(rates.reduce((a, b) => a + b, 0) / rates.length, 0);
  }, [habits, habitLogs, settings, weekKeys]);

  const monthlyAvg = useMemo(() => {
    const active = habits.filter((h) => h.active);
    if (active.length === 0) return 0;
    const rates = active.map(
      (h) => calculateHabitStats(h, habitLogs, settings, monthKeys).completionRate
    );
    return round(rates.reduce((a, b) => a + b, 0) / rates.length, 0);
  }, [habits, habitLogs, settings, monthKeys]);

  const setHabitStatus = async (habitId: string, status: HabitStatus) => {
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
    setHabitForm({
      name: '',
      description: '',
      frequency: 'daily',
      specificDays: [1, 2, 3, 4, 5],
      weeklyTarget: '5',
      active: true,
    });
    setHabitModalOpen(true);
  };

  const openEditHabitModal = (habit: Habit) => {
    setEditingHabit(habit);
    setHabitForm({
      name: habit.name,
      description: habit.description ?? '',
      frequency: habit.frequency,
      specificDays: habit.specificDays ?? [1, 2, 3, 4, 5],
      weeklyTarget: String(habit.weeklyTarget ?? 5),
      active: habit.active,
    });
    setHabitModalOpen(true);
  };

  const handleSaveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitForm.name.trim()) return;
    if (editingHabit) {
      await db.habits.update(editingHabit.id, {
        name: habitForm.name.trim(),
        description: habitForm.description.trim() || undefined,
        frequency: habitForm.frequency,
        specificDays: habitForm.frequency === 'specific_days' ? habitForm.specificDays : undefined,
        weeklyTarget:
          habitForm.frequency === 'weekly' ? Number(habitForm.weeklyTarget) || 1 : undefined,
        active: habitForm.active,
      });
      showToast('Habit updated.');
    } else {
      await db.habits.add({
        id: generateId(),
        name: habitForm.name.trim(),
        description: habitForm.description.trim() || undefined,
        frequency: habitForm.frequency,
        specificDays: habitForm.frequency === 'specific_days' ? habitForm.specificDays : undefined,
        weeklyTarget:
          habitForm.frequency === 'weekly' ? Number(habitForm.weeklyTarget) || 1 : undefined,
        active: habitForm.active,
        isDefault: false,
        sortOrder: habits.length + 1,
        createdAt: new Date().toISOString(),
      });
      showToast('Custom habit created.');
    }
    setHabitModalOpen(false);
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
    if (deleteTarget.type === 'sleep') await db.sleepLogs.delete(deleteTarget.id);
    showToast(`Deleted ${deleteTarget.label}.`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Habits &amp; Sleep
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track daily consistency, streaks, sleep duration, and manual recovery ratings.
          </p>
        </div>
        <DateNavigator dateKey={dateKey} onChange={setDateKey} />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
        {(
          [
            ['habits', 'Daily Habits'],
            ['sleep', 'Sleep & Recovery'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              'px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer',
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

          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rest days are excluded from workout habits. Future dates cannot be marked as missed.
            </p>
            <button type="button" onClick={openNewHabitModal} className={btnPrimaryClass}>
              <Plus className="w-4 h-4" />
              New Habit
            </button>
          </div>

          <div className="space-y-3">
            {habits.map((habit) => {
              const scheduled = isHabitScheduledOnDate(habit, dateKey, settings);
              const log = habitLogs.find((l) => l.habitId === habit.id && l.date === dateKey);
              const stats = calculateHabitStats(habit, habitLogs, settings, monthKeys);

              return (
                <div
                  key={habit.id}
                  className={cn(
                    'card-surface p-4 flex flex-col gap-3',
                    !habit.active && 'opacity-60'
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          {habit.name}
                        </h3>
                        {!habit.active && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            Paused
                          </span>
                        )}
                        {habit.active && !scheduled && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                            Not scheduled today / Rest day
                          </span>
                        )}
                      </div>
                      {habit.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {habit.description}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                          <Flame className="w-3.5 h-3.5" />
                          {stats.currentStreak}d streak
                        </span>
                        <span>Best: {stats.longestStreak}d</span>
                        <span>30d: {stats.completionRate}%</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditHabitModal(habit)}
                        className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                        aria-label={`Edit ${habit.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ type: 'habit', id: habit.id, label: habit.name })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${habit.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {habit.active && scheduled && (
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
                            onClick={() => void setHabitStatus(habit.id, status)}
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
        </div>
      )}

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

      {/* HABIT MODAL */}
      <Modal
        open={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        title={editingHabit ? 'Edit Habit' : 'Add Custom Habit'}
      >
        <form onSubmit={handleSaveHabit} className="space-y-4">
          <div>
            <label className={labelClass}>Habit Name *</label>
            <input
              type="text"
              required
              value={habitForm.name}
              onChange={(e) => setHabitForm((p) => ({ ...p, name: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Description (optional)</label>
            <input
              type="text"
              value={habitForm.description}
              onChange={(e) => setHabitForm((p) => ({ ...p, description: e.target.value }))}
              className={inputClass}
            />
          </div>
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
              <option value="weekly">Weekly target</option>
              <option value="specific_days">Specific days</option>
            </select>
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
          {habitForm.frequency === 'specific_days' && (
            <div>
              <label className={labelClass}>Select Days</label>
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
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={habitForm.active}
              onChange={(e) => setHabitForm((p) => ({ ...p, active: e.target.checked }))}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Active (uncheck to temporarily pause)
          </label>
          <div className="flex justify-end gap-2">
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
        description={`Are you sure you want to delete "${deleteTarget?.label ?? ''}"?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
