// ADS-Bを取得して、サイトの受け口(INGEST_URL)に送るスクリプト。GitHub Actionsから5分おきに動く
// 秘密の値は GitHub の Secrets（INGEST_URL / INGEST_KEY）にだけ入れる。このファイルには書かない。
const URL_ = process.env.INGEST_URL, KEY = process.env.INGEST_KEY;
if (!URL_ || !KEY) { console.error("INGEST_URL / INGEST_KEY が未設定です"); process.exit(1); }

const AIRPORTS = {
  // 北海道
  CTS: [42.7752, 141.6923], HKD: [41.7700, 140.8219], AKJ: [43.6708, 142.4475], KUH: [43.0410, 144.1928], MMB: [43.8806, 144.1640], WKJ: [45.4042, 141.8009], OBO: [42.7333, 143.2170], SHB: [43.5775, 144.9600], RIS: [45.2420, 141.1860], OIR: [42.0717, 139.4328], MBE: [44.3039, 143.4040],
  // 東北
  AOJ: [40.7347, 140.6908], MSJ: [40.7032, 141.3686], HNA: [39.4286, 141.1350], AXT: [39.6156, 140.2186], ONJ: [40.1919, 140.3714], SYO: [38.8122, 139.7872], GAJ: [38.4119, 140.3711], SDJ: [38.1397, 140.9170], FKS: [37.2274, 140.4310],
  // 関東・中部・伊豆諸島
  HND: [35.5494, 139.7798], NRT: [35.7647, 140.3864], IBR: [36.1811, 140.4147], KIJ: [37.9559, 139.1064], TOY: [36.6483, 137.1875], KMQ: [36.3946, 136.4065], FSZ: [34.7961, 138.1877], NGO: [34.8584, 136.8054], NKM: [35.2550, 136.9240], MMJ: [36.1668, 137.9227], OIM: [34.7820, 139.3600], HAC: [33.1150, 139.7860],
  // 近畿
  ITM: [34.7855, 135.4382], KIX: [34.4320, 135.2304], UKB: [34.6328, 135.2239], SHM: [33.6622, 135.3640], TJH: [35.5128, 134.7870],
  // 中国・四国
  OKJ: [34.7569, 133.8553], HIJ: [34.4361, 132.9194], IWK: [34.1464, 132.2358], UBJ: [33.9300, 131.2790], YGJ: [35.4922, 133.2364], IZO: [35.4136, 132.8900], TTJ: [35.5300, 134.1670], MYJ: [33.8272, 132.6997], TAK: [34.2142, 134.0155], KCZ: [33.5461, 133.6694], TKS: [34.1328, 134.6067],
  // 九州
  FUK: [33.5859, 130.4507], KKJ: [33.8459, 131.0347], HSG: [33.1497, 130.3022], NGS: [32.9169, 129.9136], KMJ: [32.8373, 130.8551], OIT: [33.4794, 131.7372], KMI: [31.8772, 131.4486], KOJ: [31.8034, 130.7190], ASJ: [28.4306, 129.7125], TNE: [30.6055, 131.0547], KUM: [30.3856, 130.6589], TSJ: [34.2850, 129.3310], IKI: [33.7490, 129.7850], FUJ: [32.6663, 128.8328],
  // 沖縄
  OKA: [26.1958, 127.6459], MMY: [24.7828, 125.2951], SHI: [24.8267, 125.1447], UEO: [26.3636, 126.7138], MMD: [25.8447, 131.2635],
};
const CELLS = {
  HOK1: [43.2, 141.5], HOK2: [43.4, 144.5], TOH1: [40.5, 140.8], TOH2: [38.3, 140.7], NII: [37.4, 138.9],
  KAN: [36.0, 139.8], CHU: [35.6, 137.4], KIN: [34.8, 135.4], CHG: [34.4, 132.5], SHI: [33.7, 133.8],
  KYU1: [33.4, 130.8], KYU2: [31.8, 130.7], OKI1: [27.0, 128.5], OKI2: [24.6, 124.8], KII: [33.5, 136.0],
  // 太平洋側（南の海上）。3つ目の数字は半径(海里)。遠い海上は受信できる機体が少ないが、取れたら拾う
  HAC: [33.1, 139.8, 200], OGA1: [27.1, 142.2, 200], OGA2: [24.8, 141.3, 200], PAC1: [32.0, 144.5, 200], PAC2: [28.5, 135.0, 200], PAC3: [24.5, 134.0, 200], PAC4: [22.0, 127.5, 200],
};

