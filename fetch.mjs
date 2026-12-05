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
const TW = { TPE: [25.0777, 121.2328], TSA: [25.0694, 121.5525], RMQ: [24.2647, 120.6208], KHH: [22.5771, 120.35] }; // 台湾（取得だけ。記録の絞り込みはサイト側）
const CELLS = {
  TWN: [23.7, 121.0, 130], // 台湾全土を覆う大きな円
  HOK1: [43.2, 141.5], HOK2: [43.4, 144.5], TOH1: [40.5, 140.8], TOH2: [38.3, 140.7], NII: [37.4, 138.9],
  KAN: [36.0, 139.8], CHU: [35.6, 137.4], KIN: [34.8, 135.4], CHG: [34.4, 132.5], SHI: [33.7, 133.8],
  KYU1: [33.4, 130.8], KYU2: [31.8, 130.7], OKI1: [27.0, 128.5], OKI2: [24.6, 124.8], KII: [33.5, 136.0],
  AMA: [28.8, 129.6], TNS: [30.3, 132.6],
  IZU: [34.0, 139.0], TOK: [35.3, 142.0], JPS: [37.0, 134.0], AKT: [39.8, 138.8], // 伊豆の南・千葉の東の太平洋、日本海（新潟〜朝鮮半島、秋田の沖） // 九州の南（奄美・トカラ、種子島の東の太平洋）: 東京・大阪〜沖縄の経路が通る海の上
};

