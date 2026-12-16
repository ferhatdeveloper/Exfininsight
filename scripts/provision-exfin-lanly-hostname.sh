#!/usr/bin/env bash
# Firma API hostname: https://{code}.lanly.app → ExfinApi origin
#
# Gereksinim: LANLY/.env içinde CLOUDFLARE_API_TOKEN (+ zone/account)
# Kullanım:
#   ORIGIN=http://185.87.120.228:8000 ./scripts/provision-exfin-lanly-hostname.sh marjan
#   ORIGIN=http://127.0.0.1:8000 ./scripts/provision-exfin-lanly-hostname.sh demo
#
# Public IP yoksa: müşteri PC’de cloudflared + ayrı tunnel (ORIGIN=http://127.0.0.1:8000)
# ve DNS CNAME {code}.lanly.app → o tunnel. Bu script varsayılan berqe-main ingress kullanır.

set -euo pipefail

CODE="${1:-}"
ORIGIN="${ORIGIN:-}"
if [[ -z "$CODE" || -z "$ORIGIN" ]]; then
  echo "Kullanim: ORIGIN=http://HOST:8000 $0 <firma-kodu>" >&2
  exit 2
fi

CODE="$(echo "$CODE" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9_.-]//g')"
HOST="${CODE}.lanly.app"
LANLY_ENV="${LANLY_ENV:-/Users/ferhatnas/App/LANLY/.env}"
# shellcheck disable=SC1090
set -a; source "$LANLY_ENV"; set +a

ACCT="${CF_ACCOUNT_ID:-fcc726b167078c7c86cfef7053e6be30}"
ZONE="${CF_ZONE_ID:-41d1112fbbaa966863b711b64a0c9aad}"
TID="${EXFIN_LANLY_TUNNEL_ID:-9138cec2-633a-4171-9404-e2d6ddb4c49f}"
TOKEN="${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN gerekli}"

python3 - <<PY
import json, os, urllib.request

TOKEN = os.environ["TOKEN"] if "TOKEN" in os.environ else """$TOKEN"""
ACCT = """$ACCT"""
ZONE = """$ZONE"""
TID = """$TID"""
HOST = """$HOST"""
ORIGIN = """$ORIGIN"""
TOKEN = """$TOKEN"""

def req(method, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    r = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4{path}",
        data=data,
        headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"},
        method=method,
    )
    with urllib.request.urlopen(r) as resp:
        return json.load(resp)

cfg = req("GET", f"/accounts/{ACCT}/cfd_tunnel/{TID}/configurations")
ingress = list(((cfg.get("result") or {}).get("config") or {}).get("ingress") or [])
catch = [i for i in ingress if not i.get("hostname")]
rest = [i for i in ingress if i.get("hostname") and i.get("hostname") != HOST]
rest.append({"hostname": HOST, "service": ORIGIN})
rest.extend(catch if catch else [{"service": "http_status:404"}])
out = req("PUT", f"/accounts/{ACCT}/cfd_tunnel/{TID}/configurations", {"config": {"ingress": rest}})
assert out.get("success"), out

target = f"{TID}.cfargotunnel.com"
listed = req("GET", f"/zones/{ZONE}/dns_records?type=CNAME&name={HOST}")
payload = {"type": "CNAME", "name": HOST, "content": target, "proxied": True, "ttl": 1, "comment": f"EXFIN Insight {HOST}"}
if listed.get("result"):
    rid = listed["result"][0]["id"]
    dns = req("PUT", f"/zones/{ZONE}/dns_records/{rid}", payload)
else:
    dns = req("POST", f"/zones/{ZONE}/dns_records", payload)
assert dns.get("success"), dns
print(f"OK https://{HOST} → {ORIGIN}")
print("DNS", dns["result"]["name"], "→", dns["result"]["content"])
PY
