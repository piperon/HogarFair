import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { IconHome, IconUsers, IconLogout } from '../components/Icons.jsx';

export default function Household() {
  const { user, applyAuth, logout } = useAuth();
  const [tab, setTab] = useState('create'); // 'create' | 'join'
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function create(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const data = await api.post('/api/household', { name: name.trim() });
      applyAuth(data); // token + user con household_id
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function join(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const data = await api.post('/api/household/join', { invite_code: code.trim() });
      applyAuth(data);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="min-h-screen bg-ink-950 flex flex-col justify-center px-6">
      <div className="mx-auto w-full max-w-sm">
        <div className="flex items-center justify-between mb-6">
          <p className="text-slate-400 text-sm">Hola, <span className="text-slate-200 font-medium">{user.username}</span></p>
          <button onClick={logout} className="text-slate-500 hover:text-slate-300 flex items-center gap-1 text-sm">
            <IconLogout width={16} height={16} /> Salir
          </button>
        </div>

        <h1 className="text-2xl font-bold mb-1">Tu hogar</h1>
        <p className="text-slate-400 text-sm mb-6">
          Un hogar une exactamente a dos personas. Crea uno nuevo o únete con el código de tu pareja.
        </p>

        <div className="grid grid-cols-2 p-1 bg-ink-900 rounded-xl mb-6 border border-ink-800">
          <button onClick={() => { setTab('create'); setError(''); }}
                  className={`py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition ${
                    tab === 'create' ? 'bg-accent text-white shadow-glow' : 'text-slate-400'}`}>
            <IconHome width={16} height={16} /> Crear
          </button>
          <button onClick={() => { setTab('join'); setError(''); }}
                  className={`py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition ${
                    tab === 'join' ? 'bg-accent text-white shadow-glow' : 'text-slate-400'}`}>
            <IconUsers width={16} height={16} /> Unirme
          </button>
        </div>

        {tab === 'create' ? (
          <form onSubmit={create} className="space-y-3">
            <input className="input" placeholder="Nombre del hogar (opcional)" value={name}
                   onChange={(e) => setName(e.target.value)} />
            <button className="btn-accent w-full" disabled={busy}>
              {busy ? 'Creando…' : 'Crear hogar'}
            </button>
            <p className="text-xs text-slate-500 text-center">
              Se generará un código para invitar a tu pareja.
            </p>
          </form>
        ) : (
          <form onSubmit={join} className="space-y-3">
            <input className="input text-center tracking-[0.3em] uppercase font-mono" placeholder="CÓDIGO"
                   value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} />
            <button className="btn-accent w-full" disabled={busy}>
              {busy ? 'Uniéndome…' : 'Unirme al hogar'}
            </button>
          </form>
        )}

        {error && (
          <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 mt-4">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
