# adsb-fetcher

ADS-B（adsb.lol など）から日本国内の便を取得し、機材運用ノートの受け口に送るだけのスクリプトです。
GitHub Actions で5分おきに動きます。秘密の値は Secrets（INGEST_URL / INGEST_KEY）にだけ入れます。
