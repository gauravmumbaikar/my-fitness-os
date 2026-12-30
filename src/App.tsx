import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { initializeDatabase } from './database/db';
import { ToastProvider } from './components/ui/ToastProvider';
import { UpdateBanner } from './components/ui/UpdateBanner';
import { AppLayout } from './components/layout/AppLayout';
import { DashboardPage } from './pages/DashboardPage';
import { NutritionPage } from './pages/NutritionPage';
import { WorkoutsPage } from './pages/WorkoutsPage';
import { BodyProgressPage } from './pages/BodyProgressPage';
import { HabitsPage } from './pages/HabitsPage';
import { CalendarPage } from './pages/CalendarPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    initializeDatabase()
      .then(() => setReady(true))
      .catch((err) =>
        setInitError(
          err instanceof Error
            ? err.message
            : 'Unable to open local IndexedDB storage.'
        )
      );
  }, []);

  if (initError) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <div className="max-w-md card-surface p-6 text-center space-y-2">
          <h1 className="text-lg font-bold">Storage Unavailable</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{initError}</p>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--bg-canvas)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-slate-500">Loading Fitness OS...</p>
        </div>
      </div>
    );
  }

  return (
    <ToastProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <AppLayout>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/nutrition" element={<NutritionPage />} />
            <Route path="/workouts" element={<WorkoutsPage />} />
            <Route path="/body" element={<BodyProgressPage />} />
            <Route path="/habits" element={<HabitsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppLayout>
      </BrowserRouter>
      <UpdateBanner />
    </ToastProvider>
  );
}

export default App;
