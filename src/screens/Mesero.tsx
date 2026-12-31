import { useEffect, useState, useRef } from 'react';
import { Api } from '../lib/api';
import { beep } from '../lib/sound';
import type { ConnectionConfig, Product, Table, CartItem, Comanda } from '../types';

export function Mesero({ cfg, onDisconnect }: { cfg: ConnectionConfig; onDisconnect: () => void }) {
  const api = new Api(cfg);
  const [tables, setTables] = useState<Table[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCat, setActiveCat] = useState<string>('');
  const [selectedTable, setSelectedTable] = useState<string>('Para llevar');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [myComandas, setMyComandas] = useState<Comanda[]>([]);
  const [sinceId, setSinceId] = useState(0);
  const [status, setStatus] = useState<'online' | 'offline'>('online');
  const [msg, setMsg] = useState('');
  const lastNotified = useRef<number>(0);
  const firstPoll = useRef(true);

  const loadTables = async () => {
    try { const r = await api.tables(); setTables(r.tables || []); setStatus('online'); }
    catch { setStatus('offline'); }
  };
  const loadMenu = async () => {
    try {
      const r = await api.menu();
      const prods: Product[] = (r.products || []).map((p: any) => ({
        id: p.id, name: p.name, price: p.price, category: p.category,
        categoryId: p.category_id, imageAvailable: p.image_available, imageId: p.image_id,
      }));
      setProducts(prods);
      const cats = Array.from(new Set(prods.map(p => p.category).filter(Boolean)));
      setCategories(cats);
      if (!activeCat && cats.length) setActiveCat(cats[0]);
      // images
      const ids = prods.filter(p => p.imageAvailable).map(p => p.id);
      if (ids.length) {
        try {
          const ir = await api.images(ids.slice(0, 30));
          const map: Record<number, string> = {};
          (ir.images || []).forEach((im: any) => { if (im.data) map[im.product_id] = im.data; });
          setProducts(prev => prev.map(p => map[p.id] ? { ...p, imageBase64: map[p.id] } : p));
        } catch { /* ignore */ }
      }
      setStatus('online');
    } catch { setStatus('offline'); }
  };

  const pollComandas = async () => {
    try {
      const r = await api.comandas({ sinceId });
      const list: Comanda[] = (r.comandas || []).filter((c: Comanda) => !c.waiter || c.waiter === cfg.name);
      if (list.length) {
        setMyComandas(prev => {
          const ids = new Set(prev.map(c => c.id));
          const merged = [...prev];
          for (const c of list) if (!ids.has(c.id)) merged.push(c);
          for (const c of list) {
            const idx = merged.findIndex(x => x.id === c.id);
            if (idx >= 0) merged[idx] = { ...merged[idx], ...c };
          }
          return merged;
        });
        const maxId = Math.max(...list.map(c => c.id), sinceId);
        setSinceId(maxId);
        if (firstPoll.current) { firstPoll.current = false; lastNotified.current = maxId; }
        else {
          for (const c of list) {
            if (c.status === 'lista' && c.id > lastNotified.current) {
              lastNotified.current = c.id;
              try { if (navigator.vibrate) navigator.vibrate(200); } catch {}
              beep();
              setMsg(`Comanda ${c.folio} lista`);
            }
          }
        }
      } else {
        if (firstPoll.current) firstPoll.current = false;
      }
      setStatus('online');
    } catch { setStatus('offline'); }
  };

  useEffect(() => {
    loadTables(); loadMenu();
    const t1 = setInterval(loadTables, 30000);
    const t2 = setInterval(loadMenu, 30000);
    const t3 = setInterval(pollComandas, 4000);
    return () => { clearInterval(t1); clearInterval(t2); clearInterval(t3); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addToCart = (p: Product) => {
    setCart(prev => {
      const idx = prev.findIndex(c => c.product.id === p.id);
      if (idx >= 0) {
        const next = [...prev]; next[idx] = { ...next[idx], qty: next[idx].qty + 1 }; return next;
      }
      return [...prev, { product: p, qty: 1, note: '' }];
    });
  };
  const updateQty = (id: number, qty: number) => {
    setCart(prev => prev.map(c => c.product.id === id ? { ...c, qty: Math.max(1, qty) } : c));
  };
  const updateNote = (id: number, n: string) => {
    setCart(prev => prev.map(c => c.product.id === id ? { ...c, note: n } : c));
  };
  const removeItem = (id: number) => setCart(prev => prev.filter(c => c.product.id !== id));

  const sendComanda = async () => {
    if (cart.length === 0) { setMsg('Carrito vacío'); return; }
    setBusy2(true);
    try {
      const items = cart.map(c => ({ product_id: c.product.id, name: c.product.name, qty: c.qty, unit_price: c.product.price, note: c.note }));
      const payload: any = { table: selectedTable, waiter: cfg.name, items, user_id: cfg.userId, role: cfg.role, device: cfg.name };
      const r = await api.newComanda(payload);
      setMsg(`Comanda enviada: ${r.folio || r.id}`);
      setCart([]);
      pollComandas();
    } catch (e: any) { setMsg(e?.message || 'Error'); }
    finally { setBusy2(false); }
  };
  const [busy2, setBusy2] = useState(false);

  const filtered = products.filter(p => !activeCat || p.category === activeCat);

  return (
    <div className="min-h-screen bg-cream">
      <Header cfg={cfg} status={status} onDisconnect={onDisconnect} />
      {msg && <div className="mx-4 mt-2 p-2 bg-orange-100 text-orange-800 rounded" onClick={() => setMsg('')}>{msg}</div>}
      <div className="p-4 space-y-4">
        <div className="card">
          <label className="block text-sm font-medium mb-1">Mesa / Servicio</label>
          <select className="w-full border rounded-lg px-3 py-2" value={selectedTable} onChange={e => setSelectedTable(e.target.value)}>
            <option value="Para llevar">Para llevar</option>
            {tables.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
          </select>
        </div>

        <div className="card">
          <div className="flex gap-2 overflow-x-auto mb-3">
            {categories.map(c => (
              <button key={c} onClick={() => setActiveCat(c)} className={`px-3 py-1 rounded-full text-sm ${activeCat === c ? 'bg-[#C2410C] text-white' : 'bg-gray-200'}`}>{c}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map(p => (
              <button key={p.id} onClick={() => addToCart(p)} className="card text-left hover:shadow-lg">
                {p.imageBase64 && <img src={`data:image/jpeg;base64,${p.imageBase64}`} alt={p.name} className="w-full h-24 object-cover rounded mb-2" />}
                <div className="font-medium text-sm">{p.name}</div>
                <div className="text-[#C2410C] text-sm">${p.price.toFixed(2)}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 className="font-bold mb-2">Carrito</h2>
          {cart.length === 0 && <p className="text-gray-500 text-sm">Sin items</p>}
          {cart.map(c => (
            <div key={c.product.id} className="border-b py-2">
              <div className="flex justify-between items-center">
                <span className="font-medium text-sm">{c.product.name}</span>
                <button onClick={() => removeItem(c.product.id)} className="text-red-500 text-xs">Quitar</button>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <button onClick={() => updateQty(c.product.id, c.qty - 1)} className="px-2 bg-gray-200 rounded">-</button>
                <span>{c.qty}</span>
                <button onClick={() => updateQty(c.product.id, c.qty + 1)} className="px-2 bg-gray-200 rounded">+</button>
                <input className="flex-1 border rounded px-2 py-1 text-sm" placeholder="Nota" value={c.note} onChange={e => updateNote(c.product.id, e.target.value)} />
              </div>
            </div>
          ))}
          {cart.length > 0 && (
            <button onClick={sendComanda} disabled={busy2} className="btn btn-primary w-full mt-3">{busy2 ? 'Enviando...' : 'Enviar comanda'}</button>
          )}
        </div>

        <div className="card">
          <h2 className="font-bold mb-2">Mis comandas</h2>
          {myComandas.length === 0 && <p className="text-gray-500 text-sm">Sin comandas</p>}
          {myComandas.map(c => (
            <div key={c.id} className="border-b py-2 text-sm">
              <div className="flex justify-between">
                <span className="font-medium">{c.folio}</span>
                <span className={`px-2 rounded text-xs ${c.status === 'lista' ? 'bg-green-200 text-green-800' : c.status === 'en_preparacion' ? 'bg-yellow-200 text-yellow-800' : 'bg-gray-200'}`}>{c.status}</span>
              </div>
              <div className="text-gray-600">{c.table_name || c.table} · {c.waiter}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Header({ cfg, status, onDisconnect }: any) {
  return (
    <div className="bg-[#C2410C] text-white p-4 flex justify-between items-center">
      <div>
        <div className="font-bold">Snack Movil</div>
        <div className="text-xs">{cfg.name} · {cfg.role}</div>
      </div>
      <div className="flex items-center gap-3">
        <span className={`w-3 h-3 rounded-full ${status === 'online' ? 'bg-green-400' : 'bg-red-400'}`}></span>
        <button onClick={onDisconnect} className="text-xs underline">Desconectar</button>
      </div>
    </div>
  );
}