import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Employee, Shift } from '../types';

type Props = {
  date: Date;
  employees: Employee[];
  shifts: Shift[];
  onSelectShift: (shift: Shift) => void;
  /** Double-click on an empty lane — default-duration shift at that hour */
  onCreateForEmployee?: (employeeId: number, hour: number) => void;
  /** Pointer drag across a lane — create shift for the highlighted interval */
  onCreateRange?: (employeeId: number, startHour: number, endHour: number) => void;
  /** When true, clicking an existing shift calls onPickShift instead of onSelectShift */
  selectMode?: boolean;
  onPickShift?: (shift: Shift) => void;
  selectedShiftIds?: number[];
  /** In select mode only shifts of these employees can be picked; others are dimmed */
  pickableEmployeeIds?: number[];
  compact?: boolean;
};

type DragState = { employeeId: number; anchor: number; current: number };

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
function fmtHour(h: number) {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export const ShiftTimeline: React.FC<Props> = ({
  date, employees, shifts, onSelectShift, onCreateForEmployee, onCreateRange,
  selectMode, onPickShift, selectedShiftIds, pickableEmployeeIds, compact,
}) => {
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

  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const dragRefState = (next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const hourFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const raw = ((e.clientX - rect.left) / rect.width) * 24;
    return clamp(Math.round(raw * 2) / 2, 0, 24);
  };

  const rows = useMemo(() => {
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

  const canDrag = Boolean(onCreateRange) && !selectMode;
  const selectedSet = useMemo(() => new Set(selectedShiftIds || []), [selectedShiftIds]);
  const pickableSet = useMemo(() => (pickableEmployeeIds ? new Set(pickableEmployeeIds) : null), [pickableEmployeeIds]);

  return (
    <div className={compact ? 'timeline-compact' : undefined}>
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

            {rows.map(({ emp, name, items, activeNow }) => {
              const isPickableRow = !pickableSet || pickableSet.has(emp.id);
              const dragForRow = drag && drag.employeeId === emp.id ? drag : null;
              const dragStart = dragForRow ? Math.min(dragForRow.anchor, dragForRow.current) : 0;
              const dragEnd = dragForRow ? Math.max(dragForRow.anchor, dragForRow.current) : 0;
              const showPreview = dragForRow && dragEnd - dragStart > 0.01;
              return (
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
                    className={`schedule-lane ${canDrag ? 'can-create' : ''} ${dragForRow ? 'dragging' : ''}`}
                    onPointerDown={(e) => {
                      if (!canDrag || e.button !== 0) return;
                      if ((e.target as HTMLElement).closest('.shift-bar')) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      const h = hourFromEvent(e);
                      dragRefState({ employeeId: emp.id, anchor: h, current: h });
                    }}
                    onPointerMove={(e) => {
                      const d = dragRef.current;
                      if (!d || d.employeeId !== emp.id) return;
                      const h = hourFromEvent(e);
                      if (h !== d.current) dragRefState({ ...d, current: h });
                    }}
                    onPointerUp={(e) => {
                      const d = dragRef.current;
                      if (!d || d.employeeId !== emp.id) return;
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                      const start = Math.min(d.anchor, d.current);
                      const end = Math.max(d.anchor, d.current);
                      dragRefState(null);
                      if (onCreateRange && end - start >= 1) onCreateRange(emp.id, start, end);
                    }}
                    onPointerCancel={() => {
                      dragRefState(null);
                    }}
                    onDoubleClick={(e) => {
                      if (!onCreateForEmployee) return;
                      const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                      const x = clamp(e.clientX - rect.left, 0, rect.width);
                      const hour = Math.floor((x / rect.width) * 24);
                      onCreateForEmployee(emp.id, hour);
                    }}
                    title={canDrag ? 'Зажмите и потяните, чтобы выделить смену · двойной клик — смена на 8 часов' : (selectMode ? 'Кликните по смене, чтобы выбрать её' : undefined)}
                  >
                    <div className="schedule-lane-grid">
                      {HOURS.map((h) => <span key={h} />)}
                    </div>

                    {showPreview && (
                      <div
                        className="shift-drag-preview"
                        style={{ left: `${(dragStart / 24) * 100}%`, width: `${((dragEnd - dragStart) / 24) * 100}%` }}
                      >
                        <span>{fmtHour(dragStart)}–{fmtHour(dragEnd)}</span>
                      </div>
                    )}

                    {items.map(({ shift, left, width }) => {
                      const picked = selectedSet.has(shift.id);
                      const dimmed = Boolean(selectMode && pickableSet && !pickableSet.has(emp.id) && !picked);
                      return (
                        <button
                          key={shift.id}
                          type="button"
                          className={`shift-bar status-${shift.status || 'scheduled'} ${picked ? 'picked' : ''} ${dimmed ? 'dimmed' : ''} ${selectMode ? 'selectable' : ''}`}
                          style={{ left: `${left}%`, width: `${width}%` }}
                          title={`${name}\n${fmtTime(shift.start_at)} — ${fmtTime(shift.end_at)}\n${STATUS_LABEL[shift.status] || shift.status}\n${selectMode ? 'Нажмите, чтобы выбрать смену' : 'Нажмите для редактирования'}`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (selectMode) {
                              if (!dimmed) onPickShift?.(shift);
                            } else {
                              onSelectShift(shift);
                            }
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {fmtTime(shift.start_at)}–{fmtTime(shift.end_at)}
                          </span>
                          <small>{picked ? '✓ Выбрана' : (STATUS_LABEL[shift.status] || shift.status)}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {rows.length === 0 && (
              <div className="muted" style={{ padding: 20 }}>Нет сотрудников для отображения.</div>
            )}
          </div>
        </div>
      </div>
      {canDrag && (
        <div className="card-hint" style={{ marginTop: 10 }}>
          Зажмите мышь и протяните по строке сотрудника, чтобы выделить интервал (шаг 30 минут). Двойной клик — смена на 8 часов. Клик по смене — редактирование/удаление.
        </div>
      )}
    </div>
  );
};
