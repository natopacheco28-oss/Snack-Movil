import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Api } from '../lib/api';
import { SnackServer } from '../lib/server';
import type { ConnectionConfig, Comanda, Product, Table } from '../types';

type Tab = 'comandas' | 'catalogo' | 'mesas' | 'conexion';

interface ProductForm { id?: number; name: string; price: string; category: string }
interface TableForm { id?: number; name: string; seats: string }

const STATUS_LABEL: Record<string, string> = {
  pendiente: 'Pendiente',
  en_preparacion: 'En preparación',
  lista: 'Lista',
  entregada: 'Entregada',
  cancelada: 'Cancelada',
};

export function Principal({ cfg, serverIp, onLogout }: {
  cfg: ConnectionConfig;
  serverIp: string;
  onLogout: () => void;
}) {
  const api = useMemo(() => new Api(cfg), [cfg]);
  const [tab, setTab] = useState<Tab>('comandas');
  const [comandas, setComandas] = useState<Comanda[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [status, setStatus] = useState<'online' | 'offline'>('online');
  const [msg, setMsg] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [qr, setQr] = useState('');
  const [pForm, setPForm] = useState<ProductForm | null>(null);
  const [tForm, setTForm] = useState<TableForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [localIp, setLocalIp] = useState(serverIp);
  const msgTimer = useRef<number | null>(null);

  const flash = (text: string) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(''), 2800);
  };

  const load = useCallback(async () => {
    try {
      const c = await api.comandas({ excludeDelivered: true });
      setComandas(c.comandas || []);
      const t = await api.tables();
      setTables(t.tables || []);
      const m = await api.menu();
      const prods: Product[] = (m.products || []).map((p: any) => ({
        id: p.id, name: p.name, price: Number(p.price) || 0, category: p.category || 'General',
      }));
      setProducts(prods);
      setStatus('online');
    } catch {
      setStatus('offline');
    }
  }, [api]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => { void load(); }, 4000);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!serverIp) return;
    setLocalIp(serverIp);
    (async () => {
      try {
        const r = await SnackServer.getLocalIp();
        if (r?.ip) setLocalIp(r.ip);
      } catch { /* ignore */ }
    })();
  }, [serverIp]);

  const qrPayload = useMemo(() => JSON.stringify({
    ip: localIp || '',
    port: cfg.port,
    token: cfg.token,
    app: 'SnackPro',
  }), [localIp, cfg.port, cfg.token]);

  useEffect(() => {
    if (!qrOpen) { setQr(''); return; }
    QRCode.toDataURL(qrPayload, { width: 260, margin: 1 }).then(setQr).catch(() => setQr(''));
  }, [qrOpen, qrPayload]);

  const setComandaStatus = async (id: number, st: string) => {
    try { await api.setStatus(id, st); await load(); }
    catch (e: any) { flash(e?.message || 'Error'); }
  };

  const charge = async (c: Comanda) => {
    const total = totalOf(c);
    if (!confirm(`Cobrar ${c.folio} por $${total.toFixed(2)} y marcar entregada?`)) return;
    try {
      await api.setStatus(c.id, 'entregada');
      flash(`${c.folio} cobrada $${total.toFixed(2)}`);
      await load();
    } catch (e: any) { flash(e?.message || 'Error'); }
  };

  const saveProduct = async () => {
    if (!pForm || busy) return;
    const name = pForm.name.trim();
    const price = Number(pForm.price);
    if (!name) { flash('Escribe el nombre del producto.'); return; }
    if (!Number.isFinite(price) || price < 0) { flash('Precio inválido.'); return; }
    setBusy(true);
    try {
      await api.saveProduct({ id: pForm.id, name, price, category: pForm.category.trim() || 'General' });
      setPForm(null);
      flash('Producto guardado.');
      await load();
    } catch (e: any) { flash(e?.message || 'Error'); }
    finally { setBusy(false); }
  };

  const deleteProduct = async (p: Product) => {
    if (!confirm(`¿Eliminar "${p.name}" del menú?`)) return;
    try { await api.deleteProduct(p.id); flash('Producto eliminado.'); await load(); }
    catch (e: any) { flash(e?.message || 'Error'); }
  };

  const saveTable = async () => {
    if (!tForm || busy) return;
    const name = tForm.name.trim();
    const seats = Math.max(1, Number(tForm.seats) || 4);
    if (!name) { flash('Escribe el nombre de la mesa.'); return; }
    setBusy(true);
    try {
      await api.saveTable({ id: tForm.id, name, seats, active: true });
      setTForm(null);
      flash('Mesa guardada.');
      await load();
    } catch (e: any) { flash(e?.message || 'Error'); }
    finally { setBusy(false); }
  };

  const deleteTable = async (t: Table) => {
    if (!confirm(`¿Eliminar "${t.name}"?`)) return;
    try { await api.deleteTable(t.id); flash('Mesa eliminada.'); await load(); }
    catch (e: any) { flash(e?.message || 'Error'); }
  };

  return (
    <div className="min-h-screen bg-cream">
      <header className="bg-[#C2410C] text-white px-4 py-3 flex items-center justify-between shadow">
        <div>
          <div className="font-extrabold text-lg leading-tight">Snack Movil · Caja</div>
          <div className="text-xs opacity-90">Caja principal</div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${status === 'online' ? 'bg-green-300' : 'bg-red-300'}`} />
          <button onClick={() => setQrOpen(true)} className="text-xs font-bold bg-white/15 rounded-lg px-3 py-1.5">Emparejar</button>
          <button onClick={onLogout} className="text-xs font-bold bg-white/15 rounded-lg px-3 py-1.5">Salir</button>
        </div>
      </header>

      {msg && (
        <div className="mx-4 mt-3 rounded-xl bg-orange-100 text-orange-900 px-3 py-2 text-sm font-medium" onClick={() => setMsg('')}>
          {msg}
        </div>
      )}

      {status === 'offline' && (
        <div className="mx-4 mt-3 rounded-xl bg-red-50 text-red-700 px-3 py-2 text-sm">
          El servidor local de la Caja no responde. Mantén la app abierta en este dispositivo.
        </div>
      )}

      <div className="px-4 pt-3 flex gap-1.5 overflow-x-auto">
        {([
          ['comandas', 'Comandas'],
          ['catalogo', 'Catálogo'],
          ['mesas', 'Mesas'],
          ['conexion', 'Conexión'],
        ] as [Tab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-4 py-2 rounded-t-xl text-sm font-bold border ${tab === id
              ? 'bg-[#C2410C] text-white border-[#C2410C]'
              : 'bg-white text-gray-600 border-gray-200'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="p-4 space-y-3">
        {tab === 'comandas' && (
          <>
            <div className="card flex justify-between items-center">
              <div>
                <div className="text-sm text-gray-500">Comandas activas</div>
                <div className="text-2xl font-extrabold text-[#C2410C]">{comandas.length}</div>
              </div>
              <div className="text-right">
                <div className="text-sm text-gray-500">Total activo</div>
                <div className="text-2xl font-extrabold text-[#C2410C]">
                  ${comandas.reduce((s, c) => s + totalOf(c), 0).toFixed(2)}
                </div>
              </div>
            </div>
            {comandas.length === 0 && <div className="card text-center text-gray-500 text-sm py-6">Sin comandas activas</div>}
            {comandas.map((c) => (
              <div key={c.id} className="card">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-bold">{c.folio} · {c.table_name || c.table || 'Sin mesa'}</div>
                    <div className="text-xs text-gray-500">{c.waiter || '—'} · {STATUS_LABEL[c.status] || c.status}</div>
                  </div>
                  <div className="font-extrabold text-[#C2410C]">${totalOf(c).toFixed(2)}</div>
                </div>
                <div className="mt-2 space-y-0.5">
                  {(c.items || []).map((it: any, i: number) => (
                    <div key={i} className="text-sm text-gray-700">
                      {it.qty}× {it.name} <span className="text-gray-400">${(Number(it.unit_price || 0) * Number(it.qty || 1)).toFixed(2)}</span>
                      {it.note ? <span className="text-gray-500"> ({it.note})</span> : null}
                    </div>
                  ))}
                </div>
                {c.note && <div className="text-xs text-gray-500 mt-1">Nota: {c.note}</div>}
                <div className="flex flex-wrap gap-2 mt-3">
                  {c.status !== 'en_preparacion' && (
                    <button onClick={() => void setComandaStatus(c.id, 'en_preparacion')} className="btn btn-secondary text-xs">En preparación</button>
                  )}
                  {c.status !== 'lista' && (
                    <button onClick={() => void setComandaStatus(c.id, 'lista')} className="btn btn-secondary text-xs">Lista</button>
                  )}
                  <button onClick={() => void charge(c)} className="btn btn-primary text-xs">Cobrar</button>
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'catalogo' && (
          <>
            <div className="flex justify-between items-center">
              <h2 className="font-extrabold text-[#7c2d12]">Catálogo ({products.length})</h2>
              <button onClick={() => setPForm({ name: '', price: '', category: 'General' })} className="btn btn-primary text-sm">+ Nuevo producto</button>
            </div>
            {products.length === 0 && <div className="card text-center text-gray-500 text-sm py-6">Sin productos. Agrega el primero.</div>}
            {products.map((p) => (
              <div key={p.id} className="card flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold truncate">{p.name}</div>
                  <div className="text-xs text-gray-500">{p.category} · ${p.price.toFixed(2)}</div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => setPForm({ id: p.id, name: p.name, price: String(p.price), category: p.category })}
                    className="btn btn-secondary text-xs"
                  >Editar</button>
                  <button onClick={() => void deleteProduct(p)} className="btn text-xs bg-red-50 text-red-700">Eliminar</button>
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'mesas' && (
          <>
            <div className="flex justify-between items-center">
              <h2 className="font-extrabold text-[#7c2d12]">Mesas ({tables.length})</h2>
              <button onClick={() => setTForm({ name: '', seats: '4' })} className="btn btn-primary text-sm">+ Nueva mesa</button>
            </div>
            {tables.length === 0 && <div className="card text-center text-gray-500 text-sm py-6">Sin mesas. Agrega la primera.</div>}
            {tables.map((t) => (
              <div key={t.id} className="card flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold">{t.name}</div>
                  <div className="text-xs text-gray-500">{t.seats || 4} asientos</div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => setTForm({ id: t.id, name: t.name, seats: String(t.seats || 4) })}
                    className="btn btn-secondary text-xs"
                  >Editar</button>
                  <button onClick={() => void deleteTable(t)} className="btn text-xs bg-red-50 text-red-700">Eliminar</button>
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'conexion' && (
          <div className="card space-y-3 text-center">
            <h2 className="font-extrabold text-[#7c2d12]">Conectar meseros y cocina</h2>
            <p className="text-sm text-gray-600">
              Este dispositivo es la Caja. Los meseros y la cocina se conectan al mismo Wi-Fi del negocio y escanean este código QR.
            </p>
            {qr ? (
              <img src={qr} alt="QR de la Caja" className="mx-auto rounded-2xl border border-gray-200" width={260} height={260} />
            ) : (
              <div className="h-16 flex items-center justify-center text-sm text-gray-400">Sin datos de red</div>
            )}
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-sm">
              <div className="font-bold text-gray-800">{localIp || '—'}:{cfg.port}</div>
              <div className="text-xs text-gray-500 mt-1">Rol: Caja · Token: {cfg.token}</div>
              {!serverIp && (
                <div className="text-xs text-orange-600 mt-2">
                  El servidor local solo funciona en la app Android instalada. En la vista web no hay red local.
                </div>
              )}
            </div>
            <button onClick={() => setQrOpen(true)} className="btn btn-primary w-full">Mostrar QR en grande</button>
          </div>
        )}
      </div>

      {pForm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setPForm(null)}>
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-extrabold text-[#7c2d12]">{pForm.id ? 'Editar producto' : 'Nuevo producto'}</h2>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Nombre</label>
              <input className="w-full border border-gray-300 rounded-xl px-3 py-2 text-base outline-none focus:border-[#C2410C]"
                value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} autoFocus />
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-600 mb-1">Precio</label>
                <input className="w-full border border-gray-300 rounded-xl px-3 py-2 text-base outline-none focus:border-[#C2410C]"
                  inputMode="decimal" value={pForm.price}
                  onChange={(e) => setPForm({ ...pForm, price: e.target.value.replace(/[^0-9.]/g, '') })} />
              </div>
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-600 mb-1">Categoría</label>
                <input className="w-full border border-gray-300 rounded-xl px-3 py-2 text-base outline-none focus:border-[#C2410C]"
                  value={pForm.category} onChange={(e) => setPForm({ ...pForm, category: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setPForm(null)} className="btn btn-secondary">Cancelar</button>
              <button onClick={() => void saveProduct()} disabled={busy} className="btn btn-primary">{busy ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}

      {tForm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setTForm(null)}>
          <div className="bg-white rounded-2xl p-5 w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-extrabold text-[#7c2d12]">{tForm.id ? 'Editar mesa' : 'Nueva mesa'}</h2>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Nombre</label>
              <input className="w-full border border-gray-300 rounded-xl px-3 py-2 text-base outline-none focus:border-[#C2410C]"
                value={tForm.name} onChange={(e) => setTForm({ ...tForm, name: e.target.value })} autoFocus />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Asientos</label>
              <input className="w-full border border-gray-300 rounded-xl px-3 py-2 text-base outline-none focus:border-[#C2410C]"
                inputMode="numeric" value={tForm.seats}
                onChange={(e) => setTForm({ ...tForm, seats: e.target.value.replace(/[^0-9]/g, '') })} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setTForm(null)} className="btn btn-secondary">Cancelar</button>
              <button onClick={() => void saveTable()} disabled={busy} className="btn btn-primary">{busy ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}

      {qrOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setQrOpen(false)}>
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm text-center space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-extrabold text-[#7c2d12]">Emparejar dispositivo</h2>
              <button onClick={() => setQrOpen(false)} className="text-gray-400 text-xl leading-none px-1">✕</button>
            </div>
            <p className="text-sm text-gray-500">Escanea este QR desde Mesero o Cocina.</p>
            {qr ? (
              <img src={qr} alt="QR" className="mx-auto rounded-2xl border border-gray-200" width={260} height={260} />
            ) : (
              <div className="py-10 text-sm text-gray-400">Generando QR...</div>
            )}
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3">
              <div className="font-bold text-gray-800">{localIp || '—'}:{cfg.port}</div>
              <div className="text-xs text-gray-500">Rol: Caja · Token: {cfg.token}</div>
              {!serverIp && <div className="text-xs text-orange-600 mt-2">Sin red local en la vista web.</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function totalOf(c: Comanda): number {
  return (c.items || []).reduce((s: number, it: any) => s + Number(it.unit_price || 0) * Number(it.qty || 1), 0);
}
