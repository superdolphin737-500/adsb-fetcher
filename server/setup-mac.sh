#!/usr/bin/env bash
# Mac（古いMacBookでも可）で ADS-B の取得を5分おきに動かす設定。ターミナルで1回だけ:  bash setup-mac.sh
# 取り込み用のURLとキーは、ここで入力する（キーは画面に出ない）。チャットには貼らないこと
set -e
cd "$HOME"
if [ ! -x "$HOME/node/bin/node" ]; then
  echo "Node.js をダウンロードします…"
  curl -fsSL -o node.tgz https://nodejs.org/dist/v18.20.4/node-v18.20.4-darwin-x64.tar.gz
  mkdir -p node && tar -xzf node.tgz -C node --strip-components=1 && rm node.tgz
fi
rm -rf adsb-fetcher && mkdir adsb-fetcher
curl -fsSL https://github.com/superdolphin737-500/adsb-fetcher/archive/refs/heads/main.tar.gz | tar -xz -C adsb-fetcher --strip-components=1
read -rp "INGEST_URL（例 https://flight-unyo-board.pages.dev/api/ingest）: " URL
read -rsp "INGEST_KEY（入力は表示されません）: " KEY; echo
umask 077
printf 'INGEST_URL=%s\nINGEST_KEY=%s\nFULL=1\n' "$URL" "$KEY" > "$HOME/.adsb-fetcher.env"
cat > "$HOME/adsb-run.sh" <<'R'
#!/usr/bin/env bash
[ -e /tmp/adsb.lock ] && [ -n "$(find /tmp/adsb.lock -mmin -8 2>/dev/null)" ] && exit 0
touch /tmp/adsb.lock
cd "$HOME/adsb-fetcher" && curl -fsSL https://raw.githubusercontent.com/superdolphin737-500/adsb-fetcher/main/fetch.mjs -o fetch.mjs.new && mv fetch.mjs.new fetch.mjs
set -a; . "$HOME/.adsb-fetcher.env"; set +a
"$HOME/node/bin/node" fetch.mjs >> "$HOME/adsb.log" 2>&1
rm -f /tmp/adsb.lock
R
chmod +x "$HOME/adsb-run.sh"
# 5分おきに実行（launchd）。Macがスリープしている間は止まる
mkdir -p "$HOME/Library/LaunchAgents"
cat > "$HOME/Library/LaunchAgents/adsb.fetch.plist" <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>adsb.fetch</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>$HOME/adsb-run.sh</string></array>
<key>StartInterval</key><integer>300</integer><key>RunAtLoad</key><true/></dict></plist>
P
launchctl unload "$HOME/Library/LaunchAgents/adsb.fetch.plist" 2>/dev/null || true
launchctl load "$HOME/Library/LaunchAgents/adsb.fetch.plist"
echo "設定しました。Macをスリープさせたくないときは、電源につないで、システム設定でスリープを「しない」にするか、ターミナルで  caffeinate -s  を実行したままにします。"
echo "ログ: tail -5 ~/adsb.log"
