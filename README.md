# AnyToMarkdown

**Fast, private file converter & PDF utility — 0-upload in your browser, network-isolated sandboxes in the cloud.**

Live: **[https://anytomarkdown.com](https://anytomarkdown.com)**

AnyToMarkdown splits file processing cleanly between **client-side browser engines** (files never leave your device) and **ephemeral, network-isolated server workers** (files auto-delete in 15 minutes or immediately via **Delete Now**) — with zero watermarks and a clean REST API.

---

## Highlights

- **100% On-Device Browser Mode (0 Upload):** PDF Merge, Split, Rotate, Organize, Watermark, Page Numbers, Crop, Sign, Image-to-PDF, JPG/PNG/WEBP conversions, and JSON/CSV/YAML/Markdown conversions run locally in browser memory via `pdf-lib`, `fflate`, `js-yaml`, `marked`, and HTML5 Canvas.
- **Network-Isolated Cloud Workers:** Heavy conversions run in per-job temp directories with `unshare -rn` (zero outbound network access on Linux):
  - **PDF:** Layout-preserving `PDF -> DOCX` / `PPTX` (PyMuPDF), `PDF -> Markdown`, `PDF -> HTML` / `TXT`, `PDF -> JPG/PNG` (Poppler), Compress (`Ghostscript`), Protect / Unlock (`qpdf`).
  - **Office:** `DOCX`, `DOC`, `XLSX`, `XLS`, `PPTX`, `PPT`, `TXT`, `HTML`, `MD` -> `PDF` / `DOCX` / `HTML` (LibreOffice).
  - **Images:** `HEIC`, `AVIF`, `SVG`, `ICO` <-> `JPG` / `PNG` / `WEBP` / `PDF` (Sharp / libvips + FFmpeg HEIC decode, transparent-to-white JPG flattening).
  - **Media:** `MP4`, `MOV`, `WEBM`, `GIF` <-> `MP3`, `WAV`, `M4A`, `FLAC`, `GIF`, `MP4` (FFmpeg).
- **Security Hardened:** Magic-byte validation (`validate.js`), SSRF/XXE blocking on SVG & HTML, FFmpeg playlist/concat blocking, `120 req/min` global + per-route rate limiting, and signed `HttpOnly` device/auth cookies.
- **Accounts, Billing & REST API:**
  - `scrypt` password hashing, HS256 JWT + rotating 30-day refresh tokens with reuse detection, email verification, and password reset (`nodemailer`).
  - **PayPal Checkout:** One-time 24-Hour Pass + Monthly/Annual Pro Subscriptions with webhook signature verification, self-service **Pause/Resume Auto-Billing** (`/suspend` & `/activate`), permanent cancellation keeping access through paid period, automatic prior-sub cancel on upgrade, and downgrade lock until expiry.
  - **Account Settings (`/settings`):** Profile editing, Plan & Billing, Order History, REST API key rotation + usage bar, Password change, and Account deletion.
  - **AdSense Ready:** Clean `/about`, `/privacy`, `/terms`, `/refund-policy`, `/contact`, `/ads.txt`, and ad-free experience for active Pass/Pro users.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Server & SSR** | Node.js `>=20`, Fastify 5, `@fastify/multipart`, `@fastify/cookie`, `@fastify/rate-limit` |
| **Browser Engine** | `pdf-lib`, `fflate`, `js-yaml`, `marked`, HTML5 Canvas |
| **Cloud Workers** | Sharp (`libvips`), PyMuPDF (`python-docx`, `python-pptx`), LibreOffice, Ghostscript, `qpdf`, Poppler, FFmpeg |
| **Auth & Mail** | `jose` (HS256 JWT), `crypto.scrypt`, `nodemailer` |
| **Payments** | PayPal REST API v1/v2 (Orders + Subscriptions + Webhooks via native `fetch`) |
| **Storage** | Atomic JSON persistence (`data/flipkit.json`) |

---

## Local Development

### Prerequisites
- **Node.js 20+**
- Optional (for server-side heavy conversions): `libreoffice`, `gs` (Ghostscript), `qpdf`, `pdftoppm`, `pdftotext`, `pdftohtml`, `ffmpeg`, and Python 3.11+ with `pymupdf`, `python-docx`, `python-pptx`.

### Setup

```bash
git clone https://github.com/Fahdroussafi/anytomarkdown.git
cd anytomarkdown
npm install
cp .env.example .env
```

Run tests:

```bash
npm test
```

Start dev server (`http://127.0.0.1:8055`):

```bash
npm run dev
```

---

## REST API v1

Pro users can convert files programmatically via `POST /api/v1/convert` (2,500 requests/month):

```bash
curl -X POST "https://anytomarkdown.com/api/v1/convert" \
  -H "Authorization: Bearer fk_live_YOUR_KEY" \
  -F "file=@document.pdf" \
  -F "target=md" \
  --output document.md
```

Full Node.js and Python examples are available at `/api-docs`.

---

## Deployment & CI/CD

Push to `main` triggers [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):
1. Installs dependencies (`npm ci`) and runs `npm test` on Ubuntu.
2. Archives runtime files (`src/`, `test/`, `scripts/`, `deploy/`, `package*.json`).
3. Deploys over SSH to the VPS using encrypted repository secrets (`VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`), runs `npm ci --omit=dev`, restarts `flipkit.service`, and checks `http://127.0.0.1:8055/health`.

Initial VPS provisioning script (`Oracle Linux 9 ARM64` + `systemd` + `Caddy`) is in [`deploy/setup-vps.sh`](deploy/setup-vps.sh).

---

## Project Structure

```text
├── .github/workflows/deploy.yml   # Automated test + SSH deploy pipeline
├── deploy/                        # systemd service & VPS setup script
├── scripts/pdf_convert.py         # PyMuPDF layout-preserving PDF -> DOCX/PPTX
├── src/
│   ├── public/                    # Client JS (app.js, local-engine.js) & styles.css
│   ├── routes/                    # pages.js, convert.js, auth.js, billing.js
│   ├── shared/                    # formats.js (single source of truth), icons.js
│   ├── workers/                   # dispatch.js, pdf.js, image.js, libreoffice.js, media.js, data.js, validate.js, queue.js
│   ├── auth-crypto.js             # scrypt + JWT helpers
│   ├── db.js                      # Atomic JSON store (users, passes, orders, keys, stats)
│   ├── device.js                  # Signed cookies & session/pass resolution
│   ├── mailer.js                  # Verification, reset, and contact form emails
│   ├── paypal.js                  # PayPal REST v1/v2 client
│   └── server.js                  # Fastify app entrypoint
└── test/smoke.test.js             # End-to-end test suite (13 tests)
```
