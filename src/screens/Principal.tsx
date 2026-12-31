import { useEffect, useState } from 'react';
import { Api } from '../lib/api';
import type { ConnectionConfig, Comanda, Table } from '../types';

export function Principal({ cfg, onDisconnect }: { cfg: ConnectionConfig; onDisconnect: () => void }) {
  const api = new Api(cfg);
  const [comandas, setComandas] = useState<Comanda[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [status, setStatus] = useState<'online' | 'offline'>('online');
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const r = await api.comandas({ excludeDelivered: true });
      setComandas(r.comandas || []);
      const t = await api.tables();
      setTables(t.tables || []);
      setStatus('online');
    } catch { setStatus('offline'); }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalOf = (c: Comanda) => (c.items || []).reduce((s: number, it: any) => s + (it.unit_price || 0) * (it.qty || 1), 0);

  const charge = async (c: Comanda) => {
    const total = totalOf(c);
    if (!confirm(`Cobrar ${c.folio} por $${total.toFixed(2)} y marcar entregada?`)) return;
    try {
      await api.setStatus(c.id, 'entregada');
      setMsg(`${c.folio} cobrada $${total.toFixed(2)}`);
      load();
    } catch (e: any) { setMsg(e?.message || 'Error'); }
  };

  const changeStatus = async (id: number, st: string) => {
    try { await api.setStatus(id, st); load(); } catch (e: any) { setMsg(e?.message || 'Error'); }
  };

  return (
    <div className="min-h-screen bg-cream">
      <Header cfg={cfg} status={status} onDisconnect={onDisconnect} />
      {msg && <div className="mx-4 mt-2 p-2 bg-orange-100 text-orange-800 rounded" onClick={() => setMsg('')}>{msg}</div>}
      <div className="p-4 space-y-4">
        <div className="card">
          <h2 className="font-bold mb-2">Dashboard</h2>
          <p className="text-sm">Comandas activas: {comandas.length}</p>
          <p className="text-sm">Mesas: {tables.length}</p>
        </div>

        <div className="card">
          <h2 className="font-bold mb-2">Comandas</h2>
          {comandas.length === 0 && <p className="text-gray-500 text-sm">Sin comandas activas</p>}
          {comandas.map(c => (
            <div key={c.id} className="border-b py-2 text-sm">
              <div className="flex justify-between">
                <span className="font-medium">{c.folio}</span>
                <span className="text-gray-600">{c.table_name || c.table}</span>
              </div>
              <div className="text-gray-600">{c.waiter} · {c.status}</div>
              <div className="text-xs text-gray-500">{(c.items || []).map((it: any) => `${it.qty}x ${it.name}`).join(', ')}</div>
              <div className="flex gap-2 mt-2">
                <button onClick={() => changeStatus(c.id, 'en_preparacion')} className="btn btn-secondary text-xs">En prep.</button>
                <button onClick={() => changeStatus(c.id, 'lista')} className="btn btn-secondary text-xs">Lista</button>
                <button onClick={() => charge(c)} className="btn btn-primary text-xs">Cobrar (${totalOf(c).toFixed(2)})</button>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h2 className="font-bold mb-2">Mesas</h2>
          <div className="flex flex-wrap gap-2">
            {tables.map(t => <span key={t.id} className="px-3 py-1 bg-gray-200 rounded-full text-sm">{t.name}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

function Header({ cfg, status, onDisconnect }: any) {
  return (
    <div className="bg-[#C2410C] text-white p-4 flex justify-between items-center">
      <div><div className="font-bold">Snack Movil · Principal</div><div className="text-xs">{cfg.name}</div></div>
      <div className="flex items-center gap-3">
        <span className={`w-3 h-3 rounded-full ${status === 'online' ? 'bg-green-400' : 'bg-red-400'}`}></span>
        <button onClick={onDisconnect} className="text-xs underline">Desconectar</button>
      </div>
    </div>
  );
}