// 取得の順番: 伊丹 → 羽田・成田 → 残りの空港 → 全国の大きな円
const PRIO = ["ITM", "HND", "NRT"];
const FLY_KEY0 = !!process.env.FLY_KEY;
const jobs = [
  ...PRIO.filter((c) => AIRPORTS[c]).map((c) => ({ code: c, ll: AIRPORTS[c], dist: 30 })),
  { code: "TPE", ll: TW.TPE, dist: 40 }, // 桃園は日本の主要空港と同じく先に取る（台湾は桃園を強く）
  ...(FLY_KEY0 ? [{ code: "FLY-TPE", ll: TW.TPE, dist: 100, only: "fly", noCov: true }] : []), // FlyItalyADSBでも桃園まわりを取る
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
// FlyItalyADSB（無料キー: 1分30回・月30万回まで、半径は最大500km）。キー(FLY_KEY)があるときだけ、西日本・北海道・沖縄の大きな円を、他の取得先に足して取る
const FLY_KEY = process.env.FLY_KEY || "";
const FLYMK = (la, lo, d) => `https://api.flyitalyadsb.com/v2/lat/${la}/lon/${lo}/dist/${Math.min(500, Math.round(d * 1.852))}`;
const UA = "adsb-fetcher/1.0 (personal non-commercial hobby project; +https://github.com/superdolphin737-500/adsb-fetcher)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 関東・中部（東側）・東北・新潟は adsb.fi の受信が厚いので、adsb.fi を先に使い、adsb.lol への回数を減らす（fiが断られたときや大きな円で0機だったときだけ lol を試す）
// ただし15分に1回（毎時0〜4・15〜19・30〜34・45〜49分の実行）は、今まで通り全国を adsb.lol 優先で取る
// 自前のサーバーから動かすとき（環境変数 FULL=1）は、断られにくいIPなので、いつでも全国を adsb.lol 優先で取る
const fullRun = process.env.FULL === "1" || new Date(Date.now() + 9 * 3600e3).getUTCMinutes() % 15 < 5;
if (!fullRun) for (const jb of jobs) if (jb.ll[0] >= 35 && jb.ll[0] <= 41 && jb.ll[1] >= 137) jb.fiFirst = true;
// 関東（北緯34.8〜37.2・東経138.5〜141）は、15分に1回の全国の回以外は adsb.lol を使わず adsb.fi だけで取る（lolの回数を関西・北海道などに回す）
if (!fullRun) for (const jb of jobs) if (jb.ll[0] >= 34.8 && jb.ll[0] <= 37.2 && jb.ll[1] >= 138.5 && jb.ll[1] <= 141) jb.noLol = true;
/* 負荷を減らすための間引き（D1の読み書きの上限対策）
   1) 台湾まわり（桃園・台湾全土の円）は10分に1回（日本時間の分が 0〜4 の実行だけ。5〜9 の実行では取らない）
   2) 夜は10分に1回: 国内線の最終便が着いてから60分たったら、翌朝の国内線の始発の60分前まで、5〜9 の実行を丸ごとやめる（時刻表から自動で切り替わる）
      時刻表が読めなかったときは間引かない（いつも通り5分おき） */
{
  const jn = new Date(Date.now() + 9 * 3600e3), nowM = jn.getUTCHours() * 60 + jn.getUTCMinutes(), odd = jn.getUTCMinutes() % 10 >= 5;
  if (odd) { for (let i = jobs.length - 1; i >= 0; i--) if (["TPE", "FLY-TPE", "TWN"].includes(jobs[i].code)) jobs.splice(i, 1); }
  if (odd && process.env.FULL !== "1") try {
    const sc = await (await fetch(new URL(URL_).origin + "/data/schedule.json", { signal: AbortSignal.timeout(10000) })).json();
    const md = (jn.getUTCMonth() + 1) * 100 + jn.getUTCDate(), pd = new Date(jn.getTime() - 86400e3), pmd = (pd.getUTCMonth() + 1) * 100 + pd.getUTCDate();
    const inDays = (f, d) => !f.days || f.days.some((r) => { const [a, b] = r.split("-").map(Number); return a <= d && d <= b; });
    const tm = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
    const dom = (sc.flights ?? []).filter((f) => AIRPORTS[f.from] && AIRPORTS[f.to] && f.dep && f.arr);
    const today = dom.filter((f) => inDays(f, md)), yest = dom.filter((f) => inDays(f, pmd));
    if (today.length > 100) {
      const first = Math.min(...today.map((f) => tm(f.dep)));
      let night;
      if (nowM < first - 60) { const la = yest.length ? Math.max(...yest.map((f) => tm(f.arr))) - 1440 : -1; night = nowM >= la + 60; }  // 夜〜早朝（前日の最終便が着いて60分後〜始発の60分前）
      else night = nowM >= Math.max(...today.map((f) => tm(f.arr))) + 60;                                                              // 今日の最終便が着いて60分後（24時前に終わる日だけ）
      if (night) { console.log("夜の間引き: 国内線の最終便の到着から60分後〜始発の60分前は10分に1回。この実行は飛ばす"); process.exit(0); }
    }
  } catch (e) { console.error("夜の間引きの判定に失敗（間引かない）", e.message); }
}
const dead = new Set(), stat = {}, byHex = new Map();
let fails = 0;
if (fullRun) stat.full = 1;
// 日本時間 1:00〜6:00 は adsb.lol を使わず、adsb.fi だけで取る。ただし、関空に離発着がある時間だけは、関空・淡路島の周り(1か所)を adsb.lol でも取る
const jstNow = new Date(Date.now() + 9 * 3600e3), skipLol = jstNow.getUTCHours() >= 1 && jstNow.getUTCHours() < 6 && !fullRun; // 15分に1回の全国の回は、深夜も adsb.lol を使う
if (skipLol) {
  stat["lol:skip"] = 1;
  try {
    const sc = await (await fetch(new URL(URL_).origin + "/data/schedule.json", { signal: AbortSignal.timeout(10000) })).json();
    const nowM = jstNow.getUTCHours() * 60 + jstNow.getUTCMinutes(), md = (jstNow.getUTCMonth() + 1) * 100 + jstNow.getUTCDate(), pdt = new Date(jstNow.getTime() - 86400e3), pmd = (pdt.getUTCMonth() + 1) * 100 + pdt.getUTCDate();
    const inDays = (f, d) => !f.days || f.days.some((r) => { const [a, b] = r.split("-").map(Number); return a <= d && d <= b; });
    const tm = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
    let hit = false;
    for (const f of sc.flights ?? []) {
      if (f.from !== "KIX" && f.to !== "KIX") continue;
      // 今日の便（出発・到着）と、前日出発で日付をまたいで今日に着く便（到着が24時超）を、離着陸の前後（到着は25分前〜10分後、出発は10分前〜25分後）で見る
      if (inDays(f, md)) {
        if (f.from === "KIX" && nowM >= tm(f.dep) - 10 && nowM <= tm(f.dep) + 25) hit = true;
        if (f.to === "KIX" && tm(f.arr) < 1440 && nowM >= tm(f.arr) - 25 && nowM <= tm(f.arr) + 10) hit = true;
      }
      if (f.to === "KIX" && inDays(f, pmd) && tm(f.arr) >= 1440 && nowM >= tm(f.arr) - 1440 - 25 && nowM <= tm(f.arr) - 1440 + 10) hit = true;
    }
    if (hit) { jobs.unshift({ code: "KIXN", ll: [34.4, 135.05], dist: 45, useLol: true }); stat["lol:kix"] = 1; }
  } catch (e) { stat["kix:err"] = 1; }
}
const GAP = { lol: 1100, fly: 2200 }, lastAt = {};
const pace = async (nm) => { const d = (lastAt[nm] || 0) + (GAP[nm] ?? 1100) - Date.now(); if (d > 0) await sleep(d); lastAt[nm] = Date.now(); };
const take = (j) => { for (const a of j.ac ?? []) if (a.hex && (/^[A-Z]{3}\d/.test(String(a.flight ?? "").trim()) || /^7[567]00$/.test(String(a.squawk ?? "")) || (a.emergency && a.emergency !== "none"))) byHex.set(a.hex, { hex: a.hex, flight: a.flight, r: a.r, t: a.t, lat: a.lat, lon: a.lon, alt_baro: a.alt_baro, gs: a.gs, track: a.track, baro_rate: a.baro_rate, squawk: a.squawk, emergency: a.emergency, ias: a.ias, mach: a.mach, ws: a.ws, wd: a.wd, nav_altitude_mcp: a.nav_altitude_mcp, nav_altitude_fms: a.nav_altitude_fms, nav_heading: a.nav_heading }); };
// 伊丹・関空/神戸・新千歳・那覇・石垣・宮古の周りは、取りこぼしが多いので、1回の実行の途中（3分の1・3分の2のあたり）で、adsb.lol だけでもう2回ずつ取る（深夜の adsb.lol 停止中は追加しない）
if (!skipLol) {
  const ex = (c, ll, d) => ({ code: c + "+", ll, dist: d, useLol: true, noCov: true });
  const mk2 = () => [ex("ITM", AIRPORTS.ITM, 40), ex("KIX", [34.5, 135.3], 45), ex("CTS", AIRPORTS.CTS, 40), ex("OKA", AIRPORTS.OKA, 40), ex("ISG", [24.3445, 124.1869], 35), ex("MMY", AIRPORTS.MMY, 35)]; // 那覇・石垣・宮古は離島の短い便（石垣→那覇など）の取りこぼしが多いので追加（12/3）
  const n3 = Math.floor(jobs.length / 3);
  jobs.splice(n3 * 2, 0, ...mk2()); jobs.splice(n3, 0, ...mk2());
}
if (FLY_KEY) {
  const fj = (c, la, lo) => ({ code: "FLY-" + c, ll: [la, lo], dist: 215, only: "fly", noCov: true });
  jobs.push(fj("KIN", 34.7, 135.5), fj("KYU", 32.8, 130.9), fj("CHG", 34.3, 132.8), fj("HOK", 43.0, 142.0), fj("OKI", 26.5, 127.8), fj("PAC", 31.0, 139.5));
  // GitHub Actions のときだけ足す3か所（FlyItalyADSBの月30万回に収めるため、Mac・Windowsでは取らない）: 東海・紀伊沖、東北・関東沖、先島（与那国・石垣・波照間）
  if (process.env.GITHUB_ACTIONS === "true") jobs.push(fj("TKI", 33.2, 137.6), fj("TOP", 37.6, 142.8), fj("SAK", 24.5, 123.5));
}
const cov = []; // 取得した区域ごとの結果 [名前, 緯度, 経度, 半径nm, 成功(1/0), 機数]（レーダーの更新区域の表示用）

for (const [n, jb] of jobs.entries()) {
  let ok = false, cnt = 0;
  for (const [nm, mk] of (jb.only === "fly" ? [["fly", FLYMK]] : jb.fiFirst ? [...SRC].sort((a, b) => (b[0] === "fi") - (a[0] === "fi")) : SRC)) {
    if (dead.has(nm) || (skipLol && nm === "lol" && !jb.useLol) || (jb.noLol && nm === "lol") || (jb.useLol && nm !== "lol")) continue;
    try {
      await pace(nm);
      const r = await fetch(mk(jb.ll[0], jb.ll[1], jb.dist), { headers: { "user-agent": UA, accept: "application/json", ...(nm === "fly" ? { "x-api-key": FLY_KEY } : {}) }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) { if (r.status === 403) dead.add(nm); stat[`${nm}:${r.status}`] = (stat[`${nm}:${r.status}`] || 0) + 1; continue; }
      const j = await r.json();
      take(j);
      const nn = (j.ac ?? []).length; stat[nm] = (stat[nm] || 0) + 1; ok = true; if (nm === "fly") stat["fly:ac"] = (stat["fly:ac"] || 0) + nn;
      // 大きな円（海上など）で0機だったときは、取得先によってカバー範囲が違うので、次の取得先でも試す（最初に1機以上返した取得先を採用）
      if (nn === 0 && jb.dist >= 100) { stat[`${nm}:0`] = (stat[`${nm}:0`] || 0) + 1; continue; }
      cnt = nn; break;
    } catch (e) { stat[`${nm}:err`] = (stat[`${nm}:err`] || 0) + 1; }
  }
  if (!ok) fails++;
  if (!jb.noCov) cov.push([jb.code, jb.ll[0], jb.ll[1], jb.dist, ok ? 1 : 0, cnt]);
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

if (!byHex.size) console.error("取れた便がありません（深夜などで本当に0機のこともあるので、このまま送る）");
const res = await fetch(URL_, { method: "POST", headers: { "content-type": "application/json", "x-ingest-key": KEY }, body: JSON.stringify({ ac: [...byHex.values()], cov, stat }) });
{ const tx = await res.text(); console.log("送信", res.status, res.ok ? tx.slice(0, 300) : ((/<title>([^<]*)/i.exec(tx) || [])[1] || "") + " | " + (/Error code (\d+)/i.exec(tx) || [])[0] + " | " + tx.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 300)); }
if (!res.ok) process.exit(1);
