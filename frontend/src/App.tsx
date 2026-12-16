import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { SuperAdminDashboard } from './pages/admin/SuperAdminDashboard';
import { AuditorDashboard } from './pages/auditor/AuditorDashboard';
import { ExamOfficerDashboard } from './pages/exam/ExamOfficerDashboard';
import { HodDashboard } from './pages/hod/HodDashboard';
import { VerificationPortalPage } from './pages/public/VerificationPortalPage';
import { RegistryDashboard } from './pages/registry/RegistryDashboard';
import { StudentDashboard } from './pages/student/StudentDashboard';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { getRoleHomePath } from './utils/format';

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={getRoleHomePath(user.role)} replace />;
  return <Navigate to="/verify" replace />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />

          {/* Public Verification Portal */}
          <Route path="/verify" element={<VerificationPortalPage />} />
          <Route path="/verify/:verificationId" element={<VerificationPortalPage />} />

          {/* Authentication */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Role-Based Dashboards */}
          <Route
            path="/student"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/registry"
            element={
              <ProtectedRoute allowedRoles={['REGISTRY_OFFICER']}>
                <RegistryDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/exam"
            element={
              <ProtectedRoute allowedRoles={['EXAM_OFFICER']}>
                <ExamOfficerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/hod"
            element={
              <ProtectedRoute allowedRoles={['HOD']}>
                <HodDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                <SuperAdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/auditor"
            element={
              <ProtectedRoute allowedRoles={['AUDITOR']}>
                <AuditorDashboard />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
