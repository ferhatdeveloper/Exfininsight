const sqliteManager = require('../database/sqlite-manager');
const { EventEmitter } = require('events');

class SyncEngine extends EventEmitter {
  constructor() {
    super();
    this.syncInterval = null;
    this.isSyncing = false;
    this.syncConfigs = new Map(); // connection -> config
    this.syncStats = {
      totalSyncs: 0,
      successfulSyncs: 0,
      failedSyncs: 0,
      lastSyncTime: null,
    };
  }

  /**
   * Sync ayarlarını yükle
   */
  initialize(configs) {
    configs.forEach((config) => {
      this.syncConfigs.set(config.connectionName, {
        connectionName: config.connectionName,
        serverUrl: config.serverUrl,
        token: config.token,
        tables: config.tables || [], // Senkronize edilecek tablolar
        syncInterval: config.syncInterval || 300000, // 5 dakika default
        enabled: config.enabled !== false,
        strategy: config.strategy || 'incremental', // full, incremental
      });
    });

    console.log(`Sync engine initialized with ${configs.length} connections`);
    return true;
  }

  /**
   * Otomatik sync başlat
   */
  startAutoSync(intervalMs = 300000) {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    console.log(`Auto-sync started with interval: ${intervalMs}ms`);

    // İlk sync hemen başlat
    this.syncAll();

    // Periyodik sync
    this.syncInterval = setInterval(() => {
      this.syncAll();
    }, intervalMs);
  }

