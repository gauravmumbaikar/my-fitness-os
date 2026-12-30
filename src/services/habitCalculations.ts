import type { Habit, HabitLog, HabitStatus, UserSettings } from '../types';
import { getDayOfWeek, getTodayKey, isFutureDateKey, shiftDateKey } from '../utils/date';
import { round } from '../utils/cn';

/**
 * Determines whether a habit is scheduled on a given date key.
 * Rest days are excluded for workout-linked habits.
 */
export function isHabitScheduledOnDate(
  habit: Habit,
  dateKey: string,
  settings: UserSettings
): boolean {
  if (!habit.active) return false;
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
 * - habit's actual schedule
 * - rest days (do not break streaks or count as missed)
 * - future dates (never counted as missed)
 * - skipped status (treated separately from missed; does not count as missed)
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
    if (!isHabitScheduledOnDate(habit, dateKey, settings)) continue;
    const status = logMap.get(dateKey);
    if (status === 'completed') completedCount += 1;
    else if (status === 'partial') partialCount += 1;
    else if (status === 'missed') missedCount += 1;
    else if (status === 'skipped') skippedCount += 1;
  }

  const denominator = completedCount + partialCount + missedCount;
  const completionRate =
    denominator > 0 ? round(((completedCount + partialCount * 0.5) / denominator) * 100, 0) : 0;

  // Current streak: walk backwards from today (or yesterday if today is untracked)
  let currentStreak = 0;
  let cursor = today;
  const maxLookback = 365;
  let steps = 0;

  // If today is scheduled and not logged yet, start streak check from yesterday
  if (!logMap.has(today)) {
    cursor = shiftDateKey(today, -1);
  }

  while (steps < maxLookback) {
    steps += 1;
    if (!isHabitScheduledOnDate(habit, cursor, settings)) {
      cursor = shiftDateKey(cursor, -1);
      continue;
    }
    const status = logMap.get(cursor);
    if (status === 'completed') {
      currentStreak += 1;
      cursor = shiftDateKey(cursor, -1);
    } else if (status === 'skipped') {
      // Skipped is separate from missed — does not break streak nor increment it
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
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
      if (!isHabitScheduledOnDate(habit, iter, settings)) {
        iter = shiftDateKey(iter, 1);
        continue;
      }
      const status = logMap.get(iter);
      if (status === 'completed') {
        running += 1;
        if (running > longestStreak) longestStreak = running;
      } else if (status === 'skipped') {
        // Keep running streak intact
      } else if (status === 'missed' || status === 'partial' || status === undefined) {
        // Only break if a logged day existed between recorded range; reset on missed/partial/gap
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
    (h) => h.active && isHabitScheduledOnDate(h, dateKey, settings)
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
