#!/usr/bin/env bash
# =============================================================================
# AI Chat (OpenRouter) - install on the same VPS as the shop, run as root:
#
#   curl -fsSL https://raw.githubusercontent.com/xcxc75066-dev/newgame/main/ai-chat/deploy/setup.sh | bash
#
# It does NOT touch the shop's code, service or data. It only:
#   1. Downloads its own copy of the code into /opt/amani-chat/app
#   2. Keeps its own settings in /opt/amani-chat/.env (OpenRouter key + secret link)
#   3. Runs as its own service "amani-chat" on 127.0.0.1:5100
#   4. Adds ONE small block to Caddy so https://<domain>/<secret-link>/ goes to it
#      (every other address keeps going to the shop exactly as before)
#   5. Updates itself from GitHub every minute
#
# Safe to run again. To make a NEW secret link (the old one stops working):
#   curl -fsSL .../ai-chat/deploy/setup.sh | AMANI_CHAT_NEW_LINK=1 bash
# To show the link again later:   amani-chat-link
# =============================================================================
set -euo pipefail

DOMAIN="${AMANI_DOMAIN:-boutiqueamani-maroc.com}"
REPO_URL="${AMANI_REPO_URL:-https://github.com/xcxc75066-dev/newgame.git}"
BRANCH="${AMANI_BRANCH:-main}"
BASE=/opt/amani-chat
APP="$BASE/app"
ENV_FILE="$BASE/.env"
APP_USER=amanichat
PORT=5100
CADDYFILE=/etc/caddy/Caddyfile

say() { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }

if [ "$(id -u)" -ne 0 ]; then
    echo "Please run this as root." >&2
    exit 1
fi
if [ ! -f "$CADDYFILE" ] || ! command -v caddy >/dev/null; then
    echo "Caddy is not installed. Install the shop first (deploy/setup.sh)." >&2
    exit 1
fi

say "1/5 Downloading the chat code"
apt-get install -y -q git python3 >/dev/null
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$BASE" --shell /usr/sbin/nologin "$APP_USER"
mkdir -p "$BASE" "$BASE/data"
if [ -d "$APP/.git" ]; then
    git -C "$APP" fetch -q origin "$BRANCH"
    git -C "$APP" reset -q --hard "origin/$BRANCH"
else
    git clone -q --branch "$BRANCH" "$REPO_URL" "$APP"
fi
git config --system --get-all safe.directory | grep -qx "$APP" || git config --system --add safe.directory "$APP"

say "2/5 Settings (OpenRouter key and secret link)"
touch "$ENV_FILE"
get_setting() { grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true; }
put_setting() {
    local key="$1" value="$2" tmp
    tmp="$(mktemp)"
    grep -vE "^$key=" "$ENV_FILE" > "$tmp" || true
    printf '%s=%s\n' "$key" "$value" >> "$tmp"
    cat "$tmp" > "$ENV_FILE"
    rm -f "$tmp"
}

KEY="${OPENROUTER_API_KEY:-$(get_setting OPENROUTER_API_KEY)}"
if [ -z "$KEY" ]; then
    if [ -r /dev/tty ]; then
        printf 'Paste your OpenRouter API key (sk-or-...), then press Enter (it stays hidden): ' > /dev/tty
        read -rs KEY < /dev/tty || true
        echo > /dev/tty
    fi
fi
if [ -z "$KEY" ]; then
    echo "No OpenRouter key given. Run again, or put it in $ENV_FILE as OPENROUTER_API_KEY=..." >&2
fi
put_setting OPENROUTER_API_KEY "$KEY"

SECRET="$(get_setting CHAT_SECRET_PATH)"
if [ -z "$SECRET" ] || [ "${AMANI_CHAT_NEW_LINK:-0}" = "1" ]; then
    # 48 random characters: letters, digits, - and _  (about 288 bits)
    SECRET="$(python3 -c 'import secrets;print(secrets.token_urlsafe(36))')"
fi
put_setting CHAT_SECRET_PATH "$SECRET"
put_setting CHAT_DATA_DIR "$BASE/data"
chown -R "$APP_USER:$APP_USER" "$BASE"
chmod 600 "$ENV_FILE"

