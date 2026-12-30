import { differenceInCalendarDays } from 'date-fns';
import type {
  Habit,
  HabitLifecycleStatus,
  HabitLog,
  HabitStatus,
  UserSettings,
} from '../types';
import {
  getDayOfWeek,
  getTodayKey,
  isFutureDateKey,
  parseDateKey,
  shiftDateKey,
  toLocalDateKey,
} from '../utils/date';
import { round } from '../utils/cn';

export function getHabitLifecycleStatus(habit: Habit): HabitLifecycleStatus {
  if (habit.status) return habit.status;
  return habit.active ? 'active' : 'paused';
}

export function isHabitActive(habit: Habit): boolean {
  return getHabitLifecycleStatus(habit) === 'active';
}

/**
 * Determines whether a habit is scheduled on a given date key.
 * Respects:
 * - active / paused / archived status
 * - startDate and optional endDate (inclusive)
 * - rest days for workout-linked habits
 * - daily, specific_days, weekly, and custom_interval (every N days)
 */
export function isHabitScheduledOnDate(
  habit: Habit,
  dateKey: string,
  settings: UserSettings,
  options?: { includeInactiveForHistory?: boolean }
): boolean {
  const lifecycle = getHabitLifecycleStatus(habit);
  if (lifecycle !== 'active' && !options?.includeInactiveForHistory) {
    return false;
  }

  // Respect start & end date bounds
  if (habit.startDate && dateKey < habit.startDate) {
    return false;
  }
  if (habit.endDate && dateKey > habit.endDate) {
    return false;
  }

  const dow = getDayOfWeek(dateKey);
  const isRestDay = settings.restDays.includes(dow);

  if (
    isRestDay &&
    (habit.linkedType === 'gym_workout' || habit.linkedType === 'morning_exercise')
  ) {
    return false;
  }

  if (habit.frequency === 'specific_days') {
    return Boolean(habit.specificDays && habit.specificDays.includes(dow));
  }

  if (habit.frequency === 'custom_interval') {
    const interval = Math.max(1, habit.intervalDays ?? 1);
    const anchorKey = habit.startDate || toLocalDateKey(new Date(habit.createdAt));
    const diff = differenceInCalendarDays(parseDateKey(dateKey), parseDateKey(anchorKey));
    if (diff < 0) return false;
    return diff % interval === 0;
  }

  // Daily and weekly habits can be logged any non-excluded day
  return true;
}

export interface HabitStreakResult {
  currentStreak: number;
  longestStreak: number;
  completedCount: number;
  partialCount: number;
  missedCount: number;
  skippedCount: number;
  completionRate: number; // % among (completed + partial + missed), skipping future/rest/skipped
}

/**
 * Computes current and longest streak strictly respecting:
 * - habit's actual schedule (including startDate, endDate, custom_interval)
 * - rest days (do not break streaks or count as missed)
 * - future dates (never counted as missed)
 * - skipped status (treated separately from missed; does not count as missed)
 * - scheduleUpdatedAt (schedule changes do not retroactively fabricate missed days)
 */
