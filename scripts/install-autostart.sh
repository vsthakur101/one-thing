#!/bin/bash
# Installs two launch agents for One Thing:
#   1. the server starts at login and restarts if it stops
#   2. a daily nudge at the time you choose
# Usage: scripts/install-autostart.sh [HH:MM] [daily|weekdays]     (default: 19:00 daily)
set -e
TIME="${1:-19:00}"
WHEN="${2:-daily}"
case "$TIME" in [0-2][0-9]:[0-5][0-9]) ;; *) echo "Time must look like 19:00"; exit 1;; esac
case "$WHEN" in daily|weekdays) ;; *) echo "Second argument must be daily or weekdays"; exit 1;; esac
HOUR=$((10#${TIME%:*})); MIN=$((10#${TIME#*:}))
[ "$HOUR" -le 23 ] || { echo "Hour must be 00-23"; exit 1; }

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
AGENTS="$HOME/Library/LaunchAgents"
LOGDIR="$HOME/Library/Logs"
UIDN="$(id -u)"
[ -d "$APP_DIR/.next" ] || { echo "Run 'npm run build' in $APP_DIR first."; exit 1; }
command -v sqlite3 >/dev/null || { echo "sqlite3 not found (it ships with macOS)."; exit 1; }
mkdir -p "$AGENTS" "$LOGDIR"
chmod +x "$APP_DIR/scripts/nudge.sh"

# Nothing else should hold the port, or the login server would fail in a loop.
if lsof -nP -iTCP:3000 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Note: something is already listening on port 3000 (probably 'npm start' in a terminal)."
  echo "Stop it with Ctrl+C; the login server takes over next time you log in or run:"
  echo "  launchctl kickstart -k gui/$UIDN/com.onething.server"
fi

cat > "$AGENTS/com.onething.server.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.onething.server</string>
  <key>ProgramArguments</key><array>
    <string>/bin/zsh</string><string>-lc</string><string>exec npm start</string>
  </array>
  <key>WorkingDirectory</key><string>$APP_DIR</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>15</integer>
  <key>StandardOutPath</key><string>$LOGDIR/one-thing.log</string>
  <key>StandardErrorPath</key><string>$LOGDIR/one-thing.log</string>
</dict></plist>
PLIST

if [ "$WHEN" = "weekdays" ]; then
  CAL=""
  for d in 1 2 3 4 5; do CAL="$CAL<dict><key>Weekday</key><integer>$d</integer><key>Hour</key><integer>$HOUR</integer><key>Minute</key><integer>$MIN</integer></dict>"; done
  CAL="<array>$CAL</array>"
else
  CAL="<dict><key>Hour</key><integer>$HOUR</integer><key>Minute</key><integer>$MIN</integer></dict>"
fi

cat > "$AGENTS/com.onething.nudge.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.onething.nudge</string>
  <key>ProgramArguments</key><array><string>$APP_DIR/scripts/nudge.sh</string></array>
  <key>StartCalendarInterval</key>$CAL
</dict></plist>
PLIST

for name in server nudge; do
  launchctl bootout "gui/$UIDN/com.onething.$name" 2>/dev/null || true
  launchctl bootstrap "gui/$UIDN" "$AGENTS/com.onething.$name.plist"
done
echo "Done. Server starts at login; nudge at $TIME ($WHEN)."
echo "Open http://127.0.0.1:3000 · log: $LOGDIR/one-thing.log"
echo "Test the nudge now: $APP_DIR/scripts/nudge.sh"
