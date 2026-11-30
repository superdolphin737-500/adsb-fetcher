#!/usr/bin/env bash
# 自前のサーバー（Ubuntu）で ADS-B の取得を5分おきに動かす設定。1回だけ実行する:  bash setup.sh
# 取り込み用のURLとキーは、この画面で入力する（画面には出ない）。チャットや画面共有に出さないこと
set -e
sudo apt-get update -y && sudo apt-get install -y curl git util-linux
command -v node >/dev/null && [ "$(node -v | cut -c2-3)" -ge 18 ] || { curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs; }
[ -d "$HOME/adsb-fetcher" ] || git clone https://github.com/superdolphin737-500/adsb-fetcher "$HOME/adsb-fetcher"
read -rp "INGEST_URL（例 https://flight-unyo-board.pages.dev/api/ingest）: " URL
read -rsp "INGEST_KEY（入力は表示されません）: " KEY; echo
umask 077
printf 'INGEST_URL=%s\nINGEST_KEY=%s\nFULL=1\n' "$URL" "$KEY" > "$HOME/.adsb-fetcher.env"
cat > "$HOME/adsb-run.sh" <<'R'
#!/usr/bin/env bash
cd "$HOME/adsb-fetcher" && git pull -q 2>/dev/null
set -a; . "$HOME/.adsb-fetcher.env"; set +a
exec timeout 420 node fetch.mjs >> "$HOME/adsb.log" 2>&1
R
chmod +x "$HOME/adsb-run.sh"
# 5分おき（GitHub側と時刻をずらして、毎時 1,6,11,... 分に実行）。同時に2つ動かない
( crontab -l 2>/dev/null | grep -v adsb-run.sh; echo '1-59/5 * * * * flock -n /tmp/adsb.lock $HOME/adsb-run.sh' ) | crontab -
echo "設定しました。1回すぐ試すには: bash \$HOME/adsb-run.sh && tail -5 \$HOME/adsb.log"
