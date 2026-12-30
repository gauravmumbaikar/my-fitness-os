import type { FoodItem, MealLog, UserSettings, WaterLog } from '../types';
import { round } from '../utils/cn';

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
}

export interface DailyNutritionSummary extends MacroTotals {
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  fibreTarget: number;
  waterTargetMl: number;
  remainingCalories: number;
  remainingProtein: number;
  waterMl: number;
  remainingWaterMl: number;
  mealCount: number;
}

/**
 * Computes scaled macros for a food item given the consumed quantity.
 * Example: 100g with 20g protein -> 150g yields 30g protein.
 */
export function calculateScaledMacros(
  food: Pick<FoodItem, 'servingSize' | 'calories' | 'protein' | 'carbs' | 'fat' | 'fibre'>,
  quantity: number
): MacroTotals {
  if (!food.servingSize || food.servingSize <= 0 || quantity <= 0) {
    return { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };
  }
  const factor = quantity / food.servingSize;
  return {
    calories: round(food.calories * factor, 1),
    protein: round(food.protein * factor, 1),
    carbs: round(food.carbs * factor, 1),
    fat: round(food.fat * factor, 1),
    fibre: round((food.fibre ?? 0) * factor, 1),
  };
}

export function sumMealLogs(logs: MealLog[]): MacroTotals {
  const totals = logs.reduce(
    (acc, log) => ({
      calories: acc.calories + log.calories,
      protein: acc.protein + log.protein,
      carbs: acc.carbs + log.carbs,
      fat: acc.fat + log.fat,
      fibre: acc.fibre + (log.fibre ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 }
  );
  return {
    calories: round(totals.calories, 0),
    protein: round(totals.protein, 1),
    carbs: round(totals.carbs, 1),
    fat: round(totals.fat, 1),
    fibre: round(totals.fibre, 1),
  };
}

export function sumWaterLogs(logs: WaterLog[]): number {
  return Math.round(logs.reduce((acc, l) => acc + l.amountMl, 0));
}

export function computeDailyNutritionSummary(
  mealLogs: MealLog[],
  waterLogs: WaterLog[],
  settings: UserSettings
): DailyNutritionSummary {
  const macros = sumMealLogs(mealLogs);
  const waterMl = sumWaterLogs(waterLogs);
  return {
    ...macros,
    calorieTarget: settings.calorieTarget,
    proteinTarget: settings.proteinTargetG,
    carbsTarget: settings.carbsTargetG,
    fatTarget: settings.fatTargetG,
    fibreTarget: settings.fibreTargetG,
    waterTargetMl: settings.waterTargetMl,
    remainingCalories: round(settings.calorieTarget - macros.calories, 0),
    remainingProtein: round(settings.proteinTargetG - macros.protein, 1),
    waterMl,
    remainingWaterMl: Math.max(0, settings.waterTargetMl - waterMl),
    mealCount: mealLogs.length,
  };
}

export interface PeriodNutritionAverage {
  daysWithData: number;
  avgCalories: number;
  avgProtein: number;
  avgCarbs: number;
  avgFat: number;
  avgFibre: number;
  avgWaterMl: number;
}

export function computePeriodNutritionAverages(
  mealLogs: MealLog[],
  waterLogs: WaterLog[],
  dateKeys: string[]
): PeriodNutritionAverage {
  const mealsByDate = new Map<string, MealLog[]>();
  const waterByDate = new Map<string, number>();

  for (const log of mealLogs) {
    if (!dateKeys.includes(log.date)) continue;
    const arr = mealsByDate.get(log.date) ?? [];
    arr.push(log);
    mealsByDate.set(log.date, arr);
  }
  for (const log of waterLogs) {
    if (!dateKeys.includes(log.date)) continue;
    waterByDate.set(log.date, (waterByDate.get(log.date) ?? 0) + log.amountMl);
  }

  let totalCal = 0;
  let totalPro = 0;
  let totalCarbs = 0;
  let totalFat = 0;
  let totalFibre = 0;
  let daysWithMeals = 0;

  for (const [, logs] of mealsByDate.entries()) {
    if (logs.length === 0) continue;
    const sum = sumMealLogs(logs);
    totalCal += sum.calories;
    totalPro += sum.protein;
    totalCarbs += sum.carbs;
    totalFat += sum.fat;
    totalFibre += sum.fibre;
    daysWithMeals += 1;
  }

  const waterDays = waterByDate.size;
  let totalWater = 0;
  for (const val of waterByDate.values()) totalWater += val;

  return {
    daysWithData: daysWithMeals,
    avgCalories: daysWithMeals ? round(totalCal / daysWithMeals, 0) : 0,
    avgProtein: daysWithMeals ? round(totalPro / daysWithMeals, 1) : 0,
    avgCarbs: daysWithMeals ? round(totalCarbs / daysWithMeals, 1) : 0,
    avgFat: daysWithMeals ? round(totalFat / daysWithMeals, 1) : 0,
    avgFibre: daysWithMeals ? round(totalFibre / daysWithMeals, 1) : 0,
    avgWaterMl: waterDays ? Math.round(totalWater / waterDays) : 0,
  };
}
