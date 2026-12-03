// 天気（METAR・TAF）を aviationweather.gov から取り、日ごとのファイル archive/weather/YYYY-MM-DD.jsonl に追記する（重複は入れない）
// METAR は観測時刻（日本時間の日付）、TAF は取得した日の日付のファイルに入れる。1行1件の JSON。
import fs from "node:fs";
const IDS = ["RJBE","RJBB","RJOO","RJBT","RJBD","RJOY","RJDT","RJFU","RJFR","RJFS","RJFT","RJFM","RJFK","ROAH","RORS","ROMY","RJNK","RJGG","RJAA","RJAH","RJTT","RJCC","RJCJ","RJCH","RJCA","RJCB","RJCK","RJSA","RJSC","RJSF","RJSI","RJSM","RJFF","RJSS"];
const BASE = "https://aviationweather.gov/api/data/";
const UA = { "user-agent": "flight-archive (https://github.com/superdolphin737-500/adsb-fetcher)" };
const jst = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const get = async (p) => { const r = await fetch(BASE + p, { headers: UA, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(p.split("?")[0] + " " + r.status); const t = await r.text(); return t ? JSON.parse(t) : []; };
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const dir = new URL("./weather/", import.meta.url).pathname; fs.mkdirSync(dir, { recursive: true });
const fileOf = (d) => dir + d + ".jsonl";
const seenOf = (d) => { const s = new Set(); try { for (const l of fs.readFileSync(fileOf(d), "utf8").split("\n")) if (l) { const o = JSON.parse(l); s.add(o.k + "|" + o.i + "|" + (o.t ?? o.r)); } } catch {} return s; };
const cache = {}, add = (d, o) => { const s = (cache[d] ||= seenOf(d)), key = o.k + "|" + o.i + "|" + (o.t ?? o.r); if (s.has(key)) return 0; s.add(key); fs.appendFileSync(fileOf(d), JSON.stringify(o) + "\n"); return 1; };
let nm = 0, nt = 0; const errs = [];
for (const c of chunk(IDS, 20)) {
  try { for (const m of await get(`metar?ids=${c.join(",")}&format=json&hours=3`)) { if (!m.icaoId || !m.obsTime) continue; nm += add(jst(m.obsTime * 1000), { k: "m", i: m.icaoId, t: m.obsTime, r: m.rawOb, wd: m.wdir ?? null, ws: m.wspd ?? null, wg: m.wgst ?? null, vis: m.visib ?? null, tmp: m.temp ?? null, alt: m.altim ?? null }); } } catch (e) { errs.push(String(e.message)); }
}
try { const today = jst(Date.now()); for (const c of chunk(IDS, 20)) for (const t of await get(`taf?ids=${c.join(",")}&format=json`)) { if (!t.icaoId || !t.rawTAF) continue; nt += add(today, { k: "t", i: t.icaoId, r: t.rawTAF, it: t.issueTime ?? t.bulletinTime ?? null }); } } catch (e) { errs.push(String(e.message)); }
console.log(`METAR +${nm} / TAF +${nt}`, errs.length ? "errors: " + errs.join(", ") : "");
if (errs.length && !nm && !nt) process.exit(1);
