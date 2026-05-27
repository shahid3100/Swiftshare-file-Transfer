import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        {/* Logo */}
        <div style={styles.logo}>
          <div style={styles.logoIcon}>⚡</div>
          <div>
            <div style={styles.logoName}>SwiftShare</div>
            <div style={styles.logoSub}>P2P File Transfer</div>
          </div>
        </div>

        <h1 style={styles.title}>{mode === 'login' ? 'Welcome back' : 'Create account'}</h1>
        <p style={styles.sub}>
          {mode === 'login' ? 'Sign in to access your devices' : 'Transfer files between your PCs instantly'}
        </p>

        <form onSubmit={submit} style={styles.form}>
          <div style={styles.field}>
            <label style={styles.label}>Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              style={styles.input}
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              style={styles.input}
            />
          </div>

          {error && <div style={styles.error}>{error}</div>}

          <button type="submit" disabled={loading} style={styles.btn}>
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <div style={styles.switch}>
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }} style={styles.link}>
            {mode === 'login' ? 'Sign up' : 'Sign in'}
          </button>
        </div>

        <div style={styles.features}>
          {['🔒 End-to-end encrypted', '⚡ Direct P2P transfer', '🌐 Works over internet'].map(f => (
            <div key={f} style={styles.featureChip}>{f}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'var(--bg)',
    padding: '24px',
  },
  card: {
    width: '100%',
    maxWidth: '420px',
    background: 'var(--bg2)',
    border: '1px solid var(--border)',
    borderRadius: '20px',
    padding: '40px',
  },
  logo: { display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '32px' },
  logoIcon: { fontSize: '28px', width: '44px', height: '44px', background: 'var(--accent-glow)', border: '1px solid var(--accent)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  logoName: { fontSize: '18px', fontWeight: 700, color: 'var(--text)' },
  logoSub: { fontSize: '12px', color: 'var(--text3)' },
  title: { fontSize: '22px', fontWeight: 700, color: 'var(--text)', marginBottom: '6px' },
  sub: { fontSize: '14px', color: 'var(--text2)', marginBottom: '28px' },
  form: { display: 'flex', flexDirection: 'column', gap: '16px' },
  field: { display: 'flex', flexDirection: 'column', gap: '6px' },
  label: { fontSize: '13px', fontWeight: 500, color: 'var(--text2)' },
  input: {
    background: 'var(--bg3)',
    border: '1px solid var(--border)',
    borderRadius: '10px',
    padding: '11px 14px',
    fontSize: '14px',
    color: 'var(--text)',
    transition: 'border-color 0.2s',
  },
  error: { background: 'var(--danger-bg)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', padding: '10px 14px', fontSize: '13px', color: 'var(--danger)' },
  btn: {
    background: 'var(--accent)',
    color: '#fff',
    border: 'none',
    borderRadius: '10px',
    padding: '12px',
    fontSize: '15px',
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: '4px',
    transition: 'opacity 0.2s',
  },
  switch: { textAlign: 'center', marginTop: '20px', fontSize: '13px', color: 'var(--text2)' },
  link: { background: 'none', border: 'none', color: 'var(--accent2)', fontSize: '13px', fontWeight: 500, cursor: 'pointer' },
  features: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '24px', paddingTop: '20px', borderTop: '1px solid var(--border)' },
  featureChip: { fontSize: '11px', padding: '4px 10px', background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: '20px', color: 'var(--text2)' },
};
