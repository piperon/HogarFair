import { useEffect, useState, useCallback, useRef } from 'react';
import { api } from '../api.js';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { IconPlus, IconTrash, IconCheck } from '../components/Icons.jsx';

const CATS = {
  frescos: { label: 'Frescos', emoji: '🥬', color: 'text-emerald-400' },
  despensa: { label: 'Despensa', emoji: '🥫', color: 'text-amber-400' },
  limpieza: { label: 'Limpieza', emoji: '🧼', color: 'text-sky-400' },
  otros: { label: 'Otros', emoji: '📦', color: 'text-slate-400' },
};
const ORDER = ['frescos', 'despensa', 'limpieza', 'otros'];

export default function Shopping() {
  const [items, setItems] = useState([]);
  const [history, setHistory] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const load = useCallback(async () => {
    const [{ items }, { history }] = await Promise.all([
      api.get('/api/shopping'),
      api.get('/api/shopping/history?limit=12'),
    ]);
    setItems(items);
    setHistory(history);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  useRealtime(
    useCallback(
      (ev) => {
        if (ev.type === 'shopping:changed') load().catch(() => {});
      },
      [load]
    )
  );

  async function add(itemName, category) {
    const n = (itemName ?? name).trim();
    if (!n) return;
    setBusy(true);
    try {
      await api.post('/api/shopping', category ? { name: n, category } : { name: n });
      setName('');
      inputRef.current?.focus();
      load();
    } finally { setBusy(false); }
  }

  async function toggle(item) {
    await api.patch(`/api/shopping/${item.id}`, { checked: !item.checked });
    load();
  }
  async function remove(item) {
    await api.del(`/api/shopping/${item.id}`);
    load();
  }
  async function clearChecked() {
    await api.post('/api/shopping/clear-checked');
    load();
  }

  const pending = items.filter((i) => !i.checked);
  const checked = items.filter((i) => i.checked);
  const grouped = ORDER.map((cat) => ({
    cat,
    items: pending.filter((i) => i.category === cat),
  })).filter((g) => g.items.length > 0);

  // Historial de nombres que aún no están en la lista pendiente
  const pendingNames = new Set(pending.map((i) => i.name.toLowerCase()));
  const quick = history.filter((h) => !pendingNames.has(h.name.toLowerCase())).slice(0, 8);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold">Compras</h1>
        <p className="text-slate-400 text-sm">{pending.length} por comprar · sincronizado en vivo</p>
      </header>

      {/* Añadir */}
      <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex gap-2">
        <input ref={inputRef} className="input" placeholder="Añadir producto…" value={name}
               onChange={(e) => setName(e.target.value)} />
        <button className="btn-accent px-4" disabled={busy}><IconPlus width={20} height={20} /></button>
      </form>

      {/* Re-agregar rápido */}
      {quick.length > 0 && (
        <div>
          <p className="text-xs text-slate-500 mb-2">Re-agregar rápido</p>
          <div className="flex flex-wrap gap-2">
            {quick.map((h) => (
              <button key={h.name} onClick={() => add(h.name, h.category)}
                      className="chip bg-ink-800 text-slate-300 hover:bg-ink-700 border border-ink-700">
                <span>{CATS[h.category]?.emoji ?? '📦'}</span> {h.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lista por categoría */}
      {grouped.length === 0 && (
        <div className="card p-6 text-center text-slate-500 text-sm">
          La lista está vacía. ¡Añade lo que falte en casa!
        </div>
      )}
      {grouped.map(({ cat, items }) => (
        <section key={cat}>
          <h2 className={`text-sm font-semibold mb-2 flex items-center gap-2 ${CATS[cat].color}`}>
            <span>{CATS[cat].emoji}</span> {CATS[cat].label}
            <span className="text-slate-600 font-normal">· {items.length}</span>
          </h2>
          <div className="card divide-y divide-ink-800">
            {items.map((item) => (
              <ShoppingRow key={item.id} item={item} onToggle={toggle} onRemove={remove} />
            ))}
          </div>
        </section>
      ))}

      {/* Comprados */}
      {checked.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-slate-500">En el carrito · {checked.length}</h2>
            <button onClick={clearChecked} className="text-xs text-slate-500 hover:text-red-400">Vaciar</button>
          </div>
          <div className="card divide-y divide-ink-800 opacity-60">
            {checked.map((item) => (
              <ShoppingRow key={item.id} item={item} onToggle={toggle} onRemove={remove} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ShoppingRow({ item, onToggle, onRemove }) {
  return (
    <div className="flex items-center gap-3 p-3">
      <button
        onClick={() => onToggle(item)}
        className={`shrink-0 h-6 w-6 rounded-md grid place-items-center border transition ${
          item.checked ? 'bg-accent border-accent text-white' : 'border-ink-600 text-transparent hover:border-accent'
        }`}
      >
        <IconCheck width={14} height={14} />
      </button>
      <span className={`flex-1 text-sm ${item.checked ? 'line-through text-slate-500' : 'text-slate-100'}`}>
        {item.name}
      </span>
      <button onClick={() => onRemove(item)} className="p-1.5 text-slate-600 hover:text-red-400 shrink-0">
        <IconTrash width={15} height={15} />
      </button>
    </div>
  );
}
