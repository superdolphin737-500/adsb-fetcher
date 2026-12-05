// 日次アーカイブ(archive/daily/*.json.gz)から、指定した機材の1日の運航順を取り出して蓄積し、くり返し出る並びを集計する。
// 出力: archive/lanes/<機材>.json（日付 → 便の並び）、archive/lanes/patterns.md（くり返しの並びの候補）。
// 使い方: node archive/lanes.mjs [機材,機材...]  ※省略時は JA466A,JA467A。既に保存した機材は引数に足すだけで増やせる。
import fs from "node:fs"; import zlib from "node:zlib";
const base = new URL("./", import.meta.url).pathname, dd = base + "daily/", out = base + "lanes/";
fs.mkdirSync(out, { recursive: true });
const regs = (process.argv[2] || "JA466A,JA467A").split(",").map((s) => s.trim()).filter(Boolean);
const files = fs.readdirSync(dd).filter((f) => /^\d{4}-\d\d-\d\d\.json\.gz$/.test(f)).sort();
const lanes = {}; // reg -> date -> [{no,from,to,t}]
for (const r of regs) { const p = out + r + ".json"; lanes[r] = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : {}; }
for (const f of files) {
  const date = f.slice(0, 10), j = JSON.parse(zlib.gunzipSync(fs.readFileSync(dd + f)));
  for (const r of regs) {
    const rows = (j.adsb_seen || []).filter((x) => x.reg_no === r).sort((a, b) => (a.first_seen || "").localeCompare(b.first_seen || ""));
    if (rows.length) lanes[r][date] = rows.map((x) => ({ no: x.flight_no, from: x.origin || "", to: x.dest || "", t: x.first_seen || "" }));
  }
}
for (const r of regs) { const o = {}; for (const d of Object.keys(lanes[r]).sort()) o[d] = lanes[r][d]; fs.writeFileSync(out + r + ".json", JSON.stringify(o)); }
// くり返しの並び: 「便A→次の便B」が別の日(または別の機材)で2回以上出たものをつなぐ。ADS-Bの取りこぼしで途切れることがある
const tr = {}; // "A>B" -> Set("reg date")
for (const r of regs) for (const [d, l] of Object.entries(lanes[r])) for (let i = 0; i + 1 < l.length; i++) (tr[l[i].no + ">" + l[i + 1].no] ||= new Set()).add(r + " " + d);
const nx = {}, hasIn = new Set();
for (const [k, s] of Object.entries(tr)) if (s.size >= 2) { const [a, b] = k.split(">"); (nx[a] ||= []).push([b, s.size]); hasIn.add(b); }
const chains = [];
for (const a of Object.keys(nx)) { if (hasIn.has(a)) continue; let cur = a, seq = [a], mn = 99, seen = new Set([a]);
  while (nx[cur]) { const [b, n] = nx[cur].sort((x, y) => y[1] - x[1])[0]; if (seen.has(b)) break; seen.add(b); seq.push(b); mn = Math.min(mn, n); cur = b; }
  if (seq.length >= 3) chains.push({ seq, n: mn }); }
chains.sort((a, b) => b.n - a.n || b.seq.length - a.seq.length);
const days = [...new Set(regs.flatMap((r) => Object.keys(lanes[r])))].sort();
let md = `# くり返し出る並びの候補（${regs.join("・")}）\n\n集計した日: ${days[0]} 〜 ${days[days.length - 1]}（${days.length}日）。自動生成。\n「便A→次の便B」が2回以上（別の日、または別の機材）出たものをつないでいます。ADS-Bの取りこぼしで途切れることがあります。\n\n`;
for (const c of chains) md += `- ${c.seq.join(" → ")}  （${c.n}回以上）\n`;
if (!chains.length) md += "（まだありません）\n";
fs.writeFileSync(out + "patterns.md", md);
console.log(`lanes: ${regs.join(",")} / ${days.length}日 / 候補 ${chains.length}`);
