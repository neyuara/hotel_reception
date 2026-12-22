import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { IpEntry } from '../types';

export const IpWhitelistPage: React.FC = () => {
  const [ips, setIps] = useState<IpEntry[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ ip_address: '', description: '' });

  const load = () => api.get<IpEntry[]>('/api/ip-whitelist').then(setIps);
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/ip-whitelist', { ...form, is_active: true });
    setModalOpen(false);
    setForm({ ip_address: '', description: '' });
    load();
  };

  const toggle = async (item: IpEntry) => {
    await api.put(`/api/ip-whitelist/${item.id}`, { is_active: !item.is_active });
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Белый список IP-адресов</h1>
        <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Добавить IP</button>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>IP-адрес</th><th>Описание</th><th>Статус</th><th>Действие</th></tr></thead>
          <tbody>
            {ips.map((ip) => (
              <tr key={ip.id}>
                <td><code>{ip.ip_address}</code></td>
                <td>{ip.description || '—'}</td>
                <td><span className={`badge ${ip.is_active ? 'badge-green' : 'badge-red'}`}>{ip.is_active ? 'Активен' : 'Отключён'}</span></td>
                <td><button className="btn btn-sm" onClick={() => toggle(ip)}>{ip.is_active ? 'Отключить' : 'Включить'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal title="Добавить IP-адрес" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row"><label>IP-адрес</label><input className="input" required placeholder="192.168.1.10" value={form.ip_address} onChange={(e) => setForm({ ...form, ip_address: e.target.value })} /></div>
          <div className="form-row"><label>Описание устройства</label><input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <button className="btn btn-primary" type="submit">Добавить</button>
        </form>
      </Modal>
    </div>
  );
};
