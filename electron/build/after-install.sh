#!/bin/bash
# Post-installation script for Linux

# Desktop dosyasını doğru konuma kopyala
if [ -d "/usr/share/applications" ]; then
    cp -f /opt/EXFIN\ Insight/exfin-insight.desktop /usr/share/applications/
    chmod 644 /usr/share/applications/exfin-insight.desktop
fi

# İcon'ları kopyala
if [ -d "/usr/share/icons" ]; then
    mkdir -p /usr/share/icons/hicolor/512x512/apps
    cp -f /opt/EXFIN\ Insight/resources/app/electron/icons/icon.png /usr/share/icons/hicolor/512x512/apps/exfin-insight.png
fi

# Desktop database güncelle
if command -v update-desktop-database &> /dev/null; then
    update-desktop-database /usr/share/applications
fi

# Icon cache güncelle
if command -v gtk-update-icon-cache &> /dev/null; then
    gtk-update-icon-cache -f -t /usr/share/icons/hicolor
fi

echo "EXFIN Insight başarıyla kuruldu!"
exit 0
