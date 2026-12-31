import { useEffect, useState, useRef } from 'react';
import { Api } from '../lib/api';
import { beep } from '../lib/sound';
import type { ConnectionConfig, Product, Table, CartItem, Comanda } from '../types';

const STATUS_LABEL: Record<string, string> = {
  pendiente: 'Pendiente',
  en_preparacion: 'En preparación',
  lista: 'Lista',
  entregada: 'Entregada',
  cancelada: 'Cancelada',
};

export function Mesero({ cfg, onLogout }: { cfg: ConnectionConfig; onLogout: () => void }) {
  const api = new Api(cfg);
  const [tables, setTables] = useState<Table[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCat, setActiveCat] = useState<string>('');
  const [selectedTable, setSelectedTable] = useState<string>('Para llevar');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [myComandas, setMyComandas] = useState<Comanda[]>([]);
  const [status, setStatus] = useState<'online' | 'offline'>('online');
  const [msg, setMsg] = useState('');
  const [busy2, setBusy2] = useState(false);
  const knownRef = useRef<Map<number, string>>(new Map());
  const firstPoll = useRef(true);

  const loadTables = async () => {
    try { const r = await api.tables(); setTables(r.tables || []); setStatus('online'); }
    catch { setStatus('offline'); }
  };

  const loadMenu = async () => {
    try {
      const r = await api.menu();
      const prods: Product[] = (r.products || []).map((p: any) => ({
        id: p.id, name: p.name, price: Number(p.price) || 0, category: p.category || 'General',
        categoryId: p.category_id, imageAvailable: p.image_available, imageId: p.image_id,
      }));
      setProducts(prods);
      const cats = Array.from(new Set(prods.map((p) => p.category).filter(Boolean)));
      setCategories(cats);
      if (!activeCat && cats.length) setActiveCat(cats[0]);
      setStatus('online');
    } catch { setStatus('offline'); }
  };

  const pollComandas = async () => {
    try {
      const r = await api.comandas({});
      const list: Comanda[] = (r.comandas || []).filter(
        (c: Comanda) => !c.waiter || c.waiter.toLowerCase() === cfg.name.toLowerCase(),
      );
      setMyComandas(list);
      if (firstPoll.current) {
        firstPoll.current = false;
      } else {
        let notify = false;
        for (const c of list) {
          const prev = knownRef.current.get(c.id);
          if (prev === undefined) notify = true;
          else if (c.status === 'lista' && prev !== 'lista') notify = true;
        }
        if (notify) {
          try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch { /* ignore */ }
          beep();
          const ready = list.find((c) => c.status === 'lista' && knownRef.current.get(c.id) !== 'lista');
          setMsg(ready ? `Comanda ${ready.folio} lista` : 'Nueva comanda recibida');
        }
      }
      for (const c of list) knownRef.current.set(c.id, c.status);
      setStatus('online');
    } catch { setStatus('offline'); }
  };

  useEffect(() => {
    void loadTables(); void loadMenu(); void pollComandas();
    const t1 = setInterval(() => { void loadTables(); }, 30000);
    const t2 = setInterval(() => { void loadMenu(); }, 30000);
    const t3 = setInterval(() => { void pollComandas(); }, 4000);
    return () => { clearInterval(t1); clearInterval(t2); clearInterval(t3); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addToCart = (p: Product) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === p.id);
      if (idx >= 0) {
        const next = [...prev]; next[idx] = { ...next[idx], qty: next[idx].qty + 1 }; return next;
      }
      return [...prev, { product: p, qty: 1, note: '' }];
    });
  };
  const updateQty = (id: number, qty: number) => {
    setCart((prev) => prev.map((c) => c.product.id === id ? { ...c, qty: Math.max(1, qty) } : c));
  };
  const updateNote = (id: number, n: string) => {
    setCart((prev) => prev.map((c) => c.product.id === id ? { ...c, note: n } : c));
  };
  const removeItem = (id: number) => setCart((prev) => prev.filter((c) => c.product.id !== id));

  const cartTotal = cart.reduce((s, c) => s + c.product.price * c.qty, 0);

  const sendComanda = async () => {
    if (cart.length === 0) { setMsg('Carrito vacío'); return; }
    setBusy2(true);
    try {
      const items = cart.map((c) => ({
        product_id: c.product.id, name: c.product.name, qty: c.qty, unit_price: c.product.price, note: c.note,
      }));
      const payload: any = {
        table: selectedTable, waiter: cfg.name, items, user_id: cfg.userId, role: cfg.role, device: cfg.name,
      };
      const r = await api.newComanda(payload);
      setMsg(`Comanda enviada: ${r.folio || r.id}`);
      setCart([]);
      await pollComandas();
    } catch (e: any) { setMsg(e?.message || 'Error'); }
    finally { setBusy2(false); }
  };

  const filtered = products.filter((p) => !activeCat || p.category === activeCat);

  return (
    <div className="min-h-screen bg-cream">
      <Header title="Snack Movil · Mesero" sub={cfg.name} status={status} onLogout={onLogout} />
      {msg && <div className="mx-4 mt-2 p-2 bg-orange-100 text-orange-900 rounded-xl text-sm font-medium" onClick={() => setMsg('')}>{msg}</div>}
      <div className="p-4 space-y-4">
        <div className="card">
          <label className="block text-sm font-medium mb-1">Mesa / Servicio</label>
          <select className="w-full border rounded-lg px-3 py-2" value={selectedTable} onChange={(e) => setSelectedTable(e.target.value)}>
            <option value="Para llevar">Para llevar</option>
            {tables.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
          </select>
        </div>

        <div className="card">
          <div className="flex gap-2 overflow-x-auto mb-3 pb-1">
            {categories.map((c) => (
              <button key={c} onClick={() => setActiveCat(c)} className={`px-3 py-1 rounded-full text-sm shrink-0 ${activeCat === c ? 'bg-[#C2410C] text-white' : 'bg-gray-200 text-gray-700'}`}>{c}</button>
            ))}
          </div>
          {filtered.length === 0 && <p className="text-sm text-gray-500 py-4 text-center">Sin productos en el menú</p>}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map((p) => (
              <button key={p.id} onClick={() => addToCart(p)} className="card text-left hover:shadow-lg active:scale-[0.98] transition">
                {p.imageBase64 && <img src={`data:image/jpeg;base64,${p.imageBase64}`} alt={p.name} className="w-full h-24 object-cover rounded mb-2" />}
                <div className="font-medium text-sm">{p.name}</div>
                <div className="text-[#C2410C] font-bold text-sm">${p.price.toFixed(2)}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 className="font-bold mb-2">Carrito{cart.length > 0 ? ` · $${cartTotal.toFixed(2)}` : ''}</h2>
          {cart.length === 0 && <p className="text-gray-500 text-sm">Sin items</p>}
          {cart.map((c) => (
            <div key={c.product.id} className="border-b py-2">
              <div className="flex justify-between items-center">
                <span className="font-medium text-sm">{c.product.name}</span>
                <button onClick={() => removeItem(c.product.id)} className="text-red-500 text-xs">Quitar</button>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <button onClick={() => updateQty(c.product.id, c.qty - 1)} className="px-3 py-1 bg-gray-200 rounded-lg">−</button>
                <span className="font-bold w-6 text-center">{c.qty}</span>
                <button onClick={() => updateQty(c.product.id, c.qty + 1)} className="px-3 py-1 bg-gray-200 rounded-lg">+</button>
                <input className="flex-1 min-w-0 border rounded-lg px-2 py-1.5 text-sm" placeholder="Nota" value={c.note} onChange={(e) => updateNote(c.product.id, e.target.value)} />
              </div>
            </div>
          ))}
          {cart.length > 0 && (
            <button onClick={() => void sendComanda()} disabled={busy2} className="btn btn-primary w-full mt-3 py-3 font-bold">
              {busy2 ? 'Enviando...' : `Enviar comanda · $${cartTotal.toFixed(2)}`}
            </button>
          )}
        </div>

        <div className="card">
          <h2 className="font-bold mb-2">Mis comandas</h2>
          {myComandas.length === 0 && <p className="text-gray-500 text-sm">Sin comandas</p>}
          {myComandas.map((c) => (
            <div key={c.id} className="border-b py-2 text-sm">
              <div className="flex justify-between">
                <span className="font-medium">{c.folio} · {c.table_name || c.table || '—'}</span>
                <span className={`px-2 rounded text-xs py-0.5 ${c.status === 'lista' ? 'bg-green-200 text-green-800' : c.status === 'en_preparacion' ? 'bg-yellow-200 text-yellow-800' : c.status === 'entregada' ? 'bg-blue-100 text-blue-700' : 'bg-gray-200 text-gray-700'}`}>
                  {STATUS_LABEL[c.status] || c.status}
                </span>
              </div>
              <div className="text-xs text-gray-500 mt-0.5">
                {(c.items || []).map((it: any) => `${it.qty}× ${it.name}`).join(', ')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Header({ title, sub, status, onLogout }: { title: string; sub: string; status: 'online' | 'offline'; onLogout: () => void }) {
  return (
    <div className="bg-[#C2410C] text-white px-4 py-3 flex justify-between items-center shadow">
      <div>
        <div className="font-extrabold leading-tight">{title}</div>
        <div className="text-xs opacity-90">{sub}</div>
      </div>
      <div className="flex items-center gap-2">
        <span className={`w-2.5 h-2.5 rounded-full ${status === 'online' ? 'bg-green-300' : 'bg-red-300'}`} />
        <button onClick={onLogout} className="text-xs font-bold bg-white/15 rounded-lg px-3 py-1.5">Salir</button>
      </div>
    </div>
  );
}
