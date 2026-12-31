import { useEffect, useState, useRef } from 'react';
import { Api } from '../lib/api';
import { beep } from '../lib/sound';
import type { ConnectionConfig, Comanda } from '../types';

export function Cocina({ cfg, onDisconnect }: { cfg: ConnectionConfig; onDisconnect: () => void }) {
  const api = new Api(cfg);
  const [comandas, setComandas] = useState<Comanda[]>([]);
  const [status, setStatus] = useState<'online' | 'offline'>('online');
  const lastMax = useRef(0);
  const firstLoad = useRef(true);

  const load = async () => {
    try {
      const r = await api.comandas({ excludeDelivered: true });
      const list: Comanda[] = r.comandas || [];
      setComandas(list);
      setStatus('online');
      const maxId = list.reduce((m, c) => Math.max(m, c.id || 0), 0);
      if (!firstLoad.current && maxId > lastMax.current) {
        try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch {}
        beep();
      }
      firstLoad.current = false;
      lastMax.current = Math.max(lastMax.current, maxId);
    } catch { setStatus('offline'); }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = async (id: number, st: string) => {
    try { await api.setStatus(id, st); load(); }
    catch (e: any) { alert(e?.message || 'Error'); }
  };

  return (
    <div className="min-h-screen bg-cream">
      <Header cfg={cfg} status={status} onDisconnect={onDisconnect} />
      <div className="p-4 space-y-3">
        <h2 className="font-bold text-lg">Comandas activas</h2>
        {comandas.length === 0 && <p className="text-gray-500">Sin comandas</p>}
        {comandas.map(c => (
          <div key={c.id} className="card">
            <div className="flex justify-between items-center mb-2">
              <span className="font-bold">{c.folio}</span>
              <span className="text-sm text-gray-600">{c.table_name || c.table}</span>
            </div>
            <div className="text-sm text-gray-600 mb-2">Mesero: {c.waiter}</div>
            <div className="mb-2">
              {(c.items || []).map((it: any, i: number) => (
                <div key={i} className="text-sm">{it.qty}x {it.name} {it.note ? <span className="text-gray-500">({it.note})</span> : ''}</div>
              ))}
            </div>
            {c.note && <div className="text-sm text-gray-500 mb-2">Nota: {c.note}</div>}
            <div className="flex gap-2">
              <button onClick={() => change(c.id, 'en_preparacion')} className="btn btn-secondary text-sm">En preparación</button>
              <button onClick={() => change(c.id, 'lista')} className="btn btn-primary text-sm">Lista</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Header({ cfg, status, onDisconnect }: any) {
  return (
    <div className="bg-[#C2410C] text-white p-4 flex justify-between items-center">
      <div><div className="font-bold">Snack Movil · Cocina</div><div className="text-xs">{cfg.name}</div></div>
      <div className="flex items-center gap-3">
        <span className={`w-3 h-3 rounded-full ${status === 'online' ? 'bg-green-400' : 'bg-red-400'}`}></span>
        <button onClick={onDisconnect} className="text-xs underline">Desconectar</button>
      </div>
    </div>
  );
}