// 取得の順番: 伊丹 → 羽田・成田 → 残りの空港 → 全国の大きな円
const PRIO = ["ITM", "HND", "NRT"];
const jobs = [
  ...PRIO.filter((c) => AIRPORTS[c]).map((c) => ({ code: c, ll: AIRPORTS[c], dist: 30 })),
  ...Object.keys(AIRPORTS).filter((c) => !PRIO.includes(c)).map((c) => ({ code: c, ll: AIRPORTS[c], dist: 30 })),
  ...Object.keys(CELLS).map((c) => ({ code: c, ll: CELLS[c], dist: CELLS[c][2] || 120 })),
];
// 取得先。上から順に試し、断られたら次へ。403の取得先は、この実行の間は使わない
const SRC = [
  ["lol", (la, lo, d) => `https://api.adsb.lol/v2/lat/${la}/lon/${lo}/dist/${d}`],
  ["fi", (la, lo, d) => `https://opendata.adsb.fi/api/v2/lat/${la}/lon/${lo}/dist/${d}`],
  ["apl", (la, lo, d) => `https://api.airplanes.live/v2/point/${la}/${lo}/${d}`],
  ["one", (la, lo, d) => `https://api.adsb.one/v2/point/${la}/${lo}/${d}`],
];
const UA = "adsb-fetcher/1.0 (personal non-commercial hobby project; +https://github.com/superdolphin737-500/adsb-fetcher)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dead = new Set(), stat = {}, byHex = new Map();
let fails = 0;
// 取得先ごとの最低間隔(ms)。adsb.lol は速すぎると429で断られるので長めにあける
const GAP = { lol: 1100 }, lastAt = {};
const pace = async (nm) => { const d = (lastAt[nm] || 0) + (GAP[nm] ?? 1100) - Date.now(); if (d > 0) await sleep(d); lastAt[nm] = Date.now(); };
const take = (j) => { for (const a of j.ac ?? []) if (a.hex && (/^[A-Z]{3}\d/.test(String(a.flight ?? "").trim()) || /^7[567]00$/.test(String(a.squawk ?? "")) || (a.emergency && a.emergency !== "none"))) byHex.set(a.hex, { hex: a.hex, flight: a.flight, r: a.r, t: a.t, lat: a.lat, lon: a.lon, alt_baro: a.alt_baro, gs: a.gs, track: a.track, baro_rate: a.baro_rate, squawk: a.squawk, emergency: a.emergency, ias: a.ias, mach: a.mach, ws: a.ws, wd: a.wd, nav_altitude_mcp: a.nav_altitude_mcp, nav_altitude_fms: a.nav_altitude_fms, nav_heading: a.nav_heading }); };
const cov = []; // 取得した区域ごとの結果 [名前, 緯度, 経度, 半径nm, 成功(1/0), 機数]（レーダーの更新区域の表示用）

