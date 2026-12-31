import { useEffect, useState, useRef } from 'react';
import { Api } from '../lib/api';
import { beep } from '../lib/sound';
import { Header } from './Mesero';
import type { ConnectionConfig, Comanda } from '../types';

export function Cocina({ cfg, onLogout }: { cfg: ConnectionConfig; onLogout: () => void }) {
  const api = new Api(cfg);
  const [comandas, setComandas] = useState<Comanda[]>([]);
  const [status, setStatus] = useState<'online' | 'offline'>('online');
  const [msg, setMsg] = useState('');
  const lastMax = useRef(0);
  const firstLoad = useRef(true);

  const load = async () => {
    try {
      const r = await api.comandas({ excludeDelivered: true });
      const list: Comanda[] = r.comandas || [];
      setComandas(list);
      setStatus('online');
      const maxId = list.reduce((m, c) => Math.max(m, Number(c.id) || 0), 0);
      if (!firstLoad.current && maxId > lastMax.current) {
        try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch { /* ignore */ }
        beep();
        setMsg('Nueva comanda recibida');
      }
      firstLoad.current = false;
      lastMax.current = Math.max(lastMax.current, maxId);
    } catch { setStatus('offline'); }
  };

  useEffect(() => {
    void load();
    const t = setInterval(() => { void load(); }, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = async (id: number, st: string) => {
    try { await api.setStatus(id, st); await load(); }
    catch (e: any) { setMsg(e?.message || 'Error'); }
  };

  return (
    <div className="min-h-screen bg-cream">
      <Header title="Snack Movil · Cocina" sub={cfg.name} status={status} onLogout={onLogout} />
      {msg && <div className="mx-4 mt-2 p-2 bg-orange-100 text-orange-900 rounded-xl text-sm font-medium" onClick={() => setMsg('')}>{msg}</div>}
      <div className="p-4 space-y-3">
        <h2 className="font-bold text-lg">Comandas activas ({comandas.length})</h2>
        {comandas.length === 0 && <p className="text-gray-500">Sin comandas</p>}
        {comandas.map((c) => (
          <div key={c.id} className="card">
            <div className="flex justify-between items-center mb-2">
              <span className="font-bold">{c.folio}</span>
              <span className="text-sm text-gray-600">{c.table_name || c.table || '—'}</span>
            </div>
            <div className="text-sm text-gray-600 mb-2">Mesero: {c.waiter || '—'} · {c.status === 'en_preparacion' ? 'En preparación' : 'Pendiente'}</div>
            <div className="mb-2 space-y-0.5">
              {(c.items || []).map((it: any, i: number) => (
                <div key={i} className="text-sm font-medium">{it.qty}× {it.name} {it.note ? <span className="text-gray-500 font-normal">({it.note})</span> : ''}</div>
              ))}
            </div>
            {c.note && <div className="text-sm text-gray-500 mb-2">Nota: {c.note}</div>}
            <div className="flex gap-2">
              {c.status !== 'en_preparacion' && (
                <button onClick={() => void change(c.id, 'en_preparacion')} className="btn btn-secondary text-sm flex-1">En preparación</button>
              )}
              <button onClick={() => void change(c.id, 'lista')} className="btn btn-primary text-sm flex-1">Lista</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
