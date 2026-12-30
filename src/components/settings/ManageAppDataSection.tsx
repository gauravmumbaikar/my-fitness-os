import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  Edit2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { db } from '../../database/db';
import {
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUPS,
  type ActivityCompletionStatus,
  type FoodItem,
  type HabitFrequency,
  type HabitLifecycleStatus,
  type MorningActivityType,
  type MuscleGroup,
} from '../../types';
import { useAppSettings } from '../../hooks/useAppSettings';
import { getHabitLifecycleStatus } from '../../services/habitCalculations';
import { calculateSleepDurationMinutes, getTodayKey } from '../../utils/date';
import { cn, generateId } from '../../utils/cn';
import { displayToKg, formatDistance, formatWeight, kgToDisplay } from '../../utils/units';
import { Modal } from '../ui/Modal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/ToastProvider';
import { btnPrimaryClass, btnSecondaryClass, inputClass, labelClass } from '../ui/FormClasses';

type SectionKey =
  | 'habits'
  | 'habitCategories'
  | 'foods'
  | 'savedMeals'
  | 'exercises'
  | 'workoutPlans'
  | 'workoutSessions'
  | 'workoutSets'
  | 'cardioLogs'
  | 'bodyMeasurements'
  | 'sleepLogs'
  | 'waterLogs'
  | 'dailyNotes';

interface SectionDef {
  key: SectionKey;
  label: string;
  description: string;
  archivable?: boolean;
  canAdd?: boolean;
}

const SECTIONS: SectionDef[] = [
  { key: 'habits', label: 'Habits', description: 'Custom & default habits', archivable: true, canAdd: true },
  { key: 'habitCategories', label: 'Habit Categories', description: 'Organise habits by category', archivable: true, canAdd: true },
  { key: 'foods', label: 'Food Database', description: 'Custom & saved food items', archivable: true, canAdd: true },
  { key: 'savedMeals', label: 'Saved Meals', description: 'Reusable meal recipes', archivable: true },
  { key: 'exercises', label: 'Exercises', description: 'Exercise catalog & muscle groups', archivable: true, canAdd: true },
  { key: 'workoutPlans', label: 'Workout Plans', description: 'Templates & training plans', archivable: true },
  { key: 'workoutSessions', label: 'Workout Sessions', description: 'Logged gym sessions', canAdd: true },
  { key: 'workoutSets', label: 'Exercise Sets', description: 'Individual logged sets' },
  { key: 'cardioLogs', label: 'Cardio Activities', description: 'Running & abs sessions', canAdd: true },
  { key: 'bodyMeasurements', label: 'Body Measurements', description: 'Weight & tape measurements', canAdd: true },
  { key: 'sleepLogs', label: 'Sleep Records', description: 'Bedtime, wake & ratings', canAdd: true },
  { key: 'waterLogs', label: 'Water Records', description: 'Hydration entries (ml)', canAdd: true },
  { key: 'dailyNotes', label: 'Daily Notes', description: 'Calendar journal notes', canAdd: true },
];

