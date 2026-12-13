#!/usr/bin/env bash
# One script for the whole VPS setup. Run as root from the repository folder:
#   ./bot-vps/setup.sh install | start | nginx | webhooks | status | logs | update
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(dirname "$DIR")"
ENV_DIR=/etc/insights-bot
ENV_FILE="$ENV_DIR/bot.env"
SERVICE=insights-bot
DENO=/usr/local/bin/deno

[ "$(id -u)" = 0 ] || { echo "Run as root (sudo)."; exit 1; }
setting() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | tail -n1 | cut -d= -f2- | tr -d '\r' || true; }
need_env() { [ -f "$ENV_FILE" ] || { echo "Settings file missing. Run: ./bot-vps/setup.sh install"; exit 1; }; }
run_script() { "$DENO" run --config "$DIR/deno.json" --allow-net --allow-env --allow-read --env-file="$ENV_FILE" "$@"; }

cmd_install() {
  if command -v apt-get >/dev/null; then apt-get update -qq && apt-get install -y -qq curl unzip ca-certificates openssl >/dev/null; fi
  if [ ! -x "$DENO" ]; then curl -fsSL https://deno.land/install.sh | DENO_INSTALL=/usr/local sh -s -- -y >/dev/null; fi
  "$DENO" --version | head -n1
  id insightsbot >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin insightsbot
  mkdir -p "$ENV_DIR" && chmod 700 "$ENV_DIR"
  if [ ! -f "$ENV_FILE" ]; then
    cp "$DIR/.env.example" "$ENV_FILE"
    sed -i "s|^PUBLIC_TELEGRAM_WEBHOOK_SECRET=.*|PUBLIC_TELEGRAM_WEBHOOK_SECRET=$(openssl rand -hex 32)|; s|^TELEGRAM_WEBHOOK_SECRET=.*|TELEGRAM_WEBHOOK_SECRET=$(openssl rand -hex 32)|" "$ENV_FILE"
    echo "Created $ENV_FILE"
  else echo "Kept existing $ENV_FILE"; fi
  chmod 600 "$ENV_FILE"
  echo "Next: nano $ENV_FILE   (fill your tokens)  then: ./bot-vps/setup.sh start"
}

cmd_start() {
  need_env
  local missing=""
  for name in PUBLIC_BASE_URL SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY PUBLIC_TELEGRAM_BOT_TOKEN PUBLIC_TELEGRAM_WEBHOOK_SECRET OXAPAY_MERCHANT_API_KEY TELEGRAM_ADMIN_CHAT_ID_1; do
    [ -n "$(setting "$name")" ] || missing="$missing $name"
  done
  [ -z "$missing" ] || { echo "Fill these in $ENV_FILE first:$missing"; exit 1; }
  case "$(setting PUBLIC_BASE_URL)" in https://*) ;; *) echo "PUBLIC_BASE_URL must start with https://"; exit 1;; esac
  if ! runuser -u insightsbot -- test -r "$DIR/server.ts"; then echo "The bot user cannot read $REPO. Keep the repo in /opt (not /root)."; exit 1; fi
  cat > "/etc/systemd/system/$SERVICE.service" <<UNIT
[Unit]
Description=Insights Editor Telegram bot
After=network-online.target
Wants=network-online.target

[Service]
User=insightsbot
WorkingDirectory=$REPO
EnvironmentFile=$ENV_FILE
Environment=DENO_DIR=/var/lib/$SERVICE/deno
Environment=DENO_NO_UPDATE_CHECK=1
StateDirectory=$SERVICE
ExecStart=$DENO run --config $DIR/deno.json --allow-net --allow-env --allow-read=$REPO $DIR/server.ts
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true
MemoryMax=400M

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable "$SERVICE" >/dev/null 2>&1
  systemctl restart "$SERVICE"
  local port; port="$(setting BOT_PORT)"; port="${port:-8787}"
  for _ in $(seq 1 60); do
    if curl -fsS "http://127.0.0.1:$port/health" 2>/dev/null; then echo; echo "Bot server is running."; return 0; fi
    sleep 2
  done
  echo "Bot server did not answer. See: ./bot-vps/setup.sh logs"; exit 1
}

cmd_nginx() {
  need_env
  command -v nginx >/dev/null || { echo "Nginx is not installed (apt-get install -y nginx)."; exit 1; }
  local domain port conf=/etc/nginx/sites-available/$SERVICE
  domain="$(setting PUBLIC_BASE_URL | sed -E 's|^https://||; s|/.*$||')"
  port="$(setting BOT_PORT)"; port="${port:-8787}"
  [ -n "$domain" ] || { echo "PUBLIC_BASE_URL is empty."; exit 1; }
  [ ! -f "$conf" ] || cp "$conf" "$conf.bak.$(date +%s)"
  sed "s/BOT_DOMAIN/$domain/g; s/BOT_PORT/$port/g" "$DIR/nginx.conf.example" > "$conf"
  ln -sf "$conf" "/etc/nginx/sites-enabled/$SERVICE"
  if ! nginx -t 2>/dev/null; then rm -f "/etc/nginx/sites-enabled/$SERVICE"; echo "Nginx rejected the new site; it was removed and other sites are untouched."; exit 1; fi
  systemctl reload nginx
  if command -v certbot >/dev/null; then
    certbot --nginx -d "$domain" --non-interactive --agree-tos --redirect ${CERTBOT_EMAIL:+-m "$CERTBOT_EMAIL"} ${CERTBOT_EMAIL:---register-unsafely-without-email}
  else echo "Install HTTPS: apt-get install -y certbot python3-certbot-nginx && certbot --nginx -d $domain"; fi
  curl -fsS "https://$domain/health" && echo && echo "HTTPS address works."
}

cmd_webhooks() { need_env; run_script "$DIR/register-webhooks.ts"; }
cmd_status() { systemctl --no-pager status "$SERVICE" | head -n 12 || true; curl -fsS "http://127.0.0.1:$(p=$(setting BOT_PORT); echo "${p:-8787}")/health" || true; echo; }
cmd_logs() { journalctl -u "$SERVICE" -n "${1:-80}" --no-pager; }
cmd_update() { git -C "$REPO" pull --ff-only && cmd_start; }

case "${1:-}" in
  install) cmd_install;; start) cmd_start;; nginx) cmd_nginx;; webhooks) cmd_webhooks;;
  status) cmd_status;; logs) cmd_logs "${2:-}";; update) cmd_update;;
  *) echo "Usage: $0 install|start|nginx|webhooks|status|logs|update"; exit 1;;
esac
