import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  Award,
  CheckCircle2,
  Clock,
  Dumbbell,
  Flame,
  Plus,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../database/db';
import {
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUPS,
  type ActivityCompletionStatus,
  type MorningActivityType,
  type MuscleGroup,
  type WorkoutPlan,
  type WorkoutPlanExercise,
} from '../types';
import { useAppSettings } from '../hooks/useAppSettings';
import {
  computeWorkoutStats,
  estimateOneRepMax,
  getExerciseProgression,
  isNewPersonalRecord,
} from '../services/workoutCalculations';
import { formatShortDate, getLastNDaysKeys, getTodayKey } from '../utils/date';
import { displayToKg, displayToKm, formatDistance, formatWeight, kgToDisplay } from '../utils/units';
import { cn, generateId } from '../utils/cn';
import { DateNavigator } from '../components/ui/DateNavigator';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/ToastProvider';
import {
  btnPrimaryClass,
  btnSecondaryClass,
  inputClass,
  labelClass,
} from '../components/ui/FormClasses';

type WorkoutTab = 'today' | 'plans' | 'history' | 'exercises';

export function WorkoutsPage() {
  const { settings } = useAppSettings();
  const { showToast } = useToast();
  const [dateKey, setDateKey] = useState(getTodayKey());
  const [tab, setTab] = useState<WorkoutTab>('today');

  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []) ?? [];
  const plans = useLiveQuery(() => db.workoutPlans.orderBy('name').toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.workoutSessions.toArray(), []) ?? [];
  const sets = useLiveQuery(() => db.workoutSets.toArray(), []) ?? [];
  const cardioLogs = useLiveQuery(() => db.cardioLogs.toArray(), []) ?? [];

  const daySessions = useMemo(
    () => sessions.filter((s) => s.date === dateKey),
    [sessions, dateKey]
  );
  const dayCardio = useMemo(
    () => cardioLogs.filter((c) => c.date === dateKey),
    [cardioLogs, dateKey]
  );

  const weekKeys = useMemo(() => new Set(getLastNDaysKeys(7, getTodayKey())), []);
  const monthKeys = useMemo(() => new Set(getLastNDaysKeys(30, getTodayKey())), []);
  const allStats = useMemo(() => computeWorkoutStats(sessions, cardioLogs), [sessions, cardioLogs]);
  const weekStats = useMemo(
    () => computeWorkoutStats(sessions, cardioLogs, weekKeys),
    [sessions, cardioLogs, weekKeys]
  );
  const monthStats = useMemo(
    () => computeWorkoutStats(sessions, cardioLogs, monthKeys),
    [sessions, cardioLogs, monthKeys]
  );

  // New Gym Session modal
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    title: 'Gym Workout',
    planId: '',
    status: 'completed' as ActivityCompletionStatus,
    durationMinutes: '60',
    notes: '',
  });

  // Add Set modal
  const [setModalSessionId, setSetModalSessionId] = useState<string | null>(null);
  const [setForm, setSetForm] = useState({
    exerciseId: '',
    reps: '10',
    weight: '',
    restSeconds: '',
    notes: '',
  });

  // Morning Exercise modal
  const [cardioModalOpen, setCardioModalOpen] = useState(false);
  const [cardioForm, setCardioForm] = useState({
    activityType: 'running' as MorningActivityType,
    status: 'completed' as ActivityCompletionStatus,
    durationMinutes: String(settings.morningRoutineMinutes || 30),
    distance: '',
    caloriesBurned: '',
    notes: '',
  });

  // Add Exercise modal
  const [exerciseModalOpen, setExerciseModalOpen] = useState(false);
  const [exerciseForm, setExerciseForm] = useState({
    name: '',
    muscleGroup: 'chest' as MuscleGroup,
    notes: '',
  });

  // New Plan modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    isTemplate: true,
    exercises: [] as WorkoutPlanExercise[],
  });
  const [planExId, setPlanExId] = useState('');
  const [planExSets, setPlanExSets] = useState('3');
  const [planExReps, setPlanExReps] = useState('8-12');

  // Progression chart selected exercise
  const [selectedProgressExId, setSelectedProgressExId] = useState('');

  // Confirm delete
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'session' | 'set' | 'cardio' | 'plan' | 'exercise';
    id: string;
    label: string;
  } | null>(null);

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const sessionId = generateId();
    await db.workoutSessions.add({
      id: sessionId,
      date: dateKey,
      title: sessionForm.title.trim() || 'Gym Workout',
      planId: sessionForm.planId || undefined,
      status: sessionForm.status,
      durationMinutes: Number(sessionForm.durationMinutes) || 0,
      notes: sessionForm.notes.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    });
    showToast(`Gym session "${sessionForm.title.trim() || 'Gym Workout'}" saved.`);
    setSessionModalOpen(false);
  };

  const openAddSetModal = (sessionId: string) => {
    setSetModalSessionId(sessionId);
    setSetForm({
      exerciseId: exercises[0]?.id ?? '',
      reps: '10',
      weight: '',
      restSeconds: '90',
      notes: '',
    });
  };

  const handleAddSet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setModalSessionId) return;
    const ex = exercises.find((item) => item.id === setForm.exerciseId);
    if (!ex) {
      showToast('Select an exercise first.', 'error');
      return;
    }
    const reps = Number(setForm.reps);
    const weightDisplay = Number(setForm.weight || 0);
    if (!Number.isFinite(reps) || reps <= 0) {
      showToast('Enter valid repetitions.', 'error');
      return;
    }
    const weightKg = displayToKg(Math.max(0, weightDisplay), settings.weightUnit);
    const sessionSets = sets.filter(
      (s) => s.sessionId === setModalSessionId && s.exerciseId === ex.id
    );
    const isPR = isNewPersonalRecord(sets, ex.id, weightKg, reps);

    await db.workoutSets.add({
      id: generateId(),
      sessionId: setModalSessionId,
      date: dateKey,
      exerciseId: ex.id,
      exerciseName: ex.name,
      muscleGroup: ex.muscleGroup,
      setNumber: sessionSets.length + 1,
      reps,
      weightKg,
      restSeconds: setForm.restSeconds ? Number(setForm.restSeconds) : undefined,
      notes: setForm.notes.trim() || undefined,
      isPersonalRecord: isPR,
      createdAt: new Date().toISOString(),
    });
    showToast(
      isPR && weightKg > 0 ? `Set logged — New Personal Record on ${ex.name}!` : `Set logged for ${ex.name}.`
    );
    setSetForm((prev) => ({ ...prev, notes: '' }));
  };

  const handleSaveCardio = async (e: React.FormEvent) => {
    e.preventDefault();
    const duration = Number(cardioForm.durationMinutes);
    if (!Number.isFinite(duration) || duration < 0) {
      showToast('Enter a valid duration.', 'error');
      return;
    }
    const distanceKm =
      cardioForm.activityType === 'running' && cardioForm.distance !== ''
        ? displayToKm(Number(cardioForm.distance), settings.distanceUnit)
        : undefined;
    await db.cardioLogs.add({
      id: generateId(),
      date: dateKey,
      activityType: cardioForm.activityType,
      status: cardioForm.status,
      durationMinutes: duration,
      distanceKm,
      caloriesBurned:
        cardioForm.caloriesBurned !== '' ? Number(cardioForm.caloriesBurned) : undefined,
      notes: cardioForm.notes.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    showToast(
      `${cardioForm.activityType === 'running' ? 'Running' : 'Abs'} session marked as ${cardioForm.status}.`
    );
    setCardioModalOpen(false);
  };

  const handleSaveExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exerciseForm.name.trim()) return;
    await db.exercises.add({
      id: generateId(),
      name: exerciseForm.name.trim(),
      muscleGroup: exerciseForm.muscleGroup,
      notes: exerciseForm.notes.trim() || undefined,
      isCustom: true,
      createdAt: new Date().toISOString(),
    });
    showToast(`Added "${exerciseForm.name.trim()}" to exercises.`);
    setExerciseForm({ name: '', muscleGroup: 'chest', notes: '' });
    setExerciseModalOpen(false);
  };

  const addExerciseToPlan = () => {
    const ex = exercises.find((e) => e.id === planExId);
    if (!ex) return;
    setPlanForm((prev) => ({
      ...prev,
      exercises: [
        ...prev.exercises,
        {
          exerciseId: ex.id,
          exerciseName: ex.name,
          muscleGroup: ex.muscleGroup,
          targetSets: Number(planExSets) || 3,
          targetReps: planExReps || '8-12',
        },
      ],
    }));
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planForm.name.trim() || planForm.exercises.length === 0) {
      showToast('Enter a plan name and add at least one exercise.', 'error');
      return;
    }
    const now = new Date().toISOString();
    await db.workoutPlans.add({
      id: generateId(),
      name: planForm.name.trim(),
      description: planForm.description.trim() || undefined,
      isTemplate: planForm.isTemplate,
      exercises: planForm.exercises,
      createdAt: now,
      updatedAt: now,
    });
    showToast(`Saved workout template "${planForm.name.trim()}".`);
    setPlanForm({ name: '', description: '', isTemplate: true, exercises: [] });
    setPlanModalOpen(false);
  };

  const startSessionFromPlan = async (plan: WorkoutPlan) => {
    const now = new Date().toISOString();
    await db.workoutSessions.add({
      id: generateId(),
      date: dateKey,
      title: plan.name,
      planId: plan.id,
      status: 'completed',
      durationMinutes: 60,
      createdAt: now,
      updatedAt: now,
    });
    showToast(`Started "${plan.name}" on ${formatShortDate(dateKey)}.`);
    setTab('today');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'session') {
      await db.workoutSets.where('sessionId').equals(deleteTarget.id).delete();
      await db.workoutSessions.delete(deleteTarget.id);
    }
    if (deleteTarget.type === 'set') await db.workoutSets.delete(deleteTarget.id);
    if (deleteTarget.type === 'cardio') await db.cardioLogs.delete(deleteTarget.id);
    if (deleteTarget.type === 'plan') await db.workoutPlans.delete(deleteTarget.id);
    if (deleteTarget.type === 'exercise') await db.exercises.delete(deleteTarget.id);
    showToast(`Deleted ${deleteTarget.label}.`);
    setDeleteTarget(null);
  };

  // Exercises that actually have logged sets for progressive overload dropdown
  const loggedExerciseOptions = useMemo(() => {
    const ids = new Set(sets.map((s) => s.exerciseId));
    return exercises.filter((e) => ids.has(e.id));
  }, [exercises, sets]);

  const activeProgressExId =
    selectedProgressExId || loggedExerciseOptions[0]?.id || '';

  const progressionPoints = useMemo(() => {
    if (!activeProgressExId) return [];
    return getExerciseProgression(sets, activeProgressExId).map((p) => ({
      date: formatShortDate(p.date),
      maxWeight: kgToDisplay(p.maxWeightKg, settings.weightUnit),
      estimated1RM: kgToDisplay(p.estimated1RMKg, settings.weightUnit),
      volume: kgToDisplay(p.totalVolumeKg, settings.weightUnit),
    }));
  }, [activeProgressExId, sets, settings.weightUnit]);

  const sortedHistorySessions = useMemo(
    () => [...sessions].sort((a, b) => b.date.localeCompare(a.date)),
    [sessions]
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Workouts &amp; Exercise
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Log gym sessions, morning running/abs, templates, and strength progression.
          </p>
        </div>
        <DateNavigator dateKey={dateKey} onChange={setDateKey} />
      </div>

      {/* Attendance summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-surface p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Dumbbell className="w-3.5 h-3.5 text-blue-600" />
            <span>Gym (7d / 30d)</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {weekStats.completedGymSessions}{' '}
            <span className="text-sm font-normal text-slate-400">/ {monthStats.completedGymSessions}</span>
          </p>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Activity className="w-3.5 h-3.5 text-emerald-600" />
            <span>Total Gym Sessions</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {allStats.completedGymSessions}
          </p>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            <span>Cardio Minutes</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {allStats.totalCardioMinutes} <span className="text-sm font-normal text-slate-400">min</span>
          </p>
        </div>
        <div className="card-surface p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Flame className="w-3.5 h-3.5 text-rose-500" />
            <span>Running Distance</span>
          </div>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatDistance(allStats.totalRunningDistanceKm, settings.distanceUnit)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
        {(
          [
            ['today', 'Daily Log'],
            ['plans', `Templates (${plans.length})`],
            ['history', 'History & Progression'],
            ['exercises', `Exercises (${exercises.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer',
              tab === key
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* DAILY LOG TAB */}
      {tab === 'today' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSessionForm({
                  title: 'Gym Workout',
                  planId: '',
                  status: 'completed',
                  durationMinutes: '60',
                  notes: '',
                });
                setSessionModalOpen(true);
              }}
              className={btnPrimaryClass}
            >
              <Plus className="w-4 h-4" />
              Log Gym Session
            </button>
            <button
              type="button"
              onClick={() => {
                setCardioForm({
                  activityType: 'running',
                  status: 'completed',
                  durationMinutes: String(settings.morningRoutineMinutes || 30),
                  distance: '',
                  caloriesBurned: '',
                  notes: '',
                });
                setCardioModalOpen(true);
              }}
              className={btnSecondaryClass}
            >
              <Plus className="w-4 h-4" />
              Log Morning Routine
            </button>
          </div>

          {/* Gym Sessions */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Gym Sessions ({formatShortDate(dateKey)})
            </h2>
            {daySessions.length === 0 ? (
              <EmptyState
                icon={<Dumbbell className="w-5 h-5" />}
                title="No gym session logged for this date"
                description="Log a completed or skipped session and track sets, reps, weights, and personal records."
              />
            ) : (
              <div className="space-y-3">
                {daySessions.map((session) => {
                  const sSets = sets.filter((s) => s.sessionId === session.id);
                  return (
                    <div key={session.id} className="card-surface p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {session.status === 'completed' ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                              {session.title}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {session.status === 'completed' ? 'Completed' : 'Skipped'} ·{' '}
                              {session.durationMinutes} min · {sSets.length} set(s)
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openAddSetModal(session.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-xs font-medium hover:bg-blue-100 cursor-pointer"
                          >
                            + Add Set
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                type: 'session',
                                id: session.id,
                                label: session.title,
                              })
                            }
                            aria-label={`Delete ${session.title}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {session.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 rounded-lg p-2.5">
                          {session.notes}
                        </p>
                      )}

                      {sSets.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead className="text-slate-400 border-b border-slate-100 dark:border-slate-800">
                              <tr>
                                <th className="py-1.5 pr-3 font-medium">Exercise</th>
                                <th className="py-1.5 px-2 font-medium">Weight</th>
                                <th className="py-1.5 px-2 font-medium">Reps</th>
                                <th className="py-1.5 px-2 font-medium">Est. 1RM</th>
                                <th className="py-1.5 pl-2 text-right font-medium"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                              {sSets.map((s) => (
                                <tr key={s.id}>
                                  <td className="py-2 pr-3 font-medium text-slate-800 dark:text-slate-100">
                                    <span className="inline-flex items-center gap-1.5">
                                      {s.exerciseName}
                                      {s.isPersonalRecord && (
                                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300">
                                          <Award className="w-2.5 h-2.5" /> PR
                                        </span>
                                      )}
                                    </span>
                                  </td>
                                  <td className="py-2 px-2 tabular-nums">
                                    {formatWeight(s.weightKg, settings.weightUnit)}
                                  </td>
                                  <td className="py-2 px-2 tabular-nums">{s.reps}</td>
                                  <td className="py-2 px-2 tabular-nums text-slate-500">
                                    {formatWeight(estimateOneRepMax(s.weightKg, s.reps), settings.weightUnit)}
                                  </td>
                                  <td className="py-2 pl-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDeleteTarget({
                                          type: 'set',
                                          id: s.id,
                                          label: `${s.exerciseName} set`,
                                        })
                                      }
                                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                      aria-label="Delete set"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Morning Exercise */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Morning Exercise — Running &amp; Abs ({formatShortDate(dateKey)})
            </h2>
            {dayCardio.length === 0 ? (
              <EmptyState
                icon={<Activity className="w-5 h-5" />}
                title="No morning exercise logged"
                description="Track your daily 30-minute running or abs workout."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {dayCardio.map((c) => (
                  <div key={c.id} className="card-surface p-4 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm text-slate-900 dark:text-white capitalize">
                        {c.activityType} Workout
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {c.status === 'completed' ? 'Completed' : 'Skipped'} · {c.durationMinutes}{' '}
                        min
                        {c.distanceKm !== undefined
                          ? ` · ${formatDistance(c.distanceKm, settings.distanceUnit)}`
                          : ''}
                        {c.caloriesBurned !== undefined ? ` · ${c.caloriesBurned} kcal (manual)` : ''}
                      </p>
                      {c.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">{c.notes}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          type: 'cardio',
                          id: c.id,
                          label: `${c.activityType} entry`,
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Delete morning exercise"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* PLANS & TEMPLATES TAB */}
      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Reusable workout plans and templates.
            </p>
            <button
              type="button"
              onClick={() => {
                setPlanExId(exercises[0]?.id ?? '');
                setPlanModalOpen(true);
              }}
              className={btnPrimaryClass}
            >
              <Plus className="w-4 h-4" />
              New Template
            </button>
          </div>
          {plans.length === 0 ? (
            <EmptyState
              icon={<Dumbbell className="w-5 h-5" />}
              title="No workout templates yet"
              description="Create Push/Pull/Legs, Upper/Lower, or custom plans to start sessions faster."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {plans.map((plan) => (
                <div key={plan.id} className="card-surface p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-white">{plan.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {plan.exercises.length} exercises
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ type: 'plan', id: plan.id, label: plan.name })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    {plan.exercises.map((ex, i) => (
                      <li key={i}>
                        • {ex.exerciseName} — {ex.targetSets} × {ex.targetReps}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => void startSessionFromPlan(plan)}
                    className={btnSecondaryClass}
                  >
                    Start on {formatShortDate(dateKey)}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* HISTORY & PROGRESSION TAB */}
      {tab === 'history' && (
        <div className="space-y-5">
          <div className="card-surface p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Progressive Overload (Strength Trend)
                </h2>
              </div>
              {loggedExerciseOptions.length > 0 && (
                <select
                  value={activeProgressExId}
                  onChange={(e) => setSelectedProgressExId(e.target.value)}
                  className={cn(inputClass, 'sm:w-64')}
                >
                  {loggedExerciseOptions.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {progressionPoints.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="w-5 h-5" />}
                title="No strength progression recorded yet"
                description="Log sets with weights and repetitions in your gym sessions to track estimated 1RM and top weight over time."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={progressionPoints}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="estimated1RM"
                      name={`Est. 1RM (${settings.weightUnit})`}
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="maxWeight"
                      name={`Max Weight (${settings.weightUnit})`}
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card-surface p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Workout Session History ({sortedHistorySessions.length})
            </h2>
            {sortedHistorySessions.length === 0 ? (
              <p className="text-xs text-slate-500">No sessions recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {sortedHistorySessions.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{s.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {s.date} · {s.durationMinutes} min · {s.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDateKey(s.date);
                        setTab('today');
                      }}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      View
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXERCISES CATALOG TAB */}
      {tab === 'exercises' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Your exercise library across all muscle groups.
            </p>
            <button
              type="button"
              onClick={() => setExerciseModalOpen(true)}
              className={btnPrimaryClass}
            >
              <Plus className="w-4 h-4" />
              Add Exercise
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {exercises.map((ex) => (
              <div key={ex.id} className="card-surface p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {ex.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {MUSCLE_GROUP_LABELS[ex.muscleGroup]}
                  </p>
                </div>
                {ex.isCustom && (
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({ type: 'exercise', id: ex.id, label: ex.name })
                    }
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LOG GYM SESSION MODAL */}
      <Modal
        open={sessionModalOpen}
        onClose={() => setSessionModalOpen(false)}
        title="Log Gym Session"
      >
        <form onSubmit={handleSaveSession} className="space-y-4">
          <div>
            <label className={labelClass}>Session Title</label>
            <input
              type="text"
              required
              value={sessionForm.title}
              onChange={(e) => setSessionForm((p) => ({ ...p, title: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Status</label>
              <select
                value={sessionForm.status}
                onChange={(e) =>
                  setSessionForm((p) => ({
                    ...p,
                    status: e.target.value as ActivityCompletionStatus,
                  }))
                }
                className={inputClass}
              >
                <option value="completed">Completed</option>
                <option value="skipped">Skipped</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Duration (min)</label>
              <input
                type="number"
                min="0"
                value={sessionForm.durationMinutes}
                onChange={(e) =>
                  setSessionForm((p) => ({ ...p, durationMinutes: e.target.value }))
                }
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Notes (optional)</label>
            <textarea
              rows={2}
              value={sessionForm.notes}
              onChange={(e) => setSessionForm((p) => ({ ...p, notes: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSessionModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save Session
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD SET MODAL */}
      <Modal
        open={Boolean(setModalSessionId)}
        onClose={() => setSetModalSessionId(null)}
        title="Log Exercise Set"
        description="PRs are detected automatically using estimated 1RM."
      >
        <form onSubmit={handleAddSet} className="space-y-4">
          <div>
            <label className={labelClass}>Exercise</label>
            <select
              value={setForm.exerciseId}
              onChange={(e) => setSetForm((p) => ({ ...p, exerciseId: e.target.value }))}
              className={inputClass}
            >
              {exercises.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({MUSCLE_GROUP_LABELS[e.muscleGroup]})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Weight ({settings.weightUnit})</label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0"
                value={setForm.weight}
                onChange={(e) => setSetForm((p) => ({ ...p, weight: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Reps *</label>
              <input
                type="number"
                min="1"
                required
                value={setForm.reps}
                onChange={(e) => setSetForm((p) => ({ ...p, reps: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Rest (sec)</label>
              <input
                type="number"
                min="0"
                value={setForm.restSeconds}
                onChange={(e) => setSetForm((p) => ({ ...p, restSeconds: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSetModalSessionId(null)}
              className={btnSecondaryClass}
            >
              Done
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Add Set
            </button>
          </div>
        </form>
      </Modal>

      {/* MORNING EXERCISE MODAL */}
      <Modal
        open={cardioModalOpen}
        onClose={() => setCardioModalOpen(false)}
        title="Log Morning Routine"
      >
        <form onSubmit={handleSaveCardio} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Activity Type</label>
              <select
                value={cardioForm.activityType}
                onChange={(e) =>
                  setCardioForm((p) => ({
                    ...p,
                    activityType: e.target.value as MorningActivityType,
                  }))
                }
                className={inputClass}
              >
                <option value="running">Running</option>
                <option value="abs">Abs workout</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Status</label>
              <select
                value={cardioForm.status}
                onChange={(e) =>
                  setCardioForm((p) => ({
                    ...p,
                    status: e.target.value as ActivityCompletionStatus,
                  }))
                }
                className={inputClass}
              >
                <option value="completed">Completed</option>
                <option value="skipped">Skipped</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Duration (min)</label>
              <input
                type="number"
                min="0"
                value={cardioForm.durationMinutes}
                onChange={(e) =>
                  setCardioForm((p) => ({ ...p, durationMinutes: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            {cardioForm.activityType === 'running' && (
              <div>
                <label className={labelClass}>
                  Distance ({settings.distanceUnit === 'miles' ? 'mi' : 'km'})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="Optional"
                  value={cardioForm.distance}
                  onChange={(e) => setCardioForm((p) => ({ ...p, distance: e.target.value }))}
                  className={inputClass}
                />
              </div>
            )}
          </div>
          <div>
            <label className={labelClass}>Calories burned (optional, manual entry)</label>
            <input
              type="number"
              min="0"
              placeholder="Optional"
              value={cardioForm.caloriesBurned}
              onChange={(e) => setCardioForm((p) => ({ ...p, caloriesBurned: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={cardioForm.notes}
              onChange={(e) => setCardioForm((p) => ({ ...p, notes: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCardioModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save Activity
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD EXERCISE MODAL */}
      <Modal
        open={exerciseModalOpen}
        onClose={() => setExerciseModalOpen(false)}
        title="Add Custom Exercise"
      >
        <form onSubmit={handleSaveExercise} className="space-y-4">
          <div>
            <label className={labelClass}>Exercise Name *</label>
            <input
              type="text"
              required
              value={exerciseForm.name}
              onChange={(e) => setExerciseForm((p) => ({ ...p, name: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Muscle Group</label>
            <select
              value={exerciseForm.muscleGroup}
              onChange={(e) =>
                setExerciseForm((p) => ({ ...p, muscleGroup: e.target.value as MuscleGroup }))
              }
              className={inputClass}
            >
              {MUSCLE_GROUPS.map((mg) => (
                <option key={mg} value={mg}>
                  {MUSCLE_GROUP_LABELS[mg]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setExerciseModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save Exercise
            </button>
          </div>
        </form>
      </Modal>

      {/* NEW WORKOUT PLAN MODAL */}
      <Modal
        open={planModalOpen}
        onClose={() => setPlanModalOpen(false)}
        title="Create Workout Template"
      >
        <form onSubmit={handleSavePlan} className="space-y-4">
          <div>
            <label className={labelClass}>Plan Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Push Day A"
              value={planForm.name}
              onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={planExId}
              onChange={(e) => setPlanExId(e.target.value)}
              className={cn(inputClass, 'flex-1')}
            >
              {exercises.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={planExSets}
              onChange={(e) => setPlanExSets(e.target.value)}
              className={cn(inputClass, 'sm:w-16')}
              placeholder="Sets"
            />
            <input
              type="text"
              value={planExReps}
              onChange={(e) => setPlanExReps(e.target.value)}
              className={cn(inputClass, 'sm:w-20')}
              placeholder="Reps"
            />
            <button type="button" onClick={addExerciseToPlan} className={btnSecondaryClass}>
              Add
            </button>
          </div>
          {planForm.exercises.length > 0 && (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl px-3 text-xs">
              {planForm.exercises.map((ex, i) => (
                <li key={i} className="py-2 flex items-center justify-between">
                  <span>
                    {ex.exerciseName} ({ex.targetSets} × {ex.targetReps})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPlanForm((p) => ({
                        ...p,
                        exercises: p.exercises.filter((_, idx) => idx !== i),
                      }))
                    }
                    className="text-rose-500 cursor-pointer"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPlanModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save Template
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Delete item?"
        description={`Are you sure you want to delete "${deleteTarget?.label ?? ''}"?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
