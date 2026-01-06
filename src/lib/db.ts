import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.join(process.cwd(), 'shopee.db');
const db = new Database(dbPath);

// Initialize database tables
export function initDatabase() {
  // Drop and recreate orders table to remove UNIQUE constraint
  try {
    // Check if table exists
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='orders'").all();
    
    if (tables.length > 0) {
      // Check if tracking_code has UNIQUE constraint
      const createTableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'").get() as any;
      
      if (createTableSql && createTableSql.sql && createTableSql.sql.includes('UNIQUE')) {
        console.log('🔄 Migrating database: removing UNIQUE constraint...');
        
        // Backup all data
        db.exec(`CREATE TABLE orders_backup AS SELECT * FROM orders`);
        db.exec(`CREATE TABLE videos_backup AS SELECT * FROM videos`);
        
        // Drop tables
        db.exec(`DROP TABLE IF EXISTS videos`);
        db.exec(`DROP TABLE IF EXISTS orders`);
        
        // Recreate orders table without UNIQUE
        db.exec(`
          CREATE TABLE orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tracking_code TEXT NOT NULL,
            order_info TEXT,
            customer_name TEXT,
            phone TEXT,
            address TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )
        `);
        
        // Recreate videos table
        db.exec(`
          CREATE TABLE videos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            video_path TEXT NOT NULL,
            file_name TEXT NOT NULL,
            file_size INTEGER,
            duration INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
          )
        `);
        
        // Restore data
        db.exec(`INSERT INTO orders SELECT * FROM orders_backup`);
        db.exec(`INSERT INTO videos SELECT * FROM videos_backup`);
        
        // Clean up
        db.exec(`DROP TABLE orders_backup`);
        db.exec(`DROP TABLE videos_backup`);
        
        console.log('✅ Migration completed successfully!');
      }
    }
  } catch (e) {
    console.log('Migration not needed or table does not exist yet');
  }

  // Orders table
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_code TEXT NOT NULL,
      order_info TEXT,
      customer_name TEXT,
      phone TEXT,
      address TEXT,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL
    )
  `);

  // Videos table
  db.exec(`
    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      video_path TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_size INTEGER,
      duration INTEGER,
      created_at DATETIME NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    )
  `);

  // Create indexes for better performance
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_orders_tracking_code ON orders(tracking_code);
    CREATE INDEX IF NOT EXISTS idx_videos_order_id ON videos(order_id);
  `);
}

// Initialize database on module load
initDatabase();

export default db;
