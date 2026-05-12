# 🏗️ EXFIN Insight - Electron Build Talimatları

Bu döküman, EXFIN Insight platformunun masaüstü uygulamasını derlemek için gerekli adımları içerir.

---

## 📋 Gereksinimler

### Tüm Platformlar İçin
- **Node.js**: v18.x veya üzeri
- **npm** veya **pnpm**: Paket yöneticisi
- **Git**: Versiyon kontrolü

### Windows Build İçin
- **Windows 10/11** (64-bit)
- **Visual Studio Build Tools** veya **Visual Studio 2019/2022**
  - "Desktop development with C++" workload
- **Windows SDK**
- **(Opsiyonel)** Code signing sertifikası (.pfx)

### macOS Build İçin
- **macOS 10.15** veya üzeri
- **Xcode Command Line Tools**: `xcode-select --install`
- **Apple Developer Account** (code signing için)
- **(Opsiyonel)** Developer ID Application sertifikası

### Linux Build İçin
- **Ubuntu 20.04+** / **Debian 10+** / **Fedora 35+**
- Build araçları:
  ```bash
  # Ubuntu/Debian
  sudo apt-get install build-essential rpm fakeroot dpkg
  
  # Fedora/RHEL
  sudo dnf install @development-tools rpm-build
  ```

---

## 🚀 Kurulum ve Build İşlemleri

### 1️⃣ Proje Kurulumu

```bash
# Repoyu klonla
git clone https://github.com/exfin/exfin-insight.git
cd exfin-insight

# Bağımlılıkları yükle
npm install
# veya
pnpm install
```

### 2️⃣ Icon Dosyalarını Hazırla

`/electron/icons/README.md` dosyasındaki talimatlara göre icon dosyalarını ekleyin:

**Gerekli Dosyalar:**
- `electron/icons/icon.ico` (Windows)
- `electron/icons/icon.icns` (macOS)
- `electron/icons/icon.png` (Linux, 512x512)
- `electron/icons/tray.png` (Tray icon, 32x32)

**İsteğe Bağlı (Görsel İyileştirmeler):**
- `electron/build/installer-sidebar.bmp` (164x314, Windows installer)
- `electron/build/dmg-background.png` (540x380, macOS DMG)

---

## 🖥️ Platform Bazlı Build Komutları

### Windows Build

#### Tek Platform (64-bit)
```bash
npm run electron:build:win
```

#### Çoklu Format (NSIS + Portable + MSI)
```bash
npm run package:win
```

**Çıktılar** (`/release` klasörü):
- `EXFIN-Insight-1.0.0-x64-Setup.exe` (NSIS installer)
- `EXFIN-Insight-1.0.0-x64-Portable.exe` (Portable)
- `EXFIN-Insight-1.0.0-x64.msi` (MSI installer)

#### 32-bit Build
```bash
npm run electron:build:win32
```

---

### macOS Build

```bash
npm run electron:build:mac
# veya tam paket
npm run package:mac
```

**Çıktılar:**
- `EXFIN-Insight-1.0.0-x64.dmg` (Intel)
- `EXFIN-Insight-1.0.0-arm64.dmg` (Apple Silicon)
- `EXFIN-Insight-1.0.0-x64.zip`
- `EXFIN-Insight-1.0.0-arm64.zip`

#### Code Signing (macOS)

1. **Sertifika İçe Aktarma:**
   ```bash
   # Developer ID Application sertifikasını Keychain'e ekle
   security import cert.p12 -k ~/Library/Keychains/login.keychain
   ```

2. **Build Sırasında İmzalama:**
   ```bash
   export CSC_NAME="Developer ID Application: EXFIN (TEAM_ID)"
   npm run package:mac
   ```

3. **Notarization (Apple onayı):**
   ```bash
   export APPLE_ID="your-apple-id@example.com"
   export APPLE_ID_PASSWORD="app-specific-password"
   npm run package:mac
   ```

---

### Linux Build

```bash
npm run electron:build:linux
# veya tam paket
npm run package:linux
```

**Çıktılar:**
- `EXFIN-Insight-1.0.0-x64.AppImage`
- `EXFIN-Insight-1.0.0-x64.deb`
- `EXFIN-Insight-1.0.0-x64.rpm`
- `EXFIN-Insight-1.0.0-x64.snap`

