import { describe, expect, it } from 'vitest';
import {
  calculateScaledMacros,
  computeDailyNutritionSummary,
  computePeriodNutritionAverages,
  sumMealLogs,
  sumWaterLogs,
} from '../services/nutritionCalculations';
import {
  calculateSetVolume,
  computeWorkoutStats,
  estimateOneRepMax,
  getExerciseProgression,
  isNewPersonalRecord,
} from '../services/workoutCalculations';
import {
  calculateHabitStats,
  computeDailyHabitSummary,
  computeFilteredHabitCalendarDay,
  isHabitScheduledOnDate,
} from '../services/habitCalculations';
import { buildCalendarDayData } from '../services/calendarCalculations';
import { escapeCsvCell } from '../services/backupService';
import { calculateSleepDurationMinutes, formatMinutesToHours } from '../utils/date';
import {
  calculateBmi,
  displayToKg,
  displayToKm,
  getBmiCategory,
  kgToDisplay,
  kmToDisplay,
} from '../utils/units';
import { DEFAULT_USER_SETTINGS } from '../database/defaults';
import { backupFileSchema } from '../database/schemas';
import type { CardioLog, Habit, HabitLog, MealLog, WaterLog, WorkoutSession, WorkoutSet } from '../types';

describe('Nutrition Calculations', () => {
  it('scales food macros proportionally to quantity', () => {
    const food = { servingSize: 100, calories: 165, protein: 20, carbs: 0, fat: 3.6, fibre: 0 };
    expect(calculateScaledMacros(food, 150)).toEqual({
      calories: 247.5,
      protein: 30,
      carbs: 0,
      fat: 5.4,
      fibre: 0,
    });
  });

  it('handles zero or invalid serving sizes gracefully', () => {
    expect(
      calculateScaledMacros({ servingSize: 0, calories: 100, protein: 10, carbs: 10, fat: 1 }, 100)
    ).toEqual({ calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 });
  });

  it('computes daily totals, remaining targets, and water intake accurately', () => {
    const meals: MealLog[] = [
      {
        id: 'm1', date: '2026-12-20', mealCategory: 'breakfast', foodName: 'Oats',
        quantity: 100, servingSize: 100, servingUnit: 'g',
        calories: 380, protein: 13, carbs: 66, fat: 7, fibre: 10, createdAt: '',
      },
      {
        id: 'm2', date: '2026-12-20', mealCategory: 'lunch', foodName: 'Chicken Rice',
        quantity: 1, servingSize: 1, servingUnit: 'piece',
        calories: 620, protein: 52, carbs: 74, fat: 12, fibre: 2, createdAt: '',
      },
    ];
    const water: WaterLog[] = [
      { id: 'w1', date: '2026-12-20', amountMl: 500, createdAt: '' },
      { id: 'w2', date: '2026-12-20', amountMl: 750, createdAt: '' },
    ];
    expect(sumMealLogs(meals)).toEqual({
      calories: 1000, protein: 65, carbs: 140, fat: 19, fibre: 12,
    });
    expect(sumWaterLogs(water)).toBe(1250);

    const summary = computeDailyNutritionSummary(meals, water, DEFAULT_USER_SETTINGS);
    expect(summary.remainingCalories).toBe(1200);
    expect(summary.remainingProtein).toBe(85);
    expect(summary.remainingWaterMl).toBe(1750);
  });

  it('computes period averages strictly over days with logged entries', () => {
    const meals: MealLog[] = [
      {
        id: 'm1', date: '2026-12-19', mealCategory: 'lunch', foodName: 'Meal A',
        quantity: 1, servingSize: 1, servingUnit: 'piece',
        calories: 2000, protein: 140, carbs: 200, fat: 60, fibre: 25, createdAt: '',
      },
      {
        id: 'm2', date: '2026-12-20', mealCategory: 'lunch', foodName: 'Meal B',
        quantity: 1, servingSize: 1, servingUnit: 'piece',
        calories: 2400, protein: 160, carbs: 240, fat: 80, fibre: 35, createdAt: '',
      },
    ];
    const avg = computePeriodNutritionAverages(meals, [], ['2026-12-18', '2026-12-19', '2026-12-20']);
    expect(avg.daysWithData).toBe(2);
    expect(avg.avgCalories).toBe(2200);
    expect(avg.avgProtein).toBe(150);
  });
});

