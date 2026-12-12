# EXFIN Insight Icon Gereksinimleri

Bu klasöre aşağıdaki icon dosyalarını eklemeniz gerekmektedir:

## Windows
- **icon.ico** (256x256, 128x128, 64x64, 48x48, 32x32, 16x16 boyutları içermeli)

## macOS
- **icon.icns** (16x16 - 1024x1024 tüm boyutları içermeli)

## Linux
- **icon.png** (512x512 PNG)
- **tray.png** (32x32 PNG - Tray icon için)

## Installer Görselleri
`/electron/build/` klasörüne:
- **installer-sidebar.bmp** (164x314 pixels, Windows installer yan panel)
- **dmg-background.png** (540x380 pixels, macOS DMG arka plan)

---

## Icon Oluşturma Araçları:

### Windows (.ico)
```bash
# ImageMagick kullanarak
convert icon.png -define icon:auto-resize=256,128,64,48,32,16 icon.ico
```

### macOS (.icns)
```bash
# iconutil kullanarak (macOS'ta)
mkdir icon.iconset
sips -z 16 16     icon.png --out icon.iconset/icon_16x16.png
sips -z 32 32     icon.png --out icon.iconset/icon_16x16@2x.png
sips -z 32 32     icon.png --out icon.iconset/icon_32x32.png
sips -z 64 64     icon.png --out icon.iconset/icon_32x32@2x.png
sips -z 128 128   icon.png --out icon.iconset/icon_128x128.png
sips -z 256 256   icon.png --out icon.iconset/icon_128x128@2x.png
sips -z 256 256   icon.png --out icon.iconset/icon_256x256.png
sips -z 512 512   icon.png --out icon.iconset/icon_256x256@2x.png
sips -z 512 512   icon.png --out icon.iconset/icon_512x512.png
sips -z 1024 1024 icon.png --out icon.iconset/icon_512x512@2x.png
iconutil -c icns icon.iconset
```

### Çevrimiçi Araçlar
- https://cloudconvert.com/png-to-ico
- https://cloudconvert.com/png-to-icns
- https://www.icoconverter.com/

---

## Öneri Logo Boyutları:
- Ana logo: 512x512 px (kare, şeffaf arka plan)
- Renk: EXFIN marka renkleri
- Format: PNG 32-bit (Alpha channel)
