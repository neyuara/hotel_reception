import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Permission, Role } from '../types';

export const RolesPermissionsPage: React.FC = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);

  useEffect(() => {
    api.get<Role[]>('/api/roles').then(setRoles);
    api.get<Permission[]>('/api/permissions').then(setPermissions);
  }, []);

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Роли и разрешения</h1></div>
      <div className="grid-2">
        {roles.map((r) => (
          <div className="card" key={r.id}>
            <h3 style={{ marginTop: 0 }}>{r.name}</h3>
            <p className="muted">{r.description}</p>
            <div className="flex-gap">
              {r.permissions.map((p) => (
                <span key={p.id} className="badge badge-gray" title={p.description || ''}>{p.name}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Справочник системных разрешений ({permissions.length})</h3>
        <table>
          <thead><tr><th>Код</th><th>Описание</th></tr></thead>
          <tbody>
            {permissions.map((p) => (
              <tr key={p.id}><td><code>{p.name}</code></td><td>{p.description}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