  /**
   * Otomatik sync durdur
   */
  stopAutoSync() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
      console.log('Auto-sync stopped');
    }
  }

  /**
   * Tüm bağlantıları senkronize et
   */
  async syncAll() {
    if (this.isSyncing) {
      console.log('Sync already in progress, skipping...');
      return;
    }

    this.isSyncing = true;
    this.emit('sync:start');

    const results = [];

    for (const [connectionName, config] of this.syncConfigs) {
      if (!config.enabled) continue;

      try {
        console.log(`Syncing connection: ${connectionName}`);
        const result = await this.syncConnection(config);
        results.push({ connectionName, success: true, ...result });
        this.syncStats.successfulSyncs++;
      } catch (error) {
        console.error(`Sync failed for ${connectionName}:`, error);
        results.push({ connectionName, success: false, error: error.message });
        this.syncStats.failedSyncs++;
      }
    }

    this.syncStats.totalSyncs++;
    this.syncStats.lastSyncTime = new Date().toISOString();

    this.isSyncing = false;
    this.emit('sync:complete', results);

    return results;
  }

  /**
   * Tek bağlantıyı senkronize et
   */
  async syncConnection(config) {
    const startTime = Date.now();
    const results = {
      connectionName: config.connectionName,
      tables: [],
      duration: 0,
    };

    for (const tableConfig of config.tables) {
      try {
        const tableResult = await this.syncTable(
          config.connectionName,
          tableConfig,
          config.serverUrl,
          config.token,
          config.strategy
        );

        results.tables.push(tableResult);

        this.emit('sync:table-complete', {
          connectionName: config.connectionName,
          tableName: tableConfig.name,
          result: tableResult,
        });
      } catch (error) {
        console.error(
          `Table sync failed: ${config.connectionName}.${tableConfig.name}`,
          error
        );
        results.tables.push({
          tableName: tableConfig.name,
          success: false,
          error: error.message,
        });
      }
    }

    results.duration = Date.now() - startTime;
    return results;
  }

  /**
   * Tek tabloyu senkronize et
   */
  async syncTable(connectionName, tableConfig, serverUrl, token, strategy) {
    const tableName = tableConfig.name;
    const primaryKey = tableConfig.primaryKey || 'id';
    const columns = tableConfig.columns || [];

    console.log(`Syncing table: ${connectionName}.${tableName} (${strategy})`);

    const startTime = Date.now();
    let recordsFetched = 0;
    let recordsInserted = 0;
    let recordsUpdated = 0;
    let recordsDeleted = 0;

    // Son sync zamanını al
    const lastSyncTime = sqliteManager.getLastSyncTime(connectionName, tableName);

    // Cache tablosunu oluştur (yoksa)
    sqliteManager.createCacheTable(connectionName, tableName, columns);

    // Sunucudan veri çek
    let remoteData;
    if (strategy === 'incremental' && lastSyncTime) {
      // Sadece değişenleri çek
      remoteData = await this.fetchIncrementalData(
        serverUrl,
        connectionName,
        tableName,
        lastSyncTime,
        token
      );
    } else {
      // Tüm verileri çek (full sync)
      remoteData = await this.fetchFullData(serverUrl, connectionName, tableName, token);
    }

    recordsFetched = remoteData.records.length;

    if (recordsFetched === 0) {
      console.log(`No changes detected for ${connectionName}.${tableName}`);
      return {
        tableName,
        success: true,
        recordsFetched: 0,
        recordsInserted: 0,
        recordsUpdated: 0,
        recordsDeleted: 0,
        duration: Date.now() - startTime,
      };
    }

    // Delta detection - değişenleri tespit et
    const changes = sqliteManager.detectChanges(
      connectionName,
      tableName,
      remoteData.records,
      primaryKey
    );

    // Insert'leri uygula
    if (changes.inserts.length > 0) {
      recordsInserted = sqliteManager.bulkInsert(
        connectionName,
        tableName,
        changes.inserts,
        columns
      );
    }

    // Update'leri uygula
    if (changes.updates.length > 0) {
      recordsUpdated = this.applyUpdates(
        connectionName,
        tableName,
        changes.updates,
        columns,
        primaryKey
      );
    }

    // Delete'leri uygula (soft delete)
    if (changes.deletes.length > 0) {
      recordsDeleted = this.applyDeletes(connectionName, tableName, changes.deletes, primaryKey);
    }

    // Sync metadata'yı güncelle
    const dataChecksum = this.calculateDatasetChecksum(remoteData.records);
    sqliteManager.updateSyncMetadata(
      connectionName,
      tableName,
      remoteData.records.length,
      dataChecksum
    );

    const duration = Date.now() - startTime;

    console.log(
      `Sync completed: ${connectionName}.${tableName} ` +
        `(${recordsFetched} fetched, ${recordsInserted} inserted, ` +
        `${recordsUpdated} updated, ${recordsDeleted} deleted) in ${duration}ms`
    );

    return {
      tableName,
      success: true,
      recordsFetched,
      recordsInserted,
      recordsUpdated,
      recordsDeleted,
      duration,
    };
  }

  /**
   * Sunucudan tam veri çek
   */
  async fetchFullData(serverUrl, connectionName, tableName, token) {
    const url = `${serverUrl}/make-server-16fff41c/sync/full`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        connectionName,
        tableName,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  }

  /**
   * Sunucudan değişen verileri çek (incremental)
   */
  async fetchIncrementalData(serverUrl, connectionName, tableName, lastSyncTime, token) {
    const url = `${serverUrl}/make-server-16fff41c/sync/incremental`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        connectionName,
        tableName,
        lastSyncTime,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  }

  /**
   * Update'leri uygula
   */
  applyUpdates(connectionName, tableName, updates, columns, primaryKey) {
    const safeTableName = sqliteManager.sanitizeTableName(connectionName, tableName);

    const setClause = columns.map((col) => `"${col.name}" = ?`).join(', ');
    const sql = `
      UPDATE "${safeTableName}"
      SET ${setClause}, _sync_timestamp = datetime('now'), _checksum = ?
      WHERE "${primaryKey}" = ?
    `;

    const stmt = sqliteManager.db.prepare(sql);

    const updateMany = sqliteManager.db.transaction((updates) => {
      for (const update of updates) {
        const values = columns.map((col) => update.new[col.name]);
        const checksum = sqliteManager.calculateChecksum(values);
        stmt.run([...values, checksum, update.id]);
      }
    });

    try {
      updateMany(updates);
      return updates.length;
    } catch (error) {
      console.error('Apply updates error:', error);
      return 0;
    }
  }

  /**
   * Delete'leri uygula (soft delete)
   */
  applyDeletes(connectionName, tableName, deletes, primaryKey) {
    const safeTableName = sqliteManager.sanitizeTableName(connectionName, tableName);

    const sql = `
      UPDATE "${safeTableName}"
      SET _is_deleted = 1, _sync_timestamp = datetime('now')
      WHERE "${primaryKey}" = ?
    `;

    const stmt = sqliteManager.db.prepare(sql);

    const deleteMany = sqliteManager.db.transaction((deletes) => {
      for (const del of deletes) {
        stmt.run(del.id);
      }
    });

    try {
      deleteMany(deletes);
      return deletes.length;
    } catch (error) {
      console.error('Apply deletes error:', error);
      return 0;
    }
  }

  /**
   * Dataset checksum hesapla
   */
  calculateDatasetChecksum(records) {
    const crypto = require('crypto');
    const str = JSON.stringify(records);
    return crypto.createHash('sha256').update(str).digest('hex').substring(0, 16);
  }

  /**
   * Manuel sync tetikle
   */
  async triggerManualSync(connectionName, tableName) {
    const config = this.syncConfigs.get(connectionName);
    if (!config) {
      throw new Error(`Connection not found: ${connectionName}`);
    }

    const tableConfig = config.tables.find((t) => t.name === tableName);
    if (!tableConfig) {
      throw new Error(`Table not found: ${tableName}`);
    }

    this.emit('sync:manual-start', { connectionName, tableName });

    const result = await this.syncTable(
      connectionName,
      tableConfig,
      config.serverUrl,
      config.token,
      config.strategy
    );

    this.emit('sync:manual-complete', { connectionName, tableName, result });

    return result;
  }

  /**
   * Sync istatistiklerini al
   */
  getStats() {
    return {
      ...this.syncStats,
      isAutoSyncEnabled: this.syncInterval !== null,
      isSyncing: this.isSyncing,
      connections: Array.from(this.syncConfigs.values()).map((config) => ({
        connectionName: config.connectionName,
        enabled: config.enabled,
        tablesCount: config.tables.length,
        syncInterval: config.syncInterval,
      })),
    };
  }

  /**
   * Sync ayarlarını güncelle
   */
  updateConfig(connectionName, updates) {
    const config = this.syncConfigs.get(connectionName);
    if (config) {
      Object.assign(config, updates);
      this.emit('config:updated', { connectionName, updates });
      return true;
    }
    return false;
  }
}

module.exports = new SyncEngine();
