import type { Exercise, Habit, UserSettings } from '../types';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  id: 'default',
  fitnessGoal: 'general_fitness',
  calorieTarget: 2200,
  proteinTargetG: 150,
  carbsTargetG: 220,
  fatTargetG: 70,
  fibreTargetG: 30,
  waterTargetMl: 3000,
  weeklyGymFrequency: 5,
  // Intentionally empty so the user configures their own gym training days
  preferredWorkoutDays: [],
  morningRoutineMinutes: 30,
  morningRunningDays: [1, 3, 5], // Mon, Wed, Fri alternating
  morningAbsDays: [2, 4, 6], // Tue, Thu, Sat alternating
  restDays: [0], // Sunday complete rest day
  sleepTargetMinutes: 480, // 8 hours
  theme: 'light',
  weightUnit: 'kg',
  distanceUnit: 'km',
  defaultDashboardMode: 'today',
  updatedAt: new Date().toISOString(),
};

export function createDefaultHabits(): Habit[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'habit-morning-exercise',
      name: 'Morning running or abs workout',
      description: '30-minute morning routine (alternating running & abs)',
      frequency: 'specific_days',
      specificDays: [1, 2, 3, 4, 5, 6],
      linkedType: 'morning_exercise',
      active: true,
      isDefault: true,
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: 'habit-gym-workout',
      name: 'Gym workout',
      description: 'Strength training session (5 days/week target)',
      frequency: 'weekly',
      weeklyTarget: 5,
      linkedType: 'gym_workout',
      active: true,
      isDefault: true,
      sortOrder: 2,
      createdAt: now,
    },
    {
      id: 'habit-calorie-target',
      name: 'Calorie target achieved',
      description: 'Stay within your daily calorie target',
      frequency: 'daily',
      linkedType: 'calories',
      active: true,
      isDefault: true,
      sortOrder: 3,
      createdAt: now,
    },
    {
      id: 'habit-protein-target',
      name: 'Protein target achieved',
      description: 'Reach your daily protein target',
      frequency: 'daily',
      linkedType: 'protein',
      active: true,
      isDefault: true,
      sortOrder: 4,
      createdAt: now,
    },
    {
      id: 'habit-water-target',
      name: 'Water target achieved',
      description: 'Hit your daily hydration target',
      frequency: 'daily',
      linkedType: 'water',
      active: true,
      isDefault: true,
      sortOrder: 5,
      createdAt: now,
    },
    {
      id: 'habit-supplements',
      name: 'Supplement intake',
      description: 'Take your scheduled daily supplements',
      frequency: 'daily',
      active: true,
      isDefault: true,
      sortOrder: 6,
      createdAt: now,
    },
    {
      id: 'habit-sleep-target',
      name: 'Sleep target achieved',
      description: 'Meet your configured sleep duration target',
      frequency: 'daily',
      linkedType: 'sleep',
      active: true,
      isDefault: true,
      sortOrder: 7,
      createdAt: now,
    },
  ];
}

/**
 * Starter exercise catalog (reference definitions only — zero fake logs or progress).
 */
export function createStarterExercises(): Exercise[] {
  const now = new Date().toISOString();
  const list: Array<{ name: string; muscleGroup: Exercise['muscleGroup'] }> = [
    { name: 'Barbell Bench Press', muscleGroup: 'chest' },
    { name: 'Incline Dumbbell Press', muscleGroup: 'chest' },
    { name: 'Push-Ups', muscleGroup: 'chest' },
    { name: 'Cable Chest Fly', muscleGroup: 'chest' },
    { name: 'Pull-Ups', muscleGroup: 'back' },
    { name: 'Barbell Row', muscleGroup: 'back' },
    { name: 'Lat Pulldown', muscleGroup: 'back' },
    { name: 'Seated Cable Row', muscleGroup: 'back' },
    { name: 'Deadlift', muscleGroup: 'back' },
    { name: 'Overhead Barbell Press', muscleGroup: 'shoulders' },
    { name: 'Dumbbell Lateral Raise', muscleGroup: 'shoulders' },
    { name: 'Face Pull', muscleGroup: 'shoulders' },
    { name: 'Barbell Bicep Curl', muscleGroup: 'biceps' },
    { name: 'Hammer Curl', muscleGroup: 'biceps' },
    { name: 'Tricep Rope Pushdown', muscleGroup: 'triceps' },
    { name: 'Overhead Tricep Extension', muscleGroup: 'triceps' },
    { name: 'Wrist Curl', muscleGroup: 'forearms' },
    { name: 'Barbell Back Squat', muscleGroup: 'legs' },
    { name: 'Romanian Deadlift', muscleGroup: 'legs' },
    { name: 'Leg Press', muscleGroup: 'legs' },
    { name: 'Walking Lunges', muscleGroup: 'legs' },
    { name: 'Standing Calf Raise', muscleGroup: 'legs' },
    { name: 'Plank', muscleGroup: 'abs' },
    { name: 'Hanging Leg Raise', muscleGroup: 'abs' },
    { name: 'Cable Crunch', muscleGroup: 'abs' },
    { name: 'Burpees', muscleGroup: 'full_body' },
    { name: 'Treadmill Run', muscleGroup: 'cardio' },
  ];

  return list.map((item, idx) => ({
    id: `exercise-starter-${idx + 1}`,
    name: item.name,
    muscleGroup: item.muscleGroup,
    isCustom: false,
    createdAt: now,
  }));
}
