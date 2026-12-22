import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const ProtectedRoute: React.FC<{ children: React.ReactNode; permission?: string }> = ({
  children,
  permission,
}) => {
  const { user, loading, hasPermission } = useAuth();
  if (loading) return <div style={{ padding: 40 }}>Загрузка...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (permission && !hasPermission(permission)) {
    return (
      <div className="card">
        <h3>Доступ ограничен</h3>
        <p className="muted">У вас нет разрешения «{permission}» для просмотра этого раздела.</p>
      </div>
    );
  }
  return <>{children}</>;
};
