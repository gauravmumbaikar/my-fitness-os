export type ThemeMode = 'light' | 'dark' | 'system';
export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'km' | 'miles';
export type FitnessGoal = 'muscle_gain' | 'fat_loss' | 'body_recomposition' | 'general_fitness';
export type Gender = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export type MealCategory =
  | 'breakfast'
  | 'mid_morning_snack'
  | 'lunch'
  | 'evening_snack'
  | 'pre_workout'
  | 'post_workout'
  | 'dinner'
  | 'other';

export const MEAL_CATEGORY_LABELS: Record<MealCategory, string> = {
  breakfast: 'Breakfast',
  mid_morning_snack: 'Mid-morning snack',
  lunch: 'Lunch',
  evening_snack: 'Evening snack',
  pre_workout: 'Pre-workout',
  post_workout: 'Post-workout',
  dinner: 'Dinner',
  other: 'Other',
};

export const MEAL_CATEGORIES: MealCategory[] = [
  'breakfast',
  'mid_morning_snack',
  'lunch',
  'evening_snack',
  'pre_workout',
  'post_workout',
  'dinner',
  'other',
];

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'legs'
  | 'abs'
  | 'full_body'
  | 'cardio';

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  legs: 'Legs',
  abs: 'Abs',
  full_body: 'Full body',
  cardio: 'Cardio',
};

export const MUSCLE_GROUPS: MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'legs',
  'abs',
  'full_body',
  'cardio',
];

export type HabitStatus = 'completed' | 'partial' | 'missed' | 'skipped';
export type HabitFrequency = 'daily' | 'weekly' | 'specific_days' | 'custom_interval';
export type HabitLifecycleStatus = 'active' | 'paused' | 'archived';
export type PhotoCategory = 'front' | 'side' | 'back';
export type MorningActivityType = 'running' | 'abs';
export type ActivityCompletionStatus = 'completed' | 'skipped';

export type CalendarIndicatorStyle = 'dot' | 'bar' | 'ring' | 'badge';

export interface CalendarPreferences {
  completedColor: string;
  partialColor: string;
  missedColor: string;
  skippedColor: string;
  restColor: string;
  indicatorStyle: CalendarIndicatorStyle;
  showPercentage: boolean;
}

export interface HabitCategory {
  id: string;
  name: string;
  color: string;
  description?: string;
  isDefault: boolean;
  archived?: boolean;
  sortOrder: number;
  createdAt: string;
}

// 0 = Sunday, 1 = Monday, ... 6 = Saturday
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const DAY_FULL_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export interface UserSettings {
  id: 'default';
  // Personal info
  age?: number;
  gender?: Gender;
  heightCm?: number;
  currentWeightKg?: number;
  fitnessGoal: FitnessGoal;
  // Nutrition targets (never hardcoded in logic; always read from here)
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatTargetG: number;
  fibreTargetG: number;
  waterTargetMl: number;
  // Workout preferences
  weeklyGymFrequency: number;
  preferredWorkoutDays: DayOfWeek[]; // Empty by default so user configures them
  morningRoutineMinutes: number;
  morningRunningDays: DayOfWeek[];
  morningAbsDays: DayOfWeek[];
  restDays: DayOfWeek[]; // Default [0] (Sunday)
  // Sleep target
  sleepTargetMinutes: number;
  // App preferences
  theme: ThemeMode;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  defaultDashboardMode: 'today' | 'last_visited';
  calendarPrefs?: CalendarPreferences;
  updatedAt: string;
}

export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  servingSize: number; // e.g., 100
  servingUnit: 'g' | 'ml' | 'piece' | 'scoop' | 'cup' | 'tbsp';
  calories: number; // per servingSize
  protein: number;
  carbs: number;
  fat: number;
  fibre?: number;
  isCustom: boolean;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MealLog {
  id: string;
  date: string; // YYYY-MM-DD local
  mealCategory: MealCategory;
  foodId?: string;
  foodName: string;
  quantity: number; // in servingUnit (grams/ml/servings)
  servingSize: number; // reference base size
  servingUnit: FoodItem['servingUnit'];
  // Computed macro totals for the logged quantity
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
  createdAt: string;
}

