import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  Plus,
  Scale,
  Utensils,
} from 'lucide-react';
import { db } from '../database/db';
import { useAppSettings } from '../hooks/useAppSettings';
import {
  computeDailyNutritionSummary,
  computePeriodNutritionAverages,
} from '../services/nutritionCalculations';
import { computeWorkoutStats } from '../services/workoutCalculations';
import { calculateHabitStats, computeDailyHabitSummary } from '../services/habitCalculations';
import {
  formatDisplayDate,
  formatMinutesToHours,
  getDayOfWeek,
  getLastNDaysKeys,
  getTodayKey,
} from '../utils/date';
import { formatDistance, formatWeight, kgToDisplay } from '../utils/units';
import { round } from '../utils/cn';
import { DateNavigator } from '../components/ui/DateNavigator';
import { ProgressRing } from '../components/ui/ProgressRing';
import { ProgressBar } from '../components/ui/ProgressBar';
import { useToast } from '../components/ui/ToastProvider';
import { generateId } from '../utils/cn';

export function DashboardPage() {
  const { settings } = useAppSettings();
  const { showToast } = useToast();
  const [dateKey, setDateKey] = useState(getTodayKey());

  const mealLogs = useLiveQuery(() => db.mealLogs.toArray(), []) ?? [];
  const waterLogs = useLiveQuery(() => db.waterLogs.toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.workoutSessions.toArray(), []) ?? [];
  const sets = useLiveQuery(() => db.workoutSets.toArray(), []) ?? [];
  const cardioLogs = useLiveQuery(() => db.cardioLogs.toArray(), []) ?? [];
  const habits = useLiveQuery(() => db.habits.orderBy('sortOrder').toArray(), []) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? [];
  const measurements =
    useLiveQuery(() => db.bodyMeasurements.orderBy('date').reverse().toArray(), []) ?? [];
  const sleepLogs = useLiveQuery(() => db.sleepLogs.toArray(), []) ?? [];

  const isRestDay = settings.restDays.includes(getDayOfWeek(dateKey));

  const dayMeals = useMemo(() => mealLogs.filter((m) => m.date === dateKey), [mealLogs, dateKey]);
  const dayWater = useMemo(() => waterLogs.filter((w) => w.date === dateKey), [waterLogs, dateKey]);
  const nutrition = useMemo(
    () => computeDailyNutritionSummary(dayMeals, dayWater, settings),
    [dayMeals, dayWater, settings]
  );

  const daySessions = useMemo(() => sessions.filter((s) => s.date === dateKey), [sessions, dateKey]);
  const dayCardio = useMemo(() => cardioLogs.filter((c) => c.date === dateKey), [cardioLogs, dateKey]);
  const daySetCount = useMemo(
    () => sets.filter((s) => s.date === dateKey).length,
    [sets, dateKey]
  );

  const habitSummary = useMemo(
    () => computeDailyHabitSummary(habits, habitLogs, dateKey, settings),
    [habits, habitLogs, dateKey, settings]
  );

  const bestCurrentStreak = useMemo(() => {
    const active = habits.filter((h) => h.active);
    if (active.length === 0) return 0;
    return Math.max(
      0,
      ...active.map((h) => calculateHabitStats(h, habitLogs, settings).currentStreak)
    );
  }, [habits, habitLogs, settings]);

  const latestMeasurement = measurements[0];
  const previousMeasurement = measurements[1];
  const weightDelta =
    latestMeasurement?.weightKg !== undefined && previousMeasurement?.weightKg !== undefined
      ? round(
          kgToDisplay(latestMeasurement.weightKg, settings.weightUnit) -
            kgToDisplay(previousMeasurement.weightKg, settings.weightUnit),
          1
        )
      : null;

  const daySleep = useMemo(
    () => sleepLogs.find((s) => s.date === dateKey),
    [sleepLogs, dateKey]
  );

  // Weekly overview (last 7 days ending on selected date)
  const weekKeys = useMemo(() => getLastNDaysKeys(7, dateKey), [dateKey]);
  const weekSet = useMemo(() => new Set(weekKeys), [weekKeys]);
  const weekWorkouts = useMemo(
    () => computeWorkoutStats(sessions, cardioLogs, weekSet),
    [sessions, cardioLogs, weekSet]
  );
  const weekNutrition = useMemo(
    () => computePeriodNutritionAverages(mealLogs, waterLogs, weekKeys),
    [mealLogs, waterLogs, weekKeys]
  );
  const weekHabitPct = useMemo(() => {
    const active = habits.filter((h) => h.active);
    if (active.length === 0) return 0;
    const sum = active.reduce(
      (acc, h) => acc + calculateHabitStats(h, habitLogs, settings, weekKeys).completionRate,
      0
    );
    return round(sum / active.length, 0);
  }, [habits, habitLogs, settings, weekKeys]);

  const quickAddWater = async (amountMl: number) => {
    await db.waterLogs.add({
      id: generateId(),
      date: dateKey,
      amountMl,
      createdAt: new Date().toISOString(),
    });
    showToast(`Added ${amountMl} ml water.`);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {formatDisplayDate(dateKey, 'EEEE, MMMM d, yyyy')}
            {isRestDay ? ' · Scheduled rest day' : ''}
          </p>
        </div>
        <DateNavigator dateKey={dateKey} onChange={setDateKey} />
      </div>

      {/* Quick Log Bar */}
      <div className="flex flex-wrap gap-2">
        <Link
          to="/nutrition"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" />
          Log Meal
        </Link>
        <button
          type="button"
          onClick={() => void quickAddWater(250)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 text-sky-700 dark:text-sky-300 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
        >
          <Droplets className="w-4 h-4" />
          +250 ml
        </button>
        <Link
          to="/workouts"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium transition-colors"
        >
          <Dumbbell className="w-4 h-4" />
          Log Workout
        </Link>
        <Link
          to="/habits"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium transition-colors"
        >
          <CheckCircle2 className="w-4 h-4" />
          Check Habits
        </Link>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* A. Daily Nutrition Summary */}
        <div className="card-surface p-5 lg:col-span-2 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Daily Nutrition
              </h2>
            </div>
            <Link
              to="/nutrition"
              className="text-xs font-medium text-blue-600 dark:text-blue-400 inline-flex items-center gap-1 hover:underline"
            >
              Open tracker <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <ProgressRing
              value={nutrition.calories}
              max={nutrition.calorieTarget}
              size={132}
              strokeWidth={11}
              colorClass={
                nutrition.calories > nutrition.calorieTarget
                  ? 'stroke-amber-500'
                  : 'stroke-blue-600 dark:stroke-blue-500'
              }
              label={
                <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {nutrition.calories}
                </span>
              }
              sublabel={
                <span className="text-[11px] text-slate-500">
                  {nutrition.remainingCalories >= 0
                    ? `${nutrition.remainingCalories} left`
                    : `${Math.abs(nutrition.remainingCalories)} over`}
                </span>
              }
            />

            <div className="flex-1 w-full space-y-3">
              {[
                {
                  label: 'Protein',
                  val: nutrition.protein,
                  max: nutrition.proteinTarget,
                  color: 'bg-blue-600',
                  unit: 'g',
                },
                {
                  label: 'Carbohydrates',
                  val: nutrition.carbs,
                  max: nutrition.carbsTarget,
                  color: 'bg-emerald-500',
                  unit: 'g',
                },
                {
                  label: 'Fat',
                  val: nutrition.fat,
                  max: nutrition.fatTarget,
                  color: 'bg-amber-500',
                  unit: 'g',
                },
                {
                  label: 'Water',
                  val: nutrition.waterMl,
                  max: nutrition.waterTargetMl,
                  color: 'bg-sky-500',
                  unit: 'ml',
                },
              ].map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {item.label}
                    </span>
                    <span className="tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {item.val} / {item.max} {item.unit}
                    </span>
                  </div>
                  <ProgressBar value={item.val} max={item.max} colorClass={item.color} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* B. Today's Activity */}
        <div className="card-surface p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Today&apos;s Activity
              </h2>
            </div>
            <Link
              to="/workouts"
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Details
            </Link>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Gym Workout</span>
              <span className="font-semibold text-xs px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                {daySessions.some((s) => s.status === 'completed')
                  ? 'Completed'
                  : daySessions.some((s) => s.status === 'skipped')
                  ? 'Skipped'
                  : isRestDay
                  ? 'Rest day'
                  : 'Not logged'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Morning Exercise</span>
              <span className="font-semibold text-xs px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                {dayCardio.length > 0
                  ? `${dayCardio[0].activityType} (${dayCardio[0].status})`
                  : isRestDay
                  ? 'Rest day'
                  : 'Not logged'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Duration</span>
              <span className="font-semibold tabular-nums">
                {daySessions.reduce((a, s) => a + s.durationMinutes, 0) +
                  dayCardio.reduce((a, c) => a + c.durationMinutes, 0)}{' '}
                min
              </span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-600 dark:text-slate-300">Sets Logged</span>
              <span className="font-semibold tabular-nums">{daySetCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Middle 3-column Row: Habits / Body Progress / Sleep */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* C. Daily Habits */}
        <div className="card-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Daily Habits</h2>
            </div>
            <Link to="/habits" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Open
            </Link>
          </div>
          <div className="flex items-baseline justify-between">
            <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {habitSummary.completionPercent}%
            </p>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
              <Flame className="w-3.5 h-3.5" />
              Best streak: {bestCurrentStreak}d
            </span>
          </div>
          <ProgressBar value={habitSummary.completionPercent} max={100} colorClass="bg-emerald-500" />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {habitSummary.completed} completed · {habitSummary.remaining} remaining
            {habitSummary.skipped > 0 ? ` · ${habitSummary.skipped} skipped` : ''}
          </p>
        </div>

        {/* D. Body Progress */}
        <div className="card-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Body Progress</h2>
            </div>
            <Link to="/body" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Open
            </Link>
          </div>
          <div>
            <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatWeight(latestMeasurement?.weightKg, settings.weightUnit)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {weightDelta !== null
                ? `${weightDelta > 0 ? '+' : ''}${weightDelta} ${settings.weightUnit} from previous entry`
                : latestMeasurement
                ? `Recorded on ${latestMeasurement.date}`
                : 'No weight recorded yet'}
            </p>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <span>Waist: {latestMeasurement?.waistCm ? `${latestMeasurement.waistCm} cm` : '—'}</span>
            <span>Chest: {latestMeasurement?.chestCm ? `${latestMeasurement.chestCm} cm` : '—'}</span>
          </div>
        </div>

        {/* E. Sleep & Recovery */}
        <div className="card-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sleep &amp; Recovery
              </h2>
            </div>
            <Link to="/habits" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Log
            </Link>
          </div>
          <div>
            <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {daySleep ? formatMinutesToHours(daySleep.durationMinutes) : '—'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Target: {formatMinutesToHours(settings.sleepTargetMinutes)}
            </p>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <span>Quality: {daySleep ? `${daySleep.quality}/5` : '—'}</span>
            <span>Energy: {daySleep ? `${daySleep.energy}/5` : '—'}</span>
          </div>
        </div>
      </div>

      {/* F. Weekly Overview */}
      <div className="card-surface p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            7-Day Overview
          </h2>
          <Link to="/analytics" className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline">
            Full analytics
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Gym Sessions</p>
            <p className="text-xl font-bold tabular-nums mt-0.5">
              {weekWorkouts.completedGymSessions} / {settings.weeklyGymFrequency}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Running</p>
            <p className="text-xl font-bold tabular-nums mt-0.5">
              {weekWorkouts.runningSessions}{' '}
              <span className="text-xs font-normal text-slate-400">
                ({formatDistance(weekWorkouts.totalRunningDistanceKm, settings.distanceUnit)})
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Avg Calories</p>
            <p className="text-xl font-bold tabular-nums mt-0.5">
              {weekNutrition.avgCalories} <span className="text-xs font-normal text-slate-400">kcal</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Avg Protein</p>
            <p className="text-xl font-bold tabular-nums mt-0.5">
              {weekNutrition.avgProtein} <span className="text-xs font-normal text-slate-400">g</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Habit Completion</p>
            <p className="text-xl font-bold tabular-nums mt-0.5">{weekHabitPct}%</p>
          </div>
        </div>
      </div>
    </div>
  );
}
