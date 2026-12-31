import { registerPlugin } from '@capacitor/core';

export interface SnackServerPlugin {
  startServer(options: { port: number; token: string }): Promise<{ ok: boolean; ip: string; port: number }>;
  stopServer(): Promise<{ ok: boolean }>;
  getLocalIp(): Promise<{ ip: string }>;
}

/** Servidor TCP local que corre en el dispositivo de la Caja (solo Android nativo). */
export const SnackServer = registerPlugin<SnackServerPlugin>('SnackServer');
