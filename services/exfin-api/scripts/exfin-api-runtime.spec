# -*- mode: python ; coding: utf-8 -*-
# PyInstaller: ExfinApi.exe - Windows API runtime (self-contained)
#
#   cd services\exfin-api
#   pip install -r requirements.txt pyinstaller
#   pyinstaller scripts\exfin-api-runtime.spec
#
# Output: dist\ExfinApi.exe
# Service: ExfinApi.exe --host 0.0.0.0 --port 8000

from pathlib import Path

SPECDIR = Path(SPECPATH)
ROOT = SPECDIR.parent

block_cipher = None

# Bundle query YAML + config next to frozen tree (also copied by prepare-payload)
_datas = []
_config_dir = ROOT / 'config'
if _config_dir.is_dir():
    _datas.append((str(_config_dir), 'config'))
_root_yaml = ROOT / 'config.yaml'
if _root_yaml.is_file():
    _datas.append((str(_root_yaml), '.'))
_env_example = ROOT / '.env.example'
if _env_example.is_file():
    _datas.append((str(_env_example), '.'))

# EXFIN Insight brand icon (same asset as WinForms Setup / NSIS shortcuts)
_icon = ROOT / 'installer' / 'icon.ico'
if not _icon.is_file():
    _icon = None

hidden = [
    'uvicorn',
    'uvicorn.logging',
    'uvicorn.loops',
    'uvicorn.loops.auto',
    'uvicorn.protocols',
    'uvicorn.protocols.http',
    'uvicorn.protocols.http.auto',
    'uvicorn.protocols.http.h11_impl',
    'uvicorn.protocols.http.httptools_impl',
    'uvicorn.protocols.websockets',
    'uvicorn.protocols.websockets.auto',
    'uvicorn.protocols.websockets.wsproto_impl',
    'uvicorn.protocols.websockets.websockets_impl',
    'uvicorn.lifespan',
    'uvicorn.lifespan.on',
    'uvicorn.lifespan.off',
    'fastapi',
    'starlette',
    'pydantic',
    'pydantic_settings',
    'pydantic.deprecated.decorator',
    'dotenv',
    'yaml',
    'pyodbc',
    'asyncpg',
    'httpx',
    'httpx._transports.default',
    'anyio',
    'anyio._backends._asyncio',
    'multipart',
    'python_multipart',
    'cryptography',
    'redis',
    'pika',
    'app',
    'app.main',
    'app.config',
    'app.logging_config',
    'app.cache',
    'app.rabbitmq',
    'app.worker_main',
    'app.metrics',
    'app.rate_limit',
    'app.routers',
    'app.routers.ai',
    'app.routers.auth',
    'app.routers.companies',
    'app.routers.connections',
    'app.routers.database',
    'app.routers.health',
    'app.routers.host_admin',
    'app.routers.jobs',
    'app.routers.logo_object',
    'app.routers.logo_rest',
    'app.routers.metrics_router',
    'app.routers.queries',
    'app.routers.realtime',
    'app.routers.schema',
    'app.routers.setup',
    'app.clients',
    'app.clients.connections',
    'app.clients.catalog',
    'app.clients.mssql',
    'app.clients.logo_rest',
    'app.clients.logo_object_adapter',
    'app.clients.object_catalog',
    'app.clients.rest_catalog',
    'app.clients.github_queries_sync',
    'app.clients.windows_host',
    'app.logo_object_log',
    'app.middleware',
    'app.middleware.auth',
    'app.middleware.host_admin',
    'app.middleware.tenant',
    'winreg',
    'ctypes',
    'win32com',
    'win32com.client',
    'pythoncom',
    'pywintypes',
    'win32api',
    'app.models',
    'app.models.schemas',
    'app.merkez_license',
    'app.realtime',
    'app.realtime.hub',
    'app.realtime.invalidation',
    'app.realtime.poller',
    'app.security',
    'app.security.crypto',
]

a = Analysis(
    [str(ROOT / 'run.py')],
    pathex=[str(ROOT)],
    binaries=[],
    datas=_datas,
    hiddenimports=hidden,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['tkinter', 'matplotlib', 'numpy', 'pandas'],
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
    name='ExfinApi',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    uac_admin=False,
    icon=str(_icon) if _icon is not None else None,
)
