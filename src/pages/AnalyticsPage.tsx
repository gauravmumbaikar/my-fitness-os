import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../database/db';
import { useAppSettings } from '../hooks/useAppSettings';
import {
  computePeriodNutritionAverages,
  sumMealLogs,
} from '../services/nutritionCalculations';
import { computeWorkoutStats } from '../services/workoutCalculations';
import { calculateHabitStats } from '../services/habitCalculations';
import { exportRowsToCsv } from '../services/backupService';
import {
  formatShortDate,
  getLastNDaysKeys,
  getRangeDateKeys,
  getTodayKey,
  shiftDateKey,
} from '../utils/date';
import { kgToDisplay } from '../utils/units';
import { cn, round } from '../utils/cn';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/ToastProvider';
import { btnSecondaryClass, inputClass } from '../components/ui/FormClasses';

type PresetRange = '7' | '30' | '90' | '180' | '365' | 'custom';

export function AnalyticsPage() {
  const { settings } = useAppSettings();
  const { showToast } = useToast();
  const today = getTodayKey();

  const [preset, setPreset] = useState<PresetRange>('30');
  const [customStart, setCustomStart] = useState(shiftDateKey(today, -29));
  const [customEnd, setCustomEnd] = useState(today);

  const mealLogs = useLiveQuery(() => db.mealLogs.toArray(), []) ?? [];
  const waterLogs = useLiveQuery(() => db.waterLogs.toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.workoutSessions.toArray(), []) ?? [];
  const cardioLogs = useLiveQuery(() => db.cardioLogs.toArray(), []) ?? [];
  const measurements = useLiveQuery(() => db.bodyMeasurements.orderBy('date').toArray(), []) ?? [];
  const sleepLogs = useLiveQuery(() => db.sleepLogs.toArray(), []) ?? [];
  const habits = useLiveQuery(() => db.habits.toArray(), []) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? [];

  const dateKeys = useMemo(() => {
    if (preset === 'custom') return getRangeDateKeys(customStart, customEnd);
    return getLastNDaysKeys(Number(preset), today);
  }, [preset, customStart, customEnd, today]);

  const dateSet = useMemo(() => new Set(dateKeys), [dateKeys]);

  const nutritionAvg = useMemo(
    () => computePeriodNutritionAverages(mealLogs, waterLogs, dateKeys),
    [mealLogs, waterLogs, dateKeys]
  );

  const workoutStats = useMemo(
    () => computeWorkoutStats(sessions, cardioLogs, dateSet),
    [sessions, cardioLogs, dateSet]
  );

  const dailySeries = useMemo(() => {
    // Keep chart readable for long ranges by sampling if > 120 points
    const step = dateKeys.length > 120 ? Math.ceil(dateKeys.length / 90) : 1;
    const sampled = dateKeys.filter((_, idx) => idx % step === 0 || idx === dateKeys.length - 1);

    return sampled.map((k) => {
      const m = sumMealLogs(mealLogs.filter((l) => l.date === k));
      const sleep = sleepLogs.find((s) => s.date === k);
      const gymMin = sessions
        .filter((s) => s.date === k && s.status === 'completed')
        .reduce((a, s) => a + s.durationMinutes, 0);
      return {
        dateKey: k,
        date: formatShortDate(k),
        calories: m.calories,
        protein: m.protein,
        carbs: m.carbs,
        fat: m.fat,
        sleepHours: sleep ? round(sleep.durationMinutes / 60, 1) : 0,
        sleepQuality: sleep?.quality ?? 0,
        gymMinutes: gymMin,
      };
    });
  }, [dateKeys, mealLogs, sleepLogs, sessions]);

  const bodySeries = useMemo(
    () =>
      measurements
        .filter((m) => dateSet.has(m.date))
        .map((m) => ({
          date: formatShortDate(m.date),
          weight: m.weightKg !== undefined ? kgToDisplay(m.weightKg, settings.weightUnit) : null,
          waist: m.waistCm ?? null,
        })),
    [measurements, dateSet, settings.weightUnit]
  );

  const habitRanking = useMemo(() => {
    return habits
      .filter((h) => h.active)
      .map((h) => ({
        name: h.name,
        ...calculateHabitStats(h, habitLogs, settings, dateKeys),
      }))
      .sort((a, b) => b.completionRate - a.completionRate);
  }, [habits, habitLogs, settings, dateKeys]);

  const handleExportNutritionCsv = () => {
    const rows = mealLogs
      .filter((m) => dateSet.has(m.date))
      .map((m) => [
        m.date,
        m.mealCategory,
        m.foodName,
        m.quantity,
        m.servingUnit,
        m.calories,
        m.protein,
        m.carbs,
        m.fat,
        m.fibre,
      ]);
    exportRowsToCsv(
      ['Date', 'Category', 'Food', 'Quantity', 'Unit', 'Calories', 'Protein_g', 'Carbs_g', 'Fat_g', 'Fibre_g'],
      rows,
      `nutrition-report-${today}.csv`
    );
    showToast('Exported nutrition CSV.');
  };

  const handleExportWorkoutsCsv = () => {
    const rows = sessions
      .filter((s) => dateSet.has(s.date))
      .map((s) => [s.date, s.title, s.status, s.durationMinutes, s.notes ?? '']);
    exportRowsToCsv(
      ['Date', 'Title', 'Status', 'Duration_min', 'Notes'],
      rows,
      `workouts-report-${today}.csv`
    );
    showToast('Exported workouts CSV.');
  };

  const handleExportBodyCsv = () => {
    const rows = measurements
      .filter((m) => dateSet.has(m.date))
      .map((m) => [
        m.date,
        m.weightKg !== undefined ? kgToDisplay(m.weightKg, settings.weightUnit) : '',
        m.waistCm ?? '',
        m.chestCm ?? '',
        m.shouldersCm ?? '',
        m.armsCm ?? '',
        m.thighsCm ?? '',
        m.bodyFatPercent ?? '',
      ]);
    exportRowsToCsv(
      [
        'Date',
        `Weight_${settings.weightUnit}`,
        'Waist_cm',
        'Chest_cm',
        'Shoulders_cm',
        'Arms_cm',
        'Thighs_cm',
        'BodyFat_pct',
      ],
      rows,
      `body-measurements-${today}.csv`
    );
    showToast('Exported body measurements CSV.');
  };

  const filteredSleep = sleepLogs.filter((s) => dateSet.has(s.date));
  const avgSleepHours = filteredSleep.length
    ? round(
        filteredSleep.reduce((a, b) => a + b.durationMinutes, 0) / filteredSleep.length / 60,
        1
      )
    : 0;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Analytics &amp; Reports
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Data-driven insights computed strictly from your saved records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleExportNutritionCsv} className={btnSecondaryClass}>
            <Download className="w-4 h-4" />
            Nutrition CSV
          </button>
          <button type="button" onClick={handleExportWorkoutsCsv} className={btnSecondaryClass}>
            <Download className="w-4 h-4" />
            Workouts CSV
          </button>
          <button type="button" onClick={handleExportBodyCsv} className={btnSecondaryClass}>
            <Download className="w-4 h-4" />
            Body CSV
          </button>
        </div>
      </div>

      {/* Date Range Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
          {(
            [
              ['7', '7d'],
              ['30', '30d'],
              ['90', '90d'],
              ['180', '6m'],
              ['365', '1y'],
              ['custom', 'Custom'],
            ] as const
          ).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setPreset(val)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer',
                preset === val
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              )}
            >
              {lbl}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className={cn(inputClass, 'w-auto')}
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className={cn(inputClass, 'w-auto')}
            />
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Avg Calories</p>
          <p className="text-xl font-bold tabular-nums mt-1">{nutritionAvg.avgCalories} kcal</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Avg Protein</p>
          <p className="text-xl font-bold tabular-nums mt-1">{nutritionAvg.avgProtein} g</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Gym Sessions</p>
          <p className="text-xl font-bold tabular-nums mt-1">{workoutStats.completedGymSessions}</p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500">Avg Sleep</p>
          <p className="text-xl font-bold tabular-nums mt-1">
            {avgSleepHours > 0 ? `${avgSleepHours} h` : '—'}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-surface p-5">
          <h2 className="text-sm font-semibold mb-4">Calorie Intake Trend</h2>
          {nutritionAvg.daysWithData === 0 ? (
            <EmptyState
              icon={<BarChart3 className="w-5 h-5" />}
              title="No nutrition data"
              description="Log meals to view calorie trends for this period."
            />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="calories" name="Calories" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <h2 className="text-sm font-semibold mb-4">Protein, Carbs &amp; Fat (g)</h2>
          {nutritionAvg.daysWithData === 0 ? (
            <EmptyState
              icon={<BarChart3 className="w-5 h-5" />}
              title="No macro data"
              description="Log meals to compare protein, carbohydrate, and fat trends."
            />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="protein" name="Protein" stroke="#2563eb" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="carbs" name="Carbs" stroke="#10b981" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="fat" name="Fat" stroke="#f59e0b" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <h2 className="text-sm font-semibold mb-4">Body Weight &amp; Waist</h2>
          {bodySeries.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="w-5 h-5" />}
              title="No body measurements"
              description="Record weight or waist measurements to track transformation."
            />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={bodySeries}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="weight" name={`Weight (${settings.weightUnit})`} stroke="#2563eb" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="waist" name="Waist (cm)" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card-surface p-5">
          <h2 className="text-sm font-semibold mb-4">Sleep Duration (hours)</h2>
          {filteredSleep.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="w-5 h-5" />}
              title="No sleep records"
              description="Log nightly sleep entries to monitor trends."
            />
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="sleepHours" name="Hours" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Habit Consistency Ranking */}
      <div className="card-surface p-5 space-y-3">
        <h2 className="text-sm font-semibold">Habit Performance ({dateKeys.length} days)</h2>
        {habitRanking.length === 0 ? (
          <p className="text-xs text-slate-500">No active habits found.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {habitRanking.map((h) => (
              <div key={h.name} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium truncate">{h.name}</p>
                  <p className="text-xs text-slate-500">
                    {h.completedCount} completed · {h.partialCount} partial · {h.missedCount} missed · {h.skippedCount} skipped
                  </p>
                </div>
                <span className="font-bold tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                  {h.completionRate}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
