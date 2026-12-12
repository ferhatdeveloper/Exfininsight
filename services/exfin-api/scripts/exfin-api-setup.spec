# -*- mode: python ; coding: utf-8 -*-
# PyInstaller: ExfinApiSetup.exe — VERİ SUNUCUSU kurulum sihirbazı
#
#   cd services\exfin-api
#   pip install pyinstaller
#   pyinstaller scripts\exfin-api-setup.spec
#
# Çıktı: dist\ExfinApiSetup.exe  (yönetici UAC)

import sys
from pathlib import Path

SPECDIR = Path(SPECPATH)
ROOT = SPECDIR.parent

block_cipher = None

a = Analysis(
    [str(SPECDIR / 'server_setup_wizard.py')],
    pathex=[str(ROOT)],
    binaries=[],
    datas=[
        (str(ROOT / '.env.example'), '.'),
    ],
    hiddenimports=['pyodbc'],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='ExfinApiSetup',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    uac_admin=True,
)
