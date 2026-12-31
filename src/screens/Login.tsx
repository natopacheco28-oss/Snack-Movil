import { useState, type FormEvent } from 'react';
import { loginCaja } from '../lib/auth';
import type { Role, Session } from '../types';

const ROLES: { role: Role; label: string; icon: string }[] = [
  { role: 'principal', label: 'Caja', icon: '💰' },
  { role: 'mesero', label: 'Mesero', icon: '🍽️' },
  { role: 'cocina', label: 'Cocina', icon: '👨‍🍳' },
];

export function Login({ onLogin }: { onLogin: (s: Session) => void }) {
  const [role, setRole] = useState<Role>('principal');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    setError('');
    if (role === 'principal') {
      if (!username.trim() || !password) { setError('Escribe tu usuario y contraseña.'); return; }
      const s = loginCaja(username, password);
      if (!s) { setError('Usuario o contraseña incorrectos.'); return; }
      onLogin(s);
      return;
    }
    onLogin({ role, name: role === 'mesero' ? 'Mesero' : 'Cocina' });
  };

  const pick = (r: Role) => { setRole(r); setError(''); };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-cream">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-5">
          <div className="w-20 h-20 rounded-2xl bg-[#C2410C] flex items-center justify-center text-4xl shadow-lg shadow-orange-900/20">
            🍔
          </div>
          <h1 className="text-3xl font-extrabold text-[#7c2d12] mt-3 tracking-tight">Snack Movil</h1>
          <p className="text-sm font-medium text-[#a1745f]">Punto de venta · Acceso al sistema</p>
        </div>

        <form onSubmit={submit} className="bg-white/95 rounded-3xl shadow-2xl shadow-black/15 border border-white/60 p-6 space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">¿Qué rol quieres usar?</p>
            <div className="grid grid-cols-3 gap-2">
              {ROLES.map((r) => (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => pick(r.role)}
                  className={`flex flex-col items-center gap-1 rounded-2xl border-2 py-3 px-1 transition ${
                    role === r.role
                      ? 'border-[#C2410C] bg-orange-50 text-[#9a3412]'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span className="text-2xl">{r.icon}</span>
                  <span className="text-sm font-bold">{r.label}</span>
                </button>
              ))}
            </div>
          </div>

          {role === 'principal' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Usuario</label>
                <input
                  className="w-full border border-gray-300 rounded-xl px-3 py-2.5 text-base outline-none focus:border-[#C2410C]"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Usuario"
                  autoCapitalize="none"
                  autoCorrect="off"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Contraseña</label>
                <div className="flex gap-2">
                  <input
                    className="flex-1 border border-gray-300 rounded-xl px-3 py-2.5 text-base outline-none focus:border-[#C2410C]"
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Contraseña"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="px-3 rounded-xl bg-gray-100 text-sm font-medium text-gray-700"
                  >
                    {showPass ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {role !== 'principal' && (
            <p className="text-sm text-gray-600 bg-orange-50 border border-orange-100 rounded-xl p-3">
              No necesita usuario ni contraseña. Al continuar se abrirá la cámara para escanear el código QR de la Caja.
            </p>
          )}

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}

          <button type="submit" className="btn btn-primary w-full py-3 text-base font-bold">
            {role === 'principal' ? 'Entrar' : 'Continuar'}
          </button>

          <p className="text-center text-xs text-gray-400">Sistema de gestión para snack bars</p>
        </form>
      </div>
    </div>
  );
}
