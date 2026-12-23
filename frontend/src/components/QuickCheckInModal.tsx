import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { Guest, Room } from '../types';
import { Modal } from './Modal';

type Props = {
  room: Room | null;
  open: boolean;
  onClose: () => void;
  onDone: () => void;
};

type Form = {
  mode: 'new' | 'existing';
  guest_id: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  phone: string;
  document_type: string;
  document_number: string;
  check_out_date: string;
  check_out_time: string;
  check_in_now: boolean;
  check_in_date: string;
  check_in_time: string;
  notes: string;
};

function pad(n: number) { return String(n).padStart(2, '0'); }
function dateValue(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function timeValue(d: Date) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function defaultForm(): Form {
  const now = new Date();
  const out = new Date(now);
  out.setDate(out.getDate() + 1);
  out.setHours(12, 0, 0, 0);
  return {
    mode: 'new', guest_id: '', first_name: '', last_name: '', middle_name: '',
    phone: '', document_type: 'Паспорт РФ', document_number: '',
    check_out_date: dateValue(out), check_out_time: timeValue(out),
    check_in_now: true,
    check_in_date: dateValue(now), check_in_time: timeValue(now),
    notes: '',
  };
}

export const QuickCheckInModal: React.FC<Props> = ({ room, open, onClose, onDone }) => {
  const [form, setForm] = useState<Form>(defaultForm);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [guestQuery, setGuestQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm(defaultForm());
    setGuestQuery('');
    setError('');
    api.get<Guest[]>('/api/guests').then(setGuests).catch(() => {});
  }, [open, room?.id]);

  const foundGuests = useMemo(() => {
    const q = guestQuery.trim().toLowerCase();
    if (!q) return guests.slice(0, 8);
    return guests.filter((g) => `${g.last_name} ${g.first_name} ${g.middle_name || ''} ${g.phone || ''} ${g.document_number || ''}`.toLowerCase().includes(q)).slice(0, 8);
  }, [guests, guestQuery]);

  if (!room) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      let guestId = Number(form.guest_id);
      if (form.mode === 'new') {
        const created = await api.post<Guest>('/api/guests', {
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          middle_name: form.middle_name.trim() || null,
          phone: form.phone.trim() || null,
          document_type: form.document_type.trim() || null,
          document_number: form.document_number.trim() || null,
        });
        guestId = created.id;
      }
      if (!guestId) throw new Error('Выберите гостя');

      const checkIn = form.check_in_now ? new Date().toISOString() : new Date(`${form.check_in_date}T${form.check_in_time}`).toISOString();
      const checkOut = new Date(`${form.check_out_date}T${form.check_out_time}`).toISOString();
      if (checkOut <= checkIn) throw new Error('Дата выезда должна быть позже заезда');

      const stay = await api.post<{ id: number }>('/api/stays', {
        guest_id: guestId,
        room_id: room.id,
        check_in: checkIn,
        check_out: checkOut,
        notes: form.notes.trim() || null,
        status: 'planned',
      });
      if (form.check_in_now) {
        await api.post(`/api/stays/${stay.id}/check-in`);
      }
      onDone();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Не удалось заселить гостя');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Заселение · номер ${room.room_number}`} open={open} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="checkin-banner">
          <div><strong>Номер {room.room_number}</strong> · {room.room_type} · {room.capacity} мест</div>
          <div className="card-hint">Гость и проживание создаются сразу, без перехода в другие разделы</div>
        </div>

        <div className="seg" style={{ marginBottom: 14 }}>
          <button type="button" className={form.mode === 'new' ? 'active' : ''} onClick={() => setForm({ ...form, mode: 'new' })}>Новый гость</button>
          <button type="button" className={form.mode === 'existing' ? 'active' : ''} onClick={() => setForm({ ...form, mode: 'existing' })}>Из базы гостей</button>
        </div>

        {form.mode === 'new' ? (
          <>
            <div className="form-grid-2">
              <div className="form-row"><label>Фамилия *</label><input className="input" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} placeholder="Иванов" /></div>
              <div className="form-row"><label>Имя *</label><input className="input" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} placeholder="Иван" /></div>
              <div className="form-row"><label>Отчество</label><input className="input" value={form.middle_name} onChange={(e) => setForm({ ...form, middle_name: e.target.value })} placeholder="Иванович" /></div>
              <div className="form-row"><label>Телефон</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+7 999 000-00-00" /></div>
              <div className="form-row"><label>Документ</label><input className="input" value={form.document_type} onChange={(e) => setForm({ ...form, document_type: e.target.value })} placeholder="Паспорт РФ" /></div>
              <div className="form-row"><label>Серия / номер</label><input className="input" value={form.document_number} onChange={(e) => setForm({ ...form, document_number: e.target.value })} placeholder="45 12 345678" /></div>
            </div>
          </>
        ) : (
          <div className="form-row">
            <label>Найти гостя</label>
            <input className="input" value={guestQuery} onChange={(e) => setGuestQuery(e.target.value)} placeholder="Фамилия, имя, телефон или документ..." style={{ marginBottom: 8 }} />
            <div className="guest-pick-list">
              {foundGuests.map((g) => (
                <button
                  type="button"
                  key={g.id}
                  className={`guest-pick-item ${form.guest_id === String(g.id) ? 'active' : ''}`}
                  onClick={() => setForm({ ...form, guest_id: String(g.id) })}
                >
                  <span>{g.last_name} {g.first_name} {g.middle_name || ''}</span>
                  <small>{g.phone || g.document_number || `#${g.id}`}</small>
                </button>
              ))}
              {foundGuests.length === 0 && <div className="muted" style={{ padding: 8 }}>Гости не найдены</div>}
            </div>
          </div>
        )}

        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, marginTop: 4 }}>
          <div className="form-row" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input id="checkin-now" type="checkbox" checked={form.check_in_now} onChange={(e) => setForm({ ...form, check_in_now: e.target.checked })} />
            <label htmlFor="checkin-now" style={{ margin: 0 }}>Заселить прямо сейчас (номер станет «Занят»)</label>
          </div>
          {!form.check_in_now && (
            <div className="form-grid-2">
              <div className="form-row"><label>Заезд</label><input className="input" type="date" required value={form.check_in_date} onChange={(e) => setForm({ ...form, check_in_date: e.target.value })} /></div>
              <div className="form-row"><label>Время заезда</label><input className="input" type="time" required value={form.check_in_time} onChange={(e) => setForm({ ...form, check_in_time: e.target.value })} /></div>
            </div>
          )}
          <div className="form-grid-2">
            <div className="form-row"><label>Выезд *</label><input className="input" type="date" required value={form.check_out_date} onChange={(e) => setForm({ ...form, check_out_date: e.target.value })} /></div>
            <div className="form-row"><label>Время выезда</label><input className="input" type="time" required value={form.check_out_time} onChange={(e) => setForm({ ...form, check_out_time: e.target.value })} /></div>
          </div>
          <div className="form-row"><label>Пожелания / заметки</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Например: тихий номер, ранний выезд" /></div>
        </div>

        {error && <div className="notice" style={{ marginBottom: 12 }}>{error}</div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Отмена</button>
          <button className="btn btn-primary" type="submit" disabled={saving || (form.mode === 'existing' && !form.guest_id)}>
            {saving ? 'Заселяем...' : form.check_in_now ? 'Заселить гостя' : 'Создать бронь'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
