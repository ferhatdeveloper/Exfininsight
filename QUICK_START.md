# ⚡ EXFIN Insight - Hızlı Başlangıç

## 🚀 5 Dakikada Çalıştır

### 1. Supabase Projesini Hazırla
```bash
# Supabase'de zaten deploy edilmiş
# URL ve ANON_KEY'i al:
# https://supabase.com/dashboard → Project → Settings → API
```

### 2. Demo User Oluştur (İLK KURULUM)

**Tarayıcı Console'da çalıştır:**
```javascript
// F12 → Console

const SUPABASE_URL = 'https://YOUR_PROJECT.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_ANON_KEY';

fetch(`${SUPABASE_URL}/functions/v1/make-server-16fff41c/init-demo`, {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json'
  }
})
.then(r => r.json())
.then(d => console.log('✅ Demo created:', d));
```

### 3. Login!

```
URL: https://your-app-url.vercel.app

Email: demo@exfin.com
Password: demo123
```

**Tebrikler! 🎉 Artık kullanabilirsiniz!**

---

## 📝 Environment Variables

Local development için:

```bash
# .env dosyası oluştur
VITE_SUPABASE_URL=https://xxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
VITE_CUSTOMER_API_URL=http://192.168.1.100:8080/api
VITE_CUSTOMER_API_KEY=your-api-key
VITE_OPENAI_API_KEY=sk-proj-... (optional)
```

```bash
npm install
npm run dev
```

---

## 🎯 Özellikler

- ✅ **190+ LOGO/NEBIM Raporu**
- ✅ **AI Chat** (Türkçe NL-to-SQL)
- ✅ **CSV/Excel Export**
- ✅ **4 Dil** (TR/EN/AR/Sorani)
- ✅ **Dark/Light Theme**
- ✅ **Real-time Dashboard**
- ✅ **Multi-Tenant**

---

## 🔧 Sorun mu var?

### Login çalışmıyor?
→ [LOGIN_FIX.md](./LOGIN_FIX.md) dosyasına bak

### Backend bağlantı hatası?
→ [DEPLOYMENT.md](./DEPLOYMENT.md) dosyasına bak

### Detaylı dokümantasyon?
→ [README.md](./README.md) dosyasına bak

---

## 📞 Destek

- **Email:** support@exfin.com
- **GitHub:** [Issues](https://github.com/exfin/insight/issues)

---

**Made with ❤️ by EXFIN Team**