for (const [n, jb] of jobs.entries()) {
  let ok = false, cnt = 0;
  for (const [nm, mk] of SRC) {
    if (dead.has(nm)) continue;
    try {
      await pace(nm);
      const r = await fetch(mk(jb.ll[0], jb.ll[1], jb.dist), { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) { if (r.status === 403) dead.add(nm); stat[`${nm}:${r.status}`] = (stat[`${nm}:${r.status}`] || 0) + 1; continue; }
      const j = await r.json();
      take(j);
      const nn = (j.ac ?? []).length; stat[nm] = (stat[nm] || 0) + 1; ok = true;
      // 大きな円（海上など）で0機だったときは、取得先によってカバー範囲が違うので、次の取得先でも試す（最初に1機以上返した取得先を採用）
      if (nn === 0 && jb.dist >= 100) { stat[`${nm}:0`] = (stat[`${nm}:0`] || 0) + 1; continue; }
      cnt = nn; break;
    } catch (e) { stat[`${nm}:err`] = (stat[`${nm}:err`] || 0) + 1; }
  }
  if (!ok) fails++;
  cov.push([jb.code, jb.ll[0], jb.ll[1], jb.dist, ok ? 1 : 0, cnt]);
}
// 2周目: 大きな円で0機だった区域を、adsb.lol だけもう一度試す（429で断られていた区域を拾い直す）
{
  const idx = cov.map((c, i) => [c, i]).filter(([c]) => c[3] >= 100 && c[5] === 0 && !dead.has("lol"));
  let got = 0;
  for (const [c, i] of idx) {
    await sleep(2500);
    try {
      const r = await fetch(SRC[0][1](c[1], c[2], c[3]), { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) { stat[`retry:${r.status}`] = (stat[`retry:${r.status}`] || 0) + 1; continue; }
      const j = await r.json(), n = (j.ac ?? []).length; if (n) { take(j); cov[i][4] = 1; cov[i][5] = n; got++; }
    } catch { stat["retry:err"] = (stat["retry:err"] || 0) + 1; }
  }
  stat["retry:ok"] = got;
}
// ウォッチ登録の機体（外国籍など）は、空港や円の範囲の外（巡航中）でも拾えるよう、登録番号で直接引く（サイトから一覧をもらう）
try {
  const g = await fetch(URL_, { headers: { "x-ingest-key": KEY }, signal: AbortSignal.timeout(10000) });
  const wl = g.ok ? ((await g.json()).watch ?? []) : [];
  let wn = 0;
  for (let i = 0; i < wl.length; i += 50) {
    await sleep(1100);
    const r = await fetch("https://opendata.adsb.fi/api/v2/registration/" + wl.slice(i, i + 50).map(encodeURIComponent).join(","), { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) { stat[`watch:${r.status}`] = 1; continue; }
    const j = await r.json();
    for (const a of j.ac ?? j.aircraft ?? []) if (a.hex && a.r) { const o = byHex.get(a.hex) || {}; byHex.set(a.hex, { hex: a.hex, flight: a.flight || o.flight, r: a.r, t: a.t || o.t, lat: a.lat ?? o.lat, lon: a.lon ?? o.lon, alt_baro: a.alt_baro ?? o.alt_baro, gs: a.gs ?? o.gs, track: a.track ?? o.track, baro_rate: a.baro_rate ?? o.baro_rate, squawk: a.squawk ?? o.squawk, emergency: a.emergency ?? o.emergency, ias: a.ias ?? o.ias, mach: a.mach ?? o.mach, ws: a.ws ?? o.ws, wd: a.wd ?? o.wd, nav_altitude_mcp: a.nav_altitude_mcp ?? o.nav_altitude_mcp, nav_altitude_fms: a.nav_altitude_fms ?? o.nav_altitude_fms, nav_heading: a.nav_heading ?? o.nav_heading }); wn++; } /* 空港周辺の取得で得たコールサインを、登録番号検索の結果で上書きして消さない */
  }
  console.log("ウォッチ", wl.length, "機 / 見つかった", wn);
} catch (e) { console.error("ウォッチ取得に失敗", e.message); }
console.log("取得", jobs.length, "回 / 失敗", fails, "/ 取得先", JSON.stringify(stat), "/ 便", byHex.size);

if (!byHex.size) { console.error("取れた便がありません"); process.exit(1); }
const res = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json", "x-ingest-key": KEY }, body: JSON.stringify({ ac: [...byHex.values()], cov, stat }) });
console.log("送信", res.status, (await res.text()).slice(0, 300));
if (!res.ok) process.exit(1);
