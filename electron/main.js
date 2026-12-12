const { app, BrowserWindow, Menu, Tray, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const isDev = process.env.NODE_ENV === 'development';
const sqliteManager = require('./database/sqlite-manager');
const syncEngine = require('./sync/sync-engine');

let mainWindow;
let tray;

// Single instance lock - sadece bir uygulama örneği çalışsın
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  // Ana pencere oluşturma
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 768,
    title: 'EXFIN Insight - Enterprise BI Platform',
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, 'icons/icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
    show: false, // İlk yükleme tamamlanana kadar gösterme
    frame: true,
    titleBarStyle: 'default',
  });

  // Pencere yüklendiğinde göster (beyaz flaş önleme)
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  // Yükleme işlemi
  if (isDev) {
    // Development modunda Vite dev server'a bağlan
    mainWindow.loadURL('http://localhost:5173');
  } else {
    // Production modunda build edilmiş dosyaları yükle
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Menü oluştur
  createMenu();

  // Tray icon oluştur
  createTray();

  // Harici linkleri varsayılan tarayıcıda aç
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Pencere kapatıldığında
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Pencere minimize edildiğinde tray'e gönder (opsiyonel)
  mainWindow.on('minimize', (event) => {
    if (process.platform === 'darwin') {
      // macOS'ta minimize normal davranış
      return;
    }
    // Windows ve Linux'ta tray'e gönder
    event.preventDefault();
    mainWindow.hide();
  });
}