export function ManageAppDataSection({
  onJumpToTargets,
}: {
  onJumpToTargets: () => void;
}) {
  const { settings } = useAppSettings();
  const { showToast } = useToast();

  const [sectionSearch, setSectionSearch] = useState('');
  const [activeSection, setActiveSection] = useState<SectionKey>('habits');
  const [recordSearch, setRecordSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [showArchived, setShowArchived] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Live data queries
  const habits = useLiveQuery(() => db.habits.toArray(), []) ?? [];
  const habitCategories = useLiveQuery(() => db.habitCategories.toArray(), []) ?? [];
  const habitLogs = useLiveQuery(() => db.habitLogs.toArray(), []) ?? [];
  const foods = useLiveQuery(() => db.foodItems.toArray(), []) ?? [];
  const mealLogs = useLiveQuery(() => db.mealLogs.toArray(), []) ?? [];
  const savedMeals = useLiveQuery(() => db.savedMeals.toArray(), []) ?? [];
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  const workoutPlans = useLiveQuery(() => db.workoutPlans.toArray(), []) ?? [];
  const workoutSessions = useLiveQuery(() => db.workoutSessions.toArray(), []) ?? [];
  const workoutSets = useLiveQuery(() => db.workoutSets.toArray(), []) ?? [];
  const cardioLogs = useLiveQuery(() => db.cardioLogs.toArray(), []) ?? [];
  const bodyMeasurements = useLiveQuery(() => db.bodyMeasurements.toArray(), []) ?? [];
  const sleepLogs = useLiveQuery(() => db.sleepLogs.toArray(), []) ?? [];
  const waterLogs = useLiveQuery(() => db.waterLogs.toArray(), []) ?? [];
  const dailyNotes = useLiveQuery(() => db.dailyNotes.toArray(), []) ?? [];

  const counts: Record<SectionKey, number> = {
    habits: habits.length,
    habitCategories: habitCategories.length,
    foods: foods.length,
    savedMeals: savedMeals.length,
    exercises: exercises.length,
    workoutPlans: workoutPlans.length,
    workoutSessions: workoutSessions.length,
    workoutSets: workoutSets.length,
    cardioLogs: cardioLogs.length,
    bodyMeasurements: bodyMeasurements.length,
    sleepLogs: sleepLogs.length,
    waterLogs: waterLogs.length,
    dailyNotes: dailyNotes.length,
  };

  // Generic edit/add modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});

  // Confirmation dialog state
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);

  const visibleSections = useMemo(() => {
    const q = sectionSearch.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
    );
  }, [sectionSearch]);

  const currentSectionDef = SECTIONS.find((s) => s.key === activeSection) ?? SECTIONS[0];

  const switchSection = (key: SectionKey) => {
    setActiveSection(key);
    setRecordSearch('');
    setSelectedIds(new Set());
  };

  // Build normalized rows for display, search, sort, archive & reference check
  const rows = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    const list: Array<{
      id: string;
      title: string;
      subtitle: string;
      archived: boolean;
      refCount: number;
      refNote?: string;
      sortKey: string;
      raw: any;
    }> = [];

    if (activeSection === 'habits') {
      for (const h of habits) {
        const life = getHabitLifecycleStatus(h);
        const refs = habitLogs.filter((l) => l.habitId === h.id).length;
        list.push({
          id: h.id,
          title: h.name,
          subtitle: `${life} · ${h.frequency}${h.dailyTargetLabel ? ` · ${h.dailyTargetLabel}` : ''}`,
          archived: life === 'archived',
          refCount: refs,
          refNote: refs > 0 ? `${refs} habit log(s)` : undefined,
          sortKey: h.name.toLowerCase(),
          raw: h,
        });
      }
    } else if (activeSection === 'habitCategories') {
      for (const c of habitCategories) {
        const refs = habits.filter((h) => (h.categoryId ?? 'cat-general') === c.id).length;
        list.push({
          id: c.id,
          title: c.name,
          subtitle: c.description || c.color,
          archived: Boolean(c.archived),
          refCount: refs,
          refNote: refs > 0 ? `${refs} habit(s) — reassigns to General` : undefined,
          sortKey: c.name.toLowerCase(),
          raw: c,
        });
      }
    } else if (activeSection === 'foods') {
      for (const f of foods) {
        const refs = mealLogs.filter((m) => m.foodId === f.id).length;
        list.push({
          id: f.id,
          title: f.name,
          subtitle: `${f.calories} kcal · P ${f.protein}g / ${f.servingSize} ${f.servingUnit}`,
          archived: Boolean(f.archived),
          refCount: refs,
          refNote: refs > 0 ? `${refs} meal log(s)` : undefined,
          sortKey: f.name.toLowerCase(),
          raw: f,
        });
      }
    } else if (activeSection === 'savedMeals') {
      for (const m of savedMeals) {
        list.push({
          id: m.id,
          title: m.name,
          subtitle: `${m.totalCalories} kcal · ${m.ingredients.length} ingredient(s)`,
          archived: Boolean(m.archived),
          refCount: 0,
          sortKey: m.name.toLowerCase(),
          raw: m,
        });
      }
    } else if (activeSection === 'exercises') {
      for (const e of exercises) {
        const setRefs = workoutSets.filter((s) => s.exerciseId === e.id).length;
        const planRefs = workoutPlans.filter((p) =>
          p.exercises.some((ex) => ex.exerciseId === e.id)
        ).length;
        const total = setRefs + planRefs;
        list.push({
          id: e.id,
          title: e.name,
          subtitle: MUSCLE_GROUP_LABELS[e.muscleGroup],
          archived: Boolean(e.archived),
          refCount: total,
          refNote: total > 0 ? `${setRefs} set(s), ${planRefs} plan(s)` : undefined,
          sortKey: e.name.toLowerCase(),
          raw: e,
        });
      }
    } else if (activeSection === 'workoutPlans') {
      for (const p of workoutPlans) {
        const refs = workoutSessions.filter((s) => s.planId === p.id).length;
        list.push({
          id: p.id,
          title: p.name,
          subtitle: `${p.exercises.length} exercise(s)`,
          archived: Boolean(p.archived),
          refCount: refs,
          refNote: refs > 0 ? `${refs} session(s)` : undefined,
          sortKey: p.name.toLowerCase(),
          raw: p,
        });
      }
    } else if (activeSection === 'workoutSessions') {
      for (const s of workoutSessions) {
        const refs = workoutSets.filter((st) => st.sessionId === s.id).length;
        list.push({
          id: s.id,
          title: s.title,
          subtitle: `${s.date} · ${s.status} · ${s.durationMinutes} min`,
          archived: false,
          refCount: refs,
          refNote: refs > 0 ? `${refs} logged set(s)` : undefined,
          sortKey: s.date,
          raw: s,
        });
      }
    } else if (activeSection === 'workoutSets') {
      for (const s of workoutSets) {
        list.push({
          id: s.id,
          title: `${s.exerciseName} (${s.reps} reps)`,
          subtitle: `${s.date} · ${formatWeight(s.weightKg, settings.weightUnit)}`,
          archived: false,
          refCount: 0,
          sortKey: s.date,
          raw: s,
        });
      }
    } else if (activeSection === 'cardioLogs') {
      for (const c of cardioLogs) {
        list.push({
          id: c.id,
          title: `${c.activityType === 'running' ? 'Running' : 'Abs'} (${c.status})`,
          subtitle: `${c.date} · ${c.durationMinutes} min${c.distanceKm !== undefined ? ` · ${formatDistance(c.distanceKm, settings.distanceUnit)}` : ''}`,
          archived: false,
          refCount: 0,
          sortKey: c.date,
          raw: c,
        });
      }
    } else if (activeSection === 'bodyMeasurements') {
      for (const m of bodyMeasurements) {
        list.push({
          id: m.id,
          title: m.date,
          subtitle: `Weight: ${formatWeight(m.weightKg, settings.weightUnit)}${m.waistCm !== undefined ? ` · Waist: ${m.waistCm} cm` : ''}`,
          archived: false,
          refCount: 0,
          sortKey: m.date,
          raw: m,
        });
      }
    } else if (activeSection === 'sleepLogs') {
      for (const s of sleepLogs) {
        list.push({
          id: s.id,
          title: s.date,
          subtitle: `${s.bedtime} → ${s.wakeTime} · Quality ${s.quality}/5 · Energy ${s.energy}/5`,
          archived: false,
          refCount: 0,
          sortKey: s.date,
          raw: s,
        });
      }
    } else if (activeSection === 'waterLogs') {
      for (const w of waterLogs) {
        list.push({
          id: w.id,
          title: `${w.amountMl} ml`,
          subtitle: w.date,
          archived: false,
          refCount: 0,
          sortKey: w.date,
          raw: w,
        });
      }
    } else if (activeSection === 'dailyNotes') {
      for (const n of dailyNotes) {
        list.push({
          id: n.id,
          title: n.date,
          subtitle: n.content.slice(0, 80) || '(Empty note)',
          archived: false,
          refCount: 0,
          sortKey: n.date,
          raw: n,
        });
      }
    }

    return list
      .filter((row) => (showArchived ? true : !row.archived))
      .filter(
        (row) =>
          !q ||
          row.title.toLowerCase().includes(q) ||
          row.subtitle.toLowerCase().includes(q)
      )
      .sort((a, b) =>
        sortAsc
          ? a.sortKey.localeCompare(b.sortKey)
          : b.sortKey.localeCompare(a.sortKey)
      );
  }, [
    activeSection,
    recordSearch,
    sortAsc,
    showArchived,
    habits,
    habitCategories,
    habitLogs,
    foods,
    mealLogs,
    savedMeals,
    exercises,
    workoutPlans,
    workoutSessions,
    workoutSets,
    cardioLogs,
    bodyMeasurements,
    sleepLogs,
    waterLogs,
    dailyNotes,
    settings.weightUnit,
    settings.distanceUnit,
  ]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === rows.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map((r) => r.id)));
    }
  };

  const setArchiveState = async (id: string, archive: boolean) => {
    if (activeSection === 'habits') {
      await db.habits.update(id, {
        status: archive ? 'archived' : 'active',
        active: !archive,
        updatedAt: new Date().toISOString(),
      });
    } else if (activeSection === 'habitCategories') {
      await db.habitCategories.update(id, { archived: archive });
    } else if (activeSection === 'foods') {
      await db.foodItems.update(id, { archived: archive });
    } else if (activeSection === 'savedMeals') {
      await db.savedMeals.update(id, { archived: archive });
    } else if (activeSection === 'exercises') {
      await db.exercises.update(id, { archived: archive });
    } else if (activeSection === 'workoutPlans') {
      await db.workoutPlans.update(id, { archived: archive });
    }
    showToast(archive ? 'Record archived (history preserved).' : 'Record restored.');
  };

  const permanentlyDeleteOne = async (id: string) => {
    if (activeSection === 'habits') {
      await db.habitLogs.where('habitId').equals(id).delete();
      await db.habits.delete(id);
    } else if (activeSection === 'habitCategories') {
      if (id === 'cat-general') {
        showToast('The default "General" category cannot be deleted.', 'error');
        return;
      }
      await db.habits.where('categoryId').equals(id).modify({ categoryId: 'cat-general' });
      await db.habitCategories.delete(id);
    } else if (activeSection === 'foods') {
      await db.foodItems.delete(id);
    } else if (activeSection === 'savedMeals') {
      await db.savedMeals.delete(id);
    } else if (activeSection === 'exercises') {
      await db.exercises.delete(id);
    } else if (activeSection === 'workoutPlans') {
      await db.workoutPlans.delete(id);
    } else if (activeSection === 'workoutSessions') {
      await db.workoutSets.where('sessionId').equals(id).delete();
      await db.workoutSessions.delete(id);
    } else if (activeSection === 'workoutSets') {
      await db.workoutSets.delete(id);
    } else if (activeSection === 'cardioLogs') {
      await db.cardioLogs.delete(id);
    } else if (activeSection === 'bodyMeasurements') {
      await db.bodyMeasurements.delete(id);
    } else if (activeSection === 'sleepLogs') {
      await db.sleepLogs.delete(id);
    } else if (activeSection === 'waterLogs') {
      await db.waterLogs.delete(id);
    } else if (activeSection === 'dailyNotes') {
      await db.dailyNotes.delete(id);
    }
  };

  const openEditor = (row?: (typeof rows)[number]) => {
    setEditingId(row ? row.id : null);
    const today = getTodayKey();
    if (!row) {
      if (activeSection === 'habits') {
        setDraft({ name: '', description: '', categoryId: 'cat-general', frequency: 'daily', dailyTargetLabel: '', status: 'active' });
      } else if (activeSection === 'habitCategories') {
        setDraft({ name: '', description: '', color: '#2563eb' });
      } else if (activeSection === 'foods') {
        setDraft({ name: '', servingSize: '100', servingUnit: 'g', calories: '0', protein: '0', carbs: '0', fat: '0' });
      } else if (activeSection === 'exercises') {
        setDraft({ name: '', muscleGroup: 'chest', notes: '' });
      } else if (activeSection === 'workoutSessions') {
        setDraft({ title: 'Gym Workout', date: today, durationMinutes: '60', status: 'completed', notes: '' });
      } else if (activeSection === 'cardioLogs') {
        setDraft({ activityType: 'running', date: today, durationMinutes: '30', status: 'completed', notes: '' });
      } else if (activeSection === 'bodyMeasurements') {
        setDraft({ date: today, weight: '', waistCm: '', notes: '' });
      } else if (activeSection === 'sleepLogs') {
        setDraft({ date: today, bedtime: '23:00', wakeTime: '07:00', quality: '4', energy: '4', soreness: '2', notes: '' });
      } else if (activeSection === 'waterLogs') {
        setDraft({ date: today, amountMl: '500' });
      } else if (activeSection === 'dailyNotes') {
        setDraft({ date: today, content: '' });
      }
      setEditorOpen(true);
      return;
    }

    const r = row.raw;
    if (activeSection === 'habits') {
      setDraft({
        name: r.name,
        description: r.description ?? '',
        categoryId: r.categoryId ?? 'cat-general',
        frequency: r.frequency,
        dailyTargetLabel: r.dailyTargetLabel ?? '',
        status: getHabitLifecycleStatus(r),
      });
    } else if (activeSection === 'habitCategories') {
      setDraft({ name: r.name, description: r.description ?? '', color: r.color });
    } else if (activeSection === 'foods') {
      setDraft({
        name: r.name,
        servingSize: String(r.servingSize),
        servingUnit: r.servingUnit,
        calories: String(r.calories),
        protein: String(r.protein),
        carbs: String(r.carbs),
        fat: String(r.fat),
      });
    } else if (activeSection === 'savedMeals') {
      setDraft({ name: r.name });
    } else if (activeSection === 'exercises') {
      setDraft({ name: r.name, muscleGroup: r.muscleGroup, notes: r.notes ?? '' });
    } else if (activeSection === 'workoutPlans') {
      setDraft({ name: r.name, description: r.description ?? '' });
    } else if (activeSection === 'workoutSessions') {
      setDraft({
        title: r.title,
        date: r.date,
        durationMinutes: String(r.durationMinutes),
        status: r.status,
        notes: r.notes ?? '',
      });
    } else if (activeSection === 'workoutSets') {
      setDraft({
        date: r.date,
        reps: String(r.reps),
        weight: String(kgToDisplay(r.weightKg, settings.weightUnit)),
        notes: r.notes ?? '',
      });
    } else if (activeSection === 'cardioLogs') {
      setDraft({
        activityType: r.activityType,
        date: r.date,
        durationMinutes: String(r.durationMinutes),
        status: r.status,
        notes: r.notes ?? '',
      });
    } else if (activeSection === 'bodyMeasurements') {
      setDraft({
        date: r.date,
        weight: r.weightKg !== undefined ? String(kgToDisplay(r.weightKg, settings.weightUnit)) : '',
        waistCm: r.waistCm !== undefined ? String(r.waistCm) : '',
        notes: r.notes ?? '',
      });
    } else if (activeSection === 'sleepLogs') {
      setDraft({
        date: r.date,
        bedtime: r.bedtime,
        wakeTime: r.wakeTime,
        quality: String(r.quality),
        energy: String(r.energy),
        soreness: String(r.soreness),
        notes: r.notes ?? '',
      });
    } else if (activeSection === 'waterLogs') {
      setDraft({ date: r.date, amountMl: String(r.amountMl) });
    } else if (activeSection === 'dailyNotes') {
      setDraft({ date: r.date, content: r.content });
    }
    setEditorOpen(true);
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    try {
      if (activeSection === 'habits') {
        const status = (draft.status || 'active') as HabitLifecycleStatus;
        if (editingId) {
          await db.habits.update(editingId, {
            name: draft.name.trim(),
            description: draft.description.trim() || undefined,
            categoryId: draft.categoryId || 'cat-general',
            frequency: (draft.frequency || 'daily') as HabitFrequency,
            dailyTargetLabel: draft.dailyTargetLabel.trim() || undefined,
            status,
            active: status === 'active',
            updatedAt: now,
          });
        } else {
          await db.habits.add({
            id: generateId(),
            name: draft.name.trim(),
            description: draft.description.trim() || undefined,
            categoryId: draft.categoryId || 'cat-general',
            icon: 'check',
            color: '#2563eb',
            frequency: (draft.frequency || 'daily') as HabitFrequency,
            dailyTargetLabel: draft.dailyTargetLabel.trim() || undefined,
            status,
            active: status === 'active',
            isDefault: false,
            sortOrder: habits.length + 1,
            createdAt: now,
          });
        }
      } else if (activeSection === 'habitCategories') {
        if (editingId) {
          await db.habitCategories.update(editingId, {
            name: draft.name.trim(),
            description: draft.description.trim() || undefined,
            color: draft.color || '#2563eb',
          });
        } else {
          await db.habitCategories.add({
            id: generateId(),
            name: draft.name.trim(),
            description: draft.description.trim() || undefined,
            color: draft.color || '#2563eb',
            isDefault: false,
            archived: false,
            sortOrder: habitCategories.length + 1,
            createdAt: now,
          });
        }
      } else if (activeSection === 'foods') {
        const payload = {
          name: draft.name.trim(),
          servingSize: Number(draft.servingSize) || 100,
          servingUnit: (draft.servingUnit || 'g') as FoodItem['servingUnit'],
          calories: Number(draft.calories) || 0,
          protein: Number(draft.protein) || 0,
          carbs: Number(draft.carbs) || 0,
          fat: Number(draft.fat) || 0,
          updatedAt: now,
        };
        if (editingId) {
          await db.foodItems.update(editingId, payload);
        } else {
          await db.foodItems.add({
            id: generateId(),
            ...payload,
            fibre: 0,
            isCustom: true,
            archived: false,
            createdAt: now,
          });
        }
      } else if (activeSection === 'savedMeals' && editingId) {
        await db.savedMeals.update(editingId, { name: draft.name.trim(), updatedAt: now });
      } else if (activeSection === 'exercises') {
        if (editingId) {
          await db.exercises.update(editingId, {
            name: draft.name.trim(),
            muscleGroup: (draft.muscleGroup || 'chest') as MuscleGroup,
            notes: draft.notes.trim() || undefined,
          });
        } else {
          await db.exercises.add({
            id: generateId(),
            name: draft.name.trim(),
            muscleGroup: (draft.muscleGroup || 'chest') as MuscleGroup,
            notes: draft.notes.trim() || undefined,
            isCustom: true,
            archived: false,
            createdAt: now,
          });
        }
      } else if (activeSection === 'workoutPlans' && editingId) {
        await db.workoutPlans.update(editingId, {
          name: draft.name.trim(),
          description: draft.description.trim() || undefined,
          updatedAt: now,
        });
      } else if (activeSection === 'workoutSessions') {
        const payload = {
          title: draft.title.trim() || 'Gym Workout',
          date: draft.date,
          durationMinutes: Number(draft.durationMinutes) || 0,
          status: (draft.status || 'completed') as ActivityCompletionStatus,
          notes: draft.notes.trim() || undefined,
          updatedAt: now,
        };
        if (editingId) await db.workoutSessions.update(editingId, payload);
        else await db.workoutSessions.add({ id: generateId(), createdAt: now, ...payload });
      } else if (activeSection === 'workoutSets' && editingId) {
        await db.workoutSets.update(editingId, {
          date: draft.date,
          reps: Number(draft.reps) || 1,
          weightKg: displayToKg(Number(draft.weight) || 0, settings.weightUnit),
          notes: draft.notes.trim() || undefined,
        });
      } else if (activeSection === 'cardioLogs') {
        const payload = {
          activityType: (draft.activityType || 'running') as MorningActivityType,
          date: draft.date,
          durationMinutes: Number(draft.durationMinutes) || 0,
          status: (draft.status || 'completed') as ActivityCompletionStatus,
          notes: draft.notes.trim() || undefined,
        };
        if (editingId) await db.cardioLogs.update(editingId, payload);
        else await db.cardioLogs.add({ id: generateId(), createdAt: now, ...payload });
      } else if (activeSection === 'bodyMeasurements') {
        const payload = {
          date: draft.date,
          weightKg: draft.weight ? displayToKg(Number(draft.weight), settings.weightUnit) : undefined,
          waistCm: draft.waistCm ? Number(draft.waistCm) : undefined,
          notes: draft.notes.trim() || undefined,
          updatedAt: now,
        };
        if (editingId) await db.bodyMeasurements.update(editingId, payload);
        else await db.bodyMeasurements.add({ id: generateId(), createdAt: now, ...payload });
      } else if (activeSection === 'sleepLogs') {
        const durationMinutes = calculateSleepDurationMinutes(draft.bedtime, draft.wakeTime);
        const payload = {
          date: draft.date,
          bedtime: draft.bedtime,
          wakeTime: draft.wakeTime,
          durationMinutes,
          quality: Number(draft.quality) || 3,
          energy: Number(draft.energy) || 3,
          soreness: Number(draft.soreness) || 2,
          notes: draft.notes.trim() || undefined,
          updatedAt: now,
        };
        if (editingId) await db.sleepLogs.update(editingId, payload);
        else await db.sleepLogs.add({ id: generateId(), createdAt: now, ...payload });
      } else if (activeSection === 'waterLogs') {
        const payload = { date: draft.date, amountMl: Math.round(Number(draft.amountMl) || 0) };
        if (editingId) await db.waterLogs.update(editingId, payload);
        else await db.waterLogs.add({ id: generateId(), createdAt: now, ...payload });
      } else if (activeSection === 'dailyNotes') {
        await db.dailyNotes.put({
          id: draft.date,
          date: draft.date,
          content: draft.content,
          updatedAt: now,
        });
      }
      showToast(editingId ? 'Record updated.' : 'Record added.');
      setEditorOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save record.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Searchable Section Sidebar */}
        <aside className="lg:col-span-4 card-surface p-3 space-y-3 h-fit">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search data sections..."
              value={sectionSearch}
              onChange={(e) => setSectionSearch(e.target.value)}
              className={cn(inputClass, 'pl-9')}
            />
          </div>

          <div className="space-y-1 max-h-[380px] overflow-y-auto pr-0.5">
            {visibleSections.map((sec) => (
              <button
                key={sec.key}
                type="button"
                onClick={() => switchSection(sec.key)}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer',
                  activeSection === sec.key
                    ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200'
                )}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{sec.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {sec.description}
                  </p>
                </div>
                <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                  {counts[sec.key]}
                </span>
              </button>
            ))}

            <button
              type="button"
              onClick={onJumpToTargets}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-200 cursor-pointer border-t border-slate-100 dark:border-slate-800 mt-2 pt-3"
            >
              <div>
                <p className="text-sm font-medium">Goals &amp; Targets</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Edit profile, calories, macros &amp; schedule
                </p>
              </div>
              <span className="text-xs text-blue-600 font-medium">Open →</span>
            </button>
          </div>
        </aside>

        {/* Records Manager Panel */}
        <div className="lg:col-span-8 card-surface p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {currentSectionDef.label}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {rows.length} record{rows.length === 1 ? '' : 's'} shown
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSortAsc((p) => !p)}
                className={btnSecondaryClass}
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                {sortAsc ? 'Asc' : 'Desc'}
              </button>
              {currentSectionDef.canAdd && (
                <button type="button" onClick={() => openEditor()} className={btnPrimaryClass}>
                  <Plus className="w-4 h-4" />
                  Add New
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={`Filter ${currentSectionDef.label.toLowerCase()}...`}
                value={recordSearch}
                onChange={(e) => setRecordSearch(e.target.value)}
                className={cn(inputClass, 'pl-9')}
              />
            </div>
            {currentSectionDef.archivable && (
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap px-2">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                />
                Show archived
              </label>
            )}
          </div>

          {/* Bulk Action Toolbar */}
          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-800/40 text-xs">
              <span className="font-semibold text-blue-700 dark:text-blue-300">
                {selectedIds.size} selected
              </span>
              <div className="flex flex-wrap gap-2">
                {currentSectionDef.archivable && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          for (const id of selectedIds) await setArchiveState(id, true);
                          setSelectedIds(new Set());
                        })();
                      }}
                      className={btnSecondaryClass}
                    >
                      Archive Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          for (const id of selectedIds) await setArchiveState(id, false);
                          setSelectedIds(new Set());
                        })();
                      }}
                      className={btnSecondaryClass}
                    >
                      Restore Selected
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const count = selectedIds.size;
                    const referenced = rows.filter((r) => selectedIds.has(r.id) && r.refCount > 0).length;
                    setConfirmState({
                      title: `Delete ${count} selected record(s)?`,
                      description:
                        referenced > 0
                          ? `Warning: ${referenced} selected item(s) are referenced by historical logs. Consider archiving instead to preserve history.`
                          : `This will permanently remove ${count} record(s). This cannot be undone.`,
                      confirmLabel: 'Delete Selected',
                      action: async () => {
                        for (const id of selectedIds) await permanentlyDeleteOne(id);
                        setSelectedIds(new Set());
                        showToast(`Deleted ${count} record(s).`);
                      },
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer"
                >
                  Delete Selected
                </button>
              </div>
            </div>
          )}

          {/* Records List */}
          {rows.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No records found in {currentSectionDef.label}.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 flex items-center gap-3 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={rows.length > 0 && selectedIds.size === rows.length}
                  onChange={toggleSelectAll}
                  aria-label="Select all records"
                />
                <span>Select all</span>
              </div>
              {rows.map((row) => (
                <div
                  key={row.id}
                  className={cn(
                    'px-3 py-2.5 flex items-center justify-between gap-3 text-sm hover:bg-slate-50/60 dark:hover:bg-slate-800/30',
                    row.archived && 'opacity-65'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(row.id)}
                      onChange={() => toggleSelect(row.id)}
                      aria-label={`Select ${row.title}`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-slate-900 dark:text-white truncate">
                          {row.title}
                        </p>
                        {row.archived && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200">
                            Archived
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {row.subtitle}
                        {row.refNote ? ` · Refs: ${row.refNote}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditor(row)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                      aria-label={`Edit ${row.title}`}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {currentSectionDef.archivable && (
                      <button
                        type="button"
                        onClick={() => void setArchiveState(row.id, !row.archived)}
                        className="p-1.5 text-slate-400 hover:text-amber-600 cursor-pointer"
                        title={row.archived ? 'Restore record' : 'Archive record (recommended)'}
                        aria-label={row.archived ? `Restore ${row.title}` : `Archive ${row.title}`}
                      >
                        {row.archived ? (
                          <ArchiveRestore className="w-4 h-4" />
                        ) : (
                          <Archive className="w-4 h-4" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: `Delete "${row.title}"?`,
                          description: row.refNote
                            ? `Warning: Referenced by ${row.refNote}. ${currentSectionDef.archivable ? 'Archiving is recommended to keep historical records intact.' : 'Deleting permanently removes linked records.'}`
                            : `Are you sure you want to permanently delete "${row.title}"?`,
                          confirmLabel: 'Delete Permanently',
                          action: async () => {
                            await permanentlyDeleteOne(row.id);
                            showToast(`Deleted "${row.title}".`);
                          },
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Delete ${row.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* UNIVERSAL EDIT / ADD MODAL */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={`${editingId ? 'Edit' : 'Add'} ${currentSectionDef.label}`}
      >
        <form onSubmit={handleSaveDraft} className="space-y-3.5">
          {Object.entries(draft).map(([key, value]) => {
            if (key === 'muscleGroup') {
              return (
                <div key={key}>
                  <label className={labelClass}>Muscle Group</label>
                  <select
                    value={value}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className={inputClass}
                  >
                    {MUSCLE_GROUPS.map((mg) => (
                      <option key={mg} value={mg}>
                        {MUSCLE_GROUP_LABELS[mg]}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }
            if (key === 'categoryId') {
              return (
                <div key={key}>
                  <label className={labelClass}>Category</label>
                  <select
                    value={value}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className={inputClass}
                  >
                    {habitCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }
            if (key === 'status' && activeSection === 'habits') {
              return (
                <div key={key}>
                  <label className={labelClass}>Status</label>
                  <select
                    value={value}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              );
            }
            if (key === 'status') {
              return (
                <div key={key}>
                  <label className={labelClass}>Status</label>
                  <select
                    value={value}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="completed">Completed</option>
                    <option value="skipped">Skipped</option>
                  </select>
                </div>
              );
            }
            if (key === 'activityType') {
              return (
                <div key={key}>
                  <label className={labelClass}>Activity Type</label>
                  <select
                    value={value}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className={inputClass}
                  >
                    <option value="running">Running</option>
                    <option value="abs">Abs</option>
                  </select>
                </div>
              );
            }
            if (key === 'color') {
              return (
                <div key={key}>
                  <label className={labelClass}>Colour</label>
                  <input
                    type="color"
                    value={value}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className="w-12 h-9 rounded cursor-pointer border-0 bg-transparent"
                  />
                </div>
              );
            }
            const type =
              key === 'date'
                ? 'date'
                : key === 'bedtime' || key === 'wakeTime'
                ? 'time'
                : ['calories', 'protein', 'carbs', 'fat', 'servingSize', 'durationMinutes', 'reps', 'weight', 'waistCm', 'quality', 'energy', 'soreness', 'amountMl'].includes(key)
                ? 'number'
                : 'text';
            const niceLabel = key.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());
            return (
              <div key={key}>
                <label className={labelClass}>{niceLabel}</label>
                {key === 'content' || key === 'notes' ? (
                  <textarea
                    rows={3}
                    value={value}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className={inputClass}
                  />
                ) : (
                  <input
                    type={type}
                    step={type === 'number' ? 'any' : undefined}
                    value={value}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className={inputClass}
                    required={key === 'name' || key === 'title' || key === 'date'}
                  />
                )}
              </div>
            );
          })}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditorOpen(false)} className={btnSecondaryClass}>
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={() => {
          if (confirmState) void confirmState.action();
        }}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        destructive
      />
    </div>
  );
}
