import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { AuthGate } from '@/components/AuthGate';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { ThemeProvider } from '@/hooks/useTheme';
import { ToastProvider } from '@/hooks/useToast';
import { ActiveWorkoutPage } from '@/pages/ActiveWorkoutPage';
import { BodyMetricsPage } from '@/pages/BodyMetricsPage';
import { CreateAiWorkoutPage } from '@/pages/CreateAiWorkoutPage';
import { CreateWorkoutPage } from '@/pages/CreatePages';
import { DashboardPage } from '@/pages/DashboardPage';
import { DietPage } from '@/pages/DietPage';
import { EditWorkoutPage } from '@/pages/EditWorkoutPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { OnboardingPage } from '@/pages/OnboardingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { PasswordRecoveryPage } from '@/pages/PasswordRecoveryPage';
import { FeedbackPage } from '@/pages/FeedbackPage';
import { AdminDashboardPage } from '@/pages/AdminDashboardPage';
import { ProgressPage } from '@/pages/ProgressPage';
import { AboutPage, ContactPage } from '@/pages/SecondaryPages';
import { WeeklyRoutinePage } from '@/pages/WeeklyRoutinePage';
import { WorkoutDetailPage } from '@/pages/WorkoutDetailPage';
import { WorkoutsPage } from '@/pages/WorkoutsPage';

function DashboardEntry() {
  const { onboardingDone } = useAuth();
  if (!onboardingDone) {
    return <Navigate to="/onboarding" replace />;
  }
  return (
    <AppShell>
      <DashboardPage />
    </AppShell>
  );
}

function OnboardingEntry() {
  const { onboardingDone } = useAuth();
  if (onboardingDone) return <Navigate to="/" replace />;
  return <OnboardingPage />;
}

function WithShell({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AuthGate>
              <Routes>
                <Route path="/reset-password" element={<PasswordRecoveryPage />} />
                <Route path="/feedback" element={<WithShell><FeedbackPage /></WithShell>} />
                <Route path="/dashboardefit" element={<WithShell><AdminDashboardPage /></WithShell>} />
                <Route path="/onboarding" element={<OnboardingEntry />} />
                <Route path="/" element={<DashboardEntry />} />
                <Route
                  path="/workouts"
                  element={
                    <WithShell>
                      <WorkoutsPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/workout/:id"
                  element={
                    <WithShell>
                      <WorkoutDetailPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/edit-workout/:id"
                  element={
                    <WithShell>
                      <EditWorkoutPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/create"
                  element={
                    <WithShell>
                      <CreateWorkoutPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/create/ai"
                  element={
                    <WithShell>
                      <CreateAiWorkoutPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/active-workout/:id"
                  element={
                    <WithShell>
                      <ActiveWorkoutPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/history"
                  element={
                    <WithShell>
                      <HistoryPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/diet"
                  element={
                    <WithShell>
                      <DietPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/body-metrics"
                  element={
                    <WithShell>
                      <BodyMetricsPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/weekly-routine"
                  element={
                    <WithShell>
                      <WeeklyRoutinePage />
                    </WithShell>
                  }
                />
                <Route
                  path="/progress"
                  element={
                    <WithShell>
                      <ProgressPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <WithShell>
                      <ProfilePage />
                    </WithShell>
                  }
                />
                <Route
                  path="/about"
                  element={
                    <WithShell>
                      <AboutPage />
                    </WithShell>
                  }
                />
                <Route
                  path="/contact"
                  element={
                    <WithShell>
                      <ContactPage />
                    </WithShell>
                  }
                />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AuthGate>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
