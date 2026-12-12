# Opsiyonel Linux container (Windows Logo Object yok)
# Port: PORT / API_PORT / UVICORN_PORT env (varsayılan 8000)
FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl gnupg apt-transport-https \
    && curl -fsSL https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor -o /usr/share/keyrings/microsoft.gpg \
    && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/microsoft.gpg] https://packages.microsoft.com/debian/12/prod bookworm main" \
       > /etc/apt/sources.list.d/mssql-release.list \
    && apt-get update \
    && ACCEPT_EULA=Y apt-get install -y --no-install-recommends msodbcsql18 unixodbc-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY config ./config

ENV HOST=0.0.0.0 \
    PORT=8000 \
    API_PORT=8000 \
    UVICORN_PORT=8000 \
    LOGO_OBJECT_ENABLED=false

# EXPOSE yalnızca dokümantasyon; gerçek port env ile değişir
EXPOSE 8000

# Shell form: PORT/API_PORT/UVICORN_PORT ile dinleme (hardcoded değil)
CMD ["sh", "-c", "exec uvicorn app.main:app --host ${API_HOST:-${HOST:-0.0.0.0}} --port ${API_PORT:-${UVICORN_PORT:-${PORT:-8000}}}"]
