import { db, initializeDatabase, resetInitLock } from '../database/db';
import { backupFileSchema } from '../database/schemas';
import { getTodayKey } from '../utils/date';

export interface BackupPayload {
  version: number;
  exportedAt: string;
  app: 'PersonalFitnessOS';
  includesPhotos: boolean;
  data: {
    userSettings: unknown[];
    foodItems: unknown[];
    mealLogs: unknown[];
    savedMeals: unknown[];
    waterLogs: unknown[];
    workoutPlans: unknown[];
    exercises: unknown[];
    workoutSessions: unknown[];
    workoutSets: unknown[];
    cardioLogs: unknown[];
    bodyMeasurements: unknown[];
    sleepLogs: unknown[];
    habits: unknown[];
    habitCategories: unknown[];
    habitLogs: unknown[];
    dailyNotes: unknown[];
  };
}

export async function exportDatabaseToJson(): Promise<BackupPayload> {
  const [
    userSettings,
    foodItems,
    mealLogs,
    savedMeals,
    waterLogs,
    workoutPlans,
    exercises,
    workoutSessions,
    workoutSets,
    cardioLogs,
    bodyMeasurements,
    sleepLogs,
    habits,
    habitCategories,
    habitLogs,
    dailyNotes,
  ] = await Promise.all([
    db.userSettings.toArray(),
    db.foodItems.toArray(),
    db.mealLogs.toArray(),
    db.savedMeals.toArray(),
    db.waterLogs.toArray(),
    db.workoutPlans.toArray(),
    db.exercises.toArray(),
    db.workoutSessions.toArray(),
    db.workoutSets.toArray(),
    db.cardioLogs.toArray(),
    db.bodyMeasurements.toArray(),
    db.sleepLogs.toArray(),
    db.habits.toArray(),
    db.habitCategories.toArray(),
    db.habitLogs.toArray(),
    db.dailyNotes.toArray(),
  ]);

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    app: 'PersonalFitnessOS',
    includesPhotos: false,
    data: {
      userSettings,
      foodItems,
      mealLogs,
      savedMeals,
      waterLogs,
      workoutPlans,
      exercises,
      workoutSessions,
      workoutSets,
      cardioLogs,
      bodyMeasurements,
      sleepLogs,
      habits,
      habitCategories,
      habitLogs,
      dailyNotes,
    },
  };
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function triggerJsonBackupDownload(): Promise<number> {
  const payload = await exportDatabaseToJson();
  const totalRecords = Object.values(payload.data).reduce((sum, arr) => sum + arr.length, 0);
  downloadFile(
    JSON.stringify(payload, null, 2),
    `fitness-os-backup-${getTodayKey()}.json`,
    'application/json'
  );
  return totalRecords;
}

export type ImportMode = 'merge' | 'replace';

export async function importDatabaseFromJson(
  rawJson: string,
  mode: ImportMode
): Promise<{ importedRecords: number }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  const validated = backupFileSchema.safeParse(parsed);
  if (!validated.success) {
    throw new Error('Backup file format is invalid or does not match Personal Fitness OS.');
  }

  const d = validated.data.data;
  let importedRecords = 0;

  await db.transaction(
    'rw',
    [
      db.userSettings,
      db.foodItems,
      db.mealLogs,
      db.savedMeals,
      db.waterLogs,
      db.workoutPlans,
      db.exercises,
      db.workoutSessions,
      db.workoutSets,
      db.cardioLogs,
      db.bodyMeasurements,
      db.sleepLogs,
      db.habits,
      db.habitCategories,
      db.habitLogs,
      db.dailyNotes,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.userSettings.clear(),
          db.foodItems.clear(),
          db.mealLogs.clear(),
          db.savedMeals.clear(),
          db.waterLogs.clear(),
          db.workoutPlans.clear(),
          db.exercises.clear(),
          db.workoutSessions.clear(),
          db.workoutSets.clear(),
          db.cardioLogs.clear(),
          db.bodyMeasurements.clear(),
          db.sleepLogs.clear(),
          db.habits.clear(),
          db.habitCategories.clear(),
          db.habitLogs.clear(),
          db.dailyNotes.clear(),
        ]);
      }

      const safeBulkPut = async (
        table: { bulkPut: (items: any[]) => Promise<any> },
        items?: unknown[]
      ) => {
        if (!items || items.length === 0) return;
        await table.bulkPut(items as any[]);
        importedRecords += items.length;
      };

      await safeBulkPut(db.userSettings, d.userSettings);
      await safeBulkPut(db.foodItems, d.foodItems);
      await safeBulkPut(db.mealLogs, d.mealLogs);
      await safeBulkPut(db.savedMeals, d.savedMeals);
      await safeBulkPut(db.waterLogs, d.waterLogs);
      await safeBulkPut(db.workoutPlans, d.workoutPlans);
      await safeBulkPut(db.exercises, d.exercises);
      await safeBulkPut(db.workoutSessions, d.workoutSessions);
      await safeBulkPut(db.workoutSets, d.workoutSets);
      await safeBulkPut(db.cardioLogs, d.cardioLogs);
      await safeBulkPut(db.bodyMeasurements, d.bodyMeasurements);
      await safeBulkPut(db.sleepLogs, d.sleepLogs);
      await safeBulkPut(db.habitCategories, d.habitCategories);
      await safeBulkPut(db.habits, d.habits);
      await safeBulkPut(db.habitLogs, d.habitLogs);
      await safeBulkPut(db.dailyNotes, d.dailyNotes);
    }
  );

  resetInitLock();
  await initializeDatabase();

  return { importedRecords };
}

export function escapeCsvCell(value: unknown): string {
  const isNumber = typeof value === 'number';
  let str = value === null || value === undefined ? '' : String(value);
  if (!isNumber && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportRowsToCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | undefined>>,
  filename: string
): void {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  downloadFile(csvLines.join('\n'), filename, 'text/csv;charset=utf-8;');
}

export async function clearAllApplicationData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear();
    }
  });
  resetInitLock();
  await initializeDatabase();
}
