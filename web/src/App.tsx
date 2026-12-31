import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout';
import { FeedbackState } from './components/ui';
import { AuthProvider, useAuth } from './context/AuthContext';
import CommitmentsPage from './pages/CommitmentsPage';
import DashboardPage from './pages/DashboardPage';
import GoalsPage from './pages/GoalsPage';
import NotFoundPage from './pages/NotFoundPage';
import PlanPage from './pages/PlanPage';
import PrivacyPage from './pages/PrivacyPage';
import ReviewPage from './pages/ReviewPage';
import SignInPage from './pages/SignInPage';
import TransactionsPage from './pages/TransactionsPage';
import UploadPage from './pages/UploadPage';
import ShowcasePage from './showcase/ShowcasePage';

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) {
    return <main className="grid min-h-dvh place-items-center bg-canvas p-6 text-ink">
      <FeedbackState variant="spinner" title="Checking your session…" />
    </main>;
  }
  if (!user) return <Navigate to="/signin" replace />;
  return <AppShell />;
}

export default function App() {
  return <AuthProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/signin" replace />} />
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/showcase" element={<ShowcasePage />} />
        <Route element={<RequireAuth />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/commitments" element={<CommitmentsPage />} />
          <Route path="/plan" element={<PlanPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </AuthProvider>;
}
