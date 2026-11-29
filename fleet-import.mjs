// OpenSkyの航空機データベース(CSV)から、日本の航空会社の機体を取り出してサイトに送る（手動で1回動かす）
// 既存の機材は上書きせず、空欄の項目（機種・型式・製造番号・製造年月・会社）だけ埋める
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
const URL_ = (process.env.INGEST_URL || "").replace(/\/api\/ingest.*$/, "/api/fleet-import"), KEY = process.env.INGEST_KEY;
if (!URL_ || !KEY) { console.error("INGEST_URL / INGEST_KEY が未設定です"); process.exit(1); }
const OPS = new Set(["ANA", "AKX", "JAL", "JLJ", "JTA", "JAC", "RAC", "SKY", "SFJ", "ADO", "SNJ", "APJ", "JJP", "SJO", "IBX", "AJX", "FDA", "ORC", "TZP", "HAL"]);
const csv = (l) => { const o = []; let c = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ",") { o.push(c); c = ""; } else c += ch; } o.push(c); return o; };
const rl = createInterface({ input: createReadStream(process.argv[2] || "aircraftDatabase.csv", "utf8"), crlfDelay: Infinity });
let h = null; const items = [];
for await (const line of rl) {
  if (!h) { h = csv(line).map((x) => x.replace(/"/g, "").toLowerCase()); continue; }
  const v = csv(line), g = (k) => (v[h.indexOf(k)] || "").trim();
  const reg = g("registration").toUpperCase(), op = g("operatoricao").toUpperCase();
  if (!/^JA[0-9A-Z]{3,4}$/.test(reg) || !OPS.has(op)) continue;
  const bm = g("built").match(/^(\d{4})(?:-(\d{1,2}))?/);
  items.push({ reg_no: reg, type: g("typecode"), airline: op, model: g("model"), msn: g("serialnumber"), built: bm ? (bm[2] ? `${bm[1]}-${+bm[2]}` : bm[1]) : "" });
}
console.log("対象", items.length, "機");
let sent = 0;
for (let i = 0; i < items.length; i += 300) {
  const r = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json", "x-ingest-key": KEY }, body: JSON.stringify({ items: items.slice(i, i + 300) }) });
  if (!r.ok) { console.error("送信失敗", r.status, (await r.text()).slice(0, 100)); process.exit(1); }
  sent += items.slice(i, i + 300).length;
}
console.log("送信", sent);
