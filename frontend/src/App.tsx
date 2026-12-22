import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { GuestsPage } from './pages/GuestsPage';
import { IpWhitelistPage } from './pages/IpWhitelistPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { RolesPermissionsPage } from './pages/RolesPermissionsPage';
import { RoomsPage } from './pages/RoomsPage';
import { ShiftsPage } from './pages/ShiftsPage';
import { ShiftSwapsPage } from './pages/ShiftSwapsPage';
import { SkillsPage } from './pages/SkillsPage';
import { StaysPage } from './pages/StaysPage';
import { TempAccessPage } from './pages/TempAccessPage';

export const App: React.FC = () => (
  <AuthProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<ProtectedRoute permission="view_dashboard"><DashboardPage /></ProtectedRoute>} />
          <Route path="guests" element={<ProtectedRoute permission="view_guests"><GuestsPage /></ProtectedRoute>} />
          <Route path="rooms" element={<ProtectedRoute permission="view_rooms"><RoomsPage /></ProtectedRoute>} />
          <Route path="stays" element={<ProtectedRoute permission="view_stays"><StaysPage /></ProtectedRoute>} />
          <Route path="employees" element={<ProtectedRoute permission="view_employees"><EmployeesPage /></ProtectedRoute>} />
          <Route path="roles" element={<ProtectedRoute permission="manage_roles"><RolesPermissionsPage /></ProtectedRoute>} />
          <Route path="skills" element={<ProtectedRoute permission="view_skills"><SkillsPage /></ProtectedRoute>} />
          <Route path="shifts" element={<ProtectedRoute permission="view_shifts"><ShiftsPage /></ProtectedRoute>} />
          <Route path="shift-swaps" element={<ShiftSwapsPage />} />
          <Route path="temp-access" element={<TempAccessPage />} />
          <Route path="audit-logs" element={<ProtectedRoute permission="view_audit_logs"><AuditLogsPage /></ProtectedRoute>} />
          <Route path="ip-whitelist" element={<ProtectedRoute permission="manage_ip_whitelist"><IpWhitelistPage /></ProtectedRoute>} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </AuthProvider>
);

export default App;
