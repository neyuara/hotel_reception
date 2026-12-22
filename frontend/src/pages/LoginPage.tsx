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
      <div className="card login-card">
        <h2 style={{ marginTop: 0, color: 'var(--primary)' }}>Hotel Reception</h2>
        <p className="muted" style={{ marginBottom: 20 }}>Вход в систему управления ресепшеном</p>
        {error && (
          <div style={{ background: '#fef2f2', color: '#dc2626', padding: 10, borderRadius: 8, marginBottom: 12 }}>
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <label>Логин</label>
            <input className="input" value={loginVal} onChange={(e) => setLoginVal(e.target.value)} required />
          </div>
          <div className="form-row">
            <label>Пароль</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={submitting}>
            {submitting ? 'Вход...' : 'Войти'}
          </button>
        </form>
        <div className="muted" style={{ marginTop: 16, fontSize: 12 }}>
          Тестовые аккаунты: <b>admin / admin123</b>, <b>senior / senior123</b>, <b>reception / reception123</b>
        </div>
      </div>
    </div>
  );
};
