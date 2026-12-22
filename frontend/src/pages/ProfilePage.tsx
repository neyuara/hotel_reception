import React from 'react';
import { useAuth } from '../context/AuthContext';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Профиль сотрудника</h1></div>
      <div className="card">
        <p><b>ФИО:</b> {user.last_name} {user.first_name} {user.middle_name || ''}</p>
        <p><b>Логин:</b> {user.login}</p>
        <p><b>Email:</b> {user.email || '—'}</p>
        <p><b>Телефон:</b> {user.phone || '—'}</p>
        <p><b>Основная роль:</b> <span className="badge badge-blue">{user.role?.name}</span></p>
        <div style={{ marginTop: 16 }}>
          <b>Доступные разрешения ({user.permissions.length}):</b>
          <div className="flex-gap" style={{ marginTop: 8 }}>
            {user.permissions.map((p) => <span key={p} className="badge badge-gray">{p}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
};
