import { TcpSocket } from '@deedarb/capacitor-tcp-socket';

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export async function tcpRequest(ip: string, port: number, payload: any, timeoutSec = 10): Promise<any> {
  const { client } = await TcpSocket.connect({ ipAddress: ip, port, timeout: timeoutSec });
  try {
    const json = JSON.stringify(payload) + '\n';
    await TcpSocket.send({ client, data: utf8ToBase64(json), timeout: timeoutSec });
    // read until newline
    const chunks: Uint8Array[] = [];
    let total = 0;
    let found = false;
    const deadline = Date.now() + timeoutSec * 1000;
    while (!found && Date.now() < deadline) {
      const remaining = Math.max(1, deadline - Date.now());
      const r = await TcpSocket.read({ client, expectLen: 65536, timeout: Math.min(remaining / 1000, 10) });
      if (!r.result) {
        // peer closed or nothing
        if (chunks.length === 0) break;
        // try break
        break;
      }
      const bytes = Uint8Array.from(atob(r.result), c => c.charCodeAt(0));
      chunks.push(bytes);
      total += bytes.length;
      // check newline
      let buf = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) { buf.set(c, off); off += c.length; }
      for (let i = 0; i < buf.length; i++) {
        if (buf[i] === 0x0a) { found = true; buf = buf.slice(0, i); break; }
      }
      if (found) {
        const text = new TextDecoder().decode(buf);
        const obj = JSON.parse(text);
        return obj;
      }
    }
    // if not found but have data, try parse
    if (chunks.length > 0) {
      const buf = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) { buf.set(c, off); off += c.length; }
      const text = new TextDecoder().decode(buf).trim();
      if (text) return JSON.parse(text);
    }
    throw new Error('Sin respuesta del POS');
  } finally {
    try { await TcpSocket.disconnect({ client }); } catch { /* ignore */ }
  }
}