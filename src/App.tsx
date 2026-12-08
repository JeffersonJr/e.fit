import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { AppShell } from '@/components/AppShell';
import { AuthGate } from '@/components/AuthGate';
import { LoadingState } from '@/components/StateViews';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { LandingPage } from '@/pages/LandingPage';
import { ThemeProvider } from '@/hooks/useTheme';
import { ToastProvider } from '@/hooks/useToast';
import { ActiveWorkoutPage } from '@/pages/ActiveWorkoutPage';
import { BodyMetricsPage } from '@/pages/BodyMetricsPage';
import { CreateAiWorkoutPage } from '@/pages/CreateAiWorkoutPage';
import { CreateAiHubPage } from '@/pages/CreateAiHubPage';
import { CreateAiDietPage } from '@/pages/CreateAiDietPage';
import { CreateWorkoutPage } from '@/pages/CreatePages';
import { ImportPlanPage } from '@/pages/ImportPlanPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DietPage } from '@/pages/DietPage';
import { ShoppingChecklistPage } from '@/pages/ShoppingChecklistPage';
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
import { AppErrorBoundary } from '@/components/AppErrorBoundary';
import { SocialPage } from '@/pages/SocialPage';
import { ProfessionalsPage } from '@/pages/ProfessionalsPage';
import { ProfessionalPortalPage } from '@/pages/ProfessionalPortalPage';
import { TrainerStudentsPage } from '@/pages/TrainerStudentsPage';
import { StudentPortalPage } from '@/pages/StudentPortalPage';
import { useRoleView } from '@/hooks/useRoleView';
import { getTodayWeekdayIndex, getWeeklyRoutine } from '@/services/routineService';
import { isWorkoutScheduledForDay } from '@/lib/studentWorkoutAccess';

function DashboardEntry() {
  const { onboardingDone, profile, supabaseUser } = useAuth();
  const isAdmin = supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  const [visibleRole] = useRoleView(isAdmin, profile?.account_type ?? 'user');
  if (!onboardingDone) {
    return <Navigate to="/onboarding" replace />;
  }
  if (visibleRole === 'student') return <Navigate to="/student" replace />;
  if (visibleRole === 'personal') return <Navigate to="/professional" replace />;
  return (
    <AppShell>
      <DashboardPage />
    </AppShell>
  );
}

function RootEntry() {
  const { userId, loading } = useAuth();
  if (Capacitor.isNativePlatform()) {
    if (loading) {
      return (
        <div className="px-safe pt-safe flex min-h-dvh items-center justify-center">
          <div className="w-full max-w-sm">
            <LoadingState message="Abrindo seu espaço e.fit..." />
          </div>
        </div>
      );
    }
    return <Navigate to={userId ? '/app' : '/login'} replace />;
  }
  return <LandingPage />;
}

function LoginEntry() {
  const { userId, loading, onboardingDone } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!userId) return null;
  const routeState = location.state as { from?: string } | null;
  const from = routeState?.from;
  const destination = !onboardingDone
    ? '/onboarding'
    : from?.startsWith('/') && !from.startsWith('//') && from !== '/login'
      ? from
      : '/app';
  return <Navigate to={destination} replace />;
}

function OnboardingEntry() {
  const { onboardingDone } = useAuth();
  if (onboardingDone) return <Navigate to="/app" replace />;
  return <OnboardingPage />;
}