function createMenu() {
  const template = [
    {
      label: 'Dosya',
      submenu: [
        {
          label: 'Yeni Bağlantı',
          accelerator: 'CmdOrCtrl+N',
          click: () => {
            mainWindow.webContents.send('menu-action', 'new-connection');
          },
        },
        {
          label: 'Yeni Dashboard',
          accelerator: 'CmdOrCtrl+D',
          click: () => {
            mainWindow.webContents.send('menu-action', 'new-dashboard');
          },
        },
        { type: 'separator' },
        {
          label: 'Dışa Aktar',
          submenu: [
            {
              label: 'Excel olarak',
              click: () => {
                mainWindow.webContents.send('menu-action', 'export-excel');
              },
            },
            {
              label: 'PDF olarak',
              click: () => {
                mainWindow.webContents.send('menu-action', 'export-pdf');
              },
            },
            {
              label: 'CSV olarak',
              click: () => {
                mainWindow.webContents.send('menu-action', 'export-csv');
              },
            },
          ],
        },
        { type: 'separator' },
        {
          label: 'Ayarlar',
          accelerator: 'CmdOrCtrl+,',
          click: () => {
            mainWindow.webContents.send('menu-action', 'settings');
          },
        },
        { type: 'separator' },
        {
          label: 'Çıkış',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Alt+F4',
          click: () => {
            app.quit();
          },
        },
      ],
    },
    {
      label: 'Düzenle',
      submenu: [
        { label: 'Geri Al', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: 'Yinele', accelerator: 'CmdOrCtrl+Shift+Z', role: 'redo' },
        { type: 'separator' },
        { label: 'Kes', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        { label: 'Kopyala', accelerator: 'CmdOrCtrl+C', role: 'copy' },
        { label: 'Yapıştır', accelerator: 'CmdOrCtrl+V', role: 'paste' },
        { label: 'Tümünü Seç', accelerator: 'CmdOrCtrl+A', role: 'selectAll' },
        { type: 'separator' },
        {
          label: 'Bul',
          accelerator: 'CmdOrCtrl+F',
          click: () => {
            mainWindow.webContents.send('menu-action', 'find');
          },
        },
      ],
    },
    {
      label: 'Görünüm',
      submenu: [
        {
          label: 'Ana Sayfa',
          accelerator: 'CmdOrCtrl+Home',
          click: () => {
            mainWindow.webContents.send('menu-action', 'navigate-home');
          },
        },
        {
          label: 'Dashboard\'lar',
          accelerator: 'CmdOrCtrl+1',
          click: () => {
            mainWindow.webContents.send('menu-action', 'navigate-dashboards');
          },
        },
        {
          label: 'SQL Lab',
          accelerator: 'CmdOrCtrl+2',
          click: () => {
            mainWindow.webContents.send('menu-action', 'navigate-sqllab');
          },
        },
        {
          label: 'AI Chat',
          accelerator: 'CmdOrCtrl+3',
          click: () => {
            mainWindow.webContents.send('menu-action', 'navigate-aichat');
          },
        },
        { type: 'separator' },
        { label: 'Yenile', accelerator: 'CmdOrCtrl+R', role: 'reload' },
        { label: 'Tam Yenile', accelerator: 'CmdOrCtrl+Shift+R', role: 'forceReload' },
        { type: 'separator' },
        { label: 'Yakınlaştır', accelerator: 'CmdOrCtrl+Plus', role: 'zoomIn' },
        { label: 'Uzaklaştır', accelerator: 'CmdOrCtrl+-', role: 'zoomOut' },
        { label: 'Varsayılan Boyut', accelerator: 'CmdOrCtrl+0', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Tam Ekran', accelerator: 'F11', role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Araçlar',
      submenu: [
        {
          label: 'Geliştirici Araçları',
          accelerator: process.platform === 'darwin' ? 'Alt+Cmd+I' : 'Ctrl+Shift+I',
          click: () => {
            mainWindow.webContents.toggleDevTools();
          },
        },
        { type: 'separator' },
        {
          label: 'Önbelleği Temizle',
          click: () => {
            mainWindow.webContents.session.clearCache();
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Önbellek Temizlendi',
              message: 'Uygulama önbelleği başarıyla temizlendi.',
              buttons: ['Tamam'],
            });
          },
        },
        {
          label: 'Çerezleri Temizle',
          click: async () => {
            await mainWindow.webContents.session.clearStorageData({
              storages: ['cookies'],
            });
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Çerezler Temizlendi',
              message: 'Tüm çerezler başarıyla temizlendi.',
              buttons: ['Tamam'],
            });
          },
        },
        { type: 'separator' },
        {
          label: 'Konsolu Göster',
          accelerator: 'F12',
          click: () => {
            mainWindow.webContents.openDevTools();
          },
        },
      ],
    },
    {
      label: 'Yardım',
      submenu: [
        {
          label: 'Dokümantasyon',
          click: () => {
            shell.openExternal('https://exfin-insight-docs.com');
          },
        },
        {
          label: 'Video Eğitimler',
          click: () => {
            shell.openExternal('https://exfin-insight-docs.com/tutorials');
          },
        },
        {
          label: 'API Dokümantasyonu',
          click: () => {
            shell.openExternal('https://exfin-insight-docs.com/api');
          },
        },
        { type: 'separator' },
        {
          label: 'Destek Talebi Oluştur',
          click: () => {
            shell.openExternal('https://support.exfin.com/new-ticket');
          },
        },
        {
          label: 'Topluluk Forumu',
          click: () => {
            shell.openExternal('https://community.exfin.com');
          },
        },
        { type: 'separator' },
        {
          label: 'Güncellemeleri Kontrol Et',
          click: () => {
            mainWindow.webContents.send('menu-action', 'check-updates');
          },
        },
        { type: 'separator' },
        {
          label: 'Hakkında EXFIN Insight',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'EXFIN Insight',
              message: 'EXFIN Insight Enterprise BI Platform',
              detail: `Versiyon: ${app.getVersion()}\nElectron: ${process.versions.electron}\nChrome: ${process.versions.chrome}\nNode.js: ${process.versions.node}\n\nApache Superset tabanlı kurumsal ERP AI BI platformu.\nLOGO ERP & NEBIM V3 için 190+ rapor.\n\n© 2024 EXFIN. Tüm hakları saklıdır.`,
              buttons: ['Tamam'],
            });
          },
        },
      ],
    },
  ];

  // macOS için özel menü
  if (process.platform === 'darwin') {
    template.unshift({
      label: app.name,
      submenu: [
        {
          label: `${app.name} Hakkında`,
          role: 'about',
        },
        { type: 'separator' },
        {
          label: 'Tercihler',
          accelerator: 'Cmd+,',
          click: () => {
            mainWindow.webContents.send('menu-action', 'settings');
          },
        },
        { type: 'separator' },
        { label: 'Servisleri', role: 'services' },
        { type: 'separator' },
        { label: `${app.name} Gizle`, accelerator: 'Cmd+H', role: 'hide' },
        { label: 'Diğerlerini Gizle', accelerator: 'Cmd+Alt+H', role: 'hideOthers' },
        { label: 'Tümünü Göster', role: 'unhide' },
        { type: 'separator' },
        { label: 'Çıkış', accelerator: 'Cmd+Q', role: 'quit' },
      ],
    });
  }

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function createTray() {
  const trayIconPath = path.join(__dirname, 'icons/tray.png');
  
  try {
    tray = new Tray(trayIconPath);

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'EXFIN Insight Aç',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Yeni Dashboard',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.webContents.send('menu-action', 'new-dashboard');
          }
        },
      },
      {
        label: 'SQL Lab',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.webContents.send('menu-action', 'navigate-sqllab');
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Çıkış',
        click: () => {
          app.quit();
        },
      },
    ]);

    tray.setToolTip('EXFIN Insight - Enterprise BI Platform');
    tray.setContextMenu(contextMenu);

    // Tray icon'a tıklandığında pencereyi göster
    tray.on('click', () => {
      if (mainWindow) {
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    });
  } catch (error) {
    console.error('Tray icon oluşturulamadı:', error);
  }
}

