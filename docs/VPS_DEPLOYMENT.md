# Ubuntu VPS Deployment Guide

This guide covers deploying **TeleVault** on a fresh Ubuntu 22.04 / 24.04 VPS using Docker, Docker Compose, Nginx, Let's Encrypt HTTPS, and automated PostgreSQL backups.

## 1. Server Preparation

Update the system and configure the firewall:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ufw curl git openssl

sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

Install Docker & Docker Compose plugin:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker
docker compose version
```

## 2. Clone Repository & Generate Secrets

```bash
git clone <your-televault-repo-url> /opt/televault
cd /opt/televault
cp .env.example .env
```

Generate cryptographically strong secrets and update `.env`:

```bash
openssl rand -hex 32   # SESSION_SECRET
openssl rand -hex 32   # APP_ENCRYPTION_KEY
openssl rand -hex 32   # DEVICE_KEY_PEPPER
openssl rand -base64 24 # POSTGRES_PASSWORD
openssl rand -base64 24 # REDIS_PASSWORD
```

Set production URLs and secure cookies in `.env`:

```env
NODE_ENV=production
APP_URL=https://photos.example.com
API_URL=https://photos.example.com
COOKIE_SECURE=true
ALLOW_REGISTRATION=true
```

> After registering your initial admin account, set `ALLOW_REGISTRATION=false` in `.env` and restart the `api` container (`docker compose up -d api`) to close public signups.

## 3. Initial HTTP Boot & HTTPS Certificate (Certbot)

Start the stack on HTTP first:

```bash
docker compose up -d --build
docker compose ps
```

Verify health:

```bash
curl -fsS http://localhost/api/v1/health
```

Obtain a TLS certificate with Certbot (replace `photos.example.com` and email):

```bash
sudo apt install -y certbot
docker compose stop nginx

sudo certbot certonly --standalone \
  -d photos.example.com \
  --non-interactive --agree-tos -m you@example.com
```

Update `infrastructure/nginx/televault.ssl.conf` with your domain, copy/mount it into `infrastructure/nginx/nginx.conf` (inside an `events {}` + `http {}` block or include), and mount `/etc/letsencrypt:/etc/letsencrypt:ro` in `docker-compose.yml`, then start Nginx:

```bash
docker compose up -d nginx
```

Verify auto-renewal with `sudo certbot renew --dry-run`.

## 4. Database Backups & Restore

TeleVault includes backup and restore scripts in `infrastructure/scripts/`.

Make them executable and test a manual backup:

```bash
chmod +x infrastructure/scripts/backup-db.sh infrastructure/scripts/restore-db.sh
./infrastructure/scripts/backup-db.sh
```

Schedule daily encrypted-volume backups via cron (`crontab -e`):

```cron
0 3 * * * cd /opt/televault && ./infrastructure/scripts/backup-db.sh >> /var/log/televault-backup.log 2>&1
```

To restore from a backup file:

```bash
./infrastructure/scripts/restore-db.sh ./backups/postgres/televault_YYYYMMDD_HHMMSS.sql.gz
```
