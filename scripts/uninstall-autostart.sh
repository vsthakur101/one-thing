#!/bin/bash
# Removes the One Thing launch agents. Your data is not touched.
UIDN="$(id -u)"
for name in server nudge; do
  launchctl bootout "gui/$UIDN/com.onething.$name" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/com.onething.$name.plist"
done
echo "Removed. Your data in data/one-thing.db is unchanged."
