const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

class SQLiteManager {
  constructor() {
    this.db = null;
    this.dbPath = null;
  }

  /**
   * Veritabanını başlat
   */
  initialize() {
    try {
      const userDataPath = app.getPath('userData');
      const dbDir = path.join(userDataPath, 'database');

      // Klasör yoksa oluştur
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
      }

      this.dbPath = path.join(dbDir, 'exfin-cache.db');
      console.log('SQLite DB Path:', this.dbPath);

      // Veritabanı bağlantısı aç
      this.db = new Database(this.dbPath, {
        verbose: console.log,
        fileMustExist: false,
      });

      // WAL modunu aktifleştir (performans)
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = NORMAL');
      this.db.pragma('temp_store = MEMORY');
      this.db.pragma('mmap_size = 30000000000');

      // Tabloları oluştur
      this.createTables();

      console.log('SQLite initialized successfully');
      return true;
    } catch (error) {
      console.error('SQLite initialization error:', error);
      return false;
    }
  }

  /**
   * Cache tablolarını oluştur
   */
  createTables() {
    // Metadata tablosu - sync bilgileri
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sync_metadata (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        connection_name TEXT NOT NULL,
        table_name TEXT NOT NULL,
        last_sync_timestamp TEXT,
        last_sync_checksum TEXT,
        record_count INTEGER DEFAULT 0,
        status TEXT DEFAULT 'idle',
        error_message TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now')),
        UNIQUE(connection_name, table_name)
      );
    `);

    // Delta log tablosu - değişiklik kaydı
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS delta_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        connection_name TEXT NOT NULL,
        table_name TEXT NOT NULL,
        operation TEXT NOT NULL, -- INSERT, UPDATE, DELETE
        record_id TEXT NOT NULL,
        old_checksum TEXT,
        new_checksum TEXT,
        sync_timestamp TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        INDEX idx_delta_conn_table (connection_name, table_name),
        INDEX idx_delta_timestamp (sync_timestamp)
      );
    `);

    // Conflict tablosu - çakışma yönetimi
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sync_conflicts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        connection_name TEXT NOT NULL,
        table_name TEXT NOT NULL,
        record_id TEXT NOT NULL,
        local_data TEXT,
        remote_data TEXT,
        conflict_type TEXT, -- UPDATE_CONFLICT, DELETE_CONFLICT
        resolution_strategy TEXT, -- REMOTE_WINS, LOCAL_WINS, MANUAL
        resolved INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        resolved_at TEXT
      );
    `);

    // Sync queue tablosu - senkronizasyon kuyruğu
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sync_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        connection_name TEXT NOT NULL,
        table_name TEXT NOT NULL,
        priority INTEGER DEFAULT 5, -- 1-10 (10 en yüksek)
        status TEXT DEFAULT 'pending', -- pending, processing, completed, failed
        retry_count INTEGER DEFAULT 0,
        max_retries INTEGER DEFAULT 3,
        error_message TEXT,
        scheduled_at TEXT,
        completed_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        INDEX idx_queue_status (status),
        INDEX idx_queue_priority (priority DESC)
      );
    `);

    // Cache settings tablosu
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cache_settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at TEXT DEFAULT (datetime('now'))
      );
    `);

    console.log('All cache tables created successfully');
  }

  /**
   * Dinamik cache tablosu oluştur (gerçek veri için)
   */
  createCacheTable(connectionName, tableName, columns) {
    const safeTableName = this.sanitizeTableName(connectionName, tableName);

    // Kolonları oluştur
    const columnDefs = columns
      .map((col) => `"${col.name}" ${this.mapSQLType(col.type)}`)
      .join(', ');

    const sql = `
      CREATE TABLE IF NOT EXISTS "${safeTableName}" (
        _cache_id INTEGER PRIMARY KEY AUTOINCREMENT,
        _sync_timestamp TEXT DEFAULT (datetime('now')),
        _checksum TEXT,
        _is_deleted INTEGER DEFAULT 0,
        ${columnDefs}
      );
    `;

    try {
      this.db.exec(sql);
      console.log(`Cache table created: ${safeTableName}`);
      return true;
    } catch (error) {
      console.error(`Failed to create cache table ${safeTableName}:`, error);
      return false;
    }
  }

  /**
   * SQL tip dönüştürme
   */
  mapSQLType(type) {
    const typeMap = {
      int: 'INTEGER',
      bigint: 'INTEGER',
      smallint: 'INTEGER',
      tinyint: 'INTEGER',
      decimal: 'REAL',
      numeric: 'REAL',
      float: 'REAL',
      real: 'REAL',
      varchar: 'TEXT',
      nvarchar: 'TEXT',
      char: 'TEXT',
      nchar: 'TEXT',
      text: 'TEXT',
      ntext: 'TEXT',
      datetime: 'TEXT',
      datetime2: 'TEXT',
      date: 'TEXT',
      time: 'TEXT',
      bit: 'INTEGER',
      uniqueidentifier: 'TEXT',
    };

    const normalizedType = type.toLowerCase();
    for (const [key, value] of Object.entries(typeMap)) {
      if (normalizedType.includes(key)) {
        return value;
      }
    }
    return 'TEXT'; // default
  }

  /**
   * Güvenli tablo adı oluştur
   */
  sanitizeTableName(connectionName, tableName) {
    return `cache_${connectionName}_${tableName}`
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .toLowerCase();
  }

  /**
   * Toplu veri ekleme (performanslı)
   */
  bulkInsert(connectionName, tableName, records, columns) {
    if (!records || records.length === 0) return 0;

    const safeTableName = this.sanitizeTableName(connectionName, tableName);
    const columnNames = columns.map((col) => `"${col.name}"`).join(', ');
    const placeholders = columns.map(() => '?').join(', ');

    const sql = `
      INSERT OR REPLACE INTO "${safeTableName}" 
      (${columnNames}, _sync_timestamp, _checksum) 
      VALUES (${placeholders}, datetime('now'), ?)
    `;

    const stmt = this.db.prepare(sql);

    // Transaction ile toplu insert (hızlı)
    const insertMany = this.db.transaction((records) => {
      for (const record of records) {
        const values = columns.map((col) => record[col.name]);
        const checksum = this.calculateChecksum(values);
        stmt.run([...values, checksum]);
      }
    });

    try {
      insertMany(records);
      return records.length;
    } catch (error) {
      console.error('Bulk insert error:', error);
      return 0;
    }
  }

  /**
   * Delta detection - değişenleri bul
   */
  detectChanges(connectionName, tableName, remoteRecords, primaryKey) {
    const safeTableName = this.sanitizeTableName(connectionName, tableName);

    const changes = {
      inserts: [],
      updates: [],
      deletes: [],
    };

    // Uzak kayıtların checksum map'i
    const remoteMap = new Map();
    remoteRecords.forEach((record) => {
      const checksum = this.calculateChecksum(Object.values(record));
      remoteMap.set(record[primaryKey], { record, checksum });
    });

    // Local kayıtları kontrol et
    const localRecords = this.db
      .prepare(`SELECT * FROM "${safeTableName}" WHERE _is_deleted = 0`)
      .all();

    const localMap = new Map();
    localRecords.forEach((record) => {
      localMap.set(record[primaryKey], record);
    });

    // Yeni veya güncellenmiş kayıtları bul
    remoteMap.forEach((remoteData, id) => {
      const localRecord = localMap.get(id);

      if (!localRecord) {
        // Yeni kayıt
        changes.inserts.push(remoteData.record);
      } else if (localRecord._checksum !== remoteData.checksum) {
        // Güncellenmiş kayıt
        changes.updates.push({
          id,
          old: localRecord,
          new: remoteData.record,
        });
      }

      localMap.delete(id); // İşlenenleri sil
    });

    // Silinen kayıtlar (remote'ta yok ama local'de var)
    localMap.forEach((record, id) => {
      changes.deletes.push({ id, record });
    });

    return changes;
  }

  /**
   * Checksum hesapla (değişiklik tespiti için)
   */
  calculateChecksum(values) {
    const crypto = require('crypto');
    const str = values.map((v) => (v === null ? 'NULL' : String(v))).join('|');
    return crypto.createHash('md5').update(str).digest('hex');
  }

  /**
   * Sync metadata güncelle
   */
  updateSyncMetadata(connectionName, tableName, recordCount, checksum) {
    const sql = `
      INSERT INTO sync_metadata 
        (connection_name, table_name, last_sync_timestamp, last_sync_checksum, record_count, status, updated_at)
      VALUES (?, ?, datetime('now'), ?, ?, 'completed', datetime('now'))
      ON CONFLICT(connection_name, table_name) 
      DO UPDATE SET
        last_sync_timestamp = datetime('now'),
        last_sync_checksum = ?,
        record_count = ?,
        status = 'completed',
        updated_at = datetime('now')
    `;

    this.db.prepare(sql).run(connectionName, tableName, checksum, recordCount, checksum, recordCount);
  }

  /**
   * Son sync zamanını al
   */
  getLastSyncTime(connectionName, tableName) {
    const sql = `
      SELECT last_sync_timestamp 
      FROM sync_metadata 
      WHERE connection_name = ? AND table_name = ?
    `;

    const result = this.db.prepare(sql).get(connectionName, tableName);
    return result?.last_sync_timestamp || null;
  }

  /**
   * Cache sorgusu çalıştır (SQL injection korumalı)
   */
  queryCachedData(connectionName, tableName, whereClause = '', params = []) {
    const safeTableName = this.sanitizeTableName(connectionName, tableName);

    let sql = `SELECT * FROM "${safeTableName}" WHERE _is_deleted = 0`;
    if (whereClause) {
      sql += ` AND ${whereClause}`;
    }

    try {
      return this.db.prepare(sql).all(...params);
    } catch (error) {
      console.error('Query error:', error);
      return [];
    }
  }

  /**
   * Cache istatistikleri
   */
  getCacheStats() {
    const totalSize = fs.statSync(this.dbPath).size;

    const stats = this.db
      .prepare(
        `
      SELECT 
        connection_name,
        table_name,
        record_count,
        last_sync_timestamp,
        status
      FROM sync_metadata
      ORDER BY updated_at DESC
    `
      )
      .all();

    return {
      dbPath: this.dbPath,
      dbSize: this.formatBytes(totalSize),
      dbSizeBytes: totalSize,
      tables: stats,
      totalRecords: stats.reduce((sum, s) => sum + (s.record_count || 0), 0),
    };
  }

  /**
   * Cache temizle
   */
  clearCache(connectionName, tableName) {
    const safeTableName = this.sanitizeTableName(connectionName, tableName);

    try {
      this.db.exec(`DELETE FROM "${safeTableName}"`);
      this.db.exec(`DELETE FROM sync_metadata WHERE connection_name = ? AND table_name = ?`);
      this.db.exec(`VACUUM`); // Disk alanını temizle
      return true;
    } catch (error) {
      console.error('Clear cache error:', error);
      return false;
    }
  }

  /**
   * Veritabanını optimize et
   */
  optimize() {
    try {
      this.db.exec('VACUUM');
      this.db.exec('ANALYZE');
      console.log('Database optimized');
      return true;
    } catch (error) {
      console.error('Optimization error:', error);
      return false;
    }
  }

  /**
   * Kapatma
   */
  close() {
    if (this.db) {
      this.db.close();
      console.log('SQLite connection closed');
    }
  }

  /**
   * Yardımcı: Byte formatla
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  }
}

module.exports = new SQLiteManager();
