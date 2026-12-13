# EXFIN Insight API — Kurulum paketi (NSIS + WinForms)

RetailEX DeskApp / Portable modeline benzer **hafif** Windows kurulum:

| Parça | Rol |
|--------|-----|
| **`EXFIN.InsightAPI-Setup-*.exe`** | NSIS installer (dosyaları `Program Files\EXFIN\InsightAPI` altına koyar) |
| **`ExfinApi.Setup.exe`** | WinForms sihirbaz — MSSQL, **Object DLL yolu**, API port, Windows Service |
| **API runtime** | `ExfinApi.exe` (PyInstaller self-contained) + `app/` / `config/` |

```text
[ BI istemci ] --HTTP--> [ Bu paket @ ERP sunucu ] --> MSSQL / Object DLL
```

## Build (Windows)

```powershell
# Gereksinim
choco install nsis dotnet-8.0-sdk
# opsiyonel servis yöneticisi
choco install nssm

cd services\exfin-api\installer
.\build.ps1
.\build.ps1 -Version 1.0.1
```

Çıktı: `installer\output\EXFIN.InsightAPI-Setup-<version>.exe`

## Sunucuda kurulum

1. Setup EXE’yi **veri çekilecek Windows sunucuya** kopyala  
2. Yönetici olarak çalıştır (NSIS)  
3. WinForms **API Setup** açılır → MSSQL + Object DLL (Gözat) → Kaydet ve kur  
4. Health: `http://127.0.0.1:8000/api/v1/health`  
5. BI istemci `.env`: `VITE_EXFIN_API_URL=http://<sunucu-ip>:8000`

## Klasörler

```
installer/
  ExfinApi.Setup/     # .NET 8 WinForms (self-contained single-file)
  setup.nsi           # NSIS (RetailEX portable-installer.nsi deseni)
  build.ps1
  prepare-payload.ps1
  install-service.ps1
  uninstall-service.ps1
  payload/            # stage (gitignore içerik)
  output/             # NSIS çıktısı
```

## Notlar

- MessageBox metinleri ASCII (RetailEX NSIS Türkçe bozulmasın kuralı).  
- WinForms UI Türkçe/ASCII karışık; tema RetailEX `UiTheme` (slate + EXFIN navy).  
- PyInstaller `ExfinApiSetup` yerine bu paket tercih edilir — daha hafif ve NSIS standart.  
