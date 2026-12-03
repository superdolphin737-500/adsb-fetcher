// 前日分（日本時間）の便・ADS-B観測・手入力を サイトの /api/export から取り、archive/daily/YYYY-MM-DD.json.gz に保存する。
// 引数で日付(YYYY-MM-DD)を渡すとその日を取る。秘密の値は GitHub の Secrets（INGEST_URL / INGEST_KEY）から読む。
import fs from "node:fs"; import zlib from "node:zlib";
const U = process.env.INGEST_URL, K = process.env.INGEST_KEY;
if (!U || !K) { console.error("INGEST_URL / INGEST_KEY が未設定です"); process.exit(1); }
const date = process.argv[2] || new Date(Date.now() + 9 * 3600e3 - 86400e3).toISOString().slice(0, 10);
const url = U.replace(/ingest\/?$/, "export") + "?date=" + date;
const r = await fetch(url, { headers: { "x-ingest-key": K }, signal: AbortSignal.timeout(60000) });
if (!r.ok) { console.error("export " + r.status); process.exit(1); }
const j = await r.json();
if (!Array.isArray(j.auto_flights) || !Array.isArray(j.adsb_seen)) { console.error("unexpected response"); process.exit(1); }
const dir = new URL("./daily/", import.meta.url).pathname; fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(dir + date + ".json.gz", zlib.gzipSync(JSON.stringify(j), { level: 9 }));
console.log(`${date}: 便 ${j.auto_flights.length} / 観測 ${j.adsb_seen.length} / 手入力 ${j.reports.length}`);
