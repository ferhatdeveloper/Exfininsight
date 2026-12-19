#!/bin/sh
set -eu

# Hub hedefi yalnızca cookie exfin_hub_host (Server Code → merkez).
# EXFIN_API_PROXY_TARGET kullanılmaz; varsayılan tenant yok.

TEMPLATE=/etc/nginx/nginx.insight.conf.template
OUT=/etc/nginx/conf.d/default.conf
cp "$TEMPLATE" "$OUT"

exec nginx -g "daemon off;"
