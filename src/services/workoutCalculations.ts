import type { CardioLog, WorkoutSession, WorkoutSet } from '../types';
import { round } from '../utils/cn';

/**
 * Epley estimated 1RM formula for progressive overload tracking.
 */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return round(weightKg, 1);
  return round(weightKg * (1 + reps / 30), 1);
}

export function calculateSetVolume(weightKg: number, reps: number): number {
  return round(Math.max(0, weightKg) * Math.max(0, reps), 1);
}

export interface ExerciseProgressionPoint {
  date: string;
  maxWeightKg: number;
  estimated1RMKg: number;
  totalVolumeKg: number;
  bestReps: number;
  setCount: number;
}

export function getExerciseProgression(
  sets: WorkoutSet[],
  exerciseId: string
): ExerciseProgressionPoint[] {
  const byDate = new Map<string, WorkoutSet[]>();
  for (const s of sets) {
    if (s.exerciseId !== exerciseId) continue;
    const arr = byDate.get(s.date) ?? [];
    arr.push(s);
    byDate.set(s.date, arr);
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, daySets]) => {
      let maxWeightKg = 0;
      let estimated1RMKg = 0;
      let totalVolumeKg = 0;
      let bestReps = 0;
      for (const s of daySets) {
        if (s.weightKg > maxWeightKg) maxWeightKg = s.weightKg;
        const e1rm = estimateOneRepMax(s.weightKg, s.reps);
        if (e1rm > estimated1RMKg) estimated1RMKg = e1rm;
        totalVolumeKg += calculateSetVolume(s.weightKg, s.reps);
        if (s.reps > bestReps) bestReps = s.reps;
      }
      return {
        date,
        maxWeightKg: round(maxWeightKg, 1),
        estimated1RMKg: round(estimated1RMKg, 1),
        totalVolumeKg: round(totalVolumeKg, 0),
        bestReps,
        setCount: daySets.length,
      };
    });
}

export function isNewPersonalRecord(
  existingSets: WorkoutSet[],
  exerciseId: string,
  weightKg: number,
  reps: number,
  excludeSetId?: string
): boolean {
  if (weightKg <= 0 || reps <= 0) return false;
  const candidate1RM = estimateOneRepMax(weightKg, reps);
  const relevant = existingSets.filter(
    (s) => s.exerciseId === exerciseId && s.id !== excludeSetId
  );
  if (relevant.length === 0) return true;
  const prevBest = relevant.reduce(
    (best, s) => Math.max(best, estimateOneRepMax(s.weightKg, s.reps)),
    0
  );
  return candidate1RM > prevBest;
}

export interface WorkoutAttendanceStats {
  totalGymSessions: number;
  completedGymSessions: number;
  skippedGymSessions: number;
  totalGymMinutes: number;
  totalCardioSessions: number;
  runningSessions: number;
  absSessions: number;
  totalCardioMinutes: number;
  totalRunningDistanceKm: number;
  activeDaysCount: number;
}

export function computeWorkoutStats(
  sessions: WorkoutSession[],
  cardioLogs: CardioLog[],
  dateKeys?: Set<string>
): WorkoutAttendanceStats {
  const filteredSessions = dateKeys
    ? sessions.filter((s) => dateKeys.has(s.date))
    : sessions;
  const filteredCardio = dateKeys
    ? cardioLogs.filter((c) => dateKeys.has(c.date))
    : cardioLogs;

  const completedGym = filteredSessions.filter((s) => s.status === 'completed');
  const skippedGym = filteredSessions.filter((s) => s.status === 'skipped');
  const completedCardio = filteredCardio.filter((c) => c.status === 'completed');
  const running = completedCardio.filter((c) => c.activityType === 'running');
  const abs = completedCardio.filter((c) => c.activityType === 'abs');

  const activeDays = new Set<string>();
  completedGym.forEach((s) => activeDays.add(s.date));
  completedCardio.forEach((c) => activeDays.add(c.date));

  return {
    totalGymSessions: filteredSessions.length,
    completedGymSessions: completedGym.length,
    skippedGymSessions: skippedGym.length,
    totalGymMinutes: Math.round(
      completedGym.reduce((acc, s) => acc + (s.durationMinutes || 0), 0)
    ),
    totalCardioSessions: completedCardio.length,
    runningSessions: running.length,
    absSessions: abs.length,
    totalCardioMinutes: Math.round(
      completedCardio.reduce((acc, c) => acc + (c.durationMinutes || 0), 0)
    ),
    totalRunningDistanceKm: round(
      running.reduce((acc, c) => acc + (c.distanceKm ?? 0), 0),
      2
    ),
    activeDaysCount: activeDays.size,
  };
}
