import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function LoginPage() {
  const { status, signIn } = useAuth();
  const [identifier, setIdentifier] = useState('admin@goxe.vn');
  const [password, setPassword] = useState('12345678');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'authenticated') {
    return <Navigate to="/" replace />;
  }

  if (status === 'denied') {
    return <Navigate to="/denied" replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(identifier, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="brand-mark" style={{ width: 48, height: 48, borderRadius: 14 }}>
          HT
        </div>
        <h1>Đăng nhập Quản trị</h1>
        <p className="lead">
          Hòa Tiến Admin · Email/SĐT + mật khẩu · chỉ tài khoản quản trị / hỗ trợ vận hành.
        </p>
        <form className="auth-form" onSubmit={(e) => void onSubmit(e)}>
          <div className="field">
            <label htmlFor="identifier">Email hoặc số điện thoại</label>
            <input
              id="identifier"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="admin@goxe.vn / 0901112233"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Mật khẩu</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error ? <p className="error-text">{error}</p> : null}
          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
        </form>
        <p className="muted" style={{ marginTop: '1rem', fontSize: '0.82rem' }}>
          Mock: <code>admin@goxe.vn</code> / <code>12345678</code> (hoặc mật khẩu bất kỳ)
        </p>
      </div>
    </div>
  );
}
