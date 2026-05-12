const { contextBridge, ipcRenderer } = require('electron');

// Güvenli API expose etme
contextBridge.exposeInMainWorld('electronAPI', {
  // Uygulama bilgileri
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  getAppPath: (name) => ipcRenderer.invoke('get-app-path', name),

  // Dialog fonksiyonları
  showSaveDialog: (options) => ipcRenderer.invoke('show-save-dialog', options),
  showOpenDialog: (options) => ipcRenderer.invoke('show-open-dialog', options),
  showMessageBox: (options) => ipcRenderer.invoke('show-message-box', options),

  // Harici link açma
  openExternal: (url) => ipcRenderer.invoke('open-external', url),

  // Menü aksiyonları dinleme
  onMenuAction: (callback) => {
    const subscription = (event, action) => callback(action);
    ipcRenderer.on('menu-action', subscription);
    
    // Cleanup fonksiyonu döndür
    return () => {
      ipcRenderer.removeListener('menu-action', subscription);
    };
  },

  // Platform bilgisi
  platform: process.platform,
  
  // Node versiyonu
  versions: {
    node: process.versions.node,
    chrome: process.versions.chrome,
    electron: process.versions.electron,
  },

  // SQLite API
  sqlite: {
    initialize: () => ipcRenderer.invoke('sqlite:initialize'),
    getStats: () => ipcRenderer.invoke('sqlite:get-stats'),
    query: (connectionName, tableName, whereClause, params) =>
      ipcRenderer.invoke('sqlite:query', connectionName, tableName, whereClause, params),
    clearCache: (connectionName, tableName) =>
      ipcRenderer.invoke('sqlite:clear-cache', connectionName, tableName),
    optimize: () => ipcRenderer.invoke('sqlite:optimize'),
  },

  // Sync API
  sync: {
    initialize: (configs) => ipcRenderer.invoke('sync:initialize', configs),
    startAuto: (intervalMs) => ipcRenderer.invoke('sync:start-auto', intervalMs),
    stopAuto: () => ipcRenderer.invoke('sync:stop-auto'),
    syncAll: () => ipcRenderer.invoke('sync:sync-all'),
    manualSync: (connectionName, tableName) =>
      ipcRenderer.invoke('sync:manual-sync', connectionName, tableName),
    getStats: () => ipcRenderer.invoke('sync:get-stats'),
    updateConfig: (connectionName, updates) =>
      ipcRenderer.invoke('sync:update-config', connectionName, updates),

    // Event listeners
    onSyncStarted: (callback) => {
      const subscription = () => callback();
      ipcRenderer.on('sync:started', subscription);
      return () => ipcRenderer.removeListener('sync:started', subscription);
    },
    onSyncCompleted: (callback) => {
      const subscription = (event, results) => callback(results);
      ipcRenderer.on('sync:completed', subscription);
      return () => ipcRenderer.removeListener('sync:completed', subscription);
    },
    onTableCompleted: (callback) => {
      const subscription = (event, data) => callback(data);
      ipcRenderer.on('sync:table-completed', subscription);
      return () => ipcRenderer.removeListener('sync:table-completed', subscription);
    },
    onManualStarted: (callback) => {
      const subscription = (event, data) => callback(data);
      ipcRenderer.on('sync:manual-started', subscription);
      return () => ipcRenderer.removeListener('sync:manual-started', subscription);
    },
    onManualCompleted: (callback) => {
      const subscription = (event, data) => callback(data);
      ipcRenderer.on('sync:manual-completed', subscription);
      return () => ipcRenderer.removeListener('sync:manual-completed', subscription);
    },
  },
});

// Console log'ları main process'e ilet
window.addEventListener('DOMContentLoaded', () => {
  console.log('EXFIN Insight Electron Preload Script loaded');
  console.log('Platform:', process.platform);
  console.log('Versions:', process.versions);
});