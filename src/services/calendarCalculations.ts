import type {
  BodyMeasurement,
  CalendarDayStatus,
  CardioLog,
  Habit,
  HabitLog,
  MealLog,
  SleepLog,
  UserSettings,
  WaterLog,
  WorkoutSession,
} from '../types';
import { getDayOfWeek, isFutureDateKey } from '../utils/date';
import { sumMealLogs, sumWaterLogs } from './nutritionCalculations';
import { isHabitScheduledOnDate } from './habitCalculations';

export interface CalendarDayData {
  date: string;
  status: CalendarDayStatus;
  hasAnyRecord: boolean;
  isRestDay: boolean;
  calories: number;
  protein: number;
  waterMl: number;
  gymCompleted: boolean;
  gymSkipped: boolean;
  morningCompleted: boolean;
  morningSkipped: boolean;
  hasSleep: boolean;
  sleepMinutes: number;
  hasMeasurement: boolean;
  habitCompleted: number;
  habitMissed: number;
  habitTotal: number;
}

export interface CalendarDataContext {
  settings: UserSettings;
  habits: Habit[];
  habitLogs: HabitLog[];
  mealLogs: MealLog[];
  waterLogs: WaterLog[];
  sessions: WorkoutSession[];
  cardioLogs: CardioLog[];
  sleepLogs: SleepLog[];
  measurements: BodyMeasurement[];
}

export function buildCalendarDayData(dateKey: string, ctx: CalendarDataContext): CalendarDayData {
  const dow = getDayOfWeek(dateKey);
  const isRestDay = ctx.settings.restDays.includes(dow);
  const isFuture = isFutureDateKey(dateKey);

  const dayMeals = ctx.mealLogs.filter((m) => m.date === dateKey);
  const dayWater = ctx.waterLogs.filter((w) => w.date === dateKey);
  const daySessions = ctx.sessions.filter((s) => s.date === dateKey);
  const dayCardio = ctx.cardioLogs.filter((c) => c.date === dateKey);
  const daySleep = ctx.sleepLogs.find((s) => s.date === dateKey);
  const dayMeasurement = ctx.measurements.find((m) => m.date === dateKey);
  const dayHabitLogs = ctx.habitLogs.filter((h) => h.date === dateKey);

  const mealSum = sumMealLogs(dayMeals);
  const waterMl = sumWaterLogs(dayWater);

  const gymCompleted = daySessions.some((s) => s.status === 'completed');
  const gymSkipped = !gymCompleted && daySessions.some((s) => s.status === 'skipped');
  const morningCompleted = dayCardio.some((c) => c.status === 'completed');
  const morningSkipped = !morningCompleted && dayCardio.some((c) => c.status === 'skipped');

  const scheduledHabits = ctx.habits.filter(
    (h) => h.active && isHabitScheduledOnDate(h, dateKey, ctx.settings)
  );
  const habitCompleted = dayHabitLogs.filter((l) => l.status === 'completed').length;
  const habitPartial = dayHabitLogs.filter((l) => l.status === 'partial').length;
  const habitMissed = dayHabitLogs.filter((l) => l.status === 'missed').length;

  const hasAnyRecord =
    dayMeals.length > 0 ||
    dayWater.length > 0 ||
    daySessions.length > 0 ||
    dayCardio.length > 0 ||
    Boolean(daySleep) ||
    Boolean(dayMeasurement) ||
    dayHabitLogs.length > 0;

  let status: CalendarDayStatus;

  if (isFuture) {
    status = 'future';
  } else if (isRestDay && !hasAnyRecord) {
    status = 'rest';
  } else if (!hasAnyRecord) {
    // Crucial: never mark a day as unsuccessful merely because no data was entered
    status = 'untracked';
  } else {
    // Evaluate strictly from actual recorded targets/statuses
    const checks: boolean[] = [];

    if (dayMeals.length > 0) {
      checks.push(mealSum.calories >= ctx.settings.calorieTarget * 0.85 && mealSum.calories <= ctx.settings.calorieTarget * 1.15);
      checks.push(mealSum.protein >= ctx.settings.proteinTargetG * 0.9);
    }
    if (dayWater.length > 0) {
      checks.push(waterMl >= ctx.settings.waterTargetMl * 0.9);
    }
    if (daySleep) {
      checks.push(daySleep.durationMinutes >= ctx.settings.sleepTargetMinutes * 0.9);
    }
    if (daySessions.length > 0) {
      checks.push(gymCompleted);
    }
    if (dayCardio.length > 0) {
      checks.push(morningCompleted);
    }

    const explicitMissed = habitMissed > 0;
    const allChecksMet = checks.length > 0 && checks.every(Boolean);
    const someChecksMet = checks.some(Boolean) || habitCompleted > 0 || habitPartial > 0;

    if (isRestDay && !explicitMissed && (allChecksMet || checks.length === 0)) {
      status = allChecksMet ? 'completed' : 'rest';
    } else if (allChecksMet && !explicitMissed && (scheduledHabits.length === 0 || habitCompleted >= scheduledHabits.length || dayHabitLogs.length === 0)) {
      status = 'completed';
    } else if (explicitMissed && !someChecksMet) {
      status = 'missed';
    } else if (someChecksMet) {
      status = 'partial';
    } else if (explicitMissed || gymSkipped || morningSkipped) {
      status = 'missed';
    } else {
      status = 'partial';
    }
  }

  return {
    date: dateKey,
    status,
    hasAnyRecord,
    isRestDay,
    calories: mealSum.calories,
    protein: mealSum.protein,
    waterMl,
    gymCompleted,
    gymSkipped,
    morningCompleted,
    morningSkipped,
    hasSleep: Boolean(daySleep),
    sleepMinutes: daySleep?.durationMinutes ?? 0,
    hasMeasurement: Boolean(dayMeasurement),
    habitCompleted,
    habitMissed,
    habitTotal: scheduledHabits.length,
  };
}
