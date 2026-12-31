import type { Role, Session } from '../types';

const SESSION_KEY = 'snack_session';

/** Credenciales fijas de Caja. */
const CAJA_USER = 'nato';
const CAJA_PASS = '1208';

export function loginCaja(username: string, password: string): Session | null {
  if (username.trim().toLowerCase() === CAJA_USER && password === CAJA_PASS) {
    return { role: 'principal', name: 'Caja' };
  }
  return null;
}

export function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    if (!s || !s.role) return null;
    return s;
  } catch {
    return null;
  }
}

export function saveSession(s: Session) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
}

export function roleLabel(role: Role): string {
  if (role === 'principal') return 'Caja';
  if (role === 'mesero') return 'Mesero';
  return 'Cocina';
}
