import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';
import type { DayOfWeek } from '../types';

export function toLocalDateKey(date: Date = new Date()): string {
  return format(date, 'yyyy-MM-dd');
}

export function parseDateKey(dateKey: string): Date {
  return startOfDay(parseISO(dateKey));
}

export function getTodayKey(): string {
  return toLocalDateKey(new Date());
}

export function isFutureDateKey(dateKey: string): boolean {
  return isAfter(parseDateKey(dateKey), startOfDay(new Date()));
}

export function getDayOfWeek(dateKey: string): DayOfWeek {
  return parseDateKey(dateKey).getDay() as DayOfWeek;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  return toLocalDateKey(addDays(parseDateKey(dateKey), deltaDays));
}

export function formatDisplayDate(dateKey: string, pattern = 'EEE, MMM d, yyyy'): string {
  return format(parseDateKey(dateKey), pattern);
}

export function formatShortDate(dateKey: string): string {
  return format(parseDateKey(dateKey), 'MMM d');
}

export function getWeekDateKeys(anchorDateKey: string, weekStartsOn: 0 | 1 = 1): string[] {
  const anchor = parseDateKey(anchorDateKey);
  const start = startOfWeek(anchor, { weekStartsOn });
  const end = endOfWeek(anchor, { weekStartsOn });
  return eachDayOfInterval({ start, end }).map(toLocalDateKey);
}

export function getMonthCalendarDateKeys(year: number, monthIndex: number, weekStartsOn: 0 | 1 = 1): string[] {
  const first = startOfMonth(new Date(year, monthIndex, 1));
  const last = endOfMonth(first);
  const start = startOfWeek(first, { weekStartsOn });
  const end = endOfWeek(last, { weekStartsOn });
  return eachDayOfInterval({ start, end }).map(toLocalDateKey);
}

export function getMonthDateKeys(year: number, monthIndex: number): string[] {
  const first = startOfMonth(new Date(year, monthIndex, 1));
  const last = endOfMonth(first);
  return eachDayOfInterval({ start: first, end: last }).map(toLocalDateKey);
}

export function getRangeDateKeys(startDateKey: string, endDateKey: string): string[] {
  const start = parseDateKey(startDateKey);
  const end = parseDateKey(endDateKey);
  if (isAfter(start, end)) return [];
  return eachDayOfInterval({ start, end }).map(toLocalDateKey);
}

export function getLastNDaysKeys(days: number, endDateKey: string = getTodayKey()): string[] {
  const end = parseDateKey(endDateKey);
  const start = subDays(end, Math.max(0, days - 1));
  return eachDayOfInterval({ start, end }).map(toLocalDateKey);
}

/**
 * Calculates sleep duration in minutes from HH:mm bedtime and wake-up time.
 * Properly handles crossing midnight (e.g., 23:15 -> 07:00 = 465 min).
 */
export function calculateSleepDurationMinutes(bedtime: string, wakeTime: string): number {
  const [bedH, bedM] = bedtime.split(':').map(Number);
  const [wakeH, wakeM] = wakeTime.split(':').map(Number);
  if (
    Number.isNaN(bedH) ||
    Number.isNaN(bedM) ||
    Number.isNaN(wakeH) ||
    Number.isNaN(wakeM)
  ) {
    return 0;
  }
  const bedTotal = bedH * 60 + bedM;
  const wakeTotal = wakeH * 60 + wakeM;
  let diff = wakeTotal - bedTotal;
  if (diff <= 0) {
    diff += 24 * 60;
  }
  return diff;
}

export function formatMinutesToHours(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
