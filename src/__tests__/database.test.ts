import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, initializeDatabase, resetInitLock } from '../database/db';
import {
  clearAllApplicationData,
  exportDatabaseToJson,
  importDatabaseFromJson,
} from '../services/backupService';

describe('Dexie IndexedDB Data Integrity (Isolated fake-indexeddb)', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    resetInitLock();
    await initializeDatabase();
  });

  it('initializes default settings, 6 habit categories, 7 habits, and 27 exercises with zero fake logs', async () => {
    expect(await db.userSettings.get('default')).toBeDefined();
    expect(await db.habitCategories.count()).toBe(6);
    expect(await db.habits.count()).toBe(7);
    expect(await db.exercises.count()).toBe(27);
    expect(await db.mealLogs.count()).toBe(0);
    expect(await db.workoutSessions.count()).toBe(0);
    expect(await db.habitLogs.count()).toBe(0);
  });

  it('preserves historical habitLogs when editing, pausing, or archiving a habit', async () => {
    const habitId = 'custom-read';
    await db.habits.add({
      id: habitId,
      name: 'Read 10 pages',
      categoryId: 'cat-general',
      frequency: 'daily',
      status: 'active',
      active: true,
      isDefault: false,
      sortOrder: 99,
      createdAt: new Date().toISOString(),
    });
    await db.habitLogs.add({
      id: 'log-1',
      habitId,
      date: '2026-12-15',
      status: 'completed',
      updatedAt: new Date().toISOString(),
    });

    // Edit name & schedule and archive
    await db.habits.update(habitId, {
      name: 'Read 20 pages',
      frequency: 'specific_days',
      specificDays: [1, 3, 5],
      status: 'archived',
      active: false,
      scheduleUpdatedAt: '2026-12-20',
    });

    const updatedHabit = await db.habits.get(habitId);
    const logs = await db.habitLogs.where('habitId').equals(habitId).toArray();
    expect(updatedHabit?.name).toBe('Read 20 pages');
    expect(updatedHabit?.status).toBe('archived');
    expect(logs).toHaveLength(1);
    expect(logs[0].status).toBe('completed');
    expect(logs[0].date).toBe('2026-12-15');
  });

  it('safely reassigns habits to cat-general when a custom category is deleted', async () => {
    await db.habitCategories.add({
      id: 'cat-mind',
      name: 'Mindfulness',
      color: '#ec4899',
      isDefault: false,
      sortOrder: 10,
      createdAt: new Date().toISOString(),
    });
    await db.habits.add({
      id: 'h-meditate',
      name: 'Meditate',
      categoryId: 'cat-mind',
      frequency: 'daily',
      status: 'active',
      active: true,
      isDefault: false,
      sortOrder: 20,
      createdAt: new Date().toISOString(),
    });

    await db.habits.where('categoryId').equals('cat-mind').modify({ categoryId: 'cat-general' });
    await db.habitCategories.delete('cat-mind');

    const habit = await db.habits.get('h-meditate');
    expect(habit).toBeDefined();
    expect(habit?.categoryId).toBe('cat-general');
  });

  it('performs full JSON backup export, clear, and replace restore cleanly', async () => {
    await db.waterLogs.add({
      id: 'w-test',
      date: '2026-12-25',
      amountMl: 750,
      createdAt: new Date().toISOString(),
    });
    await db.foodItems.add({
      id: 'f-test',
      name: 'Test Oats',
      servingSize: 100,
      servingUnit: 'g',
      calories: 380,
      protein: 13,
      carbs: 66,
      fat: 7,
      isCustom: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const exported = await exportDatabaseToJson();
    expect(exported.version).toBe(2);
    expect(exported.data.waterLogs).toHaveLength(1);
    expect(exported.data.foodItems).toHaveLength(1);

    await clearAllApplicationData();
    expect(await db.waterLogs.count()).toBe(0);
    expect(await db.foodItems.count()).toBe(0);

    const { importedRecords } = await importDatabaseFromJson(JSON.stringify(exported), 'replace');
    expect(importedRecords).toBeGreaterThan(0);
    expect(await db.waterLogs.count()).toBe(1);
    expect(await db.foodItems.count()).toBe(1);
    expect((await db.foodItems.get('f-test'))?.name).toBe('Test Oats');
  });
});
