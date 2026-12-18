#!/bin/bash
# 맥에 매일 새벽 동기화를 설치해요. 저장소 밖 ~/.local/share/yeongyeol-sync 에 프로그램을 복사하고
# ~/Library/LaunchAgents 에 예약을 둬요. 열쇠·설정은 ~/.config/yeongyeol-sync/ (저장소·볼트 밖).
#   bash install.sh [시] [분]     기본 새벽 4시 30분
set -euo pipefail
HOUR=${1:-4}; MIN=${2:-30}
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HOME/.local/share/yeongyeol-sync"
CONF="$HOME/.config/yeongyeol-sync"
LABEL="com.yeongyeol.obsidian-sync"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
NODE="$(command -v node || true)"
for c in /opt/homebrew/bin/node /usr/local/bin/node; do [ -z "$NODE" ] && [ -x "$c" ] && NODE="$c"; done
[ -n "$NODE" ] || { echo "node가 없어요. https://nodejs.org 에서 설치해 주세요."; exit 1; }
[ -f "$CONF/config.json" ] || { echo "$CONF/config.json 이 없어요."; exit 1; }
[ -f "$CONF/key.json" ] || { echo "$CONF/key.json (읽기용 열쇠)이 없어요."; exit 1; }
chmod 700 "$CONF"; chmod 600 "$CONF/key.json" "$CONF/config.json"
mkdir -p "$APP" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cp "$HERE/sync.mjs" "$APP/sync.mjs"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$APP/sync.mjs</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>$HOUR</integer><key>Minute</key><integer>$MIN</integer></dict>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/yeongyeol-sync.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/yeongyeol-sync.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "설치했어요: 매일 $HOUR시 $MIN분, node=$NODE"
echo "지금 한 번 돌리기: launchctl kickstart gui/$(id -u)/$LABEL   기록: ~/Library/Logs/yeongyeol-sync.log"
