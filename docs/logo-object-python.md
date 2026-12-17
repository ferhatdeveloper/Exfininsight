# Logo Object — Python bağlantısı (win32com)

**Okuma = MSSQL.** Object yalnızca yazma / nadir admin (opt-in). Bu sayfa COM kurulumunu özetler.

## Resmi ProgID

Logo docs: `CreateObject("UnityObjects.UnityApplication")`.

```python
import win32com.client

app = win32com.client.Dispatch("UnityObjects.UnityApplication")
ok = app.Login("KULLANICI", "SIFRE", "001")  # firma; bazi surumlerde + period
# app.Disconnect()
```

ExfinApi aday sırası (ilk kayıtlı olan):  
`UnityObjects.UnityApplication` → `Logo.Object` → `UnityAppServer` → …

## 80040154 / CLSID sıfır

DLL dosyası (`C:\LOGO\TIGERWINGS\LOBJECTS.dll`) **var** ama ProgID kayıtlı değilse Dispatch başarısız olur.

1. **Yönetici** CMD veya WinForms Setup → **DLL'i kaydet (regsvr32)**  
2. Tercihen Logo klasöründe **REGISTER.BAT** (Yönetici) — `LOBJECTS.exe` kaydı dahil  
3. Elle:

```bat
%SystemRoot%\SysWOW64\regsvr32.exe "C:\LOGO\TIGERWINGS\LOBJECTS.dll"
"C:\LOGO\TIGERWINGS\LOBJECTS.exe" /RegServer
```

32-bit DLL → **SysWOW64\regsvr32**; 64-bit DLL → System32\regsvr32.

## 32-bit vs 64-bit

| Durum | Sonuç |
|-------|--------|
| `LOBJECTS.dll` 32-bit in-proc + 64-bit Python/ExfinApi | Genelde **80040154** (bitlik uyuşmazlığı) |
| `LOBJECTS.exe` out-of-proc kayıtlı | 64-bit istemci Dispatch edebilir |
| 32-bit Python + 32-bit pywin32 | In-proc DLL ile uyumlu olabilir |

ExfinApi Setup paketi **64-bit** PyInstaller ile üretilir → üretimde **LOBJECTS.exe /RegServer** (veya REGISTER.BAT) kritik.

## ExfinApi ortam

```env
LOGO_OBJECT_ENABLED=true
LOGO_OBJECT_WRITE_ENABLED=true    # yazma; MSSQL DML yok
LOGO_OBJECT_READ_VIA_OBJECT=false # okuma MSSQL
LOGO_OBJECT_DLL_PATH=C:\LOGO\TIGERWINGS\LOBJECTS.dll
LOGO_OBJECT_PROGID=UnityObjects.UnityApplication
LOGO_OBJECT_USERNAME=...
LOGO_OBJECT_PASSWORD=...
```

Path’te çift escape (`C:\\\\LOGO`) olmamalı; Setup 1.0.34+ normalize eder.

Test: WinForms **Object ile kontrol (Login)** veya `POST /api/v1/setup/test-object`.

## Kaynaklar

- [Logo Objects Login](https://docs.logo.com.tr/public/wua/logo-objects/logo-objects-kuetuephanesi/unityapplication/login)
- Polaris: DLL Register / REGISTER.BAT
- Adapter: `services/exfin-api/app/clients/logo_object_adapter.py`
