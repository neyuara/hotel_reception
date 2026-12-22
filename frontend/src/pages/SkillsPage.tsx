import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Skill } from '../types';

export const SkillsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('manage_skills');
  const [skills, setSkills] = useState<Skill[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Skill | null>(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [error, setError] = useState('');

  const load = async () => {
    try { setSkills(await api.get<Skill[]>('/api/skills')); setError(''); } catch (e: any) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm({ name: '', description: '' }); setModalOpen(true); };
  const openEdit = (s: Skill) => { setEditing(s); setForm({ name: s.name, description: s.description || '' }); setModalOpen(true); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      if (editing) await api.put(`/api/skills/${editing.id}`, form);
      else await api.post('/api/skills', form);
      setModalOpen(false); setEditing(null); await load();
    } catch (err: any) { setError(err.message); }
  };
  const remove = async (s: Skill) => {
    if (!window.confirm(`Удалить навык «${s.name}»?`)) return;
    setError('');
    try { await api.delete(`/api/skills/${s.id}`); await load(); } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Навыки</h1>
          <div className="page-sub">Справочник навыков сотрудников</div>
        </div>
        {canManage && <button className="btn btn-primary" onClick={openCreate}>+ Добавить навык</button>}
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Название</th><th>Описание</th>{canManage && <th>Действия</th>}</tr></thead>
          <tbody>
            {skills.map((s) => (
              <tr key={s.id}>
                <td><strong>{s.name}</strong></td>
                <td className="muted">{s.description || '—'}</td>
                {canManage && (
                  <td className="row-actions">
                    <button className="btn btn-sm" onClick={() => openEdit(s)}>Редактировать</button>
                    <button className="btn btn-sm" style={{ color: '#b4544a' }} onClick={() => remove(s)}>Удалить</button>
                  </td>
                )}
              </tr>
            ))}
            {skills.length === 0 && <tr><td colSpan={3} className="muted">Навыки не добавлены</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal title={editing ? 'Редактирование навыка' : 'Новый навык'} open={modalOpen} onClose={() => { setModalOpen(false); setEditing(null); }}>
        <form onSubmit={save}>
          <div className="form-row"><label>Название</label><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="form-row"><label>Описание</label><textarea className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => { setModalOpen(false); setEditing(null); }}>Отмена</button>
            <button className="btn btn-primary" type="submit">Сохранить</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
