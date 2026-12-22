import React from 'react';

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  Free: { label: 'Свободен', cls: 'badge-green' },
  Occupied: { label: 'Занят', cls: 'badge-blue' },
  Cleaning: { label: 'Уборка', cls: 'badge-amber' },
  Maintenance: { label: 'Обслуживание', cls: 'badge-red' },
  planned: { label: 'Запланировано', cls: 'badge-blue' },
  checked_in: { label: 'Заселён', cls: 'badge-green' },
  checked_out: { label: 'Выехал', cls: 'badge-gray' },
  cancelled: { label: 'Отменено', cls: 'badge-red' },
  pending: { label: 'Ожидает', cls: 'badge-amber' },
  approved: { label: 'Одобрено', cls: 'badge-green' },
  rejected: { label: 'Отклонено', cls: 'badge-red' },
  scheduled: { label: 'Запланирована', cls: 'badge-blue' },
  active: { label: 'Активна', cls: 'badge-green' },
  completed: { label: 'Завершена', cls: 'badge-gray' },
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const info = STATUS_MAP[status] || { label: status, cls: 'badge-gray' };
  return <span className={`badge ${info.cls}`}>{info.label}</span>;
};
