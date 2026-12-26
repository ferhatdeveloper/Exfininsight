#!/usr/bin/env python3
"""
EXFIN Insight API — Veri sunucusu kurulum sihirbazı

Bu araç ERP / MSSQL verisinin bulunduğu Windows sunucuda çalışır.
İstemci (BI UI / Electron) ayrı makinede kalır; sadece VITE_EXFIN_API_URL ile bu API'ye bağlanır.

Kullanım:
  python scripts/server_setup_wizard.py
  python scripts/server_setup_wizard.py --cli
  ExfinApiSetup.exe   (PyInstaller çıktısı)

Yönetici olarak çalıştırın (Windows Service kurulumu için).
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import threading
from pathlib import Path

# ---------------------------------------------------------------------------
# Paths — PyInstaller (frozen) vs kaynak ağaç
# ---------------------------------------------------------------------------

def app_root() -> Path:
    if getattr(sys, "frozen", False):
        # EXE yanında veya _MEIPASS içinde paketlenen içerik
        meipass = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
        # Tercih: EXE'nin kurulduğu klasör (kalıcı .env)
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


ROOT = app_root()
ENV_PATH = ROOT / ".env"
ENV_EXAMPLE = ROOT / ".env.example"
MARKER = ROOT / "data" / "setup.completed"
SERVICE_NAME = "ExfinApi"


def ensure_workdir() -> None:
    os.chdir(ROOT)
    (ROOT / "logs").mkdir(parents=True, exist_ok=True)
    (ROOT / "data").mkdir(parents=True, exist_ok=True)
    if not ENV_PATH.is_file() and ENV_EXAMPLE.is_file():
        ENV_PATH.write_text(ENV_EXAMPLE.read_text(encoding="utf-8"), encoding="utf-8")


def quote_env(value: str) -> str:
    s = "" if value is None else str(value)
    if not s:
        return ""
    if any(c in s for c in (' ', '#', '"', "'", "\\", "\n", "=")):
        return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'
    return s


def merge_env(updates: dict[str, str]) -> Path:
    lines: list[str] = []
    if ENV_PATH.is_file():
        lines = ENV_PATH.read_text(encoding="utf-8").splitlines()
    elif ENV_EXAMPLE.is_file():
        lines = ENV_EXAMPLE.read_text(encoding="utf-8").splitlines()

    key_re = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)=")
    seen: set[str] = set()
    out: list[str] = []
    for line in lines:
        stripped = line.strip()
        m = key_re.match(stripped) if stripped and not stripped.startswith("#") else None
        if m and m.group(1) in updates:
            k = m.group(1)
            out.append(f"{k}={quote_env(updates[k])}")
            seen.add(k)
            continue
        out.append(line)
    for k, v in updates.items():
        if k not in seen:
            out.append(f"{k}={quote_env(v)}")
    ENV_PATH.write_text("\n".join(out) + "\n", encoding="utf-8")
    return ENV_PATH


def bool_s(v: bool) -> str:
    return "true" if v else "false"


def find_python() -> str:
    if getattr(sys, "frozen", False):
        return sys.executable
    return sys.executable


def test_mssql(
    host: str,
    port: int,
    database: str,
    user: str,
    password: str,
    driver: str,
    encrypt: bool,
    trust: bool,
) -> tuple[bool, str]:
    try:
        import pyodbc  # type: ignore
    except ImportError:
        return False, "pyodbc yok. pip install pyodbc (ve ODBC Driver for SQL Server)"
    try:
        root = str(ROOT)
        if root not in sys.path:
            sys.path.insert(0, root)
        from app.clients.odbc_driver import connect_with_driver_fallback

        conn = connect_with_driver_fallback(
            pyodbc,
            host=host,
            port=int(port),
            database=database,
            user=user,
            password=password,
            driver=driver,
            encrypt=encrypt,
            trust=trust,
            timeout=8,
        )
        cur = conn.cursor()
        cur.execute("SELECT 1")
        cur.fetchone()
        cur.close()
        conn.close()
        return True, "MSSQL bağlantısı başarılı"
    except Exception as e:
        return False, f"MSSQL hata: {e}"


def install_windows_service(port: int) -> tuple[bool, str]:
    """NSSM veya pywin32 ile servis kur."""
    if sys.platform != "win32":
        return False, "Windows Service yalnızca Windows'ta kurulur"

    python = find_python()
    logs = ROOT / "logs"
    nssm = shutil_which("nssm")

    if nssm:
        cmds = [
            [nssm, "stop", SERVICE_NAME],
            [nssm, "remove", SERVICE_NAME, "confirm"],
        ]
        for c in cmds:
            subprocess.run(c, cwd=str(ROOT), capture_output=True)
        # Frozen: EXE doğrudan uvicorn entry yerine run.py / embedded
        if getattr(sys, "frozen", False):
            # Ana API EXE ayrı olabilir; setup EXE sadece yapılandırır.
            # Servis: python -m uvicorn ... veya ExfinApi.exe
            api_exe = ROOT / "ExfinApi.exe"
            if api_exe.is_file():
                install = [
                    nssm,
                    "install",
                    SERVICE_NAME,
                    str(api_exe),
                ]
            else:
                install = [
                    nssm,
                    "install",
                    SERVICE_NAME,
                    python,
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "0.0.0.0",
                    "--port",
                    str(port),
                ]
        else:
            install = [
                nssm,
                "install",
                SERVICE_NAME,
                python,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "0.0.0.0",
                "--port",
                str(port),
            ]
        r = subprocess.run(install, cwd=str(ROOT), capture_output=True, text=True)
        if r.returncode != 0 and "already" not in (r.stderr or "").lower():
            # continue setting anyway
            pass
        subprocess.run([nssm, "set", SERVICE_NAME, "AppDirectory", str(ROOT)], capture_output=True)
        subprocess.run(
            [nssm, "set", SERVICE_NAME, "DisplayName", "EXFIN Insight API"],
            capture_output=True,
        )
        subprocess.run(
            [
                nssm,
                "set",
                SERVICE_NAME,
                "Description",
                "Veri sunucusu API — MSSQL + opsiyonel Logo Object",
            ],
            capture_output=True,
        )
        subprocess.run([nssm, "set", SERVICE_NAME, "Start", "SERVICE_AUTO_START"], capture_output=True)
        subprocess.run(
            [nssm, "set", SERVICE_NAME, "AppStdout", str(logs / "service.out.log")],
            capture_output=True,
        )
        subprocess.run(
            [nssm, "set", SERVICE_NAME, "AppStderr", str(logs / "service.err.log")],
            capture_output=True,
        )
        subprocess.run(
            [
                nssm,
                "set",
                SERVICE_NAME,
                "AppEnvironmentExtra",
                f"PYTHONUNBUFFERED=1",
                f"API_PORT={port}",
                f"PORT={port}",
            ],
            capture_output=True,
        )
        start = subprocess.run([nssm, "start", SERVICE_NAME], capture_output=True, text=True)
        if start.returncode != 0:
            return True, (
                f"Servis kuruldu ama start uyarısı: {start.stderr or start.stdout}. "
                f"Health: http://127.0.0.1:{port}/api/v1/health"
            )
        return True, f"Windows Service '{SERVICE_NAME}' kuruldu ve başlatıldı. Health: http://127.0.0.1:{port}/api/v1/health"

    # Fallback pywin32 script
    ws = ROOT / "scripts" / "windows_service.py"
    if ws.is_file() and not getattr(sys, "frozen", False):
        subprocess.run([python, str(ws), "install"], cwd=str(ROOT))
        subprocess.run([python, str(ws), "start"], cwd=str(ROOT))
        return True, f"pywin32 servis kuruldu. Health: http://127.0.0.1:{port}/api/v1/health"

    return False, (
        "NSSM bulunamadı. https://nssm.cc veya choco install nssm. "
        f".env yazıldı — elle başlatın: python run.py  (port {port})"
    )


def shutil_which(cmd: str) -> str | None:
    from shutil import which

    return which(cmd)


# ---------------------------------------------------------------------------
# CLI wizard
# ---------------------------------------------------------------------------

def run_cli() -> int:
    ensure_workdir()
    print("=" * 60)
    print(" EXFIN Insight API — Veri sunucusu kurulumu")
    print(" Bu EXE/script ERP verisinin olduğu sunucuda çalışır.")
    print(" BI istemcisi ayrı makinede VITE_EXFIN_API_URL ile bağlanır.")
    print("=" * 60)

    host = input("MSSQL host [127.0.0.1]: ").strip() or "127.0.0.1"
    port_s = input("MSSQL port [1433]: ").strip() or "1433"
    database = input("MSSQL database: ").strip()
    user = input("MSSQL user [sa]: ").strip() or "sa"
    password = input("MSSQL password: ").strip()
    driver = input("ODBC driver [ODBC Driver 17 for SQL Server]: ").strip() or (
        "ODBC Driver 17 for SQL Server"
    )

    if not database:
        print("Database zorunlu.")
        return 1

    ok, msg = test_mssql(host, int(port_s), database, user, password, driver, False, True)
    print(msg)
    if not ok:
        cont = input("Yine de devam? [y/N]: ").strip().lower()
        if cont not in ("y", "yes", "e", "evet"):
            return 1

    print("Politika: Okuma=MSSQL | Yazma=Object (opsiyonel) | Object okuma onerilmez")
    obj_en = input("Logo Object etkin mi? [y/N]: ").strip().lower() in ("y", "yes", "e", "evet")
    obj_write = False
    obj_read = False
    idle_pol = "serialize"
    max_c = "1"
    dll = ""
    exe = ""
    progid = "UnityObjects.UnityApplication"
    if obj_en:
        dll = input("Object DLL tam yolu (örn. C:\\LOGO\\TIGERWINGS\\LOBJECTS.dll): ").strip()
        if dll and not Path(dll).is_file():
            print(f"UYARI: DLL bulunamadı: {dll}")
        exe = input("Object EXE yolu (opsiyonel): ").strip()
        progid = input("ProgID [UnityObjects.UnityApplication]: ").strip() or "UnityObjects.UnityApplication"
        obj_write = input(
            "Yazma: Object (opsiyonel)? (MSSQL DML acilmaz) [y/N]: "
        ).strip().lower() in ("y", "yes", "e", "evet")
        obj_read = input(
            "Object ile okuma (onerilmez)? [y/N]: "
        ).strip().lower() in ("y", "yes", "e", "evet")
        idle_pol = input(
            "Object yazma idle [serialize|reject|queue] (serialize): "
        ).strip().lower() or "serialize"
        if idle_pol not in ("serialize", "reject", "queue"):
            idle_pol = "serialize"
        max_c = input("Max eszamanli Object yazma [1]: ").strip() or "1"

    firm = input("Varsayılan firma no [001]: ").strip() or "001"
    period = input("Varsayılan dönem [01]: ").strip() or "01"
    api_port_s = input("API dinleme portu [8000]: ").strip() or "8000"
    api_port = int(api_port_s)

    updates = {
        "SETUP_COMPLETED": "true",
        "API_HOST": "0.0.0.0",
        "API_PORT": str(api_port),
        "PORT": str(api_port),
        "MSSQL_HOST": host,
        "MSSQL_PORT": port_s,
        "MSSQL_DATABASE": database,
        "MSSQL_USER": user,
        "MSSQL_PASSWORD": password,
        "MSSQL_DRIVER": driver,
        "MSSQL_ENCRYPT": "false",
        "MSSQL_TRUST_SERVER_CERTIFICATE": "true",
        "LOGO_OBJECT_ENABLED": bool_s(obj_en),
        "LOGO_OBJECT_WRITE_ENABLED": bool_s(obj_en and obj_write),
        "LOGO_OBJECT_READ_VIA_OBJECT": bool_s(obj_en and obj_read),
        "LOGO_OBJECT_IDLE_POLICY": idle_pol,
        "LOGO_OBJECT_MAX_CONCURRENT": str(max(1, int(max_c or "1"))),
        "LOGO_OBJECT_WRITE_QUEUE": "exfin.object.writes",
        "LOGO_OBJECT_DLL_PATH": dll,
        "LOGO_OBJECT_EXE_PATH": exe,
        "LOGO_OBJECT_PROGID": progid,
        "LOGO_OBJECT_MODE": "auto",
        "LOGO_OBJECT_CUSTOM_METHODS": "",
        "DEFAULT_FIRM_NO": firm,
        "DEFAULT_PERIOD": period,
        "FIRM_NO": firm,
        "PERIOD": period,
        "ALLOW_ENV_CONNECTION_FALLBACK": "true",
        "CORS_ORIGINS": "*",
    }
    path = merge_env(updates)
    MARKER.parent.mkdir(parents=True, exist_ok=True)
    MARKER.write_text("ok\n", encoding="utf-8")
    print(f".env yazıldı: {path}")

    if input("Windows Service kurulsun mu? [Y/n]: ").strip().lower() not in ("n", "no", "h"):
        sok, smsg = install_windows_service(api_port)
        print(smsg)
        if not sok:
            print("Elle başlatma: python run.py")
    else:
        print(f"Servis atlandı. Başlat: python run.py  →  http://0.0.0.0:{api_port}")

    print("\nİstemci tarafında (BI):")
    print(f"  VITE_EXFIN_API_URL=http://<bu-sunucu-ip>:{api_port}")
    return 0


# ---------------------------------------------------------------------------
# GUI (tkinter)
# ---------------------------------------------------------------------------

def run_gui() -> int:
    ensure_workdir()
    try:
        import tkinter as tk
        from tkinter import filedialog, messagebox, ttk
    except ImportError:
        print("tkinter yok — CLI kullanın: --cli")
        return run_cli()

    root = tk.Tk()
    root.title("EXFIN Insight API — Veri sunucusu kurulumu")
    root.geometry("640x720")
    root.minsize(560, 640)

    # State
    v_mssql_host = tk.StringVar(value="127.0.0.1")
    v_mssql_port = tk.StringVar(value="1433")
    v_mssql_db = tk.StringVar(value="")
    v_mssql_user = tk.StringVar(value="sa")
    v_mssql_pass = tk.StringVar(value="")
    v_driver = tk.StringVar(value="ODBC Driver 17 for SQL Server")
    v_obj = tk.BooleanVar(value=False)
    v_obj_write = tk.BooleanVar(value=False)
    v_obj_read = tk.BooleanVar(value=False)
    v_idle = tk.StringVar(value="serialize")
    v_max_c = tk.StringVar(value="1")
    v_dll = tk.StringVar(value="")
    v_exe = tk.StringVar(value="")
    v_progid = tk.StringVar(value="UnityObjects.UnityApplication")
    v_firm = tk.StringVar(value="001")
    v_period = tk.StringVar(value="01")
    v_api_port = tk.StringVar(value="8000")
    v_install_svc = tk.BooleanVar(value=True)
    status = tk.StringVar(value="ERP verisinin bulunduğu Windows sunucuda çalıştırın.")

    pad = {"padx": 12, "pady": 4}

    hdr = ttk.Frame(root)
    hdr.pack(fill="x", **pad)
    ttk.Label(
        hdr,
        text="Veri sunucusu API kurulumu",
        font=("Segoe UI", 14, "bold"),
    ).pack(anchor="w")
    ttk.Label(
        hdr,
        text="BI istemcisi ayrıdır. Bu sihirbaz yalnızca sunucu API + Object DLL ayarlarını yapar.",
        wraplength=580,
    ).pack(anchor="w")

    nb = ttk.Notebook(root)
    nb.pack(fill="both", expand=True, padx=12, pady=8)

    # --- Tab MSSQL ---
    t1 = ttk.Frame(nb)
    nb.add(t1, text="1. MSSQL")
    for label, var, show in [
        ("Host", v_mssql_host, None),
        ("Port", v_mssql_port, None),
        ("Database", v_mssql_db, None),
        ("Kullanıcı", v_mssql_user, None),
        ("Şifre", v_mssql_pass, "*"),
        ("ODBC Driver", v_driver, None),
    ]:
        row = ttk.Frame(t1)
        row.pack(fill="x", **pad)
        ttk.Label(row, text=label, width=14).pack(side="left")
        ttk.Entry(row, textvariable=var, show=show or "").pack(side="left", fill="x", expand=True)

    def do_test():
        ok, msg = test_mssql(
            v_mssql_host.get().strip(),
            int(v_mssql_port.get() or "1433"),
            v_mssql_db.get().strip(),
            v_mssql_user.get().strip(),
            v_mssql_pass.get(),
            v_driver.get().strip(),
            False,
            True,
        )
        status.set(msg)
        (messagebox.showinfo if ok else messagebox.showerror)("MSSQL test", msg)

    ttk.Button(t1, text="Bağlantıyı test et", command=do_test).pack(anchor="e", **pad)

    # --- Tab Object ---
    t2 = ttk.Frame(nb)
    nb.add(t2, text="2. Object DLL")
    ttk.Label(
        t2,
        text="Okuma: MSSQL  |  Yazma: Object (opsiyonel)  |  Object ile okuma (onerilmez)",
        foreground="#555",
    ).pack(anchor="w", **pad)
    ttk.Checkbutton(
        t2,
        text="Logo Object etkin (opsiyonel; havuz sorguları yine MSSQL kullanır)",
        variable=v_obj,
    ).pack(anchor="w", **pad)

    chk_write = ttk.Checkbutton(
        t2,
        text="Yazma: Object (opsiyonel) — belge / write-from-query; MSSQL DML acilmaz",
        variable=v_obj_write,
        state="disabled",
    )
    chk_write.pack(anchor="w", padx=24, pady=2)

    chk_read = ttk.Checkbutton(
        t2,
        text="Object ile okuma (onerilmez) — get_table / COM; varsayilan kapali",
        variable=v_obj_read,
        state="disabled",
    )
    chk_read.pack(anchor="w", padx=24, pady=2)

    idle_row = ttk.Frame(t2)
    idle_row.pack(fill="x", **pad)
    ttk.Label(idle_row, text="Idle policy", width=14).pack(side="left")
    idle_cb = ttk.Combobox(
        idle_row,
        textvariable=v_idle,
        values=("serialize", "reject", "queue"),
        state="disabled",
        width=12,
    )
    idle_cb.pack(side="left")
    ttk.Label(idle_row, text="Max eszamanli").pack(side="left", padx=(12, 4))
    max_ent = ttk.Entry(idle_row, textvariable=v_max_c, width=4, state="disabled")
    max_ent.pack(side="left")

    def sync_write(*_args):
        if v_obj.get():
            chk_write.configure(state="normal")
            chk_read.configure(state="normal")
            idle_cb.configure(state="readonly")
            max_ent.configure(state="normal")
        else:
            v_obj_write.set(False)
            v_obj_read.set(False)
            chk_write.configure(state="disabled")
            chk_read.configure(state="disabled")
            idle_cb.configure(state="disabled")
            max_ent.configure(state="disabled")

    v_obj.trace_add("write", sync_write)

    def browse_dll():
        p = filedialog.askopenfilename(
            title="Logo Object DLL seçin",
            filetypes=[("DLL", "*.dll"), ("Tümü", "*.*")],
        )
        if p:
            v_dll.set(p)

    def browse_exe():
        p = filedialog.askopenfilename(
            title="Logo Object EXE seçin",
            filetypes=[("EXE", "*.exe"), ("Tümü", "*.*")],
        )
        if p:
            v_exe.set(p)

    row = ttk.Frame(t2)
    row.pack(fill="x", **pad)
    ttk.Label(row, text="DLL yolu", width=14).pack(side="left")
    ttk.Entry(row, textvariable=v_dll).pack(side="left", fill="x", expand=True)
    ttk.Button(row, text="Gözat…", command=browse_dll).pack(side="left", padx=4)

    row = ttk.Frame(t2)
    row.pack(fill="x", **pad)
    ttk.Label(row, text="EXE yolu", width=14).pack(side="left")
    ttk.Entry(row, textvariable=v_exe).pack(side="left", fill="x", expand=True)
    ttk.Button(row, text="Gözat…", command=browse_exe).pack(side="left", padx=4)

    row = ttk.Frame(t2)
    row.pack(fill="x", **pad)
    ttk.Label(row, text="ProgID", width=14).pack(side="left")
    ttk.Entry(row, textvariable=v_progid).pack(side="left", fill="x", expand=True)

    ttk.Label(
        t2,
        text="Örnek: C:\\Logo\\Objects\\LogoObjects.dll",
        foreground="#666",
    ).pack(anchor="w", **pad)

    # --- Tab API ---
    t3 = ttk.Frame(nb)
    nb.add(t3, text="3. API & servis")
    for label, var in [
        ("API port", v_api_port),
        ("Firma no", v_firm),
        ("Dönem", v_period),
    ]:
        row = ttk.Frame(t3)
        row.pack(fill="x", **pad)
        ttk.Label(row, text=label, width=14).pack(side="left")
        ttk.Entry(row, textvariable=var).pack(side="left", fill="x", expand=True)

    ttk.Checkbutton(
        t3,
        text="Kurulumdan sonra Windows Service olarak başlat (NSSM)",
        variable=v_install_svc,
    ).pack(anchor="w", **pad)

    tip = ttk.Label(
        t3,
        text=(
            "Kurulum bitince istemci .env:\n"
            "VITE_EXFIN_API_URL=http://<bu-sunucu-IP>:<API port>"
        ),
        justify="left",
    )
    tip.pack(anchor="w", **pad)

    # Footer
    foot = ttk.Frame(root)
    foot.pack(fill="x", **pad)
    ttk.Label(foot, textvariable=status, wraplength=500).pack(side="left", fill="x", expand=True)

    def do_save():
        if not v_mssql_db.get().strip() or not v_mssql_host.get().strip():
            messagebox.showerror("Eksik", "MSSQL host ve database zorunlu")
            return
        if v_obj.get() and not v_dll.get().strip() and not v_exe.get().strip():
            if not messagebox.askyesno(
                "Object",
                "Object açık ama DLL/EXE boş. Yalnızca ProgID ile devam?",
            ):
                return
        dll = v_dll.get().strip()
        if v_obj.get() and dll and not Path(dll).is_file():
            if not messagebox.askyesno("DLL", f"DLL bulunamadı:\n{dll}\nYine de kaydet?"):
                return

        api_port = int(v_api_port.get() or "8000")
        updates = {
            "SETUP_COMPLETED": "true",
            "API_HOST": "0.0.0.0",
            "API_PORT": str(api_port),
            "PORT": str(api_port),
            "MSSQL_HOST": v_mssql_host.get().strip(),
            "MSSQL_PORT": v_mssql_port.get().strip() or "1433",
            "MSSQL_DATABASE": v_mssql_db.get().strip(),
            "MSSQL_USER": v_mssql_user.get().strip(),
            "MSSQL_PASSWORD": v_mssql_pass.get(),
            "MSSQL_DRIVER": v_driver.get().strip(),
            "MSSQL_ENCRYPT": "false",
            "MSSQL_TRUST_SERVER_CERTIFICATE": "true",
            "LOGO_OBJECT_ENABLED": bool_s(v_obj.get()),
            "LOGO_OBJECT_WRITE_ENABLED": bool_s(v_obj.get() and v_obj_write.get()),
            "LOGO_OBJECT_READ_VIA_OBJECT": bool_s(v_obj.get() and v_obj_read.get()),
            "LOGO_OBJECT_IDLE_POLICY": (
                v_idle.get().strip().lower()
                if v_idle.get().strip().lower() in ("serialize", "reject", "queue")
                else "serialize"
            ),
            "LOGO_OBJECT_MAX_CONCURRENT": str(max(1, int(v_max_c.get() or "1"))),
            "LOGO_OBJECT_WRITE_QUEUE": "exfin.object.writes",
            "LOGO_OBJECT_DLL_PATH": dll,
            "LOGO_OBJECT_EXE_PATH": v_exe.get().strip(),
            "LOGO_OBJECT_PROGID": v_progid.get().strip() or "UnityObjects.UnityApplication",
            "LOGO_OBJECT_MODE": "auto",
            "LOGO_OBJECT_CUSTOM_METHODS": "",
            "DEFAULT_FIRM_NO": v_firm.get().strip() or "001",
            "DEFAULT_PERIOD": v_period.get().strip() or "01",
            "FIRM_NO": v_firm.get().strip() or "001",
            "PERIOD": v_period.get().strip() or "01",
            "ALLOW_ENV_CONNECTION_FALLBACK": "true",
            "CORS_ORIGINS": "*",
        }
        path = merge_env(updates)
        MARKER.parent.mkdir(parents=True, exist_ok=True)
        MARKER.write_text("ok\n", encoding="utf-8")
        status.set(f".env yazıldı: {path}")

        def after():
            msg = f"Ayarlar kaydedildi.\n\n.env:\n{path}\n\n"
            msg += f"İstemci URL:\nVITE_EXFIN_API_URL=http://<sunucu-ip>:{api_port}\n"
            if v_install_svc.get():
                status.set("Windows Service kuruluyor…")
                ok, smsg = install_windows_service(api_port)
                msg += "\n" + smsg
                status.set(smsg)
            messagebox.showinfo("Kurulum tamam", msg)

        threading.Thread(target=after, daemon=True).start()

    ttk.Button(foot, text="Kaydet ve kur", command=do_save).pack(side="right", padx=4)

    root.mainloop()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="EXFIN API veri sunucusu kurulumu")
    parser.add_argument("--cli", action="store_true", help="Konsol sihirbazı")
    args = parser.parse_args()
    if args.cli or not sys.stdout.isatty() and sys.platform != "win32":
        # headless default to cli if no display
        pass
    if args.cli:
        return run_cli()
    if sys.platform == "win32" or os.environ.get("DISPLAY") or sys.platform == "darwin":
        return run_gui()
    return run_cli()


if __name__ == "__main__":
    raise SystemExit(main())
