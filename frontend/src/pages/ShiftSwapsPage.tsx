import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { ShiftSwap } from '../types';

export const ShiftSwapsPage: React.FC = () => {
  const [swaps, setSwaps] = useState<ShiftSwap[]>([]);
  const load = () => api.get<ShiftSwap[]>('/api/shift-swaps').then(setSwaps);
  useEffect(() => { load(); }, []);

  const act = async (id: number, action: 'approve' | 'reject') => {
    await api.post(`/api/shift-swaps/${id}/${action}`);
    load();
  };

  return (
    <div>
      <div className="page-header"><h1 className="page-title">Обмен сменами</h1></div>
      <div className="card table-wrap">
        {swaps.length === 0 ? <p className="muted">Заявок на обмен сменами пока нет.</p> : (
          <table>
            <thead><tr><th>Инициатор</th><th>Получатель</th><th>Отдаёт смену</th><th>Запрашивает</th><th>Статус</th><th>Действия</th></tr></thead>
            <tbody>
              {swaps.map((s) => (
                <tr key={s.id}>
                  <td>{s.requester_name}</td>
                  <td>{s.target_employee_name}</td>
                  <td>#{s.proposed_shift_id}</td>
                  <td>{s.requested_shift_id ? `#${s.requested_shift_id}` : 'Передача'}</td>
                  <td><StatusBadge status={s.status} /></td>
                  <td className="flex-gap">
                    {s.status === 'pending' && (
                      <>
                        <button className="btn btn-sm btn-success" onClick={() => act(s.id, 'approve')}>Одобрить</button>
                        <button className="btn btn-sm btn-danger" onClick={() => act(s.id, 'reject')}>Отклонить</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
