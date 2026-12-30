import { z } from 'zod';

export const foodItemSchema = z.object({
  name: z.string().trim().min(1, 'Food name is required').max(120),
  brand: z.string().trim().max(80).optional(),
  servingSize: z.coerce.number().positive('Serving size must be positive'),
  servingUnit: z.enum(['g', 'ml', 'piece', 'scoop', 'cup', 'tbsp']),
  calories: z.coerce.number().min(0, 'Calories cannot be negative'),
  protein: z.coerce.number().min(0, 'Protein cannot be negative'),
  carbs: z.coerce.number().min(0, 'Carbohydrates cannot be negative'),
  fat: z.coerce.number().min(0, 'Fat cannot be negative'),
  fibre: z.coerce.number().min(0, 'Fibre cannot be negative').optional(),
});

export type FoodItemFormValues = z.infer<typeof foodItemSchema>;

export const bodyMeasurementSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
  weightKg: z.coerce.number().positive().max(500).optional().or(z.literal('')),
  waistCm: z.coerce.number().positive().max(300).optional().or(z.literal('')),
  chestCm: z.coerce.number().positive().max(300).optional().or(z.literal('')),
  shouldersCm: z.coerce.number().positive().max(300).optional().or(z.literal('')),
  armsCm: z.coerce.number().positive().max(150).optional().or(z.literal('')),
  forearmsCm: z.coerce.number().positive().max(150).optional().or(z.literal('')),
  thighsCm: z.coerce.number().positive().max(200).optional().or(z.literal('')),
  calvesCm: z.coerce.number().positive().max(150).optional().or(z.literal('')),
  neckCm: z.coerce.number().positive().max(100).optional().or(z.literal('')),
  bodyFatPercent: z.coerce.number().min(1).max(75).optional().or(z.literal('')),
  notes: z.string().max(500).optional(),
});

export const sleepLogSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
  bedtime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
  wakeTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
  quality: z.coerce.number().int().min(1).max(5),
  energy: z.coerce.number().int().min(1).max(5),
  soreness: z.coerce.number().int().min(1).max(5),
  notes: z.string().max(500).optional(),
});

export const settingsSchema = z.object({
  age: z.coerce.number().int().min(10).max(120).optional().or(z.literal('')),
  gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).optional(),
  heightCm: z.coerce.number().min(50).max(260).optional().or(z.literal('')),
  currentWeightKg: z.coerce.number().min(20).max(500).optional().or(z.literal('')),
  fitnessGoal: z.enum(['muscle_gain', 'fat_loss', 'body_recomposition', 'general_fitness']),
  calorieTarget: z.coerce.number().min(500).max(10000),
  proteinTargetG: z.coerce.number().min(10).max(600),
  carbsTargetG: z.coerce.number().min(0).max(1500),
  fatTargetG: z.coerce.number().min(0).max(400),
  fibreTargetG: z.coerce.number().min(0).max(200),
  waterTargetMl: z.coerce.number().min(500).max(15000),
  weeklyGymFrequency: z.coerce.number().int().min(0).max(7),
  morningRoutineMinutes: z.coerce.number().int().min(0).max(240),
  sleepTargetMinutes: z.coerce.number().int().min(180).max(840),
  theme: z.enum(['light', 'dark', 'system']),
  weightUnit: z.enum(['kg', 'lb']),
  distanceUnit: z.enum(['km', 'miles']),
  defaultDashboardMode: z.enum(['today', 'last_visited']),
});

export const backupFileSchema = z.object({
  version: z.number(),
  exportedAt: z.string(),
  app: z.literal('PersonalFitnessOS'),
  data: z.object({
    userSettings: z.array(z.any()).optional(),
    foodItems: z.array(z.any()).optional(),
    mealLogs: z.array(z.any()).optional(),
    savedMeals: z.array(z.any()).optional(),
    waterLogs: z.array(z.any()).optional(),
    workoutPlans: z.array(z.any()).optional(),
    exercises: z.array(z.any()).optional(),
    workoutSessions: z.array(z.any()).optional(),
    workoutSets: z.array(z.any()).optional(),
    cardioLogs: z.array(z.any()).optional(),
    bodyMeasurements: z.array(z.any()).optional(),
    sleepLogs: z.array(z.any()).optional(),
    habits: z.array(z.any()).optional(),
    habitCategories: z.array(z.any()).optional(),
    habitLogs: z.array(z.any()).optional(),
    dailyNotes: z.array(z.any()).optional(),
  }),
});
