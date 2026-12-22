import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Skill } from '../types';

export const SkillsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [skills, setSkills] = useState<Skill[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });

  const load = () => api.get<Skill[]>('/api/skills').then(setSkills);
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/skills', form);
    setModalOpen(false);
    setForm({ name: '', description: '' });
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Навыки</h1>
        {hasPermission('manage_skills') && (
          <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Новый навык</button>
        )}
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Название</th><th>Описание</th></tr></thead>
          <tbody>
            {skills.map((s) => <tr key={s.id}><td><b>{s.name}</b></td><td className="muted">{s.description || '—'}</td></tr>)}
          </tbody>
        </table>
      </div>
      <Modal title="Добавить навык" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row"><label>Название</label><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="form-row"><label>Описание</label><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <button className="btn btn-primary" type="submit">Сохранить</button>
        </form>
      </Modal>
    </div>
  );
};
