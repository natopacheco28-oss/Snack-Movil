export type Role = 'principal' | 'mesero' | 'cocina';

export interface Session {
  role: Role;
  name: string;
}

export interface ConnectionConfig {
  ip: string;
  port: number;
  token: string;
  role: Role;
  name: string;
  waiterId?: number;
  userId?: number;
  menuVersion?: string;
  /** IP de la LAN que comparte la Caja (solo rol principal). */
  serverIp?: string;
}

export interface Product {
  id: number;
  name: string;
  price: number;
  category: string;
  categoryId?: number;
  imageAvailable?: boolean;
  imageId?: string;
  imageBase64?: string;
}

export interface Table {
  id: number;
  name: string;
  seats?: number;
  active?: boolean;
}

export interface CartItem {
  product: Product;
  qty: number;
  note: string;
}

export interface ComandaItem {
  product_id?: number;
  name: string;
  qty: number;
  unit_price: number;
  note?: string;
}

export interface Comanda {
  id: number;
  folio: string;
  table_name?: string;
  table?: string;
  waiter?: string;
  waiter_id?: number;
  status: string;
  status_label?: string;
  items?: any[];
  items_text?: string;
  note?: string;
  created_at?: string;
  created_by_id?: number;
  created_by_role?: string;
  [k: string]: any;
}

export interface QRPayload {
  ip: string;
  port?: number;
  token?: string;
  app?: string;
}

export const DEFAULT_PORT = 5510;
export const DEFAULT_TOKEN = '1208';
