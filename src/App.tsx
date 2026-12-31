import { useEffect, useState } from 'react';
import { loadConn, saveConn, clearConn } from './lib/prefs';
import type { ConnectionConfig } from './types';
import { Onboarding } from './screens/Onboarding';
import { Mesero } from './screens/Mesero';
import { Cocina } from './screens/Cocina';
import { Principal } from './screens/Principal';

export default function App() {
  const [cfg, setCfg] = useState<ConnectionConfig | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadConn().then(c => { setCfg(c); setLoaded(true); });
  }, []);

  if (!loaded) return <div className="flex items-center justify-center h-screen bg-cream text-orange-800">Cargando...</div>;

  if (!cfg) return <Onboarding onConnect={async (c) => { await saveConn(c); setCfg(c); }} />;

  const onDisconnect = async () => { await clearConn(); setCfg(null); };

  if (cfg.role === 'mesero') return <Mesero cfg={cfg} onDisconnect={onDisconnect} />;
  if (cfg.role === 'cocina') return <Cocina cfg={cfg} onDisconnect={onDisconnect} />;
  return <Principal cfg={cfg} onDisconnect={onDisconnect} />;
}