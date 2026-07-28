import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ username: '', email: '', identifier: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.identifier.trim(), form.password);
      } else {
        await register(form.username.trim(), form.email.trim(), form.password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-ink-950 flex flex-col justify-center px-6">
      <div className="mx-auto w-full max-w-sm">
        {/* Marca */}
        <div className="text-center mb-8">
          <img src="/icon.svg" alt="" className="h-16 w-16 mx-auto rounded-2xl mb-4" />
          <h1 className="text-3xl font-bold tracking-tight">Hogar</h1>
          <p className="text-slate-400 mt-1 text-sm">
            La limpieza y las compras, en pareja y al 50/50.
          </p>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 p-1 bg-ink-900 rounded-xl mb-6 border border-ink-800">
          {['login', 'register'].map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(''); }}
              className={`py-2 rounded-lg text-sm font-medium transition ${
                mode === m ? 'bg-accent text-white shadow-glow' : 'text-slate-400'
              }`}
            >
              {m === 'login' ? 'Entrar' : 'Crear cuenta'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === 'register' && (
            <>
              <input className="input" placeholder="Nombre de usuario" value={form.username}
                     onChange={set('username')} autoComplete="username" required />
              <input className="input" type="email" placeholder="Correo electrónico" value={form.email}
                     onChange={set('email')} autoComplete="email" required />
            </>
          )}
          {mode === 'login' && (
            <input className="input" placeholder="Usuario o correo" value={form.identifier}
                   onChange={set('identifier')} autoComplete="username" required />
          )}
          <input className="input" type="password" placeholder="Contraseña" value={form.password}
                 onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                 required minLength={6} />

          {error && (
            <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button className="btn-accent w-full" disabled={busy}>
            {busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : 'Crear cuenta'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-600 mt-8">
          Autohospedado en tu NAS · Sin nube externa
        </p>
      </div>
    </div>
  );
}
