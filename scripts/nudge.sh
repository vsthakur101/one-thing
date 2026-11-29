#!/bin/bash
# Daily nudge for One Thing. Run by launchd at the time you chose.
# Stays silent if you already finished a session today.
# Set ONE_THING_DRY_RUN=1 to print instead of showing a dialog (used for testing).
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DB="${ONE_THING_DB:-$APP_DIR/data/one-thing.db}"
URL="http://127.0.0.1:${PORT:-3000}"

[ -f "$DB" ] || exit 0

done_today=$(sqlite3 -readonly "$DB" "SELECT COUNT(*) FROM sessions WHERE completed=1 AND date=date('now','localtime');" 2>/dev/null)
if [ "${done_today:-0}" -gt 0 ]; then
  [ -n "$ONE_THING_DRY_RUN" ] && echo "skip: already studied today"
  exit 0
fi

title=$(sqlite3 -readonly "$DB" "SELECT title FROM courses WHERE status='active' LIMIT 1;" 2>/dev/null)
[ -z "$title" ] && title="your one thing"
# Keep quotes out of the AppleScript string.
title=${title//\"/}
title=${title//\\/}

if [ -n "$ONE_THING_DRY_RUN" ]; then
  echo "nudge: $title -> $URL"
  exit 0
fi

answer=$(osascript -e "button returned of (display dialog \"Ten quiet minutes of ${title}?\" with title \"One Thing\" buttons {\"Later\", \"Start\"} default button \"Start\" giving up after 120)" 2>/dev/null)
[ "$answer" = "Start" ] && open "$URL"
exit 0
