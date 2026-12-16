EXFIN Insight API — installer branding
======================================
icon.ico (installer root)  : NSIS MUI + Desktop/Start Menu shortcuts + ARP DisplayIcon
                             + WinForms ApplicationIcon / Form.Icon
exfin-insight-256.png      : 256px PNG — WinForms header PictureBox (embedded resource)

Not: Resmi Logo ERP ikonu kullanılmaz (marka belirsizliği). Ürün markası EXFIN Insight.

icon.ico format: classic BI_RGB (BMP) frames — PNG-compressed ICO can show blank on Desktop .lnk.

Build:
  cd services\exfin-api\installer
  .\build.ps1 -Version 1.0.12
