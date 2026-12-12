# 🔄 EXFIN Insight - Offline Sync Sistemi

## 📋 Genel Bakış

EXFIN Insight Electron uygulaması, uzak sunucudaki verileri yerel SQLite veritabanına senkronize ederek **offline-first** bir raporlama deneyimi sunar.

### Özellikler

✅ **SQLite Cache**: Yerel SQLite veritabanında hızlı sorgulama  
✅ **Delta Sync**: Sadece değişen kayıtları çeker (bandwidth tasarrufu)  
✅ **Otomatik Senkronizasyon**: Arka planda periyodik sync  
✅ **Manuel Sync**: İsteğe bağlı tetikleme  
✅ **Conflict Resolution**: Çakışma yönetimi  
✅ **Multi-Connection**: Birden fazla veri kaynağı desteği  
✅ **Checksum Verification**: Veri bütünlüğü kontrolü  

---

## 🏗️ Mimari

```
┌─────────────────────────────────────────────────────────────┐
│                     ELECTRON APP                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   ┌─────────────────┐         ┌────────────────────┐       │
│   │  React Frontend │ ◄────► │   Main Process     │       │
│   │  (SyncManager)  │  IPC   │   (main.js)        │       │
│   └─────────────────┘         └────────────────────┘       │
│                                         │                   │
│                        ┌────────────────┴───────────┐       │
│                        │                            │       │
│                 ┌──────▼──────┐           ┌────────▼─────┐ │
│                 │ SQLite Mgr  │           │  Sync Engine │ │
│                 │ (Cache)     │           │  (Delta Sync)│ │
│                 └─────────────┘           └──────────────┘ │
│                        │                            │       │
└────────────────────────┼────────────────────────────┼───────┘
                         │                            │
                         ▼                            ▼
                ┌─────────────────┐         ┌──────────────────┐
                │   SQLite DB     │         │  Remote Server   │
                │  (exfin-cache)  │         │  (Supabase Edge) │
                └─────────────────┘         └──────────────────┘
                                                     │
                                                     ▼
                                            ┌──────────────────┐
                                            │  PostgreSQL/     │
                                            │  MSSQL/MySQL     │
                                            └──────────────────┘
```

---

## 📂 Dosya Yapısı

```
/electron/
├── main.js                     # Ana Electron process + IPC handlers
├── preload.js                  # Güvenli API bridge
├── database/
│   └── sqlite-manager.js       # SQLite cache yöneticisi
└── sync/
    ├── sync-engine.js          # Ana senkronizasyon motoru
    └── sync-routes.js          # Server-side sync endpoints (template)

/supabase/functions/server/
└── sync-routes.ts              # Supabase Edge Function sync API

/src/app/components/sync/
└── SyncManager.tsx             # Frontend sync UI komponenti
```

---

## 🚀 Kullanım

### 1️⃣ Frontend'de Sync Manager'ı Çağırma

```tsx
import { SyncManager } from '@/app/components/sync/SyncManager';

function App() {
  return <SyncManager />;
}
```

### 2️⃣ Sync Engine'i Başlatma (Electron main.js)

```javascript
// main.js içinde otomatik başlatılıyor
app.whenReady().then(() => {
  sqliteManager.initialize();
  createWindow();
});
```

### 3️⃣ Sync Konfigürasyonu Örneği

```javascript
const syncConfigs = [
  {
    connectionName: 'LOGO_ERP_PROD',
    serverUrl: 'https://yourproject.supabase.co/functions/v1',
    token: 'your-supabase-anon-key',
    enabled: true,
    syncInterval: 300000, // 5 dakika
    strategy: 'incremental', // veya 'full'
    tables: [
      {
        name: 'INVOICE',
        primaryKey: 'INVOICE_ID',
        columns: [
          { name: 'INVOICE_ID', type: 'int' },
          { name: 'CUSTOMER_CODE', type: 'varchar' },
          { name: 'TOTAL_AMOUNT', type: 'decimal' },
          { name: 'INVOICE_DATE', type: 'datetime' },
          { name: 'MODIFIED_DATE', type: 'datetime' },
        ],
      },
      {
        name: 'CUSTOMER',
        primaryKey: 'CUSTOMER_CODE',
        columns: [
          { name: 'CUSTOMER_CODE', type: 'varchar' },
          { name: 'CUSTOMER_NAME', type: 'varchar' },
          { name: 'CUSTOMER_TYPE', type: 'varchar' },
        ],
      },
    ],
  },
];

// Frontend'den initialize et
await window.electronAPI.sync.initialize(syncConfigs);
await window.electronAPI.sync.startAuto(300000); // 5 dakika periyot
```

