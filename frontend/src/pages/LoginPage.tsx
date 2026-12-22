import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loginVal, setLoginVal] = useState('admin');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(loginVal, password);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Ошибка авторизации');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-wrap">
      <div className="card login-card card-pad">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div className="brand-badge" style={{ background: 'var(--accent)' }}>HR</div>
          <div>
            <h2 style={{ margin: 0, color: 'var(--ink)' }}>Hotel Reception</h2>
            <div className="card-hint">Система управления ресепшеном</div>
          </div>
        </div>
        {error && <div className="notice" style={{ marginBottom: 12 }}>{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-row"><label>Логин</label><input className="input" value={loginVal} onChange={(e) => setLoginVal(e.target.value)} required /></div>
          <div className="form-row"><label>Пароль</label><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={submitting}>
            {submitting ? 'Вход...' : 'Войти'}
          </button>
        </form>
        <div className="muted" style={{ marginTop: 16, fontSize: 12 }}>
          Тестовые учётные записи: <b>admin / admin123</b>, <b>senior / senior123</b>, <b>reception / reception123</b>
        </div>
      </div>
    </div>
  );
};
