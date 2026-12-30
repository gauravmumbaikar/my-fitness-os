import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Camera, Edit2, Plus, Ruler, Scale, Trash2 } from 'lucide-react';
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
import type { BodyMeasurement, PhotoCategory, ProgressPhoto } from '../types';
import { useAppSettings } from '../hooks/useAppSettings';
import { formatShortDate, getTodayKey } from '../utils/date';
import {
  calculateBmi,
  displayToKg,
  formatWeight,
  getBmiCategory,
  kgToDisplay,
} from '../utils/units';
import { cn, generateId, round } from '../utils/cn';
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

function PhotoThumb({
  photo,
  onDelete,
}: {
  photo: ProgressPhoto;
  onDelete: () => void;
}) {
  const [url, setUrl] = useState<string>('');

  useEffect(() => {
    const objectUrl = URL.createObjectURL(photo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo.blob]);

  return (
    <div className="card-surface overflow-hidden flex flex-col">
      <div className="aspect-[3/4] bg-slate-100 dark:bg-slate-800 relative">
        {url && (
          <img
            src={url}
            alt={`Progress ${photo.category} on ${photo.date}`}
            className="w-full h-full object-cover"
          />
        )}
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-900/70 text-white capitalize">
          {photo.category}
        </span>
        <button
          type="button"
          onClick={onDelete}
          aria-label="Delete photo"
          className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="p-2.5 text-xs">
        <p className="font-medium text-slate-900 dark:text-white">{photo.date}</p>
        {photo.notes && (
          <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{photo.notes}</p>
        )}
      </div>
    </div>
  );
}

type BodyTab = 'measurements' | 'compare' | 'photos';

export function BodyProgressPage() {
  const { settings } = useAppSettings();
  const { showToast } = useToast();
  const [tab, setTab] = useState<BodyTab>('measurements');

  const measurements =
    useLiveQuery(() => db.bodyMeasurements.orderBy('date').reverse().toArray(), []) ?? [];
  const photos =
    useLiveQuery(() => db.progressPhotos.orderBy('date').reverse().toArray(), []) ?? [];

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BodyMeasurement | null>(null);
  const [form, setForm] = useState({
    date: getTodayKey(),
    weight: '',
    waistCm: '',
    chestCm: '',
    shouldersCm: '',
    armsCm: '',
    forearmsCm: '',
    thighsCm: '',
    calvesCm: '',
    neckCm: '',
    bodyFatPercent: '',
    notes: '',
  });

  // Photo upload
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoDate, setPhotoDate] = useState(getTodayKey());
  const [photoCategory, setPhotoCategory] = useState<PhotoCategory>('front');
  const [photoNotes, setPhotoNotes] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [compareLeftId, setCompareLeftId] = useState('');
  const [compareRightId, setCompareRightId] = useState('');

  // Date comparison
  const [dateA, setDateA] = useState('');
  const [dateB, setDateB] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'measurement' | 'photo';
    id: string;
    label: string;
  } | null>(null);

  const openNewMeasurement = () => {
    setEditing(null);
    setForm({
      date: getTodayKey(),
      weight: '',
      waistCm: '',
      chestCm: '',
      shouldersCm: '',
      armsCm: '',
      forearmsCm: '',
      thighsCm: '',
      calvesCm: '',
      neckCm: '',
      bodyFatPercent: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditMeasurement = (m: BodyMeasurement) => {
    setEditing(m);
    setForm({
      date: m.date,
      weight: m.weightKg !== undefined ? String(kgToDisplay(m.weightKg, settings.weightUnit)) : '',
      waistCm: m.waistCm !== undefined ? String(m.waistCm) : '',
      chestCm: m.chestCm !== undefined ? String(m.chestCm) : '',
      shouldersCm: m.shouldersCm !== undefined ? String(m.shouldersCm) : '',
      armsCm: m.armsCm !== undefined ? String(m.armsCm) : '',
      forearmsCm: m.forearmsCm !== undefined ? String(m.forearmsCm) : '',
      thighsCm: m.thighsCm !== undefined ? String(m.thighsCm) : '',
      calvesCm: m.calvesCm !== undefined ? String(m.calvesCm) : '',
      neckCm: m.neckCm !== undefined ? String(m.neckCm) : '',
      bodyFatPercent: m.bodyFatPercent !== undefined ? String(m.bodyFatPercent) : '',
      notes: m.notes ?? '',
    });
    setModalOpen(true);
  };

  const parseOpt = (v: string) => (v.trim() === '' ? undefined : Number(v));

  const handleSaveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = parseOpt(form.weight);
    const weightKg = w !== undefined ? displayToKg(w, settings.weightUnit) : undefined;
    const now = new Date().toISOString();

    const payload: Omit<BodyMeasurement, 'id' | 'createdAt'> = {
      date: form.date,
      weightKg,
      waistCm: parseOpt(form.waistCm),
      chestCm: parseOpt(form.chestCm),
      shouldersCm: parseOpt(form.shouldersCm),
      armsCm: parseOpt(form.armsCm),
      forearmsCm: parseOpt(form.forearmsCm),
      thighsCm: parseOpt(form.thighsCm),
      calvesCm: parseOpt(form.calvesCm),
      neckCm: parseOpt(form.neckCm),
      bodyFatPercent: parseOpt(form.bodyFatPercent),
      notes: form.notes.trim() || undefined,
      updatedAt: now,
    };

    const existingOnDate = await db.bodyMeasurements.where('date').equals(form.date).first();
    if (editing) {
      await db.bodyMeasurements.update(editing.id, payload);
      showToast(`Updated measurements for ${form.date}.`);
    } else if (existingOnDate) {
      await db.bodyMeasurements.update(existingOnDate.id, payload);
      showToast(`Updated existing entry for ${form.date}.`);
    } else {
      await db.bodyMeasurements.add({
        id: generateId(),
        createdAt: now,
        ...payload,
      });
      showToast(`Saved measurements for ${form.date}.`);
    }
    setModalOpen(false);
  };

  const handleUploadPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoFile) {
      showToast('Select an image file first.', 'error');
      return;
    }
    await db.progressPhotos.add({
      id: generateId(),
      date: photoDate,
      category: photoCategory,
      blob: photoFile,
      mimeType: photoFile.type || 'image/jpeg',
      notes: photoNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    showToast('Progress photo stored locally in IndexedDB.');
    setPhotoFile(null);
    setPhotoNotes('');
    setPhotoModalOpen(false);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'measurement') await db.bodyMeasurements.delete(deleteTarget.id);
    if (deleteTarget.type === 'photo') await db.progressPhotos.delete(deleteTarget.id);
    showToast(`Deleted ${deleteTarget.label}.`);
    setDeleteTarget(null);
  };

  const latest = measurements[0];
  const previous = measurements[1];
  const bmi = calculateBmi(latest?.weightKg, settings.heightCm);

  const chartData = useMemo(
    () =>
      [...measurements]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m) => ({
          date: formatShortDate(m.date),
          weight: m.weightKg !== undefined ? kgToDisplay(m.weightKg, settings.weightUnit) : null,
          waist: m.waistCm ?? null,
        })),
    [measurements, settings.weightUnit]
  );

  const compareA = measurements.find((m) => m.id === dateA) ?? measurements[measurements.length - 1];
  const compareB = measurements.find((m) => m.id === dateB) ?? measurements[0];
  const leftPhoto = photos.find((p) => p.id === compareLeftId);
  const rightPhoto = photos.find((p) => p.id === compareRightId);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Body Progress
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track weight, measurements, BMI, comparisons, and private local progress photos.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={openNewMeasurement} className={btnPrimaryClass}>
            <Plus className="w-4 h-4" />
            Log Measurements
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Latest Weight</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatWeight(latest?.weightKg, settings.weightUnit)}
          </p>
          {latest?.weightKg !== undefined && previous?.weightKg !== undefined && (
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {latest.weightKg - previous.weightKg > 0 ? '+' : ''}
              {round(
                kgToDisplay(latest.weightKg, settings.weightUnit) -
                  kgToDisplay(previous.weightKg, settings.weightUnit),
                1
              )}{' '}
              {settings.weightUnit} vs prev
            </p>
          )}
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Current Waist</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {latest?.waistCm !== undefined ? `${latest.waistCm} cm` : '—'}
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">BMI (Calculated)</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {bmi ?? '—'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {settings.heightCm ? getBmiCategory(bmi) : 'Set height in Settings'}
          </p>
        </div>
        <div className="card-surface p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Photos Stored</p>
          <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {photos.length}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Local IndexedDB</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
        {(
          [
            ['measurements', 'Measurements & Charts'],
            ['compare', 'Compare Dates'],
            ['photos', `Photo Gallery (${photos.length})`],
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

      {tab === 'measurements' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="card-surface p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Scale className="w-4 h-4 text-blue-600" />
                Weight Progression ({settings.weightUnit})
              </h2>
              {chartData.filter((d) => d.weight !== null).length === 0 ? (
                <EmptyState
                  icon={<Scale className="w-5 h-5" />}
                  title="No weight entries yet"
                  description="Record your body weight to visualize your transformation trend."
                />
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData.filter((d) => d.weight !== null)}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="weight"
                        name={`Weight (${settings.weightUnit})`}
                        stroke="#2563eb"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="card-surface p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Ruler className="w-4 h-4 text-emerald-600" />
                Waist Progression (cm)
              </h2>
              {chartData.filter((d) => d.waist !== null).length === 0 ? (
                <EmptyState
                  icon={<Ruler className="w-5 h-5" />}
                  title="No waist entries yet"
                  description="Log waist measurements to track body recomposition."
                />
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData.filter((d) => d.waist !== null)}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="waist"
                        name="Waist (cm)"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="card-surface overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Historical Records ({measurements.length})
              </h3>
            </div>
            {measurements.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No measurements recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Weight</th>
                      <th className="px-3 py-2.5">Waist</th>
                      <th className="px-3 py-2.5">Chest</th>
                      <th className="px-3 py-2.5">Arms</th>
                      <th className="px-3 py-2.5">Body Fat</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {measurements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-2.5 font-medium whitespace-nowrap">{m.date}</td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {formatWeight(m.weightKg, settings.weightUnit)}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {m.waistCm !== undefined ? `${m.waistCm} cm` : '—'}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {m.chestCm !== undefined ? `${m.chestCm} cm` : '—'}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {m.armsCm !== undefined ? `${m.armsCm} cm` : '—'}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {m.bodyFatPercent !== undefined ? `${m.bodyFatPercent}%` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditMeasurement(m)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                type: 'measurement',
                                id: m.id,
                                label: `measurements from ${m.date}`,
                              })
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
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
        </div>
      )}

      {tab === 'compare' && (
        <div className="card-surface p-5 space-y-4">
          {measurements.length < 2 ? (
            <EmptyState
              icon={<Ruler className="w-5 h-5" />}
              title="Need at least two entries to compare"
              description="Log body measurements on two different dates to compare your transformation."
            />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Baseline Date</label>
                  <select
                    value={compareA?.id ?? ''}
                    onChange={(e) => setDateA(e.target.value)}
                    className={inputClass}
                  >
                    {measurements.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.date}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Comparison Date</label>
                  <select
                    value={compareB?.id ?? ''}
                    onChange={(e) => setDateB(e.target.value)}
                    className={inputClass}
                  >
                    {measurements.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.date}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {compareA && compareB && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2">Metric</th>
                        <th className="py-2">{compareA.date}</th>
                        <th className="py-2">{compareB.date}</th>
                        <th className="py-2 text-right">Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(
                        [
                          {
                            label: `Weight (${settings.weightUnit})`,
                            a:
                              compareA.weightKg !== undefined
                                ? kgToDisplay(compareA.weightKg, settings.weightUnit)
                                : undefined,
                            b:
                              compareB.weightKg !== undefined
                                ? kgToDisplay(compareB.weightKg, settings.weightUnit)
                                : undefined,
                          },
                          { label: 'Waist (cm)', a: compareA.waistCm, b: compareB.waistCm },
                          { label: 'Chest (cm)', a: compareA.chestCm, b: compareB.chestCm },
                          {
                            label: 'Shoulders (cm)',
                            a: compareA.shouldersCm,
                            b: compareB.shouldersCm,
                          },
                          { label: 'Arms (cm)', a: compareA.armsCm, b: compareB.armsCm },
                          { label: 'Forearms (cm)', a: compareA.forearmsCm, b: compareB.forearmsCm },
                          { label: 'Thighs (cm)', a: compareA.thighsCm, b: compareB.thighsCm },
                          { label: 'Calves (cm)', a: compareA.calvesCm, b: compareB.calvesCm },
                          { label: 'Neck (cm)', a: compareA.neckCm, b: compareB.neckCm },
                          {
                            label: 'Body Fat (%)',
                            a: compareA.bodyFatPercent,
                            b: compareB.bodyFatPercent,
                          },
                        ] as const
                      ).map((row) => {
                        const diff =
                          row.a !== undefined && row.b !== undefined ? round(row.b - row.a, 1) : null;
                        return (
                          <tr key={row.label}>
                            <td className="py-2.5 font-medium">{row.label}</td>
                            <td className="py-2.5 tabular-nums">{row.a ?? '—'}</td>
                            <td className="py-2.5 tabular-nums">{row.b ?? '—'}</td>
                            <td
                              className={cn(
                                'py-2.5 text-right tabular-nums font-semibold',
                                diff === null
                                  ? 'text-slate-400'
                                  : diff > 0
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : diff < 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-500'
                              )}
                            >
                              {diff === null ? '—' : `${diff > 0 ? '+' : ''}${diff}`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'photos' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Photos are stored privately in IndexedDB on this device only. No body fat is inferred from photos.
            </p>
            <button
              type="button"
              onClick={() => setPhotoModalOpen(true)}
              className={btnPrimaryClass}
            >
              <Camera className="w-4 h-4" />
              Upload Photo
            </button>
          </div>

          {photos.length === 0 ? (
            <EmptyState
              icon={<Camera className="w-5 h-5" />}
              title="No progress photos yet"
              description="Upload front, side, or back photos to compare your physique over time."
            />
          ) : (
            <>
              {photos.length >= 2 && (
                <div className="card-surface p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Side-by-Side Comparison
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={compareLeftId}
                      onChange={(e) => setCompareLeftId(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select left photo...</option>
                      {photos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.date} ({p.category})
                        </option>
                      ))}
                    </select>
                    <select
                      value={compareRightId}
                      onChange={(e) => setCompareRightId(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select right photo...</option>
                      {photos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.date} ({p.category})
                        </option>
                      ))}
                    </select>
                  </div>
                  {(leftPhoto || rightPhoto) && (
                    <div className="grid grid-cols-2 gap-3 max-w-2xl">
                      <div>
                        {leftPhoto && (
                          <PhotoThumb
                            photo={leftPhoto}
                            onDelete={() =>
                              setDeleteTarget({
                                type: 'photo',
                                id: leftPhoto.id,
                                label: `photo from ${leftPhoto.date}`,
                              })
                            }
                          />
                        )}
                      </div>
                      <div>
                        {rightPhoto && (
                          <PhotoThumb
                            photo={rightPhoto}
                            onDelete={() =>
                              setDeleteTarget({
                                type: 'photo',
                                id: rightPhoto.id,
                                label: `photo from ${rightPhoto.date}`,
                              })
                            }
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {photos.map((photo) => (
                  <PhotoThumb
                    key={photo.id}
                    photo={photo}
                    onDelete={() =>
                      setDeleteTarget({
                        type: 'photo',
                        id: photo.id,
                        label: `photo from ${photo.date}`,
                      })
                    }
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* LOG / EDIT MEASUREMENT MODAL */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Measurements (${editing.date})` : 'Log Body Measurements'}
      >
        <form onSubmit={handleSaveMeasurement} className="space-y-3.5">
          <div>
            <label className={labelClass}>Date *</label>
            <input
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Weight ({settings.weightUnit})</label>
              <input
                type="number"
                step="any"
                value={form.weight}
                onChange={(e) => setForm((p) => ({ ...p, weight: e.target.value }))}
                className={inputClass}
              />
            </div>
            {(
              [
                ['waistCm', 'Waist (cm)'],
                ['chestCm', 'Chest (cm)'],
                ['shouldersCm', 'Shoulders (cm)'],
                ['armsCm', 'Arms (cm)'],
                ['forearmsCm', 'Forearms (cm)'],
                ['thighsCm', 'Thighs (cm)'],
                ['calvesCm', 'Calves (cm)'],
                ['neckCm', 'Neck (cm)'],
                ['bodyFatPercent', 'Body Fat (%)'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className={labelClass}>{label}</label>
                <input
                  type="number"
                  step="any"
                  value={form[key]}
                  onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
                  className={inputClass}
                />
              </div>
            ))}
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryClass}>
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save Measurements
            </button>
          </div>
        </form>
      </Modal>

      {/* UPLOAD PHOTO MODAL */}
      <Modal
        open={photoModalOpen}
        onClose={() => setPhotoModalOpen(false)}
        title="Upload Progress Photo"
      >
        <form onSubmit={handleUploadPhoto} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Date</label>
              <input
                type="date"
                required
                value={photoDate}
                onChange={(e) => setPhotoDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Category</label>
              <select
                value={photoCategory}
                onChange={(e) => setPhotoCategory(e.target.value as PhotoCategory)}
                className={inputClass}
              >
                <option value="front">Front</option>
                <option value="side">Side</option>
                <option value="back">Back</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Select Image</label>
            <input
              type="file"
              accept="image/*"
              required
              onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Notes (optional)</label>
            <input
              type="text"
              value={photoNotes}
              onChange={(e) => setPhotoNotes(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPhotoModalOpen(false)}
              className={btnSecondaryClass}
            >
              Cancel
            </button>
            <button type="submit" className={btnPrimaryClass}>
              Save Photo Locally
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
        title="Delete entry?"
        description={`Are you sure you want to delete "${deleteTarget?.label ?? ''}"?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
