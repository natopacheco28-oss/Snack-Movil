import { Preferences } from '@capacitor/preferences';
import type { ConnectionConfig } from '../types';

const KEY = 'snack_conn';

export async function saveConn(cfg: ConnectionConfig) {
  await Preferences.set({ key: KEY, value: JSON.stringify(cfg) });
}

export async function loadConn(): Promise<ConnectionConfig | null> {
  const { value } = await Preferences.get({ key: KEY });
  if (!value) return null;
  try { return JSON.parse(value) as ConnectionConfig; } catch { return null; }
}

export async function clearConn() {
  await Preferences.remove({ key: KEY });
}
