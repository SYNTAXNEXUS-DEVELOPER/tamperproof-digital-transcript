import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { MotionRoot, PageTransition } from './motion';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { SuperAdminDashboard } from './pages/admin/SuperAdminDashboard';
import { AuditorDashboard } from './pages/auditor/AuditorDashboard';
import { ExamOfficerDashboard } from './pages/exam/ExamOfficerDashboard';
import { HodDashboard } from './pages/hod/HodDashboard';
import { HomePage } from './pages/public/HomePage';
import { TrustRegistryPage } from './pages/public/TrustRegistryPage';
import { VerificationPortalPage } from './pages/public/VerificationPortalPage';
import { RegistryDashboard } from './pages/registry/RegistryDashboard';
import { StudentDashboard } from './pages/student/StudentDashboard';
import { ProtectedRoute } from './routes/ProtectedRoute';

const AnimatedRoutes: React.FC = () => {
  const location = useLocation();
  return (
    <PageTransition>
      <Routes location={location}>
        {/* Public Home Landing Page */}
        <Route path="/" element={<HomePage />} />
        <Route path="/home" element={<HomePage />} />

        {/* Dedicated Public Verification Portal & Guide QR URL (/transcript/:verificationId) */}
        <Route path="/verify" element={<VerificationPortalPage />} />
        <Route path="/verify/:verificationId" element={<VerificationPortalPage />} />
        <Route path="/transcript/:verificationId" element={<VerificationPortalPage />} />
        <Route path="/about" element={<TrustRegistryPage />} />
        <Route path="/trust-registry" element={<TrustRegistryPage />} />

        {/* Authentication */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />

        {/* Role-Based Dashboards */}
        <Route
          path="/student"
          element={
            <ProtectedRoute allowedRoles={['STUDENT', 'GRADUATE']}>
              <StudentDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/registry"
          element={
            <ProtectedRoute allowedRoles={['REGISTRY_OFFICER', 'REGISTRAR']}>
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
            <ProtectedRoute allowedRoles={['HOD', 'APPROVER']}>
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
    </PageTransition>
  );
};

export const App: React.FC = () => {
  return (
    <MotionRoot>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AnimatedRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </MotionRoot>
  );
};

export default App;