---

## 🔄 Sync Stratejileri

### 1. Full Sync (Tam Senkronizasyon)

- Tüm tablo verilerini çeker
- İlk sync veya büyük değişikliklerde kullanılır
- Daha yavaş ama güvenli

**Endpoint**: `POST /sync/full`

```json
{
  "connectionName": "LOGO_ERP_PROD",
  "tableName": "INVOICE"
}
```

**Response**:
```json
{
  "success": true,
  "records": [...],
  "totalRecords": 10000,
  "syncType": "full"
}
```

### 2. Incremental Sync (Delta Sync)

- Sadece değişen kayıtları çeker
- `modified_date` gibi timestamp kolonlarına dayanır
- Hızlı ve bandwidth-efficient

**Endpoint**: `POST /sync/incremental`

```json
{
  "connectionName": "LOGO_ERP_PROD",
  "tableName": "INVOICE",
  "lastSyncTime": "2024-01-20T10:30:00Z"
}
```

**Response**:
```json
{
  "success": true,
  "records": [...],
  "deletedRecords": [...],
  "totalChanges": 25
}
```

---

## 📊 SQLite Cache Tabloları

### 1. `sync_metadata` - Sync bilgileri

```sql
CREATE TABLE sync_metadata (
  id INTEGER PRIMARY KEY,
  connection_name TEXT NOT NULL,
  table_name TEXT NOT NULL,
  last_sync_timestamp TEXT,
  last_sync_checksum TEXT,
  record_count INTEGER,
  status TEXT DEFAULT 'idle',
  created_at TEXT,
  updated_at TEXT,
  UNIQUE(connection_name, table_name)
);
```

### 2. `delta_log` - Değişiklik kaydı

```sql
CREATE TABLE delta_log (
  id INTEGER PRIMARY KEY,
  connection_name TEXT NOT NULL,
  table_name TEXT NOT NULL,
  operation TEXT NOT NULL, -- INSERT, UPDATE, DELETE
  record_id TEXT NOT NULL,
  old_checksum TEXT,
  new_checksum TEXT,
  sync_timestamp TEXT
);
```

### 3. Dinamik Cache Tablosu

Her tablo için otomatik oluşturulur:

```sql
CREATE TABLE "cache_logo_erp_invoice" (
  _cache_id INTEGER PRIMARY KEY AUTOINCREMENT,
  _sync_timestamp TEXT DEFAULT (datetime('now')),
  _checksum TEXT,
  _is_deleted INTEGER DEFAULT 0,
  -- Original columns
  INVOICE_ID INTEGER,
  CUSTOMER_CODE TEXT,
  TOTAL_AMOUNT REAL,
  INVOICE_DATE TEXT
);
```

---

## 🎯 API Kullanımı

### Frontend'den Sync İşlemleri

```typescript
// SQLite stats
const stats = await window.electronAPI.sqlite.getStats();
console.log(stats);
// {
//   dbPath: '/Users/xxx/Library/Application Support/exfin-insight/database/exfin-cache.db',
//   dbSize: '15.2 MB',
//   totalRecords: 50000,
//   tables: [...]
// }

// Manuel sync
await window.electronAPI.sync.syncAll();

// Tek tablo sync
await window.electronAPI.sync.manualSync('LOGO_ERP_PROD', 'INVOICE');

// Otomatik sync başlat
await window.electronAPI.sync.startAuto(300000); // 5 dakika

// Otomatik sync durdur
await window.electronAPI.sync.stopAuto();

// Cache'ten sorgula (hızlı offline sorgu)
const data = await window.electronAPI.sqlite.query(
  'LOGO_ERP_PROD',
  'INVOICE',
  'TOTAL_AMOUNT > ?',
  [1000]
);

// Cache temizle
await window.electronAPI.sqlite.clearCache('LOGO_ERP_PROD', 'INVOICE');

// Veritabanını optimize et
await window.electronAPI.sqlite.optimize();
```

### Event Listeners