export function calculateHabitStats(
  habit: Habit,
  logs: HabitLog[],
  settings: UserSettings,
  dateRange?: string[]
): HabitStreakResult {
  const today = getTodayKey();
  const logMap = new Map<string, HabitStatus>();
  for (const log of logs) {
    if (log.habitId === habit.id) {
      logMap.set(log.date, log.status);
    }
  }

  // Period stats (for completion %)
  const keys = dateRange ?? Array.from(logMap.keys()).sort();
  let completedCount = 0;
  let partialCount = 0;
  let missedCount = 0;
  let skippedCount = 0;

  for (const dateKey of keys) {
    if (isFutureDateKey(dateKey)) continue;
    const status = logMap.get(dateKey);
    // Always preserve recorded history even if schedule later changed
    if (status !== undefined) {
      if (status === 'completed') completedCount += 1;
      else if (status === 'partial') partialCount += 1;
      else if (status === 'missed') missedCount += 1;
      else if (status === 'skipped') skippedCount += 1;
    }
  }

  const denominator = completedCount + partialCount + missedCount;
  const completionRate =
    denominator > 0 ? round(((completedCount + partialCount * 0.5) / denominator) * 100, 0) : 0;

  // Current streak: walk backwards from today (or yesterday if today is untracked)
  let currentStreak = 0;
  let cursor = today;
  const maxLookback = 365;
  let steps = 0;

  if (!logMap.has(today)) {
    cursor = shiftDateKey(today, -1);
  }

  while (steps < maxLookback) {
    steps += 1;
    if (habit.startDate && cursor < habit.startDate) break;
    const recorded = logMap.get(cursor);
    if (recorded === 'completed') {
      currentStreak += 1;
      cursor = shiftDateKey(cursor, -1);
      continue;
    }
    if (recorded === 'skipped') {
      // Skipped is separate from missed — does not break streak nor increment it
      cursor = shiftDateKey(cursor, -1);
      continue;
    }
    if (!isHabitScheduledOnDate(habit, cursor, settings)) {
      cursor = shiftDateKey(cursor, -1);
      continue;
    }
    // If schedule changed after cursor and there is no log, stop without fabricating misses
    if (habit.scheduleUpdatedAt && cursor < habit.scheduleUpdatedAt && recorded === undefined) {
      break;
    }
    break;
  }

  // Longest streak across all recorded dates
  const allDates = Array.from(logMap.keys())
    .filter((d) => !isFutureDateKey(d))
    .sort();
  let longestStreak = currentStreak;
  if (allDates.length > 0) {
    const start = allDates[0];
    let iter = start;
    let running = 0;
    let guard = 0;
    while (iter <= today && guard < 1825) {
      guard += 1;
      const status = logMap.get(iter);
      if (status === 'completed') {
        running += 1;
        if (running > longestStreak) longestStreak = running;
      } else if (status === 'skipped') {
        // Keep running streak intact
      } else if (status === 'missed' || status === 'partial') {
        running = 0;
      } else if (!isHabitScheduledOnDate(habit, iter, settings, { includeInactiveForHistory: true })) {
        // Unscheduled / rest day does not break streak
      } else if (habit.scheduleUpdatedAt && iter < habit.scheduleUpdatedAt) {
        // Historical day prior to schedule change with no log does not retroactively break streak
      } else {
        running = 0;
      }
      iter = shiftDateKey(iter, 1);
    }
  }

  return {
    currentStreak,
    longestStreak,
    completedCount,
    partialCount,
    missedCount,
    skippedCount,
    completionRate,
  };
}

export interface DailyHabitSummary {
  totalScheduled: number;
  completed: number;
  partial: number;
  missed: number;
  skipped: number;
  remaining: number;
  completionPercent: number;
}

export function computeDailyHabitSummary(
  habits: Habit[],
  habitLogs: HabitLog[],
  dateKey: string,
  settings: UserSettings
): DailyHabitSummary {
  const activeScheduled = habits.filter(
    (h) => isHabitActive(h) && isHabitScheduledOnDate(h, dateKey, settings)
  );
  const logByHabit = new Map<string, HabitStatus>();
  for (const l of habitLogs) {
    if (l.date === dateKey) logByHabit.set(l.habitId, l.status);
  }

  let completed = 0;
  let partial = 0;
  let missed = 0;
  let skipped = 0;

  for (const h of activeScheduled) {
    const s = logByHabit.get(h.id);
    if (s === 'completed') completed += 1;
    else if (s === 'partial') partial += 1;
    else if (s === 'missed') missed += 1;
    else if (s === 'skipped') skipped += 1;
  }

  const totalEffective = Math.max(0, activeScheduled.length - skipped);
  const remaining = Math.max(0, activeScheduled.length - completed - partial - missed - skipped);
  const completionPercent =
    totalEffective > 0 ? round(((completed + partial * 0.5) / totalEffective) * 100, 0) : 0;

  return {
    totalScheduled: activeScheduled.length,
    completed,
    partial,
    missed,
    skipped,
    remaining,
    completionPercent,
  };
}

