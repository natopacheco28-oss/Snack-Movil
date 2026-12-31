import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { clearSession, getSession, saveSession } from './lib/auth';
import { clearConn, loadConn, saveConn } from './lib/prefs';
import { SnackServer } from './lib/server';
import { tcpRequest } from './lib/tcp';
import { DEFAULT_PORT, DEFAULT_TOKEN } from './types';
import type { ConnectionConfig, Session } from './types';
import { Login } from './screens/Login';
import { PairingScan } from './screens/PairingScan';
import { Mesero } from './screens/Mesero';
import { Cocina } from './screens/Cocina';
import { Principal } from './screens/Principal';

/** Inicia el servidor local en la Caja y devuelve la configuración para usar la app contra sí misma. */
async function startCajaServer(): Promise<ConnectionConfig> {
  let ip = '';
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await SnackServer.startServer({ port: DEFAULT_PORT, token: DEFAULT_TOKEN });
      if (res?.ok) ip = res.ip || '';
    } catch { /* se mostrará como sin red */ }
  }
  // Esperar a que el servidor TCP responda en localhost.
  for (let i = 0; i < 20; i++) {
    try {
      await tcpRequest('127.0.0.1', DEFAULT_PORT, { action: 'ping', token: DEFAULT_TOKEN, role: 'principal' }, 1);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  return {
    ip: '127.0.0.1',
    port: DEFAULT_PORT,
    token: DEFAULT_TOKEN,
    role: 'principal',
    name: 'Caja',
    serverIp: ip,
  };
}

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [cfg, setCfg] = useState<ConnectionConfig | null>(null);
  const [pairing, setPairing] = useState(false);
  const [booting, setBooting] = useState('');

  useEffect(() => {
    (async () => {
      const s = getSession();
      if (s) {
        setSession(s);
        if (s.role === 'principal') {
          setBooting('Iniciando Caja...');
          const c = await startCajaServer();
          await saveConn(c);
          setCfg(c);
        } else {
          const c = await loadConn();
          if (c && c.role === s.role && c.ip) setCfg(c);
          else { clearSession(); setSession(null); }
        }
      }
      setBooting('');
      setLoaded(true);
    })();
  }, []);

  const onLogin = useCallback(async (s: Session) => {
    setSession(s);
    saveSession(s);
    if (s.role === 'principal') {
      setBooting('Iniciando Caja...');
      const c = await startCajaServer();
      await saveConn(c);
      setCfg(c);
      setBooting('');
    } else {
      setPairing(true);
    }
  }, []);

  const onPaired = useCallback(async (c: ConnectionConfig) => {
    await saveConn(c);
    setCfg(c);
    setPairing(false);
  }, []);

  const onLogout = useCallback(async () => {
    const wasCaja = session?.role === 'principal';
    clearSession();
    await clearConn();
    setSession(null);
    setCfg(null);
    setPairing(false);
    if (wasCaja && Capacitor.isNativePlatform()) {
      try { await SnackServer.stopServer(); } catch { /* ignore */ }
    }
  }, [session]);

  if (!loaded || booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream text-[#C2410C] font-semibold">
        {booting || 'Cargando...'}
      </div>
    );
  }

  if (!session) return <Login onLogin={(s) => { void onLogin(s); }} />;

  if (session.role !== 'principal') {
    if (pairing || !cfg) {
      return (
        <PairingScan
          role={session.role}
          onDone={(c) => { void onPaired(c); }}
          onBack={() => { clearSession(); setSession(null); setPairing(false); }}
        />
      );
    }
    if (session.role === 'mesero') return <Mesero cfg={cfg} onLogout={() => { void onLogout(); }} />;
    return <Cocina cfg={cfg} onLogout={() => { void onLogout(); }} />;
  }

  return (
    <Principal
      cfg={cfg ?? { ip: '127.0.0.1', port: DEFAULT_PORT, token: DEFAULT_TOKEN, role: 'principal', name: 'Caja' }}
      serverIp={cfg?.serverIp || ''}
      onLogout={() => { void onLogout(); }}
    />
  );
}