function WithShell({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

function PlanEditorEntry({ children }: { children: ReactNode }) {
  const { profile, supabaseUser, loading } = useAuth();
  if (loading) return <LoadingState message="Validando permissões…" />;
  const isAdmin = supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  const profileBelongsToSession = profile?.id === supabaseUser?.id;
  if (!isAdmin && (!profileBelongsToSession || profile?.account_type === 'student')) return <Navigate to="/app" replace />;
  return <WithShell>{children}</WithShell>;
}

function ProfessionalEntry() {
  const { profile, supabaseUser, loading } = useAuth();
  if (loading) return <LoadingState message="Validando permissões…" />;
  const isAdmin = supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  const profileBelongsToSession = profile?.id === supabaseUser?.id;
  if (!isAdmin && (!profileBelongsToSession || (profile?.account_type !== 'personal' && profile?.account_type !== 'student'))) return <Navigate to="/app" replace />;
  if (!isAdmin && profile?.account_type === 'student') return <Navigate to="/student" replace />;
  return <WithShell><ProfessionalPortalPage /></WithShell>;
}

function ProfessionalSectionEntry({ section }: { section: 'students' | 'showcase' }) {
  const { profile, supabaseUser, loading } = useAuth();
  if (loading) return <LoadingState message="Validando permissões…" />;
  const isAdmin = supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  if (!isAdmin && (profile?.id !== supabaseUser?.id || profile?.account_type !== 'personal')) return <Navigate to="/app" replace />;
  return section === 'students'
    ? <WithShell><TrainerStudentsPage /></WithShell>
    : <WithShell><ProfessionalPortalPage initialSection={section} /></WithShell>;
}

function StudentEntry() {
  const { profile, supabaseUser, loading } = useAuth();
  if (loading) return <LoadingState message="Abrindo seu acompanhamento…" />;
  const isAdmin = supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  if (!isAdmin && (profile?.id !== supabaseUser?.id || profile?.account_type !== 'student')) return <Navigate to="/app" replace />;
  return <WithShell><StudentPortalPage /></WithShell>;
}

function ActiveWorkoutEntry() {
  const { profile, supabaseUser, userId, loading } = useAuth();
  const { id } = useParams();
  const isAdmin = supabaseUser?.email?.toLowerCase() === 'contato@jeffersonjunior.com.br';
  const [visibleRole] = useRoleView(isAdmin, profile?.account_type ?? 'user');
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    if (visibleRole !== 'student' || !userId) { setAllowed(true); return () => { active = false; }; }
    setAllowed(null);
    void getWeeklyRoutine(userId).then((routine) => {
      const assigned = isWorkoutScheduledForDay(routine, getTodayWeekdayIndex(), id);
      if (active) setAllowed(assigned);
    }).catch(() => { if (active) setAllowed(false); });
    return () => { active = false; };
  }, [id, userId, visibleRole]);
  if (loading || allowed === null) return <LoadingState message="Validando o treino de hoje…" />;
  if (!allowed) return <Navigate to={visibleRole === 'student' ? '/student' : '/app'} replace />;
  return <WithShell><ActiveWorkoutPage /></WithShell>;
}

export function App() {
  return (
    <ThemeProvider>
      <AppErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AuthGate>
              <Routes>
                <Route path="/" element={<RootEntry />} />
                <Route path="/login" element={<LoginEntry />} />
                <Route path="/reset-password" element={<PasswordRecoveryPage />} />
                <Route path="/feedback" element={<WithShell><FeedbackPage /></WithShell>} />
                <Route path="/dashboardefit" element={<WithShell><AdminDashboardPage /></WithShell>} />
                <Route path="/onboarding" element={<OnboardingEntry />} />
                <Route path="/app" element={<DashboardEntry />} />
                <Route path="/social" element={<WithShell><SocialPage /></WithShell>} />
                <Route path="/professionals" element={<WithShell><ProfessionalsPage /></WithShell>} />
                <Route path="/professional" element={<ProfessionalEntry />} />
                <Route path="/professional/students" element={<ProfessionalSectionEntry section="students" />} />
                <Route path="/professional/showcase" element={<ProfessionalSectionEntry section="showcase" />} />
                <Route path="/student" element={<StudentEntry />} />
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
                    <PlanEditorEntry>
                      <EditWorkoutPage />
                    </PlanEditorEntry>
                  }
                />
                <Route
                  path="/create"
                  element={
                    <PlanEditorEntry>
                      <CreateWorkoutPage />
                    </PlanEditorEntry>
                  }
                />
                <Route path="/create/import" element={<PlanEditorEntry><ImportPlanPage /></PlanEditorEntry>} />
                <Route
                  path="/create/ai"
                  element={
                    <PlanEditorEntry>
                      <CreateAiHubPage />
                    </PlanEditorEntry>
                  }
                />
                <Route path="/create/ai/workout" element={<PlanEditorEntry><CreateAiWorkoutPage /></PlanEditorEntry>} />
                <Route path="/create/ai/diet" element={<PlanEditorEntry><CreateAiDietPage mode="diet" /></PlanEditorEntry>} />
                <Route path="/create/ai/combined" element={<PlanEditorEntry><CreateAiDietPage mode="combined" /></PlanEditorEntry>} />
                <Route
                  path="/active-workout/:id"
                  element={<ActiveWorkoutEntry />}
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
                  path="/shopping"
                  element={
                    <WithShell>
                      <ShoppingChecklistPage />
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
      </AppErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
