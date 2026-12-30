import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookmarkPlus,
  Droplets,
  Edit2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../database/db';
import {
  MEAL_CATEGORIES,
  MEAL_CATEGORY_LABELS,
  type FoodItem,
  type MealCategory,
  type MealLog,
  type SavedMeal,
  type SavedMealIngredient,
} from '../types';
import { useAppSettings } from '../hooks/useAppSettings';
import {
  calculateScaledMacros,
  computeDailyNutritionSummary,
  computePeriodNutritionAverages,
  sumMealLogs,
} from '../services/nutritionCalculations';
import { formatShortDate, getLastNDaysKeys, getTodayKey, shiftDateKey } from '../utils/date';
import { cn, generateId, round } from '../utils/cn';
import { DateNavigator } from '../components/ui/DateNavigator';
import { ProgressBar } from '../components/ui/ProgressBar';
import { ProgressRing } from '../components/ui/ProgressRing';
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

type NutritionTab = 'log' | 'foods' | 'saved' | 'reports';

export function NutritionPage() {
  const { settings } = useAppSettings();
  const { showToast } = useToast();
  const [dateKey, setDateKey] = useState(getTodayKey());
  const [tab, setTab] = useState<NutritionTab>('log');

  // Data queries
  const foodItems = useLiveQuery(() => db.foodItems.orderBy('name').toArray(), []) ?? [];
  const allMealLogs = useLiveQuery(() => db.mealLogs.toArray(), []) ?? [];
  const allWaterLogs = useLiveQuery(() => db.waterLogs.toArray(), []) ?? [];
  const savedMeals = useLiveQuery(() => db.savedMeals.orderBy('name').toArray(), []) ?? [];

  const dayMeals = useMemo(
    () => allMealLogs.filter((m) => m.date === dateKey),
    [allMealLogs, dateKey]
  );
  const dayWater = useMemo(
    () => allWaterLogs.filter((w) => w.date === dateKey),
    [allWaterLogs, dateKey]
  );
  const summary = useMemo(
    () => computeDailyNutritionSummary(dayMeals, dayWater, settings),
    [dayMeals, dayWater, settings]
  );

  // Quick water input
  const [customWater, setCustomWater] = useState('');

  // Log Food modal
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<MealCategory>('breakfast');
  const [editingLog, setEditingLog] = useState<MealLog | null>(null);
  const [selectedFoodId, setSelectedFoodId] = useState('');
  const [foodSearch, setFoodSearch] = useState('');
  const [quantity, setQuantity] = useState('100');

  // Custom Food modal
  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [foodForm, setFoodForm] = useState({
    name: '',
    brand: '',
    servingSize: '100',
    servingUnit: 'g' as FoodItem['servingUnit'],
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    fibre: '',
  });
  const [foodCatalogSearch, setFoodCatalogSearch] = useState('');

  // Saved Meal modal
  const [savedMealModalOpen, setSavedMealModalOpen] = useState(false);
  const [savedMealName, setSavedMealName] = useState('');
  const [savedMealCategory, setSavedMealCategory] = useState<MealCategory>('lunch');
  const [savedMealIngredients, setSavedMealIngredients] = useState<SavedMealIngredient[]>([]);
  const [ingFoodId, setIngFoodId] = useState('');
  const [ingQty, setIngQty] = useState('100');

  // Confirm delete
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'mealLog' | 'food' | 'savedMeal' | 'waterLog';
    id: string;
    label: string;
  } | null>(null);

  // Report range
  const [reportDays, setReportDays] = useState<7 | 30>(7);

  const selectedFood = useMemo(
    () => foodItems.find((f) => f.id === selectedFoodId) ?? null,
    [foodItems, selectedFoodId]
  );

  const filteredModalFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    if (!q) return foodItems;
    return foodItems.filter(
      (f) => f.name.toLowerCase().includes(q) || (f.brand ?? '').toLowerCase().includes(q)
    );
  }, [foodItems, foodSearch]);

  const filteredCatalogFoods = useMemo(() => {
    const q = foodCatalogSearch.trim().toLowerCase();
    if (!q) return foodItems;
    return foodItems.filter(
      (f) => f.name.toLowerCase().includes(q) || (f.brand ?? '').toLowerCase().includes(q)
    );
  }, [foodItems, foodCatalogSearch]);

  const liveScaledPreview = useMemo(() => {
    const qtyNum = Number(quantity);
    if (!selectedFood || !Number.isFinite(qtyNum) || qtyNum <= 0) return null;
    return calculateScaledMacros(selectedFood, qtyNum);
  }, [selectedFood, quantity]);

  const openAddMealLog = (cat: MealCategory) => {
    setEditingLog(null);
    setActiveCategory(cat);
    setFoodSearch('');
    setSelectedFoodId(foodItems[0]?.id ?? '');
    setQuantity(foodItems[0] ? String(foodItems[0].servingSize) : '100');
    setLogModalOpen(true);
  };

  const openEditMealLog = (log: MealLog) => {
    setEditingLog(log);
    setActiveCategory(log.mealCategory);
    setSelectedFoodId(log.foodId ?? '');
    setQuantity(String(log.quantity));
    setFoodSearch('');
    setLogModalOpen(true);
  };

  const handleSaveMealLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      showToast('Enter a valid positive quantity.', 'error');
      return;
    }

    if (editingLog) {
      const baseFood = foodItems.find((f) => f.id === editingLog.foodId) ?? {
        servingSize: editingLog.servingSize,
        calories: (editingLog.calories / editingLog.quantity) * editingLog.servingSize,
        protein: (editingLog.protein / editingLog.quantity) * editingLog.servingSize,
        carbs: (editingLog.carbs / editingLog.quantity) * editingLog.servingSize,
        fat: (editingLog.fat / editingLog.quantity) * editingLog.servingSize,
        fibre: (editingLog.fibre / editingLog.quantity) * editingLog.servingSize,
      };
      const scaled = calculateScaledMacros(baseFood, qtyNum);
      await db.mealLogs.update(editingLog.id, {
        mealCategory: activeCategory,
        quantity: qtyNum,
        ...scaled,
      });
      showToast('Meal entry updated.');
      setLogModalOpen(false);
      return;
    }

    if (!selectedFood) {
      showToast('Select a food item first or add a custom food.', 'error');
      return;
    }
    const scaled = calculateScaledMacros(selectedFood, qtyNum);
    await db.mealLogs.add({
      id: generateId(),
      date: dateKey,
      mealCategory: activeCategory,
      foodId: selectedFood.id,
      foodName: selectedFood.name,
      quantity: qtyNum,
      servingSize: selectedFood.servingSize,
      servingUnit: selectedFood.servingUnit,
      ...scaled,
      createdAt: new Date().toISOString(),
    });
    showToast(`Logged ${selectedFood.name} (${qtyNum} ${selectedFood.servingUnit}).`);
    setLogModalOpen(false);
  };

  const openNewFoodModal = () => {
    setEditingFood(null);
    setFoodForm({
      name: '',
      brand: '',
      servingSize: '100',
      servingUnit: 'g',
      calories: '',
      protein: '',
      carbs: '',
      fat: '',
      fibre: '',
    });
    setFoodModalOpen(true);
  };

  const openEditFoodModal = (food: FoodItem) => {
    setEditingFood(food);
    setFoodForm({
      name: food.name,
      brand: food.brand ?? '',
      servingSize: String(food.servingSize),
      servingUnit: food.servingUnit,
      calories: String(food.calories),
      protein: String(food.protein),
      carbs: String(food.carbs),
      fat: String(food.fat),
      fibre: food.fibre !== undefined ? String(food.fibre) : '',
    });
    setFoodModalOpen(true);
  };

  const handleSaveFood = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = foodForm.name.trim();
    const servingSize = Number(foodForm.servingSize);
    const calories = Number(foodForm.calories);
    const protein = Number(foodForm.protein);
    const carbs = Number(foodForm.carbs);
    const fat = Number(foodForm.fat);
    const fibre = foodForm.fibre === '' ? 0 : Number(foodForm.fibre);

    if (!name) {
      showToast('Food name is required.', 'error');
      return;
    }
    if (!Number.isFinite(servingSize) || servingSize <= 0) {
      showToast('Serving size must be greater than 0.', 'error');
      return;
    }
    if ([calories, protein, carbs, fat, fibre].some((v) => !Number.isFinite(v) || v < 0)) {
      showToast('Nutritional values cannot be negative.', 'error');
      return;
    }

    const now = new Date().toISOString();
    if (editingFood) {
      await db.foodItems.update(editingFood.id, {
        name,
        brand: foodForm.brand.trim() || undefined,
        servingSize,
        servingUnit: foodForm.servingUnit,
        calories: round(calories, 1),
        protein: round(protein, 1),
        carbs: round(carbs, 1),
        fat: round(fat, 1),
        fibre: round(fibre, 1),
        updatedAt: now,
      });
      showToast('Food item updated.');
    } else {
      const id = generateId();
      await db.foodItems.add({
        id,
        name,
        brand: foodForm.brand.trim() || undefined,
        servingSize,
        servingUnit: foodForm.servingUnit,
        calories: round(calories, 1),
        protein: round(protein, 1),
        carbs: round(carbs, 1),
        fat: round(fat, 1),
        fibre: round(fibre, 1),
        isCustom: true,
        createdAt: now,
        updatedAt: now,
      });
      setSelectedFoodId(id);
      setQuantity(String(servingSize));
      showToast(`Added "${name}" to your food database.`);
    }
    setFoodModalOpen(false);
  };

  const handleAddWater = async (amountMl: number) => {
    if (!Number.isFinite(amountMl) || amountMl <= 0) {
      showToast('Enter a valid water amount in ml.', 'error');
      return;
    }
    await db.waterLogs.add({
      id: generateId(),
      date: dateKey,
      amountMl: Math.round(amountMl),
      createdAt: new Date().toISOString(),
    });
    showToast(`Added ${Math.round(amountMl)} ml water.`);
    setCustomWater('');
  };

  const handleCopyYesterday = async () => {
    const yesterday = shiftDateKey(dateKey, -1);
    const yLogs = allMealLogs.filter((m) => m.date === yesterday);
    if (yLogs.length === 0) {
      showToast('No meals logged on the previous day.', 'info');
      return;
    }
    const now = new Date().toISOString();
    const cloned = yLogs.map((l) => ({
      ...l,
      id: generateId(),
      date: dateKey,
      createdAt: now,
    }));
    await db.mealLogs.bulkAdd(cloned);
    showToast(`Copied ${cloned.length} meal entries from ${formatShortDate(yesterday)}.`);
  };

  const addIngredientToSavedMeal = () => {
    const f = foodItems.find((item) => item.id === ingFoodId);
    const q = Number(ingQty);
    if (!f || !Number.isFinite(q) || q <= 0) return;
    const scaled = calculateScaledMacros(f, q);
    setSavedMealIngredients((prev) => [
      ...prev,
      {
        foodId: f.id,
        foodName: f.name,
        quantity: q,
        servingSize: f.servingSize,
        servingUnit: f.servingUnit,
        ...scaled,
      },
    ]);
  };

  const handleSaveMealTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!savedMealName.trim() || savedMealIngredients.length === 0) {
      showToast('Provide a meal name and at least one ingredient.', 'error');
      return;
    }
    const totals = savedMealIngredients.reduce(
      (acc, i) => ({
        calories: acc.calories + i.calories,
        protein: acc.protein + i.protein,
        carbs: acc.carbs + i.carbs,
        fat: acc.fat + i.fat,
        fibre: acc.fibre + i.fibre,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 }
    );
    const now = new Date().toISOString();
    await db.savedMeals.add({
      id: generateId(),
      name: savedMealName.trim(),
      defaultCategory: savedMealCategory,
      ingredients: savedMealIngredients,
      totalCalories: round(totals.calories, 0),
      totalProtein: round(totals.protein, 1),
      totalCarbs: round(totals.carbs, 1),
      totalFat: round(totals.fat, 1),
      totalFibre: round(totals.fibre, 1),
      createdAt: now,
      updatedAt: now,
    });
    setSavedMealName('');
    setSavedMealIngredients([]);
    setSavedMealModalOpen(false);
    showToast('Saved meal recipe created.');
  };

  const logSavedMeal = async (meal: SavedMeal) => {
    const now = new Date().toISOString();
    const entries: MealLog[] = meal.ingredients.map((ing) => ({
      id: generateId(),
      date: dateKey,
      mealCategory: meal.defaultCategory,
      foodId: ing.foodId,
      foodName: `${ing.foodName} (${meal.name})`,
      quantity: ing.quantity,
      servingSize: ing.servingSize,
      servingUnit: ing.servingUnit,
      calories: ing.calories,
      protein: ing.protein,
      carbs: ing.carbs,
      fat: ing.fat,
      fibre: ing.fibre,
      createdAt: now,
    }));
    await db.mealLogs.bulkAdd(entries);
    showToast(`Logged "${meal.name}" to ${MEAL_CATEGORY_LABELS[meal.defaultCategory]}.`);
    setTab('log');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'mealLog') await db.mealLogs.delete(deleteTarget.id);
    if (deleteTarget.type === 'food') await db.foodItems.delete(deleteTarget.id);
    if (deleteTarget.type === 'savedMeal') await db.savedMeals.delete(deleteTarget.id);
    if (deleteTarget.type === 'waterLog') await db.waterLogs.delete(deleteTarget.id);
    showToast(`Deleted ${deleteTarget.label}.`);
    setDeleteTarget(null);
  };

  const reportData = useMemo(() => {
    const keys = getLastNDaysKeys(reportDays, dateKey);
    const averages = computePeriodNutritionAverages(allMealLogs, allWaterLogs, keys);
    const chart = keys.map((k) => {
      const m = sumMealLogs(allMealLogs.filter((l) => l.date === k));
      return {
        date: formatShortDate(k),
        calories: m.calories,
        protein: m.protein,
        carbs: m.carbs,
        fat: m.fat,
      };
    });
    return { averages, chart };
  }, [reportDays, dateKey, allMealLogs, allWaterLogs]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Nutrition
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track meals, macros, water, and your personal food database.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateNavigator dateKey={dateKey} onChange={setDateKey} />
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
        {(
          [
            ['log', 'Daily Log'],
            ['foods', `My Foods (${foodItems.length})`],
            ['saved', `Saved Meals (${savedMeals.length})`],
            ['reports', 'Reports'],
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
      {tab === 'log' && (
        <div className="space-y-5">
          {/* Summary + Water Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="card-surface p-5 lg:col-span-2 flex flex-col sm:flex-row items-center gap-6">
              <ProgressRing
                value={summary.calories}
                max={summary.calorieTarget}
                size={124}
                strokeWidth={10}
                colorClass={
                  summary.calories > summary.calorieTarget
                    ? 'stroke-amber-500'
                    : 'stroke-blue-600 dark:stroke-blue-500'
                }
                label={
                  <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {summary.calories}
                  </span>
                }
                sublabel={
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    / {summary.calorieTarget} kcal
                  </span>
                }
              />

              <div className="flex-1 w-full space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Remaining Calories
                  </span>
                  <span
                    className={cn(
                      'font-semibold tabular-nums',
                      summary.remainingCalories >= 0
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-amber-600 dark:text-amber-400'
                    )}
                  >
                    {summary.remainingCalories >= 0
                      ? `${summary.remainingCalories} kcal left`
                      : `${Math.abs(summary.remainingCalories)} kcal over`}
                  </span>
                </div>

                {[
                  {
                    label: 'Protein',
                    value: summary.protein,
                    target: summary.proteinTarget,
                    color: 'bg-blue-600 dark:bg-blue-500',
                    unit: 'g',
                  },
                  {
                    label: 'Carbs',
                    value: summary.carbs,
                    target: summary.carbsTarget,
                    color: 'bg-emerald-500',
                    unit: 'g',
                  },
                  {
                    label: 'Fat',
                    value: summary.fat,
                    target: summary.fatTarget,
                    color: 'bg-amber-500',
                    unit: 'g',
                  },
                  {
                    label: 'Fibre',
                    value: summary.fibre,
                    target: summary.fibreTarget,
                    color: 'bg-slate-500',
                    unit: 'g',
                  },
                ].map((m) => (
                  <div key={m.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">
                        {m.label}
                      </span>
                      <span className="text-slate-900 dark:text-slate-100 tabular-nums font-medium">
                        {m.value} / {m.target} {m.unit}
                      </span>
                    </div>
                    <ProgressBar value={m.value} max={m.target} colorClass={m.color} />
                  </div>
                ))}
              </div>
            </div>

            {/* Water Tracker Card */}
            <div className="card-surface p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Droplets className="w-4 h-4 text-sky-500" />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Water Intake
                    </h2>
                  </div>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {summary.waterTargetMl} ml goal
                  </span>
                </div>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {summary.waterMl} <span className="text-sm font-normal text-slate-500">ml</span>
                </p>
                <ProgressBar
                  value={summary.waterMl}
                  max={summary.waterTargetMl}
                  colorClass="bg-sky-500"
                  heightClass="h-2.5"
                  className="mt-2.5"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                  {summary.remainingWaterMl > 0
                    ? `${summary.remainingWaterMl} ml remaining`
                    : 'Daily hydration target achieved'}
                </p>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {[250, 500, 750].map((ml) => (
                    <button
                      key={ml}
                      type="button"
                      onClick={() => void handleAddWater(ml)}
                      className="py-2 rounded-xl text-xs font-semibold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/25 transition-colors cursor-pointer"
                    >
                      +{ml} ml
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    placeholder="Custom ml"
                    value={customWater}
                    onChange={(e) => setCustomWater(e.target.value)}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddWater(Number(customWater))}
                    className={btnSecondaryClass}
                  >
                    Add
                  </button>
                </div>
                {dayWater.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {dayWater.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'waterLog',
                            id: w.id,
                            label: `${w.amountMl} ml water entry`,
                          })
                        }
                        title="Remove entry"
                        className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        {w.amountMl} ml
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openAddMealLog('breakfast')}
              className={btnPrimaryClass}
            >
              <Plus className="w-4 h-4" />
              Log Food
            </button>
            <button type="button" onClick={openNewFoodModal} className={btnSecondaryClass}>
              <Plus className="w-4 h-4" />
              Add Custom Food
            </button>
            <button
              type="button"
              onClick={() => void handleCopyYesterday()}
              className={btnSecondaryClass}
            >
              <RotateCcw className="w-4 h-4" />
              Reuse Previous Day
            </button>
          </div>

          {/* Meal Categories */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MEAL_CATEGORIES.map((category) => {
              const items = dayMeals.filter((m) => m.mealCategory === category);
              const catSum = sumMealLogs(items);
              return (
                <div key={category} className="card-surface p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {MEAL_CATEGORY_LABELS[category]}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {items.length > 0
                          ? `${catSum.calories} kcal · P ${catSum.protein}g · C ${catSum.carbs}g · F ${catSum.fat}g`
                          : 'No entries yet'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddMealLog(category)}
                      className="p-2 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors cursor-pointer"
                      aria-label={`Add food to ${MEAL_CATEGORY_LABELS[category]}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {items.length > 0 && (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {items.map((item) => (
                        <li
                          key={item.id}
                          className="py-2 flex items-center justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                              {item.foodName}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {item.quantity} {item.servingUnit} · P {item.protein}g · C {item.carbs}g · F {item.fat}g
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                              {Math.round(item.calories)} kcal
                            </span>
                            <button
                              type="button"
                              onClick={() => openEditMealLog(item)}
                              aria-label={`Edit ${item.foodName}`}
                              className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  type: 'mealLog',
                                  id: item.id,
                                  label: item.foodName,
                                })
                              }
                              aria-label={`Delete ${item.foodName}`}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MY FOODS TAB */}
      {tab === 'foods' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search your food database..."
                value={foodCatalogSearch}
                onChange={(e) => setFoodCatalogSearch(e.target.value)}
                className={cn(inputClass, 'pl-9')}
              />
            </div>
            <button type="button" onClick={openNewFoodModal} className={btnPrimaryClass}>
              <Plus className="w-4 h-4" />
              Add Custom Food
            </button>
          </div>

          {filteredCatalogFoods.length === 0 ? (
            <EmptyState
              icon={<Utensils className="w-5 h-5" />}
              title="Your food database is empty"
              description="Add the foods you eat regularly with serving sizes and macros. Quantity scaling calculates nutrition automatically."
              action={
                <button type="button" onClick={openNewFoodModal} className={btnPrimaryClass}>
                  <Plus className="w-4 h-4" />
                  Add First Food
                </button>
              }
            />
          ) : (
            <div className="card-surface overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-4 py-3 font-medium">Food</th>
                      <th className="px-4 py-3 font-medium">Serving</th>
                      <th className="px-4 py-3 font-medium text-right">Calories</th>
                      <th className="px-4 py-3 font-medium text-right">Protein</th>
                      <th className="px-4 py-3 font-medium text-right">Carbs</th>
                      <th className="px-4 py-3 font-medium text-right">Fat</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCatalogFoods.map((food) => (
                      <tr key={food.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900 dark:text-white">{food.name}</p>
                          {food.brand && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {food.brand}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {food.servingSize} {food.servingUnit}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium">
                          {food.calories}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-blue-600 dark:text-blue-400 font-medium">
                          {food.protein}g
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{food.carbs}g</td>
                        <td className="px-4 py-3 text-right tabular-nums">{food.fat}g</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditFoodModal(food)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                            aria-label={`Edit ${food.name}`}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ type: 'food', id: food.id, label: food.name })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Delete ${food.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SAVED MEALS TAB */}
      {tab === 'saved' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create reusable meal templates and recipes for one-tap logging.
            </p>
            <button
              type="button"
              onClick={() => {
                setIngFoodId(foodItems[0]?.id ?? '');
                setIngQty(foodItems[0] ? String(foodItems[0].servingSize) : '100');
                setSavedMealIngredients([]);
                setSavedMealModalOpen(true);
              }}
              className={btnPrimaryClass}
            >
              <BookmarkPlus className="w-4 h-4" />
              New Saved Meal
            </button>
          </div>

          {savedMeals.length === 0 ? (
            <EmptyState
              icon={<BookmarkPlus className="w-5 h-5" />}
              title="No saved meals yet"
              description="Combine foods from your database into a reusable meal or recipe."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedMeals.map((meal) => (
                <div key={meal.id} className="card-surface p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-white">{meal.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {MEAL_CATEGORY_LABELS[meal.defaultCategory]} · {meal.ingredients.length}{' '}
                        ingredient(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({ type: 'savedMeal', id: meal.id, label: meal.name })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Delete ${meal.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                    {meal.totalCalories} kcal · P {meal.totalProtein}g · C {meal.totalCarbs}g · F{' '}
                    {meal.totalFat}g
                  </p>
                  <button
                    type="button"
                    onClick={() => void logSavedMeal(meal)}
                    className={btnSecondaryClass}
                  >
                    <Plus className="w-4 h-4" />
                    Log to {formatShortDate(dateKey)}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* REPORTS TAB */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {([7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setReportDays(d)}
                className={reportDays === d ? btnPrimaryClass : btnSecondaryClass}
              >
                Last {d} days
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Avg Calories', value: `${reportData.averages.avgCalories} kcal` },
              { label: 'Avg Protein', value: `${reportData.averages.avgProtein} g` },
              { label: 'Avg Water', value: `${reportData.averages.avgWaterMl} ml` },
              { label: 'Days Logged', value: `${reportData.averages.daysWithData}` },
            ].map((stat) => (
              <div key={stat.label} className="card-surface p-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="card-surface p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Daily Calories ({reportDays} days)
            </h3>
            {reportData.averages.daysWithData === 0 ? (
              <EmptyState
                icon={<Utensils className="w-5 h-5" />}
                title="No nutrition data in this period"
                description="Log meals to populate your calorie and macro trend charts."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reportData.chart}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="calories" name="Calories" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LOG / EDIT MEAL MODAL */}
      <Modal
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        title={editingLog ? `Edit ${editingLog.foodName}` : 'Log Food Entry'}
        description={`Date: ${dateKey}`}
      >
        <form onSubmit={handleSaveMealLog} className="space-y-4">
          <div>
            <label className={labelClass}>Meal Category</label>
            <select
              value={activeCategory}
              onChange={(e) => setActiveCategory(e.target.value as MealCategory)}
              className={inputClass}
            >
              {MEAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {MEAL_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          {!editingLog && (
            <>
              <div>
                <label className={labelClass}>Search Food Database</label>
                <input
                  type="text"
                  placeholder="Type to filter foods..."
                  value={foodSearch}
                  onChange={(e) => setFoodSearch(e.target.value)}
                  className={inputClass}
                />
              </div>
              {filteredModalFoods.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  No foods found.{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setLogModalOpen(false);
                      openNewFoodModal();
                    }}
                    className="text-blue-600 dark:text-blue-400 font-medium underline cursor-pointer"
                  >
                    Create a custom food item
                  </button>
                  .
                </div>
              ) : (
                <div>
                  <label className={labelClass}>Select Food</label>
                  <select
                    value={selectedFoodId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedFoodId(id);
                      const f = foodItems.find((item) => item.id === id);
                      if (f) setQuantity(String(f.servingSize));
                    }}
                    className={inputClass}
                  >
                    <option value="">Choose a food...</option>
                    {filteredModalFoods.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.calories} kcal / {f.servingSize} {f.servingUnit})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          <div>
            <label className={labelClass}>
              Quantity ({editingLog?.servingUnit ?? selectedFood?.servingUnit ?? 'g'})
            </label>
            <input
              type="number"
              step="any"
              min="0.1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          {!editingLog && liveScaledPreview && (
            <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-500/10 border border-blue-100 dark:border-blue-800/40 text-xs flex flex-wrap justify-between gap-2 tabular-nums">
              <span className="font-semibold text-blue-800 dark:text-blue-300">
                {liveScaledPreview.calories} kcal
              </span>
              <span className="text-slate-700 dark:text-slate-200">
                P: {liveScaledPreview.protein}g
              </span>
              <span className="text-slate-700 dark:text-slate-200">
                C: {liveScaledPreview.carbs}g
              </span>
              <span className="text-slate-700 dark:text-slate-200">
                F: {liveScaledPreview.fat}g
              </span>
              <span className="text-slate-700 dark:text-slate-200">
                Fibre: {liveScaledPreview.fibre}g
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLogModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              {editingLog ? 'Save Changes' : 'Log Food'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT FOOD MODAL */}
      <Modal
        open={foodModalOpen}
        onClose={() => setFoodModalOpen(false)}
        title={editingFood ? 'Edit Food Item' : 'Add Custom Food'}
        description="Nutritional values are per serving size and scale automatically when logged."
      >
        <form onSubmit={handleSaveFood} className="space-y-3.5">
          <div>
            <label className={labelClass}>Food Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Chicken Breast (cooked)"
              value={foodForm.name}
              onChange={(e) => setFoodForm((p) => ({ ...p, name: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Brand (optional)</label>
            <input
              type="text"
              placeholder="e.g. Homemade"
              value={foodForm.brand}
              onChange={(e) => setFoodForm((p) => ({ ...p, brand: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Serving Size *</label>
              <input
                type="number"
                step="any"
                min="0.1"
                required
                value={foodForm.servingSize}
                onChange={(e) => setFoodForm((p) => ({ ...p, servingSize: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Unit</label>
              <select
                value={foodForm.servingUnit}
                onChange={(e) =>
                  setFoodForm((p) => ({
                    ...p,
                    servingUnit: e.target.value as FoodItem['servingUnit'],
                  }))
                }
                className={inputClass}
              >
                <option value="g">grams (g)</option>
                <option value="ml">millilitres (ml)</option>
                <option value="piece">piece</option>
                <option value="scoop">scoop</option>
                <option value="cup">cup</option>
                <option value="tbsp">tbsp</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Calories *</label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={foodForm.calories}
                onChange={(e) => setFoodForm((p) => ({ ...p, calories: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Protein (g) *</label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={foodForm.protein}
                onChange={(e) => setFoodForm((p) => ({ ...p, protein: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Carbs (g) *</label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={foodForm.carbs}
                onChange={(e) => setFoodForm((p) => ({ ...p, carbs: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Fat (g) *</label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={foodForm.fat}
                onChange={(e) => setFoodForm((p) => ({ ...p, fat: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Fibre (g)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={foodForm.fibre}
                onChange={(e) => setFoodForm((p) => ({ ...p, fibre: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFoodModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              {editingFood ? 'Update Food' : 'Save Food'}
            </button>
          </div>
        </form>
      </Modal>

      {/* SAVED MEAL MODAL */}
      <Modal
        open={savedMealModalOpen}
        onClose={() => setSavedMealModalOpen(false)}
        title="Create Saved Meal"
        description="Build a reusable meal from your food database."
      >
        <form onSubmit={handleSaveMealTemplate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Meal Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Post-Workout Shake"
                value={savedMealName}
                onChange={(e) => setSavedMealName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Default Category</label>
              <select
                value={savedMealCategory}
                onChange={(e) => setSavedMealCategory(e.target.value as MealCategory)}
                className={inputClass}
              >
                {MEAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {MEAL_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {foodItems.length > 0 ? (
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={ingFoodId}
                onChange={(e) => setIngFoodId(e.target.value)}
                className={cn(inputClass, 'flex-1')}
              >
                {foodItems.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.servingSize} {f.servingUnit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="any"
                min="0.1"
                value={ingQty}
                onChange={(e) => setIngQty(e.target.value)}
                className={cn(inputClass, 'sm:w-28')}
                placeholder="Qty"
              />
              <button
                type="button"
                onClick={addIngredientToSavedMeal}
                className={btnSecondaryClass}
              >
                Add
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Add food items first in the My Foods tab.</p>
          )}

          {savedMealIngredients.length > 0 && (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl px-3">
              {savedMealIngredients.map((ing, idx) => (
                <li key={idx} className="py-2 flex items-center justify-between text-xs">
                  <span>
                    {ing.foodName} — {ing.quantity} {ing.servingUnit} ({ing.calories} kcal)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSavedMealIngredients((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-rose-500 hover:text-rose-600 cursor-pointer"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSavedMealModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save Meal
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Delete entry?"
        description={`Are you sure you want to delete "${deleteTarget?.label ?? ''}"? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
