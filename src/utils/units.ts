import type { DistanceUnit, WeightUnit } from '../types';
import { round } from './cn';

const KG_TO_LB = 2.2046226218;
const KM_TO_MI = 0.6213711922;

export function kgToDisplay(weightKg: number, unit: WeightUnit): number {
  return unit === 'lb' ? round(weightKg * KG_TO_LB, 1) : round(weightKg, 1);
}

export function displayToKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? round(value / KG_TO_LB, 2) : round(value, 2);
}

export function formatWeight(weightKg: number | undefined, unit: WeightUnit): string {
  if (weightKg === undefined || Number.isNaN(weightKg)) return '—';
  return `${kgToDisplay(weightKg, unit)} ${unit}`;
}

export function kmToDisplay(distanceKm: number, unit: DistanceUnit): number {
  return unit === 'miles' ? round(distanceKm * KM_TO_MI, 2) : round(distanceKm, 2);
}

export function displayToKm(value: number, unit: DistanceUnit): number {
  return unit === 'miles' ? round(value / KM_TO_MI, 3) : round(value, 3);
}

export function formatDistance(distanceKm: number | undefined, unit: DistanceUnit): string {
  if (distanceKm === undefined || Number.isNaN(distanceKm)) return '—';
  const label = unit === 'miles' ? 'mi' : 'km';
  return `${kmToDisplay(distanceKm, unit)} ${label}`;
}

export function calculateBmi(weightKg?: number, heightCm?: number): number | undefined {
  if (!weightKg || !heightCm || heightCm <= 0) return undefined;
  const heightM = heightCm / 100;
  return round(weightKg / (heightM * heightM), 1);
}

export function getBmiCategory(bmi: number | undefined): string {
  if (bmi === undefined) return '—';
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}