#### Platform Spesifik Build
```bash
# Sadece AppImage
electron-builder --linux AppImage

# Sadece Debian paketi
electron-builder --linux deb

# Sadece RPM paketi
electron-builder --linux rpm
```

---

### Tüm Platformlar (Cross-Platform)

⚠️ **DİKKAT:** Cross-platform build genellikle sorunludur. Her platformu kendi OS'inde build etmeniz önerilir.

```bash
npm run electron:build:all
```

---

## 🧪 Development Mode (Test)

### Electron + Vite Dev Server
```bash
npm run electron:dev
```

Bu komut:
1. Vite dev server'ı başlatır (http://localhost:5173)
2. Electron uygulamasını development modda açar
3. Hot-reload aktif olur

---

## 📦 Build Klasör Yapısı

Build sonrası oluşacak dosyalar:

```
release/
├── win-unpacked/              # Windows unpacked (test için)
├── mac/                       # macOS unpacked
├── linux-unpacked/            # Linux unpacked
├── EXFIN-Insight-1.0.0-x64-Setup.exe
├── EXFIN-Insight-1.0.0-x64.dmg
├── EXFIN-Insight-1.0.0-x64.AppImage
├── EXFIN-Insight-1.0.0-x64.deb
└── EXFIN-Insight-1.0.0-x64.rpm
```

---

## 🔧 Build Konfigürasyonu

Build ayarları `/electron/electron-builder.json` dosyasındadır.

### Versiyon Güncelleme
```bash
# package.json'da version field'ı güncelle
npm version 1.0.1
```

### App ID Değiştirme
`electron/electron-builder.json`:
```json
{
  "appId": "com.your-company.exfin-insight"
}
```

---

## 🛠️ Sorun Giderme

### Windows: "Missing Visual Studio Build Tools"
**Çözüm:**
```bash
npm install --global windows-build-tools
```

### macOS: "No provisioning profiles found"
**Çözüm:**
```bash
# Geçici çözüm - code signing'i devre dışı bırak
export CSC_IDENTITY_AUTO_DISCOVERY=false
npm run package:mac
```

### Linux: "fakeroot not found"
**Çözüm:**
```bash
sudo apt-get install fakeroot
```

### Genel: "Electron rebuild hatası"
**Çözüm:**
```bash
# node_modules ve cache temizle
rm -rf node_modules
rm -rf release
npm cache clean --force
npm install
```

---

## 🔐 Code Signing

### Windows (Optional)
```bash
# .pfx sertifikası ile
export WIN_CSC_LINK="/path/to/cert.pfx"
export WIN_CSC_KEY_PASSWORD="your-password"
npm run package:win
```

### macOS (Recommended)
```bash
export CSC_LINK="/path/to/cert.p12"
export CSC_KEY_PASSWORD="your-password"
npm run package:mac
```

---

## 📤 Otomatik Güncelleme (Auto-Update)

`electron-builder.json` içinde GitHub releases ile entegrasyon:

```json
{
  "publish": [
    {
      "provider": "github",
      "owner": "exfin",
      "repo": "exfin-insight"
    }
  ]
}
```

**GitHub Release Oluşturma:**
```bash
# Tag oluştur
git tag v1.0.0
git push origin v1.0.0

# Build ve publish
npm run dist
```

---

## 📊 Build İstatistikleri

Tipik build süreleri:
- **Windows (NSIS):** 2-4 dakika
- **macOS (DMG):** 3-6 dakika
- **Linux (AppImage + deb + rpm):** 4-8 dakika

Paket boyutları:
- **Windows:** ~150-200 MB
- **macOS:** ~180-230 MB
- **Linux:** ~160-210 MB

---

## 🆘 Destek

- **Teknik Destek:** support@exfin.com
- **Build Sorunları:** build-support@exfin.com
- **Dokümantasyon:** https://docs.exfin.com/build-guide
- **GitHub Issues:** https://github.com/exfin/exfin-insight/issues

---

## ✅ Başarılı Build Checklist

- [ ] Node.js v18+ yüklü
- [ ] Bağımlılıklar yüklendi (`npm install`)
- [ ] Icon dosyaları eklendi
- [ ] Build komutu çalıştırıldı
- [ ] `release/` klasöründe installer oluştu
- [ ] Installer test edildi
- [ ] (Opsiyonel) Code signing yapıldı
- [ ] (Opsiyonel) Notarization tamamlandı (macOS)

---

**Son Güncelleme:** Ocak 2024
**Versiyon:** 1.0.0