```typescript
// Sync başladığında
const unsubscribe1 = window.electronAPI.sync.onSyncStarted(() => {
  console.log('Sync started!');
  showLoadingIndicator();
});

// Sync tamamlandığında
const unsubscribe2 = window.electronAPI.sync.onSyncCompleted((results) => {
  console.log('Sync completed:', results);
  hideLoadingIndicator();
  refreshUI();
});

// Tablo sync'i tamamlandığında
const unsubscribe3 = window.electronAPI.sync.onTableCompleted((data) => {
  console.log(`Table ${data.tableName} synced:`, data.result);
});

// Cleanup
unsubscribe1();
unsubscribe2();
unsubscribe3();
```

---

## 🔧 Konfigürasyon

### Sync Ayarları

```javascript
// Sync intervalini güncelle (dakika cinsinden)
await window.electronAPI.sync.updateConfig('LOGO_ERP_PROD', {
  syncInterval: 600000, // 10 dakika
  enabled: true,
  strategy: 'incremental'
});
```

### SQLite Optimizasyonu

SQLite WAL (Write-Ahead Logging) modu ile optimize edilmiştir:

```javascript
// sqlite-manager.js içinde otomatik yapılıyor
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('temp_store = MEMORY');
db.pragma('mmap_size = 30000000000');
```

---

## 📈 Performans İpuçları

### 1. Index Kullanımı

Cache tablolarında sık sorgulanan kolonlar için index oluşturun:

```sql
CREATE INDEX idx_invoice_date ON "cache_logo_erp_invoice" (INVOICE_DATE);
CREATE INDEX idx_customer_code ON "cache_logo_erp_invoice" (CUSTOMER_CODE);
```

### 2. Batch Insert

Büyük veri setleri için transaction kullanın:

```javascript
// sqlite-manager.js içinde otomatik yapılıyor
const insertMany = db.transaction((records) => {
  for (const record of records) {
    stmt.run(record);
  }
});

insertMany(records); // Tek transaction'da hepsi
```

### 3. Checksum Hesaplama

Değişiklik tespiti için MD5 checksum:

```javascript
function calculateChecksum(values) {
  const str = values.map(v => v === null ? 'NULL' : String(v)).join('|');
  return crypto.createHash('md5').update(str).digest('hex');
}
```

---

## 🐛 Debugging

### Log Konsolu

Electron main process console:

```bash
# macOS/Linux
tail -f ~/Library/Logs/exfin-insight/main.log

# Windows
type %USERPROFILE%\AppData\Roaming\exfin-insight\logs\main.log
```

### SQLite Database İnceleme

```bash
# SQLite CLI ile bağlan
sqlite3 ~/Library/Application\ Support/exfin-insight/database/exfin-cache.db

# Tabloları listele
.tables

# Sync metadata görüntüle
SELECT * FROM sync_metadata;

# Cache boyutu
SELECT 
  connection_name,
  table_name,
  record_count,
  last_sync_timestamp
FROM sync_metadata;
```

---

## 🚨 Hata Yönetimi

### Sync Hatası

```typescript
window.electronAPI.sync.onSyncCompleted((results) => {
  results.forEach(result => {
    if (!result.success) {
      console.error(`Sync failed for ${result.connectionName}:`, result.error);
      // Kullanıcıya bildir
      showErrorNotification(`${result.connectionName} senkronize edilemedi`);
    }
  });
});
```

### Connection Timeout

```javascript
// sync-engine.js içinde timeout ayarla
const response = await fetch(url, {
  method: 'POST',
  headers: {...},
  body: JSON.stringify({...}),
  signal: AbortSignal.timeout(30000) // 30 saniye timeout
});
```

---

## 📝 TODO & Roadmap

- [ ] Conflict resolution UI
- [ ] Selective table sync (kullanıcı seçimi)
- [ ] Compression (gzip) for large datasets
- [ ] Offline mutation queue (local changes sync back)
- [ ] Real-time sync with WebSockets
- [ ] Multi-user sync coordination
- [ ] Encryption at rest (SQLite encryption)
- [ ] Backup & restore functionality

---

## 📚 Kaynaklar

- [better-sqlite3 Docs](https://github.com/WiseLibs/better-sqlite3)
- [Electron IPC](https://www.electronjs.org/docs/latest/tutorial/ipc)
- [SQLite WAL Mode](https://www.sqlite.org/wal.html)
- [Delta Sync Pattern](https://stackoverflow.com/questions/9267589/sync-pattern-delta-sync)

---

**© 2024 EXFIN Insight - Enterprise BI Platform**