export interface SavedMealIngredient {
  foodId?: string;
  foodName: string;
  quantity: number;
  servingSize: number;
  servingUnit: FoodItem['servingUnit'];
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
}

export interface SavedMeal {
  id: string;
  name: string;
  defaultCategory: MealCategory;
  ingredients: SavedMealIngredient[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  totalFibre: number;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WaterLog {
  id: string;
  date: string; // YYYY-MM-DD local
  amountMl: number;
  createdAt: string;
}

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  notes?: string;
  isCustom: boolean;
  archived?: boolean;
  createdAt: string;
}

export interface WorkoutPlanExercise {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetReps: string; // e.g. "8-12"
  restSeconds?: number;
  notes?: string;
}

export interface WorkoutPlan {
  id: string;
  name: string;
  description?: string;
  isTemplate: boolean;
  exercises: WorkoutPlanExercise[];
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutSession {
  id: string;
  date: string; // YYYY-MM-DD local
  title: string;
  planId?: string;
  status: ActivityCompletionStatus;
  durationMinutes: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutSet {
  id: string;
  sessionId: string;
  date: string; // YYYY-MM-DD local
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  setNumber: number;
  reps: number;
  weightKg: number; // Stored in kg internally
  restSeconds?: number;
  notes?: string;
  isPersonalRecord?: boolean;
  createdAt: string;
}

export interface CardioLog {
  id: string;
  date: string; // YYYY-MM-DD local
  activityType: MorningActivityType;
  status: ActivityCompletionStatus;
  durationMinutes: number;
  distanceKm?: number; // Stored in km internally
  caloriesBurned?: number; // Optional manual entry
  notes?: string;
  createdAt: string;
}

export interface BodyMeasurement {
  id: string;
  date: string; // YYYY-MM-DD local
  weightKg?: number;
  waistCm?: number;
  chestCm?: number;
  shouldersCm?: number;
  armsCm?: number;
  forearmsCm?: number;
  thighsCm?: number;
  calvesCm?: number;
  neckCm?: number;
  bodyFatPercent?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProgressPhoto {
  id: string;
  date: string; // YYYY-MM-DD local
  category: PhotoCategory;
  blob: Blob;
  mimeType: string;
  notes?: string;
  createdAt: string;
}

export interface SleepLog {
  id: string;
  date: string; // Wake-up date YYYY-MM-DD local (unique per day)
  bedtime: string; // HH:mm
  wakeTime: string; // HH:mm
  durationMinutes: number; // Calculated across midnight
  quality: number; // 1–5 manual
  energy: number; // 1–5 manual
  soreness: number; // 1–5 manual
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Habit {
  id: string;
  name: string;
  description?: string;
  categoryId?: string;
  icon?: string;
  color?: string;
  frequency: HabitFrequency;
  specificDays?: DayOfWeek[]; // Used when frequency === 'specific_days'
  weeklyTarget?: number; // Used when frequency === 'weekly'
  intervalDays?: number; // Used when frequency === 'custom_interval'
  dailyTargetLabel?: string; // Optional daily or weekly target label e.g. "30 min", "3 L"
  startDate?: string; // YYYY-MM-DD inclusive
  endDate?: string; // YYYY-MM-DD optional inclusive
  status?: HabitLifecycleStatus; // 'active' | 'paused' | 'archived'
  linkedType?: 'morning_exercise' | 'gym_workout' | 'calories' | 'protein' | 'water' | 'sleep';
  active: boolean; // Kept in sync with status === 'active'
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt?: string;
  scheduleUpdatedAt?: string;
}

export interface HabitLog {
  id: string;
  habitId: string;
  date: string; // YYYY-MM-DD local
  status: HabitStatus;
  notes?: string;
  updatedAt: string;
}

export interface DailyNote {
  id: string; // Same as date YYYY-MM-DD
  date: string;
  content: string;
  updatedAt: string;
}

export type CalendarDayStatus = 'completed' | 'partial' | 'missed' | 'rest' | 'untracked' | 'future';