export type HabitCalendarDayState =
  | 'completed'
  | 'partial'
  | 'missed'
  | 'skipped'
  | 'rest'
  | 'untracked'
  | 'future';

export interface FilteredHabitCalendarDay {
  date: string;
  state: HabitCalendarDayState;
  isRestDay: boolean;
  isFuture: boolean;
  scheduledCount: number;
  loggedCount: number;
  completed: number;
  partial: number;
  missed: number;
  skipped: number;
  completionPercent: number;
  items: Array<{
    habit: Habit;
    status?: HabitStatus;
    scheduled: boolean;
  }>;
}

/**
 * Computes day cell state for the Customisable Habit Calendar given filtered habits.
 * Never marks future dates or unscheduled/rest days as missed.
 */
export function computeFilteredHabitCalendarDay(
  dateKey: string,
  filteredHabits: Habit[],
  habitLogs: HabitLog[],
  settings: UserSettings,
  statusFilter: HabitStatus | 'all' = 'all'
): FilteredHabitCalendarDay {
  const isFuture = isFutureDateKey(dateKey);
  const isRestDay = settings.restDays.includes(getDayOfWeek(dateKey));

  const logByHabit = new Map<string, HabitStatus>();
  for (const l of habitLogs) {
    if (l.date === dateKey) logByHabit.set(l.habitId, l.status);
  }

  const items: FilteredHabitCalendarDay['items'] = [];
  for (const habit of filteredHabits) {
    const status = logByHabit.get(habit.id);
    const scheduled = isHabitScheduledOnDate(habit, dateKey, settings, {
      includeInactiveForHistory: status !== undefined,
    });
    // Include if scheduled OR has a historical log on this date
    if (!scheduled && status === undefined) continue;
    if (statusFilter !== 'all' && status !== statusFilter) continue;
    items.push({ habit, status, scheduled });
  }

  let completed = 0;
  let partial = 0;
  let missed = 0;
  let skipped = 0;
  let scheduledCount = 0;

  for (const item of items) {
    if (item.scheduled) scheduledCount += 1;
    if (item.status === 'completed') completed += 1;
    else if (item.status === 'partial') partial += 1;
    else if (item.status === 'missed') missed += 1;
    else if (item.status === 'skipped') skipped += 1;
  }

  const loggedCount = completed + partial + missed + skipped;
  const denom = Math.max(0, Math.max(scheduledCount, loggedCount) - skipped);
  const completionPercent =
    denom > 0 && loggedCount > 0 ? round(((completed + partial * 0.5) / denom) * 100, 0) : 0;

  let state: HabitCalendarDayState;
  if (isFuture) {
    state = 'future';
  } else if (loggedCount === 0) {
    state = isRestDay ? 'rest' : 'untracked';
  } else if (completed > 0 && missed === 0 && partial === 0 && completed >= Math.max(1, scheduledCount - skipped)) {
    state = 'completed';
  } else if (skipped === loggedCount) {
    state = 'skipped';
  } else if (missed > 0 && completed === 0 && partial === 0) {
    state = 'missed';
  } else if (completed > 0 || partial > 0) {
    state = 'partial';
  } else {
    state = 'missed';
  }

  return {
    date: dateKey,
    state,
    isRestDay,
    isFuture,
    scheduledCount,
    loggedCount,
    completed,
    partial,
    missed,
    skipped,
    completionPercent,
    items,
  };
}

export function formatHabitFrequencyLabel(habit: Habit): string {
  if (habit.frequency === 'daily') return 'Daily';
  if (habit.frequency === 'weekly') return `${habit.weeklyTarget ?? 1}× / week`;
  if (habit.frequency === 'custom_interval') {
    const n = Math.max(1, habit.intervalDays ?? 1);
    return n === 1 ? 'Daily' : `Every ${n} days`;
  }
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days = (habit.specificDays ?? []).sort().map((d) => names[d]);
  return days.length ? days.join(', ') : 'Selected weekdays';
}
