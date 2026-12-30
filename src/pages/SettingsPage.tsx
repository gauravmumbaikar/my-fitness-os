import React, { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Save, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { useAppSettings } from '../hooks/useAppSettings';
import { usePwaUpdate } from '../hooks/usePwaUpdate';
import {
  DAY_LABELS,
  type DayOfWeek,
  type DistanceUnit,
  type FitnessGoal,
  type Gender,
  type ThemeMode,
  type WeightUnit,
} from '../types';
import {
  clearAllApplicationData,
  importDatabaseFromJson,
  triggerJsonBackupDownload,
  type ImportMode,
} from '../services/backupService';
import { cn } from '../utils/cn';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/ToastProvider';
import {
  btnPrimaryClass,
  btnSecondaryClass,
  inputClass,
  labelClass,
} from '../components/ui/FormClasses';
import { ManageAppDataSection } from '../components/settings/ManageAppDataSection';

export function SettingsPage() {
  const { settings, updateSettings } = useAppSettings();
  const { updateAvailable, isChecking, checkForUpdates, applyUpdate } = usePwaUpdate();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [settingsTab, setSettingsTab] = useState<'general' | 'data'>('general');

  const [form, setForm] = useState({
    age: settings.age !== undefined ? String(settings.age) : '',
    gender: settings.gender ?? ('' as Gender | ''),
    heightCm: settings.heightCm !== undefined ? String(settings.heightCm) : '',
    currentWeightKg:
      settings.currentWeightKg !== undefined ? String(settings.currentWeightKg) : '',
    fitnessGoal: settings.fitnessGoal,
    calorieTarget: String(settings.calorieTarget),
    proteinTargetG: String(settings.proteinTargetG),
    carbsTargetG: String(settings.carbsTargetG),
    fatTargetG: String(settings.fatTargetG),
    fibreTargetG: String(settings.fibreTargetG),
    waterTargetMl: String(settings.waterTargetMl),
    weeklyGymFrequency: String(settings.weeklyGymFrequency),
    preferredWorkoutDays: settings.preferredWorkoutDays,
    morningRoutineMinutes: String(settings.morningRoutineMinutes),
    restDays: settings.restDays,
    sleepTargetHours: String(settings.sleepTargetMinutes / 60),
    theme: settings.theme,
    weightUnit: settings.weightUnit,
    distanceUnit: settings.distanceUnit,
  });

  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  useEffect(() => {
    setForm({
      age: settings.age !== undefined ? String(settings.age) : '',
      gender: settings.gender ?? '',
      heightCm: settings.heightCm !== undefined ? String(settings.heightCm) : '',
      currentWeightKg:
        settings.currentWeightKg !== undefined ? String(settings.currentWeightKg) : '',
      fitnessGoal: settings.fitnessGoal,
      calorieTarget: String(settings.calorieTarget),
      proteinTargetG: String(settings.proteinTargetG),
      carbsTargetG: String(settings.carbsTargetG),
      fatTargetG: String(settings.fatTargetG),
      fibreTargetG: String(settings.fibreTargetG),
      waterTargetMl: String(settings.waterTargetMl),
      weeklyGymFrequency: String(settings.weeklyGymFrequency),
      preferredWorkoutDays: settings.preferredWorkoutDays,
      morningRoutineMinutes: String(settings.morningRoutineMinutes),
      restDays: settings.restDays,
      sleepTargetHours: String(settings.sleepTargetMinutes / 60),
      theme: settings.theme,
      weightUnit: settings.weightUnit,
      distanceUnit: settings.distanceUnit,
    });
  }, [settings]);

  const toggleDay = (field: 'preferredWorkoutDays' | 'restDays', day: DayOfWeek) => {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].includes(day)
        ? prev[field].filter((d) => d !== day)
        : [...prev[field], day].sort(),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      age: form.age ? Number(form.age) : undefined,
      gender: (form.gender || undefined) as Gender | undefined,
      heightCm: form.heightCm ? Number(form.heightCm) : undefined,
      currentWeightKg: form.currentWeightKg ? Number(form.currentWeightKg) : undefined,
      fitnessGoal: form.fitnessGoal as FitnessGoal,
      calorieTarget: Number(form.calorieTarget) || 2200,
      proteinTargetG: Number(form.proteinTargetG) || 150,
      carbsTargetG: Number(form.carbsTargetG) || 220,
      fatTargetG: Number(form.fatTargetG) || 70,
      fibreTargetG: Number(form.fibreTargetG) || 30,
      waterTargetMl: Number(form.waterTargetMl) || 3000,
      weeklyGymFrequency: Number(form.weeklyGymFrequency) || 0,
      preferredWorkoutDays: form.preferredWorkoutDays,
      morningRoutineMinutes: Number(form.morningRoutineMinutes) || 30,
      restDays: form.restDays,
      sleepTargetMinutes: Math.round((Number(form.sleepTargetHours) || 8) * 60),
      theme: form.theme as ThemeMode,
      weightUnit: form.weightUnit as WeightUnit,
      distanceUnit: form.distanceUnit as DistanceUnit,
    });
    showToast('Settings saved.');
  };

  const handleExport = async () => {
    try {
      const count = await triggerJsonBackupDownload();
      showToast(`Backup exported (${count} records).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const { importedRecords } = await importDatabaseFromJson(raw, importMode);
      showToast(`Imported ${importedRecords} records (${importMode} mode).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClearAll = async () => {
    await clearAllApplicationData();
    showToast('All application data cleared and reset to defaults.');
  };

  return (
    <div className={cn('space-y-6 animate-fade-in', settingsTab === 'general' && 'max-w-4xl')}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Settings
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Customize your profile, targets, workout schedule, backups, and manage all app data.
          </p>
        </div>
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
          {(
            [
              ['general', 'Targets & Backup'],
              ['data', 'Manage App Data'],
            ] as const
          ).map(([key, lbl]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSettingsTab(key)}
              className={cn(
                'px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer',
                settingsTab === key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              )}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {settingsTab === 'data' ? (
        <ManageAppDataSection onJumpToTargets={() => setSettingsTab('general')} />
      ) : (
        <>
      <form onSubmit={handleSave} className="space-y-6">
        {/* Personal Info */}
        <section className="card-surface p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Personal Information
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={labelClass}>Age</label>
              <input
                type="number"
                value={form.age}
                onChange={(e) => setForm((p) => ({ ...p, age: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Gender (optional)</label>
              <select
                value={form.gender}
                onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value as Gender | '' }))}
                className={inputClass}
              >
                <option value="">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Height (cm)</label>
              <input
                type="number"
                step="any"
                value={form.heightCm}
                onChange={(e) => setForm((p) => ({ ...p, heightCm: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Current Weight (kg)</label>
              <input
                type="number"
                step="any"
                value={form.currentWeightKg}
                onChange={(e) => setForm((p) => ({ ...p, currentWeightKg: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <div className="max-w-xs">
            <label className={labelClass}>Fitness Goal</label>
            <select
              value={form.fitnessGoal}
              onChange={(e) =>
                setForm((p) => ({ ...p, fitnessGoal: e.target.value as FitnessGoal }))
              }
              className={inputClass}
            >
              <option value="muscle_gain">Muscle gain</option>
              <option value="fat_loss">Fat loss</option>
              <option value="body_recomposition">Body recomposition</option>
              <option value="general_fitness">General fitness</option>
            </select>
          </div>
        </section>

        {/* Nutrition Targets */}
        <section className="card-surface p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Nutrition &amp; Hydration Targets
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Daily Calories (kcal)</label>
              <input
                type="number"
                value={form.calorieTarget}
                onChange={(e) => setForm((p) => ({ ...p, calorieTarget: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Protein (g)</label>
              <input
                type="number"
                value={form.proteinTargetG}
                onChange={(e) => setForm((p) => ({ ...p, proteinTargetG: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Carbohydrates (g)</label>
              <input
                type="number"
                value={form.carbsTargetG}
                onChange={(e) => setForm((p) => ({ ...p, carbsTargetG: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Fats (g)</label>
              <input
                type="number"
                value={form.fatTargetG}
                onChange={(e) => setForm((p) => ({ ...p, fatTargetG: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Fibre (g)</label>
              <input
                type="number"
                value={form.fibreTargetG}
                onChange={(e) => setForm((p) => ({ ...p, fibreTargetG: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Water (ml)</label>
              <input
                type="number"
                value={form.waterTargetMl}
                onChange={(e) => setForm((p) => ({ ...p, waterTargetMl: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Workout & Sleep Preferences */}
        <section className="card-surface p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Workout Schedule &amp; Sleep Target
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Weekly Gym Frequency</label>
              <input
                type="number"
                min="0"
                max="7"
                value={form.weeklyGymFrequency}
                onChange={(e) => setForm((p) => ({ ...p, weeklyGymFrequency: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Morning Routine (min)</label>
              <input
                type="number"
                min="0"
                value={form.morningRoutineMinutes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, morningRoutineMinutes: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Sleep Target (hours)</label>
              <input
                type="number"
                step="0.5"
                min="3"
                max="14"
                value={form.sleepTargetHours}
                onChange={(e) => setForm((p) => ({ ...p, sleepTargetHours: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Preferred Gym Training Days (optional)</label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {DAY_LABELS.map((lbl, idx) => {
                const day = idx as DayOfWeek;
                const active = form.preferredWorkoutDays.includes(day);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => toggleDay('preferredWorkoutDays', day)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer',
                      active
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className={labelClass}>Scheduled Rest Days</label>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {DAY_LABELS.map((lbl, idx) => {
                const day = idx as DayOfWeek;
                const active = form.restDays.includes(day);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => toggleDay('restDays', day)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer',
                      active
                        ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Appearance & Units */}
        <section className="card-surface p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Appearance &amp; Units
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Theme</label>
              <select
                value={form.theme}
                onChange={(e) => setForm((p) => ({ ...p, theme: e.target.value as ThemeMode }))}
                className={inputClass}
              >
                <option value="light">Light mode</option>
                <option value="dark">Dark mode</option>
                <option value="system">System default</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Weight Unit</label>
              <select
                value={form.weightUnit}
                onChange={(e) =>
                  setForm((p) => ({ ...p, weightUnit: e.target.value as WeightUnit }))
                }
                className={inputClass}
              >
                <option value="kg">Kilograms (kg)</option>
                <option value="lb">Pounds (lb)</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Distance Unit</label>
              <select
                value={form.distanceUnit}
                onChange={(e) =>
                  setForm((p) => ({ ...p, distanceUnit: e.target.value as DistanceUnit }))
                }
                className={inputClass}
              >
                <option value="km">Kilometers (km)</option>
                <option value="miles">Miles (mi)</option>
              </select>
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button type="submit" className={btnPrimaryClass}>
            <Save className="w-4 h-4" />
            Save All Settings
          </button>
        </div>
      </form>

      {/* Data Backup & Privacy */}
      <section className="card-surface p-5 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Local Storage &amp; Data Backup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              All records are stored locally in this browser&apos;s IndexedDB database. Data does not
              automatically sync across devices and can be lost if you clear browser site storage.
              Export a JSON backup regularly to migrate or protect your history.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button type="button" onClick={() => void handleExport()} className={btnPrimaryClass}>
            <Download className="w-4 h-4" />
            Export JSON Backup
          </button>

          <select
            value={importMode}
            onChange={(e) => setImportMode(e.target.value as ImportMode)}
            className={cn(inputClass, 'w-auto')}
            aria-label="Import mode"
          >
            <option value="merge">Merge on import</option>
            <option value="replace">Replace existing data</option>
          </select>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={btnSecondaryClass}
          >
            <Upload className="w-4 h-4" />
            Import JSON Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">Danger Zone</p>
            <p className="text-xs text-slate-500">
              Permanently remove all meals, workouts, measurements, photos, and habits.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setClearConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear All Data
          </button>
        </div>
      </section>

      {/* App Updates */}
      <section className="card-surface p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            App Updates
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Updates download automatically when online without affecting your saved data.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {updateAvailable ? (
            <button type="button" onClick={applyUpdate} className={btnPrimaryClass}>
              <RefreshCw className="w-4 h-4" />
              Reload to Update
            </button>
          ) : (
            <button
              type="button"
              disabled={isChecking}
              onClick={() => {
                void checkForUpdates().then((result) => {
                  if (result === 'update_found') {
                    showToast('Update found! Tap "Reload to Update" to apply.', 'info');
                  } else if (result === 'up_to_date') {
                    showToast('You are on the latest version.');
                  } else if (result === 'unsupported') {
                    showToast('Offline updates are active in the installed production app.', 'info');
                  } else {
                    showToast('Could not check for updates while offline.', 'error');
                  }
                });
              }}
              className={btnSecondaryClass}
            >
              <RefreshCw className={cn('w-4 h-4', isChecking && 'animate-spin')} />
              {isChecking ? 'Checking...' : 'Check for updates'}
            </button>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={() => void handleClearAll()}
        title="Clear all application data?"
        description="This will permanently delete every record stored in IndexedDB on this device, including progress photos. Export a JSON backup first if you want to keep your history."
        confirmLabel="Yes, Delete Everything"
        destructive
      />
        </>
      )}
    </div>
  );
}
