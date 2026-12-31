import { useState } from 'react';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';
import type { ConnectionConfig, QRPayload, Role } from '../types';

export function Onboarding({ onConnect }: { onConnect: (cfg: ConnectionConfig) => Promise<void> }) {
  const [scanned, setScanned] = useState<QRPayload | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('mesero');
  const [token, setToken] = useState('1208');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const scan = async () => {
    setError('');
    try {
      const perm = await BarcodeScanner.requestPermissions();
      if (perm.camera !== 'granted') { setError('Permiso de cámara denegado'); return; }
      const res = await BarcodeScanner.scan({ formats: [BarcodeFormat.QrCode] });
      const barcode = res.barcodes?.[0];
      if (!barcode?.rawValue) { setError('No se detectó QR'); return; }
      const data = JSON.parse(barcode.rawValue) as QRPayload;
      if (data.app !== 'SnackPro') { setError('QR no válido (app != SnackPro)'); return; }
      setScanned(data);
      setToken(data.token || '1208');
    } catch (e: any) {
      setError(e?.message || 'Error al escanear');
    }
  };

  const connect = async () => {
    if (!scanned) return;
    if (!name.trim()) { setError('Ingresa tu nombre'); return; }
    setBusy(true); setError('');
    try {
      const cfg: ConnectionConfig = {
        ip: scanned.ip,
        port: scanned.port || 5510,
        token,
        role,
        name: name.trim(),
      };
      // register_device
      const mod = await import('../lib/api');
      const api = new mod.Api(cfg);
      try {
        const rd = await api.registerDevice(cfg.name);
        if (rd?.waiter?.id) cfg.waiterId = rd.waiter.id;
        if (rd?.user?.id) cfg.userId = rd.user.id;
      } catch { /* continue */ }
      // login
      const lg = await api.login(cfg.name);
      if (lg?.user?.id) cfg.userId = lg.user.id;
      cfg.menuVersion = lg?.menu_version;
      await onConnect(cfg);
    } catch (e: any) {
      setError(e?.message || 'No se pudo conectar');
    } finally {
      setBusy(false);
    }
  };

  if (!scanned) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-cream">
        <h1 className="text-3xl font-bold text-[#C2410C] mb-6">Snack Movil</h1>
        <button onClick={scan} className="btn btn-primary text-lg px-8 py-4">Escanear QR del POS</button>
        {error && <p className="text-red-600 mt-4">{error}</p>}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-cream">
      <h1 className="text-2xl font-bold text-[#C2410C] mb-4">Conectar</h1>
      <div className="card w-full max-w-md space-y-4">
        <p className="text-sm text-gray-600">IP: {scanned.ip}  Puerto: {scanned.port}</p>
        <input className="w-full border rounded-lg px-3 py-2" placeholder="Tu nombre" value={name} onChange={e => setName(e.target.value)} />
        <select className="w-full border rounded-lg px-3 py-2" value={role} onChange={e => setRole(e.target.value as Role)}>
          <option value="mesero">Mesero</option>
          <option value="cocina">Cocina</option>
          <option value="principal">Principal (caja)</option>
        </select>
        <input className="w-full border rounded-lg px-3 py-2" placeholder="Token" value={token} onChange={e => setToken(e.target.value)} />
        <div className="flex gap-2">
          <button onClick={connect} disabled={busy} className="btn btn-primary flex-1">{busy ? 'Conectando...' : 'Conectar'}</button>
          <button onClick={() => setScanned(null)} className="btn btn-secondary">Re-escanear</button>
        </div>
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </div>
    </div>
  );
}