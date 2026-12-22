import React, { useEffect, useMemo, useState } from 'react';
import { Employee, Shift } from '../types';

type Props = {
  date: Date;
  employees: Employee[];
  shifts: Shift[];
  onSelectShift: (shift: Shift) => void;
  onCreateForEmployee?: (employeeId: number, hour: number) => void;
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const STATUS_LABEL: Record<string, string> = {
  scheduled: 'Запланирована',
  active: 'На смене',
  completed: 'Завершена',
  cancelled: 'Отменена',
};

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}
function fmtTime(v: string) {
  return new Date(v).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export const ShiftTimeline: React.FC<Props> = ({ date, employees, shifts, onSelectShift, onCreateForEmployee }) => {
  const dayStart = useMemo(() => startOfDay(date), [date]);
  const dayEnd = useMemo(() => addDays(dayStart, 1), [dayStart]);
  const dayMs = dayEnd.getTime() - dayStart.getTime();

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const isToday = startOfDay(now).getTime() === dayStart.getTime();
  const nowPct = ((now.getTime() - dayStart.getTime()) / dayMs) * 100;

  const rows = useMemo(() => {
    // Show employees that have shifts on this day first, but also include all employees for planning.
    return employees.map((emp) => {
      const name = `${emp.last_name} ${emp.first_name}`.trim();
      const items = shifts
        .filter((s) => s.employee_id === emp.id)
        .map((s) => {
          const sStart = new Date(s.start_at).getTime();
          const sEnd = new Date(s.end_at).getTime();
          if (sEnd <= dayStart.getTime() || sStart >= dayEnd.getTime()) return null;
          const left = ((clamp(sStart, dayStart.getTime(), dayEnd.getTime()) - dayStart.getTime()) / dayMs) * 100;
          const right = ((clamp(sEnd, dayStart.getTime(), dayEnd.getTime()) - dayStart.getTime()) / dayMs) * 100;
          const width = Math.max(right - left, 2.5);
          return { shift: s, left, width };
        })
        .filter(Boolean) as Array<{ shift: Shift; left: number; width: number }>;
      const activeNow = items.some(({ shift }) => {
        const st = new Date(shift.start_at).getTime();
        const en = new Date(shift.end_at).getTime();
        return isToday && now.getTime() >= st && now.getTime() <= en && shift.status !== 'cancelled';
      });
      return { emp, name, items, activeNow };
    });
  }, [employees, shifts, dayStart, dayEnd, dayMs, isToday, now]);

  return (
    <div>
      <div className="schedule-legend" style={{ marginBottom: 12 }}>
        <span className="legend-item"><span className="legend-dot scheduled" />Запланирована</span>
        <span className="legend-item"><span className="legend-dot active" />На смене</span>
        <span className="legend-item"><span className="legend-dot completed" />Завершена</span>
        <span className="legend-item"><span className="legend-dot cancelled" />Отменена</span>
        {isToday && <span className="legend-item" style={{ marginLeft: 'auto' }}><span style={{ width: 14, height: 2, background: '#c96b3c', display: 'inline-block', borderRadius: 2 }} />Текущее время</span>}
      </div>

      <div className="schedule-wrap">
        <div className="schedule-grid">
          <div className="schedule-header">
            <div className="schedule-resource-head">Сотрудник</div>
            <div className="schedule-hours">
              {HOURS.map((h) => (
                <div key={h} className="schedule-hour">{String(h).padStart(2, '0')}:00</div>
              ))}
            </div>
          </div>

          <div className="schedule-body">
            {isToday && nowPct >= 0 && nowPct <= 100 && (
              <div className="schedule-now" style={{ left: `calc(220px + (100% - 220px) * ${nowPct / 100})` }} />
            )}

            {rows.map(({ emp, name, items, activeNow }) => (
              <div className="schedule-row" key={emp.id}>
                <div className="schedule-resource">
                  <div className="schedule-resource-name" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 99, background: activeNow ? '#2f8f6b' : '#d6cdc2', flex: '0 0 8px' }} />
                    <span>{name || `Сотрудник #${emp.id}`}</span>
                  </div>
                  <div className="schedule-resource-meta">
                    {activeNow ? 'Сейчас на смене' : items.length > 0 ? `${items.length} смен(ы) в этот день` : 'Нет смен на этот день'}
                  </div>
                </div>
                <div
                  className="schedule-lane"
                  onDoubleClick={(e) => {
                    if (!onCreateForEmployee) return;
                    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                    const x = clamp(e.clientX - rect.left, 0, rect.width);
                    const hour = Math.floor((x / rect.width) * 24);
                    onCreateForEmployee(emp.id, hour);
                  }}
                  title="Двойной клик — создать смену"
                >
                  <div className="schedule-lane-grid">
                    {HOURS.map((h) => <span key={h} />)}
                  </div>
                  {items.map(({ shift, left, width }) => (
                    <button
                      key={shift.id}
                      className={`shift-bar status-${shift.status || 'scheduled'}`}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${name}\n${fmtTime(shift.start_at)} — ${fmtTime(shift.end_at)}\n${STATUS_LABEL[shift.status] || shift.status}\nНажмите для редактирования`}
                      onClick={() => onSelectShift(shift)}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {fmtTime(shift.start_at)}–{fmtTime(shift.end_at)}
                      </span>
                      <small>{STATUS_LABEL[shift.status] || shift.status}</small>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {rows.length === 0 && (
              <div className="muted" style={{ padding: 20 }}>Нет сотрудников для отображения. Добавьте сотрудников в разделе «Сотрудники».</div>
            )}
          </div>
        </div>
      </div>
      <div className="card-hint" style={{ marginTop: 10 }}>
        Подсказка: двойной клик по строке сотрудника создаёт смену на выбранный час. Клик по смене — редактирование/удаление.
      </div>
    </div>
  );
};
