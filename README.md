# 🚀 EXFIN Insight - Enterprise BI Platform

<div align="center">
  <img src="https://via.placeholder.com/200x200.png?text=EXFIN+INSIGHT" alt="EXFIN Insight Logo" width="200"/>
  
  **Apache Superset Tabanlı Kurumsal ERP AI BI Platformu**
  
  [![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)](https://github.com/exfin/exfin-insight)
  [![License](https://img.shields.io/badge/license-Commercial-red.svg)](LICENSE.txt)
  [![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey.svg)]()
  [![React](https://img.shields.io/badge/React-18.3.1-61dafb.svg)](https://reactjs.org/)
  [![Electron](https://img.shields.io/badge/Electron-34.0.0-47848f.svg)](https://electronjs.org/)
</div>

---

## 📋 İçindekiler

- [Hakkında](#-hakkında)
- [Özellikler](#-özellikler)
- [Ekran Görüntüleri](#-ekran-görüntüleri)
- [Kurulum](#-kurulum)
- [Build İşlemleri](#-build-işlemleri)
- [Kullanım](#-kullanım)
- [Teknoloji Stack](#-teknoloji-stack)
- [Katkıda Bulunma](#-katkıda-bulunma)
- [Lisans](#-lisans)
- [Destek](#-destek)

---

## 📖 Hakkında

**EXFIN Insight**, LOGO ERP ve NEBIM V3 sistemleri için özel olarak geliştirilmiş, production-ready bir Enterprise BI çözümüdür. Apache Superset altyapısı üzerine inşa edilen platform, **190+ hazır rapor**, AI destekli doğal dil SQL dönüştürme ve çoklu dil desteği ile LogoMind'a güçlü bir alternatif sunar.

### 🎯 Hedef Kullanıcılar
- **LOGO ERP** kullanan işletmeler
- **NEBIM V3** kullanan perakende zincirleri
- Veri analitiği ve raporlama ihtiyacı olan kurumlar
- Multi-tenant ERP yapıları
- B2B/B2C e-ticaret şirketleri

---

## ✨ Özellikler

### 🔌 Veri Bağlantıları
- ✅ **MSSQL** (Microsoft SQL Server)
- ✅ **PostgreSQL**
- ✅ **MySQL / MariaDB**
- ✅ **REST API** entegrasyonu
- ✅ Multi-tenant destek
- ✅ View kütüphane sistemi (Cross-database view deployment)

### 🤖 AI & ChatGPT Entegrasyonu
- ✅ **Multi-AI Provider Sistemi**:
  - OpenAI (GPT-4, GPT-3.5)
  - Anthropic Claude
  - Google Gemini
  - xAI Grok
  - Local LLM (Ollama)
- ✅ Doğal Dil → SQL dönüştürme
- ✅ Akıllı rapor önerileri
- ✅ Konuşarak veri analizi

### 📊 Dashboard & Raporlama
- ✅ **190+ Hazır Rapor**:
  - LOGO ERP raporları (160+)
  - NEBIM V3 raporları (30+)
- ✅ Drag-drop dashboard builder
- ✅ İnteraktif pivot tablolar
- ✅ Gerçek zamanlı grafikler (Recharts)
- ✅ CSV/Excel/PDF export
- ✅ Özelleştirilebilir widget'lar

### 🔔 Alert Sistemi
- ✅ **Threshold-based Alerts**
- ✅ Multi-channel notifications:
  - 📧 Email
  - 📱 WhatsApp
  - 💬 Telegram
  - 📲 SMS
- ✅ Zamanlanmış raporlar
- ✅ Otomatik tetikleme kuralları

### 🌍 Çoklu Dil Desteği
- 🇹🇷 Türkçe (varsayılan)
- 🇬🇧 İngilizce
- 🇸🇦 Arapça
- 🇹🇯 Kürtçe

### 🔐 Güvenlik & Yetkilendirme
- ✅ Supabase Auth entegrasyonu
- ✅ Role-based access control (RBAC)
- ✅ Row-level security (RLS)
- ✅ Tenant isolation
- ✅ Audit logging

### 🖥️ Masaüstü Uygulama
- ✅ **Windows** (NSIS, Portable, MSI)
- ✅ **macOS** (DMG, Apple Silicon + Intel)
- ✅ **Linux** (AppImage, deb, rpm, snap)
- ✅ Auto-update mekanizması
- ✅ Sistem tray desteği
- ✅ Offline çalışma

---

## 🖼️ Ekran Görüntüleri

### Dashboard Yöneticisi
```
[Dashboard görünümü buraya eklenecek]
```

### SQL Lab
```
[SQL Lab görünümü buraya eklenecek]
```

### AI Chat
```
[AI Chat görünümü buraya eklenecek]
```

### View Kütüphanesi
```
[View Library görünümü buraya eklenecek]
```

---

## 🚀 Kurulum

### Web Versiyonu (Development)

```bash
# Repoyu klonla
git clone https://github.com/exfin/exfin-insight.git
cd exfin-insight

# Bağımlılıkları yükle
npm install
# veya
pnpm install

# Development server başlat
npm run dev

# Tarayıcıda aç: http://localhost:5173
```

### Masaüstü Versiyonu (Development)

```bash
# Electron dev mode
npm run electron:dev
```

---

## 🔨 Build İşlemleri

Detaylı build talimatları için [`BUILD_INSTRUCTIONS.md`](BUILD_INSTRUCTIONS.md) dosyasına bakınız.

### Hızlı Build Komutları

```bash
# Web Build
npm run build

# Windows (NSIS + Portable + MSI)
npm run package:win

# macOS (DMG + ZIP, Intel + ARM)
npm run package:mac

# Linux (AppImage + deb + rpm + snap)
npm run package:linux

# Tüm platformlar (önerilmez)
npm run electron:build:all
```

### Build Gereksinimleri

| Platform | Gereksinimler |
|----------|--------------|
| **Windows** | Windows 10/11, Visual Studio Build Tools, Windows SDK |
| **macOS** | macOS 10.15+, Xcode CLI Tools, Apple Developer Account (opsiyonel) |
| **Linux** | Ubuntu 20.04+, build-essential, rpm, fakeroot |

---

## 📚 Kullanım

### 1️⃣ İlk Giriş

Demo hesabı:
```
Email: demo@exfin.com
Password: demo123
```

### 2️⃣ Veri Kaynağı Ekleme

1. **Veri Kaynakları** → **Yeni Bağlantı Ekle**
2. Veritabanı türünü seçin (MSSQL/PostgreSQL/MySQL)
3. Bağlantı bilgilerini girin
4. **Test Et** → **Kaydet**

### 3️⃣ View Kütüphanesi Kullanımı

1. **Veri Kaynakları** → **View Kütüphanesi** tab
2. **View'ları Keşfet** → Bağlantı seçin
3. İstediğiniz view'ları seçin → **Kaydet**
4. **Kütüphanem** → View'ı seçin → **Deploy Et**
5. Hedef bağlantıyı seçin → **Deploy**

### 4️⃣ Dashboard Oluşturma

1. **Dashboard'lar** → **Yeni Dashboard**
2. Widget'ları sürükle-bırak
3. Veri kaynaklarını bağla
4. Özelleştir ve kaydet

### 5️⃣ AI Chat Kullanımı

1. **AI Chat** sekmesi
2. AI provider seçin (OpenAI/Claude/Gemini/Grok)
3. Doğal dilde soru sorun:
   - "Bu ayki satış toplam nedir?"
   - "En çok satan ürünleri göster"
   - "Stok durumu kritik olan ürünleri listele"
4. AI otomatik SQL oluşturur ve sonuçları gösterir

---

## 🛠️ Teknoloji Stack

### Frontend
- **Framework:** React 18.3.1
- **Build Tool:** Vite 6.3.5
- **Styling:** Tailwind CSS 4.1.12
- **UI Components:** Radix UI, Material-UI
- **State Management:** React Hooks
- **Charts:** Recharts 2.15.2
- **Drag & Drop:** react-dnd, react-grid-layout
- **i18n:** i18next, react-i18next

### Backend
- **Runtime:** Deno (Supabase Edge Functions)
- **Web Framework:** Hono
- **Database:** Supabase (PostgreSQL)
- **Auth:** Supabase Auth
- **Storage:** Supabase Storage
- **Cache:** Supabase KV Store

### Desktop
- **Framework:** Electron 34.0.0
- **Builder:** electron-builder 25.2.0
- **Auto-Update:** electron-updater

### AI Integration
- **OpenAI:** GPT-4, GPT-3.5-turbo
- **Anthropic:** Claude 3 (Opus, Sonnet, Haiku)
- **Google:** Gemini Pro
- **xAI:** Grok
- **Local:** Ollama (LLaMA 2, Mistral, etc.)

---

## 🤝 Katkıda Bulunma

Katkılarınızı bekliyoruz! Lütfen aşağıdaki adımları izleyin:

1. Fork yapın
2. Feature branch oluşturun (`git checkout -b feature/amazing-feature`)
3. Commit yapın (`git commit -m 'Add amazing feature'`)
4. Push edin (`git push origin feature/amazing-feature`)
5. Pull Request açın

### Code Style
- ESLint kurallarına uyun
- Prettier ile format edin
- TypeScript kullanın
- Anlamlı commit mesajları yazın

---

## 📄 Lisans

Bu proje ticari lisans altındadır. Detaylar için [LICENSE.txt](LICENSE.txt) dosyasına bakınız.

**Kullanım Koşulları:**
- ✅ Tek kullanıcı lisansı: 1 bilgisayar
- ✅ Kurumsal lisans: Sınırsız kullanıcı
- ❌ Kaynak kod değişikliği yasaktır
- ❌ Yeniden dağıtım yasaktır

### Kurumsal Lisans

Kurumsal lisans, özel deployment veya toplu indirim için:
- 📧 **Email:** enterprise@exfin.com
- 📞 **Tel:** +90 XXX XXX XX XX

---

## 💡 Destek

### Teknik Destek
- 📧 **Email:** support@exfin.com
- 💬 **Forum:** https://community.exfin.com
- 📚 **Dokümantasyon:** https://docs.exfin.com

### Satış & İş Geliştirme
- 📧 **Email:** sales@exfin.com
- 🌐 **Website:** https://exfin.com

### Bug Raporlama
- 🐛 **GitHub Issues:** https://github.com/exfin/exfin-insight/issues

---

## 🎓 Eğitim & Dökümanlar

- 📖 [Kullanım Kılavuzu](https://docs.exfin.com/user-guide)
- 🎬 [Video Eğitimler](https://docs.exfin.com/tutorials)
- 🔧 [API Dokümantasyonu](https://docs.exfin.com/api)
- 🏗️ [Build Talimatları](BUILD_INSTRUCTIONS.md)
- 🚀 [Deployment Rehberi](https://docs.exfin.com/deployment)

---

## 🏆 Öne Çıkan Özellikler

| Özellik | EXFIN Insight | LogoMind | Diğer BI Araçları |
|---------|---------------|----------|-------------------|
| LOGO ERP Entegrasyonu | ✅ 160+ Rapor | ✅ | ❌ |
| NEBIM V3 Entegrasyonu | ✅ 30+ Rapor | ❌ | ❌ |
| AI ChatGPT | ✅ Multi-provider | ⚠️ Sınırlı | ❌ |
| View Kütüphanesi | ✅ Cross-DB | ❌ | ❌ |
| Masaüstü Uygulama | ✅ Win/Mac/Linux | ❌ | ⚠️ Bazılarında |
| Offline Çalışma | ✅ | ❌ | ❌ |
| Multi-tenant | ✅ | ✅ | ⚠️ Bazılarında |
| Açık Kaynak | ❌ Ticari | ❌ Ticari | ⚠️ Karışık |
| Türkçe Destek | ✅ Tam | ✅ Tam | ⚠️ Kısmi |

---

## 📊 Roadmap

### v1.1.0 (Q2 2024)
- [ ] SAP Business One entegrasyonu
- [ ] Advanced ML modelleri
- [ ] Mobile app (iOS/Android)
- [ ] Real-time collaboration

### v1.2.0 (Q3 2024)
- [ ] Blockchain analytics
- [ ] Advanced security features
- [ ] Custom plugin system
- [ ] Cloud deployment options

### v2.0.0 (Q4 2024)
- [ ] Microservices architecture
- [ ] Kubernetes support
- [ ] Advanced AI forecasting
- [ ] White-label solutions

---

<div align="center">
  
  **Made with ❤️ by EXFIN Team**
  
  [Website](https://exfin.com) · [Docs](https://docs.exfin.com) · [Community](https://community.exfin.com) · [Twitter](https://twitter.com/exfin)
  
  © 2024 EXFIN. All rights reserved.
  
</div>