// IPC Handlers
ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

ipcMain.handle('get-app-path', (event, name) => {
  return app.getPath(name);
});

ipcMain.handle('show-save-dialog', async (event, options) => {
  const result = await dialog.showSaveDialog(mainWindow, options);
  return result;
});

ipcMain.handle('show-open-dialog', async (event, options) => {
  const result = await dialog.showOpenDialog(mainWindow, options);
  return result;
});

ipcMain.handle('show-message-box', async (event, options) => {
  const result = await dialog.showMessageBox(mainWindow, options);
  return result;
});

ipcMain.handle('open-external', async (event, url) => {
  await shell.openExternal(url);
});

// ============ SQLite & Sync IPC Handlers ============

// SQLite initialize
ipcMain.handle('sqlite:initialize', () => {
  return sqliteManager.initialize();
});

// Cache stats
ipcMain.handle('sqlite:get-stats', () => {
  return sqliteManager.getCacheStats();
});

// Query cached data
ipcMain.handle('sqlite:query', (event, connectionName, tableName, whereClause, params) => {
  return sqliteManager.queryCachedData(connectionName, tableName, whereClause, params);
});

// Clear cache
ipcMain.handle('sqlite:clear-cache', (event, connectionName, tableName) => {
  return sqliteManager.clearCache(connectionName, tableName);
});

// Optimize database
ipcMain.handle('sqlite:optimize', () => {
  return sqliteManager.optimize();
});

// Sync engine initialize
ipcMain.handle('sync:initialize', (event, configs) => {
  return syncEngine.initialize(configs);
});

// Start auto sync
ipcMain.handle('sync:start-auto', (event, intervalMs) => {
  syncEngine.startAutoSync(intervalMs);
  return { success: true };
});

// Stop auto sync
ipcMain.handle('sync:stop-auto', () => {
  syncEngine.stopAutoSync();
  return { success: true };
});

// Sync all connections
ipcMain.handle('sync:sync-all', async () => {
  return await syncEngine.syncAll();
});

// Manual sync single table
ipcMain.handle('sync:manual-sync', async (event, connectionName, tableName) => {
  return await syncEngine.triggerManualSync(connectionName, tableName);
});

// Get sync stats
ipcMain.handle('sync:get-stats', () => {
  return syncEngine.getStats();
});

// Update sync config
ipcMain.handle('sync:update-config', (event, connectionName, updates) => {
  return syncEngine.updateConfig(connectionName, updates);
});

// Sync events'i frontend'e ilet
syncEngine.on('sync:start', () => {
  if (mainWindow) {
    mainWindow.webContents.send('sync:started');
  }
});

syncEngine.on('sync:complete', (results) => {
  if (mainWindow) {
    mainWindow.webContents.send('sync:completed', results);
  }
});

syncEngine.on('sync:table-complete', (data) => {
  if (mainWindow) {
    mainWindow.webContents.send('sync:table-completed', data);
  }
});

syncEngine.on('sync:manual-start', (data) => {
  if (mainWindow) {
    mainWindow.webContents.send('sync:manual-started', data);
  }
});

syncEngine.on('sync:manual-complete', (data) => {
  if (mainWindow) {
    mainWindow.webContents.send('sync:manual-completed', data);
  }
});

// Uygulama olayları
app.whenReady().then(() => {
  // SQLite başlat
  sqliteManager.initialize();

  // Ana pencereyi oluştur
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Sertifika hata yönetimi (development için)
app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
  if (isDev) {
    event.preventDefault();
    callback(true);
  } else {
    callback(false);
  }
});

// Güvenlik önerileri
app.on('web-contents-created', (event, contents) => {
  // Navigation güvenliği
  contents.on('will-navigate', (event, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
    
    // Sadece localhost veya production domain'e izin ver
    if (isDev) {
      if (parsedUrl.origin !== 'http://localhost:5173') {
        event.preventDefault();
      }
    }
  });

  // Yeni pencere güvenliği
  contents.setWindowOpenHandler(({ url }) => {
    // Harici linkleri tarayıcıda aç
    shell.openExternal(url);
    return { action: 'deny' };
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  app.quit();
});

process.on('SIGINT', () => {
  app.quit();
});