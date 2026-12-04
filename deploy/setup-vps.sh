#!/usr/bin/env bash
set -euo pipefail

# 1. Install LibreOffice + Poppler + Ghostscript for Oracle Linux 9 ARM64
sudo dnf install -y libreoffice-writer libreoffice-calc libreoffice-impress poppler-utils ghostscript

# 2. Ensure /opt/flipkit exists, copy ffmpeg outside /home (ProtectHome=yes), create Python PDF venv, and install Node deps
sudo mkdir -p /opt/flipkit /opt/flipkit/data /opt/flipkit/bin /opt/flipkit/venv /opt/flipkit/scripts
sudo chown -R opc:opc /opt/flipkit
if [ -x /usr/local/bin/ffmpeg ] && [ ! -x /opt/flipkit/bin/ffmpeg ]; then
  cp -L /usr/local/bin/ffmpeg /opt/flipkit/bin/ffmpeg
  chmod 755 /opt/flipkit/bin/ffmpeg
fi
if [ ! -x /opt/flipkit/venv/bin/python ] && command -v python3.11 >/dev/null 2>&1; then
  python3.11 -m venv /opt/flipkit/venv
fi
if [ -x /opt/flipkit/venv/bin/pip ]; then
  /opt/flipkit/venv/bin/pip install --no-cache-dir --only-binary=:all: pymupdf python-docx python-pptx
fi
cd /opt/flipkit

if [ ! -f .env ]; then
  ADMIN_SECRET="$(openssl rand -hex 24)"
  cat > .env <<EOF
PORT=8055
HOST=127.0.0.1
PUBLIC_URL=https://anytomarkdown.com
FREE_DAILY_LIMIT=10
MAX_FILE_MB_FREE=25
JOB_TTL_MS=900000
MAX_HEAVY_CONCURRENCY=2
ADMIN_TOKEN=${ADMIN_SECRET}
FFMPEG_PATH=/opt/flipkit/bin/ffmpeg
LIBREOFFICE_BIN=soffice
PDFTOPPM_BIN=pdftoppm
PDFTOTEXT_BIN=pdftotext
PDFTOHTML_BIN=pdftohtml
PDF_PYTHON_BIN=/opt/flipkit/venv/bin/python
GS_BIN=gs
EOF
fi

npm install --omit=dev --no-audit --no-fund

# 3. Install & start systemd unit
sudo cp /opt/flipkit/deploy/flipkit.service /etc/systemd/system/flipkit.service
sudo systemctl daemon-reload
sudo systemctl enable --now flipkit
sudo systemctl restart flipkit

# 4. Add Caddy route if missing and reload safely
if ! sudo grep -q "anytomarkdown.com" /etc/caddy/Caddyfile; then
  sudo tee -a /etc/caddy/Caddyfile >/dev/null <<'EOF'

anytomarkdown.com {
    reverse_proxy 127.0.0.1:8055
}

www.anytomarkdown.com {
    redir https://anytomarkdown.com{uri} permanent
}
EOF
fi

sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
echo "DEPLOY_OK"
