import React from 'react';
import { useAuth } from '../context/AuthContext';

export const ProfilePage: React.FC = () => {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Профиль сотрудника</h1>
          <div className="page-sub">Ваша учётная запись и действующие разрешения</div>
        </div>
      </div>
      <div className="card card-pad" style={{ maxWidth: 780 }}>
        <div className="detail-grid">
          <div><div className="field-label">ФИО</div><div className="field-value">{user.last_name} {user.first_name} {user.middle_name || ''}</div></div>
          <div><div className="field-label">Логин</div><div className="field-value">{user.login}</div></div>
          <div><div className="field-label">Email</div><div className="field-value">{user.email || '—'}</div></div>
          <div><div className="field-label">Телефон</div><div className="field-value">{user.phone || '—'}</div></div>
          <div><div className="field-label">Роль</div><div className="field-value"><span className="badge badge-blue">{user.role?.name || '—'}</span></div></div>
          <div><div className="field-label">Статус</div><div className="field-value"><span className="badge badge-green">Активен</span></div></div>
        </div>
        <div className="divider" />
        <div className="section-title">Действующие разрешения ({user.permissions.length})</div>
        <div className="chip-list">
          {user.permissions.map((p) => <span key={p} className="chip">{p}</span>)}
          {user.permissions.length === 0 && <span className="muted">Нет разрешений</span>}
        </div>
      </div>
    </div>
  );
};
