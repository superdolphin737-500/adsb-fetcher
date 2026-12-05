// 国内線(ANA/JAL系ほか)の全機材について、1日の運航順を蓄積し、日をまたいでくり返す並び(=ひな型の候補)を集計する。PDFは使わない。
// 出力: archive/lanes/days/<日付>.json（機材 → 便の並び）、archive/lanes/domestic-patterns.md（くり返す並び。機材は問わない）
// 仕組み: 「便A→同じ機材の次の便B」が別々の日に何日出たかを数え、2日以上のものをつないで並びにする。
//   除外する日は archive/lanes/exclude-dates.txt に1行1日付で書く（雪・システム障害など。初期値: 2026-12-03, 2026-12-02）。
import fs from "node:fs"; import zlib from "node:zlib";
const base = new URL("./", import.meta.url).pathname, dd = base + "daily/", out = base + "lanes/", od = out + "days/";
fs.mkdirSync(od, { recursive: true });
const exf = out + "exclude-dates.txt";
if (!fs.existsSync(exf)) fs.writeFileSync(exf, "2026-12-02\n2026-12-03\n");
const excl = new Set(fs.readFileSync(exf, "utf8").split("\n").map((s) => s.trim()).filter(Boolean));
const AL = /^(NH|JL|NU|BC|7G|6J|HD|FW|GK|MM|IJ|OC|JW|JH|JX|JTA|ANA|JAL)\d{1,4}$/; // 国内の主な航空会社の便名
const files = fs.readdirSync(dd).filter((f) => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(f)).sort();
const days = [];
for (const f of files) {
  const date = f.slice(0, 10), dp = od + date + ".json";
  if (!fs.existsSync(dp)) {
    const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(dd + f))), by = {};
    for (const x of (j.adsb_seen || [])) if (x.reg_no && AL.test(x.flight_no || "")) (by[x.reg_no] ||= []).push(x);
    const o = {};
    for (const [r, rows] of Object.entries(by)) { rows.sort((a, b) => (a.first_seen || "").localeCompare(b.first_seen || "")); const seq = []; for (const x of rows) if (!seq.length || seq[seq.length - 1].no !== x.flight_no) seq.push({ no: x.flight_no, from: x.origin || "", to: x.dest || "", t: x.first_seen || "" }); o[r] = seq; }
    fs.writeFileSync(dp, JSON.stringify(o));
  }
  days.push(date);
}
const use = days.filter((d) => !excl.has(d));
const tr = {}; // "A>B" -> Map(date -> Set(reg))
for (const d of use) { const o = JSON.parse(fs.readFileSync(od + d + ".json", "utf8"));
  for (const [r, l] of Object.entries(o)) for (let i = 0; i + 1 < l.length; i++) { const k = l[i].no + ">" + l[i + 1].no; ((tr[k] ||= new Map()).get(d) || tr[k].set(d, new Set()).get(d)).add(r); } }
const edges = {}, hasIn = {};
for (const [k, m] of Object.entries(tr)) if (m.size >= 2) { const [a, b] = k.split(">"); (edges[a] ||= []).push([b, m.size]); hasIn[b] = (hasIn[b] || 0) + 1; }
const used = new Set(), chains = [];
const starts = Object.keys(edges).sort((a, b) => (hasIn[a] ? 1 : 0) - (hasIn[b] ? 1 : 0));
for (const a of starts) { if (used.has(a) && hasIn[a]) continue; let cur = a, seq = [a], mn = 99; const seen = new Set([a]);
  while (edges[cur]) { const [b, n] = edges[cur].sort((x, y) => y[1] - x[1])[0]; if (seen.has(b)) break; seen.add(b); seq.push(b); mn = Math.min(mn, n); cur = b; }
  if (seq.length >= 3) { seq.forEach((s) => used.add(s)); chains.push({ seq, n: mn }); } }
chains.sort((a, b) => b.n - a.n || b.seq.length - a.seq.length);
let md = `# 国内線のくり返す並び（機材を問わない候補）\n\n集計: ${use[0] || "-"} 〜 ${use[use.length - 1] || "-"}（使った日 ${use.length}日 / 除外 ${[...excl].join(", ")}）。自動生成。\n「便A→同じ機材の次の便B」が別々の日に2回以上出たものをつないでいます。ADS-Bの取りこぼしで途切れ・短くなります。回数=つなぎ目のうち最小の日数。\n\n`;
for (const c of chains) md += `- ${c.seq.join(" → ")}  （${c.n}日）\n`;
if (!chains.length) md += "（まだありません）\n";
fs.writeFileSync(out + "domestic-patterns.md", md);
console.log(`domestic: ${use.length}日 / 並び ${chains.length}本`);
