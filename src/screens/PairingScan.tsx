import { useEffect, useRef, useState } from 'react';
import { startQRScanner, stopQRScanner, openCameraSettings } from '../lib/qrScanner';
import { tcpRequest } from '../lib/tcp';
import { Api } from '../lib/api';
import { DEFAULT_PORT, DEFAULT_TOKEN } from '../types';
import type { ConnectionConfig, Role } from '../types';

interface ParsedQR { ip: string; port: number; token: string }

function parseQR(raw: string): ParsedQR | null {
  let data: any;
  try { data = JSON.parse(raw); } catch { data = null; }
  if (!data || typeof data !== 'object') return null;
  const ip = typeof data.ip === 'string' ? data.ip.trim() : '';
  if (!ip) return null;
  if (data.app && data.app !== 'SnackPro') return null;
  const port = data.port ? Number(data.port) : DEFAULT_PORT;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { ip, port, token: data.token ? String(data.token) : DEFAULT_TOKEN };
}

function isValidIp(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

export function PairingScan({ role, onDone, onBack }: {
  role: Role;
  onDone: (cfg: ConnectionConfig) => void;
  onBack: () => void;
}) {
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [permDenied, setPermDenied] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [pending, setPending] = useState<ParsedQR | null>(null);
  const [deviceName, setDeviceName] = useState(role === 'mesero' ? 'Mesero' : 'Cocina');
  const [manualIp, setManualIp] = useState('');
  const [manualPort, setManualPort] = useState(String(DEFAULT_PORT));
  const [busy, setBusy] = useState(false);
  const autoStarted = useRef(false);

  const startScan = async () => {
    setScanError('');
    setPermDenied(false);
    setStatusMsg('');
    setScanning(true);
    await startQRScanner(
      (value) => {
        setScanning(false);
        const parsed = parseQR(value);
        if (!parsed) {
          setScanError('Código QR no válido. Escanea el código que muestra la Caja en Snack Movil.');
          return;
        }
        setPending(parsed);
        setDeviceName(role === 'mesero' ? 'Mesero' : 'Cocina');
      },
      (message) => {
        setScanning(false);
        if (/permiso/i.test(message)) setPermDenied(true);
        setScanError(message);
      },
    );
  };

  const cancelScan = async () => {
    setScanning(false);
    try { await stopQRScanner(); } catch { /* ignore */ }
  };

  useEffect(() => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    const t = setTimeout(() => { void startScan(); }, 450);
    return () => { clearTimeout(t); stopQRScanner().catch(() => { }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => { stopQRScanner().catch(() => { }); }, []);

  const connectManually = () => {
    setScanError('');
    const ip = manualIp.trim();
    const port = Number(manualPort.trim() || String(DEFAULT_PORT));
    if (!isValidIp(ip)) { setScanError('Ingresa una IP válida. Ejemplo: 192.168.1.20'); return; }
    if (!Number.isInteger(port) || port < 1 || port > 65535) { setScanError('Ingresa un puerto válido.'); return; }
    setPending({ ip, port, token: DEFAULT_TOKEN });
  };

  const confirmConnect = async () => {
    if (!pending || busy) return;
    const name = deviceName.trim() || (role === 'mesero' ? 'Mesero' : 'Cocina');
    setBusy(true);
    setStatusMsg(`Conectando con la Caja en ${pending.ip}:${pending.port}...`);
    setScanError('');
    try {
      await tcpRequest(pending.ip, pending.port, { action: 'ping', token: pending.token, role }, 6);
      await tcpRequest(pending.ip, pending.port, { action: 'register_device', token: pending.token, role, waiter: name }, 6);
      const cfg: ConnectionConfig = { ip: pending.ip, port: pending.port, token: pending.token, role, name };
      const api = new Api(cfg);
      const lg = await api.login(name);
      if (lg?.user?.id) cfg.userId = lg.user.id;
      if (lg?.user?.role) cfg.role = role;
      cfg.menuVersion = lg?.menu_version;
      onDone(cfg);
    } catch {
      setStatusMsg('');
      setScanError(`No se pudo conectar con la Caja en ${pending.ip}:${pending.port}. Verifica que ambos equipos estén en la misma red Wi-Fi y que la Caja tenga la app abierta.`);
      setPending(null);
      setBusy(false);
    }
  };

  if (pending) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5 bg-cream">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-6 text-center space-y-4">
          <h1 className="text-xl font-extrabold text-[#7c2d12]">Nombre del dispositivo</h1>
          <p className="text-sm text-gray-500">Se mostrará en las comandas.</p>
          <input
            className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-center text-base outline-none focus:border-[#C2410C]"
            placeholder={role === 'mesero' ? 'Ej. Mesero Juan' : 'Ej. Cocina'}
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            autoFocus
          />
          <p className="text-xs text-gray-500">Caja: {pending.ip}:{pending.port}</p>
          {statusMsg && !scanError && <p className="text-sm text-[#C2410C] font-medium">{statusMsg}</p>}
          {scanError && <p className="text-sm text-red-600 font-medium">{scanError}</p>}
          <div className="flex flex-col gap-2">
            <button onClick={confirmConnect} disabled={busy} className="btn btn-primary w-full py-3 font-bold">
              {busy ? 'Conectando...' : 'Continuar'}
            </button>
            <button onClick={() => { setPending(null); setStatusMsg(''); setScanError(''); void startScan(); }} disabled={busy} className="btn btn-secondary w-full">
              Volver a escanear
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-cream">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-6 text-center space-y-3">
        <h1 className="text-xl font-extrabold text-[#7c2d12]">Vincular con la Caja</h1>
        <p className="text-sm text-gray-500">Escanea el código QR que muestra la Caja en Snack Movil.</p>
        {!scanning && (
          <>
            <div className="text-5xl pt-2">📷</div>
            <p className="text-sm text-gray-500">Apunta la cámara al QR de la Caja para vincular este dispositivo.</p>
            <button onClick={() => void startScan()} className="btn btn-primary w-full py-3 font-bold">Escanear QR</button>
            {scanError && <p className="text-sm text-red-600 font-medium">{scanError}</p>}
            {permDenied && (
              <button onClick={() => void openCameraSettings()} className="btn btn-secondary text-sm">Abrir ajustes de cámara</button>
            )}

            <div className="text-left space-y-2 pt-3 border-t border-gray-100">
              <label className="block text-xs font-semibold text-gray-600">O escribe la dirección de la Caja</label>
              <div className="flex gap-2">
                <input
                  className="flex-[2] min-w-0 border border-gray-300 rounded-xl px-3 py-2 text-base outline-none focus:border-[#C2410C]"
                  placeholder="IP (ej. 192.168.1.20)"
                  inputMode="decimal"
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value.replace(/[^0-9.]/g, ''))}
                />
                <input
                  className="flex-1 min-w-0 border border-gray-300 rounded-xl px-3 py-2 text-base outline-none focus:border-[#C2410C]"
                  placeholder="Puerto"
                  inputMode="numeric"
                  value={manualPort}
                  onChange={(e) => setManualPort(e.target.value.replace(/[^0-9]/g, ''))}
                />
              </div>
              <button onClick={connectManually} className="btn btn-secondary w-full">Conectar por IP</button>
            </div>
          </>
        )}
        <button onClick={() => { void cancelScan(); onBack(); }} className="w-full text-sm font-medium text-gray-500 py-2">
          Volver al inicio
        </button>
      </div>

      {scanning && (
        <div className="barcode-scanner-modal">
          <h2 className="text-xl font-bold">Escaneando código QR</h2>
          <p className="text-sm mt-2">Apunta la cámara al código QR que muestra la Caja.</p>
          <div className="scan-frame mt-6" />
          <p className="text-sm mt-4">Cámara activa</p>
          <button onClick={() => void cancelScan()} className="mt-6 px-5 py-2.5 rounded-xl border border-white/40 bg-white/15 text-white font-medium">
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}
