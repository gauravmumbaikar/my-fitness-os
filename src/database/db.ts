import Dexie, { type Table } from 'dexie';
import type {
  BodyMeasurement,
  CardioLog,
  DailyNote,
  Exercise,
  FoodItem,
  Habit,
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
  createDefaultHabits,
  createStarterExercises,
  DEFAULT_USER_SETTINGS,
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
  habitLogs!: Table<HabitLog, string>;
  dailyNotes!: Table<DailyNote, string>;

  constructor() {
    super('PersonalFitnessOS');

    // Version 1 schema with proper indexes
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

    // Future-safe migration slot: version 2 example can be appended here cleanly.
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
