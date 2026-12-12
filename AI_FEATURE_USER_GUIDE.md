# 🤖 AI Rapor Yorumlama - Kullanıcı Kılavuzu

## Hızlı Başlangıç

EXFIN Insight platformunuza **AI ile Rapor Yorumlama** özelliği eklenmiştir! 🎉

### Nasıl Kullanılır?

#### Yöntem 1: Rapor Sayfasından
1. **ERP Raporları** tab'ına gidin
2. Bir rapor seçin ve çalıştırın
3. **"AI ile Yorumla"** butonuna tıklayın (✨ Sparkles ikonu)
4. Sağdan açılan panelde otomatik analizi görün!

#### Yöntem 2: Global AI Asistan
1. Üst menüde **"AI Asistan"** butonuna tıklayın
2. Genel sorularınızı sorun
3. "Bu ayki en çok satan 10 ürün" gibi hızlı sorgular çalıştırın

## 🎯 Özellikler

### 📊 Otomatik Rapor Analizi
Bir rapor açtığınızda AI otomatik olarak:
- Rapor özetini çıkarır
- Önemli bulguları listeler
- Aksiyon önerileri sunar

**Örnek Çıktı:**
```
📊 Cari Hesap Bakiye Raporu analiz edildi.

Bu rapor Cari Hesap kategorisinde yer alıyor ve toplam 156 kayıt içeriyor. 
Sorgu performansı mükemmel - sadece 45ms içinde tamamlandı.

🔍 Önemli Bulgular:
• Toplam 156 cari hesap kaydı
• Sorgu 45ms içinde tamamlandı

💡 Öneriler:
• Yüksek bakiyeli müşterilerle iletişime geçin
```

### 💬 Akıllı Sohbet
AI ile doğal dilde sohbet edin:
- "Bu rapordaki en önemli bulgular neler?"
- "Verilerdeki trendleri açıkla"
- "Düşük stok seviyesindeki ürünler hangileri?"

### 🌍 Çok Dilli
4 dil desteği:
- 🇹🇷 **Türkçe**
- 🇬🇧 **English**
- 🇸🇦 **العربية** (Arapça)
- 🌍 **Sorani** (Kürtçe)

Dil değiştirdiğinizde hem arayüz hem de AI yanıtları anında güncellenir!

### 📋 SQL Kopyalama
AI tarafından üretilen SQL sorgularını:
- Tek tıkla kopyalayın
- SQL Lab'de çalıştırın
- Öğrenin ve özelleştirin

## 🎨 Arayüz

### Panel Düzeni
```
┌──────────────────────────────┐
│ 🤖 AI Asistan                │ Header (Logo, Dil)
├──────────────────────────────┤
│ 📊 156 kayıt | ⚡ 45ms       │ Context Badges
├──────────────────────────────┤
│                              │
│  [AI] Rapor analiz edildi... │ Mesajlar
│       ├─ 🔍 Önemli Bulgular  │ (AI + Kullanıcı)
│       └─ 💡 Öneriler         │
│                              │
│  [Sen] En önemli bulgular?   │
│                              │
├──────────────────────────────┤
│ [Hızlı Sorular Butonları]    │ Quick Actions
├──────────────────────────────┤
│ Mesajınızı yazın... [Gönder] │ Input Area
└──────────────────────────────┘
```

## 💡 Kullanım Örnekleri

### Örnek 1: Satış Analizi
```
Siz: "Bu ayki satış performansını özetle"

AI: "Ocak ayı satış analizi:
     • Toplam 1.234 fatura
     • 45.678,90 TL toplam satış
     • Ortalama fatura: 37 TL
     
     Öneriler:
     • En yüksek satış yapan müşterilere odaklanın
     • Düşük performanslı dönemleri analiz edin"
```

### Örnek 2: Stok Uyarısı
```
Siz: "Hangi ürünler kritik seviyede?"

AI: "Kritik stok seviyesi raporuna göre:
     • 23 ürün minimum seviyenin altında
     • Toplam eksik: 456 adet
     
     Öneriler:
     • Acil sipariş verilmesi gereken ürünleri gör
     • Hızlı hareket eden ürünler için stok artır"
```

