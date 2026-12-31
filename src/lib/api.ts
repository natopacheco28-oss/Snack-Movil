import { tcpRequest } from './tcp';
import type { ConnectionConfig } from '../types';

export interface ProductInput {
  id?: number;
  name: string;
  price: number;
  category: string;
}

export class Api {
  cfg: ConnectionConfig;
  constructor(cfg: ConnectionConfig) { this.cfg = cfg; }

  base(extra: any = {}) {
    return { token: this.cfg.token, role: this.cfg.role, ...extra };
  }

  async ping() { return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'ping' })); }
  async registerDevice(name: string, pin?: string) {
    const p: any = this.base({ action: 'register_device', waiter: name });
    if (pin) p.pin = pin;
    return tcpRequest(this.cfg.ip, this.cfg.port, p);
  }
  async login(name: string, pin?: string) {
    const p: any = this.base({ action: 'login', user: name });
    if (pin) p.pin = pin;
    return tcpRequest(this.cfg.ip, this.cfg.port, p);
  }
  async menu() { return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'menu' })); }
  async tables() { return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'tables' })); }
  async sync(menuVersion?: string) {
    const p: any = this.base({ action: 'sync' });
    if (menuVersion) p.menu_version = menuVersion;
    return tcpRequest(this.cfg.ip, this.cfg.port, p);
  }
  async comandas(opts: { status?: string; sinceId?: number; excludeDelivered?: boolean } = {}) {
    const p: any = this.base({ action: 'comandas' });
    if (opts.status) p.status = opts.status;
    if (opts.sinceId !== undefined) p.since_id = opts.sinceId;
    if (opts.excludeDelivered) p.exclude_delivered = true;
    return tcpRequest(this.cfg.ip, this.cfg.port, p);
  }
  async newComanda(payload: any) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'new_comanda', ...payload }));
  }
  async setStatus(id: number, status: string) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'set_status', id, status }));
  }
  async image(productId: number, size = 256) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'image', product_id: productId, size }));
  }
  async images(productIds: number[], size = 256) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'images', product_ids: productIds, size }));
  }
  async addTable(name: string, seats = 4) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'add_table', name, seats }));
  }
  async saveTable(table: { id?: number; name: string; seats?: number; active?: boolean }) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'save_table', ...table }));
  }
  async deleteTable(id: number) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'delete_table', id }));
  }
  async saveProduct(product: ProductInput) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'save_product', ...product }));
  }
  async deleteProduct(id: number) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'delete_product', id }));
  }
  async waiters() { return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'waiters' })); }
  async userStatus(userId: number) {
    return tcpRequest(this.cfg.ip, this.cfg.port, this.base({ action: 'user_status', user_id: userId }));
  }
}
