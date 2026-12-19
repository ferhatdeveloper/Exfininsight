#!/usr/bin/env bash
# Dokploy uygulama redeploy (uzak query pool) — Hostinger SSH YOK.
#
# Kullanim:
#   export DOKPLOY_WEBHOOK_URL='https://panel.../api/deploy/...'
#   ./scripts/trigger-dokploy-redeploy.sh
#
# veya:
#   DOKPLOY_WEBHOOK_URL=... ./scripts/trigger-dokploy-redeploy.sh
#
# Setup WinForms: "Deploy sonrasi havuz guncelle" tik + webhook URL.
# Yoksa: Dokploy UI → Application → Redeploy.

set -euo pipefail

URL="${DOKPLOY_WEBHOOK_URL:-${1:-}}"

if [[ -z "${URL}" ]]; then
  # .env yaninda (kurulum kökü veya services/exfin-api)
  for candidate in .env "$(dirname "$0")/../.env"; do
    if [[ -f "$candidate" ]]; then
      # shellcheck disable=SC1090
      line="$(grep -E '^[[:space:]]*DOKPLOY_WEBHOOK_URL=' "$candidate" | tail -n1 || true)"
      if [[ -n "$line" ]]; then
        URL="${line#*=}"
        URL="${URL%\"}"
        URL="${URL#\"}"
        URL="${URL%\'}"
        URL="${URL#\'}"
      fi
    fi
  done
fi

if [[ -z "${URL}" ]]; then
  cat <<'EOF' >&2
DOKPLOY_WEBHOOK_URL bos.

1) Dokploy → Application → Deployments / Webhooks → URL kopyala
2) export DOKPLOY_WEBHOOK_URL='https://...'
3) Yeniden calistir

veya Dokploy UI → Redeploy (API / query pool).
EOF
  exit 2
fi

echo "POST Dokploy webhook..."
http_code="$(curl -sS -o /tmp/dokploy-redeploy-body.txt -w '%{http_code}' \
  -X POST \
  -H 'Content-Type: application/json' \
  -d '{}' \
  --max-time 30 \
  "$URL" || true)"

body="$(head -c 400 /tmp/dokploy-redeploy-body.txt 2>/dev/null || true)"
echo "HTTP $http_code"
[[ -n "$body" ]] && echo "$body"

if [[ "$http_code" =~ ^2 ]]; then
  echo "OK: Dokploy redeploy tetiklendi (query pool)."
  exit 0
fi

echo "HATA: webhook basarisiz. Dokploy UI → Redeploy deneyin." >&2
exit 1