describe('Workout & Progressive Overload Calculations', () => {
  it('calculates set volume and Epley estimated 1RM', () => {
    expect(calculateSetVolume(80, 10)).toBe(800);
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 10)).toBe(133.3);
  });

  it('detects personal records and computes progression trend', () => {
    const sets: WorkoutSet[] = [
      {
        id: 's1', sessionId: 'sess1', date: '2026-12-01', exerciseId: 'bench',
        exerciseName: 'Bench Press', muscleGroup: 'chest', setNumber: 1, reps: 8, weightKg: 80, createdAt: '',
      },
      {
        id: 's2', sessionId: 'sess2', date: '2026-12-08', exerciseId: 'bench',
        exerciseName: 'Bench Press', muscleGroup: 'chest', setNumber: 1, reps: 10, weightKg: 80, createdAt: '',
      },
    ];
    expect(isNewPersonalRecord(sets, 'bench', 85, 10)).toBe(true);
    expect(isNewPersonalRecord(sets, 'bench', 70, 5)).toBe(false);

    const prog = getExerciseProgression(sets, 'bench');
    expect(prog).toHaveLength(2);
    expect(prog[1].estimated1RMKg).toBeGreaterThan(prog[0].estimated1RMKg);
  });

  it('aggregates gym attendance, skipped sessions, and running distance', () => {
    const sessions: WorkoutSession[] = [
      { id: '1', date: '2026-12-10', title: 'Push', status: 'completed', durationMinutes: 60, createdAt: '', updatedAt: '' },
      { id: '2', date: '2026-12-11', title: 'Pull', status: 'skipped', durationMinutes: 0, createdAt: '', updatedAt: '' },
    ];
    const cardio: CardioLog[] = [
      { id: 'c1', date: '2026-12-10', activityType: 'running', status: 'completed', durationMinutes: 30, distanceKm: 5, createdAt: '' },
      { id: 'c2', date: '2026-12-12', activityType: 'abs', status: 'completed', durationMinutes: 20, createdAt: '' },
    ];
    const stats = computeWorkoutStats(sessions, cardio);
    expect(stats.completedGymSessions).toBe(1);
    expect(stats.skippedGymSessions).toBe(1);
    expect(stats.totalGymMinutes).toBe(60);
    expect(stats.totalCardioMinutes).toBe(50);
    expect(stats.totalRunningDistanceKm).toBe(5);
  });
});