### Örnek 3: SQL Öğrenme
```
Siz: "Son 30 günün satışlarını nasıl çekerim?"

AI: "İşte SQL sorgusu:

    SELECT 
      C.CODE as MusteriKodu,
      SUM(I.NETTOTAL) as ToplamSatis
    FROM LG_001_2025_INVOICE I
    INNER JOIN LG_001_2025_CLCARD C 
      ON I.CLIENTREF = C.LOGICALREF
    WHERE I.DATE_ >= GETDATE() - 30
    GROUP BY C.CODE
    ORDER BY ToplamSatis DESC
    
    [Kopyala] butonu ile SQL'i kopyalayabilirsiniz."
```

## ⚡ Hızlı Sorular

Her rapor için özel hızlı sorular gösterilir:

**Rapor Açıkken:**
- Bu rapordaki en önemli bulgular neler?
- Verilerdeki trendleri açıkla
- Bu sonuçlara göre önerilerin neler?

**Genel Kullanımda:**
- Bu ayki en çok satan 10 ürün
- Vadesi geçmiş alacaklar
- Kritik stok seviyeleri

## 🎯 İpuçları

### ✅ İyi Sorular
- "Son 3 ayın satış trendini analiz et"
- "Hangi müşteriler en çok alışveriş yapıyor?"
- "Stok devir hızı düşük olan ürünler hangileri?"

### ❌ Kaçınılması Gerekenler
- Çok genel sorular: "Rapor hakkında ne düşünüyorsun?"
- Birden fazla konu: "Satış, stok ve cari durumu anlat"
- İlgisiz sorular: Platform dışı konular

## 🔧 Kısayollar

| İşlem | Kısayol |
|-------|---------|
| Mesaj gönder | `Enter` |
| Yeni satır | `Shift + Enter` |
| SQL kopyala | Kopyala butonu |
| Panel kapat | `X` butonu veya overlay tıklama |
| Dil değiştir | Üst sağ select menü |

## 🌟 Pro İpuçları

1. **Context Kullanın**: Panel bir raporla açıldığında o rapor hakkında soru sorun
2. **SQL'i Öğrenin**: AI'ın ürettiği SQL'leri inceleyin ve öğrenin
3. **Dil Değiştirin**: Farklı dillerde nasıl sorular sorulduğunu görün
4. **Hızlı Sorular**: Başlangıç için hazır soruları kullanın

## 🎓 Sık Sorulan Sorular

**S: AI gerçek mi yoksa simülasyon mu?**
A: Şu an demo modunda çalışıyor. Production'da gerçek AI entegrasyonu yapılacak.

**S: Hangi raporlarda kullanabilirim?**
A: Tüm LOGO ve NEBIM raporlarında kullanabilirsiniz.

**S: Dil değişince mesaj geçmişi silinir mi?**
A: Hayır, sadece arayüz dili değişir. Geçmiş korunur.

**S: SQL'leri değiştirebilir miyim?**
A: Evet! Kopyalayıp SQL Lab'de özelleştirebilirsiniz.

**S: Mobil cihazlarda çalışır mı?**
A: Evet, responsive tasarım sayesinde tüm cihazlarda çalışır.

## 🚀 Gelecek Özellikler

Yakında eklenecek:
- [ ] Gerçek AI entegrasyonu (OpenAI/Local LLM)
- [ ] Chart önerileri
- [ ] Sohbet geçmişini kaydetme
- [ ] Favorilere ekleme
- [ ] Sohbet paylaşma
- [ ] Daha fazla dil desteği

## 📞 Destek

Sorun mu yaşıyorsunuz?
- 📧 Email: support@exfin-insight.com
- 💬 Chat: Platform içi destek
- 📚 Docs: /docs/ai-assistant

---

**EXFIN Insight** - Enterprise BI Platform
*Made with ❤️ for LOGO & NEBIM ERP Users*