say "3/5 Running the chat as a service (port $PORT, local only)"
cat > /etc/systemd/system/amani-chat.service <<EOF
[Unit]
Description=Private AI chat (OpenRouter)
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
WorkingDirectory=$APP/ai-chat
ExecStart=/usr/bin/python3 $APP/ai-chat/server.py --host 127.0.0.1 --port $PORT --env $ENV_FILE
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
EOF

cat > /usr/local/bin/amani-chat-update <<EOF
#!/usr/bin/env bash
# Installs the newest chat code from GitHub if it changed, then restarts the chat.
set -euo pipefail
cd $APP
runuser -u $APP_USER -- git fetch -q origin $BRANCH
if [ "\$(git rev-parse HEAD)" != "\$(git rev-parse origin/$BRANCH)" ]; then
    runuser -u $APP_USER -- git reset -q --hard origin/$BRANCH
    systemctl restart amani-chat
    echo "Updated to \$(git log -1 --format='%h %s')"
fi
EOF
chmod 755 /usr/local/bin/amani-chat-update
cat > /etc/systemd/system/amani-chat-update.service <<EOF
[Unit]
Description=Install new AI chat code from GitHub

[Service]
Type=oneshot
ExecStart=/usr/local/bin/amani-chat-update
EOF
cat > /etc/systemd/system/amani-chat-update.timer <<EOF
[Unit]
Description=Check GitHub for new AI chat code every minute

[Timer]
OnBootSec=2min
OnUnitActiveSec=1min

[Install]
WantedBy=timers.target
EOF

cat > /usr/local/bin/amani-chat-link <<EOF
#!/usr/bin/env bash
echo "https://$DOMAIN/\$(grep -E '^CHAT_SECRET_PATH=' $ENV_FILE | tail -n1 | cut -d= -f2-)/"
EOF
chmod 700 /usr/local/bin/amani-chat-link

say "4/5 Adding the secret link to Caddy (the shop is not changed)"
cp "$CADDYFILE" "$CADDYFILE.before-ai-chat"
python3 - "$CADDYFILE" "$DOMAIN" "$SECRET" "$PORT" <<'PY'
import re, sys
path, domain, secret, port = sys.argv[1:]
text = open(path, encoding="utf-8").read()
# remove an older copy of our block (e.g. an old secret link)
text = re.sub(r"[ \t]*# >>> ai-chat.*?# <<< ai-chat[^\n]*\n", "", text, flags=re.S)
block = (
    "    # >>> ai-chat (private chat; managed by ai-chat/deploy/setup.sh)\n"
    f"    handle /{secret}* {{\n"
    f"        reverse_proxy 127.0.0.1:{port} {{\n"
    "            flush_interval -1\n"
    "        }\n"
    "    }\n"
    "    # <<< ai-chat\n"
)
site = re.search(r"^" + re.escape(domain) + r"\s*\{[^\n]*\n", text, flags=re.M)
if not site:
    sys.exit(f"Could not find the '{domain} {{' block in {path}")
text = text[:site.end()] + block + text[site.end():]
open(path, "w", encoding="utf-8").write(text)
PY
if ! caddy validate --config "$CADDYFILE" --adapter caddyfile >/dev/null 2>&1; then
    echo "The new Caddy config is not valid; putting the old one back." >&2
    cp "$CADDYFILE.before-ai-chat" "$CADDYFILE"
    caddy validate --config "$CADDYFILE" --adapter caddyfile >&2 || true
    exit 1
fi

say "5/5 Starting"
systemctl daemon-reload
systemctl enable --now amani-chat.service amani-chat-update.timer >/dev/null
systemctl restart amani-chat.service
systemctl reload caddy

sleep 2
if curl -fsS "http://127.0.0.1:$PORT/healthz" >/dev/null; then
    say "DONE. Your private chat is running."
else
    echo "The chat did not start. Show this to Claude:" >&2
    journalctl -u amani-chat -n 30 --no-pager >&2
    exit 1
fi
cat <<EOF

  Your private link (keep it secret, save it in your bookmarks):

      https://$DOMAIN/$SECRET/

  Show it again later:      amani-chat-link
  Change the OpenRouter key: nano $ENV_FILE   then   systemctl restart amani-chat
  Make a new link:          run this script again with AMANI_CHAT_NEW_LINK=1

  Note: if you ever run the SHOP's setup.sh again, it rewrites Caddy's config;
  just run this script again afterwards (the link stays the same).

EOF