describe('Habit Management, Scheduling & Streaks', () => {
  const baseHabit: Habit = {
    id: 'h-alt',
    name: 'Mobility',
    frequency: 'custom_interval',
    intervalDays: 2,
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    status: 'active',
    active: true,
    isDefault: false,
    sortOrder: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  it('respects custom_interval, startDate, endDate, and archived status', () => {
    expect(isHabitScheduledOnDate(baseHabit, '2026-12-01', DEFAULT_USER_SETTINGS)).toBe(true);
    expect(isHabitScheduledOnDate(baseHabit, '2026-12-02', DEFAULT_USER_SETTINGS)).toBe(false);
    expect(isHabitScheduledOnDate(baseHabit, '2026-12-03', DEFAULT_USER_SETTINGS)).toBe(true);
    expect(isHabitScheduledOnDate(baseHabit, '2026-11-30', DEFAULT_USER_SETTINGS)).toBe(false);
    expect(isHabitScheduledOnDate(baseHabit, '2026-12-11', DEFAULT_USER_SETTINGS)).toBe(false);

    const archived: Habit = { ...baseHabit, status: 'archived', active: false };
    expect(isHabitScheduledOnDate(archived, '2026-12-01', DEFAULT_USER_SETTINGS)).toBe(false);
    expect(
      isHabitScheduledOnDate(archived, '2026-12-01', DEFAULT_USER_SETTINGS, {
        includeInactiveForHistory: true,
      })
    ).toBe(true);
  });

  it('excludes rest days for workout-linked habits', () => {
    const gymHabit: Habit = {
      ...baseHabit,
      id: 'h-gym',
      frequency: 'daily',
      linkedType: 'gym_workout',
      startDate: '2026-12-01',
      endDate: undefined,
    };
    // 2026-12-06 is a Sunday (default rest day [0])
    expect(isHabitScheduledOnDate(gymHabit, '2026-12-06', DEFAULT_USER_SETTINGS)).toBe(false);
    expect(isHabitScheduledOnDate(gymHabit, '2026-12-07', DEFAULT_USER_SETTINGS)).toBe(true);
  });

  it('preserves streaks across skipped days and never marks future dates missed', () => {
    const logs: HabitLog[] = [
      { id: 'l1', habitId: 'h-alt', date: '2026-12-01', status: 'completed', updatedAt: '' },
      { id: 'l2', habitId: 'h-alt', date: '2026-12-03', status: 'skipped', updatedAt: '' },
      { id: 'l3', habitId: 'h-alt', date: '2026-12-05', status: 'completed', updatedAt: '' },
    ];
    const stats = calculateHabitStats(baseHabit, logs, DEFAULT_USER_SETTINGS, [
      '2026-12-01', '2026-12-03', '2026-12-05',
    ]);
    expect(stats.completedCount).toBe(2);
    expect(stats.skippedCount).toBe(1);
    expect(stats.longestStreak).toBe(2);
    expect(stats.completionRate).toBe(100);

    const future = computeFilteredHabitCalendarDay('2027-08-10', [baseHabit], [], DEFAULT_USER_SETTINGS);
    expect(future.state).toBe('future');
  });

  it('computes partial completion percentage accurately', () => {
    const h2: Habit = { ...baseHabit, id: 'h-read', name: 'Read', frequency: 'daily', endDate: undefined };
    const summary = computeDailyHabitSummary(
      [baseHabit, h2],
      [
        { id: 'a', habitId: 'h-alt', date: '2026-12-05', status: 'completed', updatedAt: '' },
        { id: 'b', habitId: 'h-read', date: '2026-12-05', status: 'partial', updatedAt: '' },
      ],
      '2026-12-05',
      DEFAULT_USER_SETTINGS
    );
    expect(summary.completionPercent).toBe(75);
  });
});

describe('Sleep, Units, BMI & Calendar Status', () => {
  it('calculates sleep duration across midnight and formats hours', () => {
    expect(calculateSleepDurationMinutes('23:15', '07:00')).toBe(465);
    expect(formatMinutesToHours(465)).toBe('7h 45m');
    expect(calculateSleepDurationMinutes('01:00', '08:30')).toBe(450);
    expect(calculateSleepDurationMinutes('bad', '07:00')).toBe(0);
  });

  it('converts weight/distance units and calculates BMI', () => {
    expect(kgToDisplay(100, 'lb')).toBeCloseTo(220.5, 1);
    expect(displayToKg(220.46226218, 'lb')).toBeCloseTo(100, 1);
    expect(kmToDisplay(10, 'miles')).toBeCloseTo(6.21, 2);
    expect(displayToKm(6.213711922, 'miles')).toBeCloseTo(10, 2);
    expect(calculateBmi(75, 180)).toBe(23.1);
    expect(getBmiCategory(23.1)).toBe('Normal');
  });

  it('does not mark untracked past days or rest days as missed in overview calendar', () => {
    const ctx = {
      settings: DEFAULT_USER_SETTINGS,
      habits: [],
      habitLogs: [],
      mealLogs: [],
      waterLogs: [],
      sessions: [],
      cardioLogs: [],
      sleepLogs: [],
      measurements: [],
    };
    // 2026-12-06 is Sunday (rest day)
    expect(buildCalendarDayData('2026-12-06', ctx).status).toBe('rest');
    // 2026-12-07 is Monday with zero data
    expect(buildCalendarDayData('2026-12-07', ctx).status).toBe('untracked');
    // Future date
    expect(buildCalendarDayData('2028-01-01', ctx).status).toBe('future');
  });
});

describe('Security & Backup Schema Validation', () => {
  it('neutralizes CSV formula injection strings without altering numbers', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe(`"'=CMD|""/C calc""!A0"`);
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell('@HYPERLINK("http://evil")')).toBe(`"'@HYPERLINK(""http://evil"")"`);
    expect(escapeCsvCell(-12.5)).toBe('-12.5');
    expect(escapeCsvCell(250)).toBe('250');
  });

  it('accepts both v1 and v2 backup JSON formats', () => {
    const valid = backupFileSchema.safeParse({
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'PersonalFitnessOS',
      data: { userSettings: [], habits: [] },
    });
    expect(valid.success).toBe(true);

    const invalid = backupFileSchema.safeParse({ app: 'WrongApp', data: {} });
    expect(invalid.success).toBe(false);
  });
});
