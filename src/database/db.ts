import Dexie, { type Table } from 'dexie';
import type {
  BodyMeasurement,
  CardioLog,
  DailyNote,
  Exercise,
  FoodItem,
  Habit,
  HabitCategory,
  HabitLog,
  MealLog,
  ProgressPhoto,
  SavedMeal,
  SleepLog,
  UserSettings,
  WaterLog,
  WorkoutPlan,
  WorkoutSession,
  WorkoutSet,
} from '../types';
import {
  createDefaultHabitCategories,
  createDefaultHabits,
  createStarterExercises,
  DEFAULT_CALENDAR_PREFS,
  DEFAULT_USER_SETTINGS,
  inferDefaultCategoryForHabit,
} from './defaults';

export class FitnessOSDatabase extends Dexie {
  userSettings!: Table<UserSettings, string>;
  foodItems!: Table<FoodItem, string>;
  mealLogs!: Table<MealLog, string>;
  savedMeals!: Table<SavedMeal, string>;
  waterLogs!: Table<WaterLog, string>;
  workoutPlans!: Table<WorkoutPlan, string>;
  exercises!: Table<Exercise, string>;
  workoutSessions!: Table<WorkoutSession, string>;
  workoutSets!: Table<WorkoutSet, string>;
  cardioLogs!: Table<CardioLog, string>;
  bodyMeasurements!: Table<BodyMeasurement, string>;
  progressPhotos!: Table<ProgressPhoto, string>;
  sleepLogs!: Table<SleepLog, string>;
  habits!: Table<Habit, string>;
  habitCategories!: Table<HabitCategory, string>;
  habitLogs!: Table<HabitLog, string>;
  dailyNotes!: Table<DailyNote, string>;

  constructor() {
    super('PersonalFitnessOS');

    // Version 1 schema (preserved verbatim for smooth migration from existing installs)
    this.version(1).stores({
      userSettings: 'id',
      foodItems: 'id, name, isCustom',
      mealLogs: 'id, date, mealCategory, foodId, [date+mealCategory]',
      savedMeals: 'id, name, defaultCategory',
      waterLogs: 'id, date',
      workoutPlans: 'id, name, isTemplate',
      exercises: 'id, name, muscleGroup, isCustom',
      workoutSessions: 'id, date, planId, status',
      workoutSets: 'id, sessionId, date, exerciseId, muscleGroup',
      cardioLogs: 'id, date, activityType, status',
      bodyMeasurements: 'id, &date',
      progressPhotos: 'id, date, category',
      sleepLogs: 'id, &date',
      habits: 'id, active, sortOrder',
      habitLogs: 'id, [habitId+date], habitId, date, status',
      dailyNotes: 'id, &date',
    });

    // Version 2: adds habitCategories, status/categoryId indexes on habits, and calendarPrefs defaults.
    // Non-destructive upgrade preserves ALL existing records and historical logs.
    this.version(2)
      .stores({
        userSettings: 'id',
        foodItems: 'id, name, isCustom',
        mealLogs: 'id, date, mealCategory, foodId, [date+mealCategory]',
        savedMeals: 'id, name, defaultCategory',
        waterLogs: 'id, date',
        workoutPlans: 'id, name, isTemplate',
        exercises: 'id, name, muscleGroup, isCustom',
        workoutSessions: 'id, date, planId, status',
        workoutSets: 'id, sessionId, date, exerciseId, muscleGroup',
        cardioLogs: 'id, date, activityType, status',
        bodyMeasurements: 'id, &date',
        progressPhotos: 'id, date, category',
        sleepLogs: 'id, &date',
        habits: 'id, active, status, categoryId, sortOrder',
        habitCategories: 'id, name, sortOrder',
        habitLogs: 'id, [habitId+date], habitId, date, status',
        dailyNotes: 'id, &date',
      })
      .upgrade(async (tx) => {
        const categoriesTable = tx.table<HabitCategory, string>('habitCategories');
        const catCount = await categoriesTable.count();
        if (catCount === 0) {
          await categoriesTable.bulkPut(createDefaultHabitCategories());
        }

        const habitsTable = tx.table<Habit, string>('habits');
        await habitsTable.toCollection().modify((habit) => {
          if (!habit.status) {
            habit.status = habit.active ? 'active' : 'paused';
          }
          if (!habit.categoryId) {
            habit.categoryId = inferDefaultCategoryForHabit(habit);
          }
          if (!habit.icon) {
            habit.icon =
              habit.linkedType === 'morning_exercise'
                ? 'activity'
                : habit.linkedType === 'gym_workout'
                ? 'dumbbell'
                : habit.linkedType === 'calories'
                ? 'flame'
                : habit.linkedType === 'protein'
                ? 'utensils'
                : habit.linkedType === 'water'
                ? 'droplets'
                : habit.linkedType === 'sleep'
                ? 'moon'
                : habit.id.includes('supplement')
                ? 'pill'
                : 'check';
          }
        });

        const settingsTable = tx.table<UserSettings, string>('userSettings');
        await settingsTable.toCollection().modify((s) => {
          if (!s.calendarPrefs) {
            s.calendarPrefs = { ...DEFAULT_CALENDAR_PREFS };
          }
        });
      });
  }
}

export const db = new FitnessOSDatabase();

let initPromise: Promise<void> | null = null;

/**
 * Ensures initial defaults exist in IndexedDB without overwriting any user data.
 * Never seeds fake logs, meals, workouts, measurements, or progress.
 */
export async function initializeDatabase(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const existingSettings = await db.userSettings.get('default');
      if (!existingSettings) {
        await db.userSettings.put({
          ...DEFAULT_USER_SETTINGS,
          updatedAt: new Date().toISOString(),
        });
      } else if (!existingSettings.calendarPrefs) {
        await db.userSettings.update('default', {
          calendarPrefs: { ...DEFAULT_CALENDAR_PREFS },
        });
      }

      const categoryCount = await db.habitCategories.count();
      if (categoryCount === 0) {
        await db.habitCategories.bulkPut(createDefaultHabitCategories());
      }

      const habitCount = await db.habits.count();
      if (habitCount === 0) {
        await db.habits.bulkPut(createDefaultHabits());
      }

      const exerciseCount = await db.exercises.count();
      if (exerciseCount === 0) {
        await db.exercises.bulkPut(createStarterExercises());
      }
    } catch (error) {
      initPromise = null;
      throw error;
    }
  })();
  return initPromise;
}

export function resetInitLock(): void {
  initPromise = null;
}
