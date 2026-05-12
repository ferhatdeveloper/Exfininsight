; NSIS Installer Script for EXFIN Insight
; Custom installer configuration

!macro customHeader
  ; Türkçe dil desteği
  !insertmacro MUI_LANGUAGE "Turkish"
  !insertmacro MUI_LANGUAGE "English"
!macroend

!macro customInstall
  ; Özel kurulum adımları
  DetailPrint "EXFIN Insight kuruluyor..."
  
  ; Firewall kuralı ekle (opsiyonel)
  ; DetailPrint "Güvenlik duvarı kuralları ayarlanıyor..."
  
  ; Registry kayıtları
  WriteRegStr HKLM "Software\EXFIN\Insight" "InstallPath" "$INSTDIR"
  WriteRegStr HKLM "Software\EXFIN\Insight" "Version" "${VERSION}"
!macroend

!macro customUnInstall
  ; Kaldırma işlemleri
  DetailPrint "EXFIN Insight kaldırılıyor..."
  
  ; Registry temizliği
  DeleteRegKey HKLM "Software\EXFIN\Insight"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}"
!macroend

!macro customInit
  ; İlk başlatma
  DetailPrint "Kurulum hazırlanıyor..."
  
  ; .NET Framework kontrolü (gerekirse)
  ; DetailPrint "Sistem gereksinimleri kontrol ediliyor..."
!macroend
