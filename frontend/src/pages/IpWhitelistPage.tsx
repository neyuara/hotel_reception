import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { IpEntry } from '../types';

export const IpWhitelistPage: React.FC = () => {
  const [ips, setIps] = useState<IpEntry[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IpEntry | null>(null);
  const [form, setForm] = useState({ ip_address: '', description: '', is_active: true });
  const [error, setError] = useState('');

  const load = async () => { try { setIps(await api.get<IpEntry[]>('/api/ip-whitelist')); } catch (e: any) { setError(e.message); } };
  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm({ ip_address: '', description: '', is_active: true }); setModalOpen(true); };
  const openEdit = (ip: IpEntry) => { setEditing(ip); setForm({ ip_address: ip.ip_address, description: ip.description || '', is_active: ip.is_active }); setModalOpen(true); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      if (editing) await api.put(`/api/ip-whitelist/${editing.id}`, { description: form.description, is_active: form.is_active });
      else await api.post('/api/ip-whitelist', form);
      setModalOpen(false); setEditing(null); await load();
    } catch (err: any) { setError(err.message); }
  };

  const toggle = async (item: IpEntry) => { await api.put(`/api/ip-whitelist/${item.id}`, { is_active: !item.is_active }); load(); };
  const remove = async (item: IpEntry) => { if (!window.confirm(`Удалить IP ${item.ip_address}?`)) return; await api.delete(`/api/ip-whitelist/${item.id}`); load(); };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Белый список IP</h1>
          <div className="page-sub">Адреса, с которых разрешён доступ (если включена проверка IP)</div>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>+ Добавить IP</button>
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>IP-адрес</th><th>Описание</th><th>Статус</th><th>Добавлен</th><th>Действия</th></tr></thead>
          <tbody>
            {ips.map((ip) => (
              <tr key={ip.id}>
                <td><code>{ip.ip_address}</code></td>
                <td>{ip.description || '—'}</td>
                <td><span className={`badge ${ip.is_active ? 'badge-green' : 'badge-gray'}`}>{ip.is_active ? 'Активен' : 'Отключён'}</span></td>
                <td className="muted">{new Date(ip.created_at).toLocaleString('ru-RU')}</td>
                <td className="row-actions">
                  <button className="btn btn-sm" onClick={() => toggle(ip)}>{ip.is_active ? 'Отключить' : 'Включить'}</button>
                  <button className="btn btn-sm" onClick={() => openEdit(ip)}>Изменить</button>
                  <button className="btn btn-sm" style={{ color: '#b4544a' }} onClick={() => remove(ip)}>Удалить</button>
                </td>
              </tr>
            ))}
            {ips.length === 0 && <tr><td colSpan={5} className="muted">Список пуст</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal title={editing ? 'Редактирование IP' : 'Добавить IP-адрес'} open={modalOpen} onClose={() => { setModalOpen(false); setEditing(null); }}>
        <form onSubmit={save}>
          <div className="form-row">
            <label>IP-адрес</label>
            <input className="input" required disabled={!!editing} placeholder="192.168.1.10" value={form.ip_address} onChange={(e) => setForm({ ...form, ip_address: e.target.value })} />
          </div>
          <div className="form-row">
            <label>Описание / назначение</label>
            <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="form-row" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input id="ip_active" type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            <label htmlFor="ip_active" style={{ margin: 0 }}>Активен</label>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => { setModalOpen(false); setEditing(null); }}>Отмена</button>
            <button className="btn btn-primary" type="submit">Сохранить</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
