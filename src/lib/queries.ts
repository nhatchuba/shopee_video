import db from './db';

export interface Order {
  id: number;
  tracking_code: string;
  order_info: string | null;
  customer_name: string | null;
  phone: string | null;
  address: string | null;
  created_at: string;
  updated_at: string;
}

export interface Video {
  id: number;
  order_id: number;
  video_path: string;
  file_name: string;
  file_size: number | null;
  duration: number | null;
  created_at: string;
}

export interface OrderWithVideo extends Order {
  video_count: number;
  latest_video?: string;
}

// Orders queries
export const getOrders = () => {
  const stmt = db.prepare(`
    SELECT 
      o.*,
      COUNT(v.id) as video_count,
      MAX(v.video_path) as latest_video
    FROM orders o
    LEFT JOIN videos v ON o.id = v.order_id
    GROUP BY o.id
    ORDER BY o.created_at DESC
  `);
  return stmt.all() as OrderWithVideo[];
};

export const getOrderByTrackingCode = (trackingCode: string) => {
  const stmt = db.prepare('SELECT * FROM orders WHERE tracking_code = ? ORDER BY created_at DESC LIMIT 1');
  return stmt.get(trackingCode) as Order | undefined;
};

export const createOrder = (data: {
  tracking_code: string;
  order_info?: string;
  customer_name?: string;
  phone?: string;
  address?: string;
  created_at?: string; // Allow explicit timestamp
}) => {
  // Format local time as YYYY-MM-DD HH:MM:SS
  const now = data.created_at || (() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  })();
  
  const stmt = db.prepare(`
    INSERT INTO orders (tracking_code, order_info, customer_name, phone, address, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.tracking_code,
    data.order_info || null,
    data.customer_name || null,
    data.phone || null,
    data.address || null,
    now,
    now
  );
  return result.lastInsertRowid;
};

export const updateOrder = (id: number, data: Partial<Omit<Order, 'id' | 'created_at'>>) => {
  const fields = Object.keys(data).map(key => `${key} = ?`).join(', ');
  const values = Object.values(data);
  
  // Format local time as YYYY-MM-DD HH:MM:SS
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  const now = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  
  const stmt = db.prepare(`
    UPDATE orders 
    SET ${fields}, updated_at = ? 
    WHERE id = ?
  `);
  return stmt.run(...values, now, id);
};

export const deleteOrder = (id: number) => {
  const stmt = db.prepare('DELETE FROM orders WHERE id = ?');
  return stmt.run(id);
};

// Videos queries
export const getVideosByOrderId = (orderId: number) => {
  const stmt = db.prepare('SELECT * FROM videos WHERE order_id = ? ORDER BY created_at DESC');
  return stmt.all(orderId) as Video[];
};

export const createVideo = (data: {
  order_id: number;
  video_path: string;
  file_name: string;
  file_size?: number;
  duration?: number;
  created_at?: string; // Allow explicit timestamp
}) => {
  // Format local time as YYYY-MM-DD HH:MM:SS
  const now = data.created_at || (() => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  })();
  
  const stmt = db.prepare(`
    INSERT INTO videos (order_id, video_path, file_name, file_size, duration, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.order_id,
    data.video_path,
    data.file_name,
    data.file_size || null,
    data.duration || null,
    now
  );
  return result.lastInsertRowid;
};

export const deleteVideo = (id: number) => {
  const stmt = db.prepare('DELETE FROM videos WHERE id = ?');
  return stmt.run(id);
};

export const searchOrders = (query: string) => {
  const stmt = db.prepare(`
    SELECT 
      o.*,
      COUNT(v.id) as video_count,
      MAX(v.video_path) as latest_video
    FROM orders o
    LEFT JOIN videos v ON o.id = v.order_id
    WHERE o.tracking_code LIKE ? 
       OR o.customer_name LIKE ?
       OR o.phone LIKE ?
    GROUP BY o.id
    ORDER BY o.created_at DESC
  `);
  const searchPattern = `%${query}%`;
  return stmt.all(searchPattern, searchPattern, searchPattern) as OrderWithVideo[];
};
