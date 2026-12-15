// 実測した寸法（手書きの寸法図＋回答）から平面図PDFを作る
// 座標は mm。X＝東向き（LDKの窓の壁の内側が0）、Y＝北向き（南の壁の内側が0）
// 黒＝実測、グレー＆「推定」＝実測していない部分
const fs = require('fs');
const {chromium} = require('playwright');
const OUT = process.argv[2];

const EXT = 150, INT = 100;                  // 壁の厚さ（外壁・間仕切り）
const LDK_D = 2750, ROW_S = LDK_D + INT;     // LDKの南北、北側の部屋の南面
const YOU = {x0:150, x1:3680, d:1620}, WIC = {x0:3780, x1:5850, d:1620}, NAN = {x0:5950, x1:9570, d:1645};
const K = {table:[3960, 4410], body:[4410, 5060], len:1805, wall:6560};
const UB = {x0:6660, x1:8410, d:1750}, SEN = {x0:8510, x1:10010};

// ---- 壁 [x0,y0,x1,y1, 種類]  種類: 'w'=窓, 'e'=推定 ----
const W = [];
const wall = (x0, y0, x1, y1, k) => W.push([x0, y0, x1, y1, k]);
// 南の外壁
wall(-EXT, -EXT, 10910, 0);
// LDKの窓の壁：南側385・窓1,940・北側425（全長2,750）
wall(-EXT, 0, 0, 385); wall(-EXT, 385, 0, 2325, 'w'); wall(-EXT, 2325, 0, ROW_S);
// LDKと北側の部屋の間（Y 2750〜2850）
wall(0, LDK_D, 1460, ROW_S);                          // 洋室側の壁1,460 → その先2,220が引き戸の開口
wall(3680, LDK_D, 5950, ROW_S);                       // WICの南の壁
wall(5950, LDK_D, 6160, ROW_S);                       // 納戸：壁210
wall(7640, LDK_D, 9570, ROW_S);                       // 開口1,480の先の壁
wall(9570, LDK_D, 9770, ROW_S, 'e'); wall(10470, LDK_D, 12350, ROW_S, 'e'); wall(13050, LDK_D, 13194, ROW_S, 'e');
// 洋室の西の外壁（小窓 W530）
wall(-EXT, ROW_S, YOU.x0, 2950); wall(-EXT, 2950, YOU.x0, 3480, 'w'); wall(-EXT, 3480, YOU.x0, ROW_S + YOU.d + EXT);
// 北の外壁（洋室・WIC：奥行1,620／納戸：1,645）と北の窓 W800
const yN = ROW_S + YOU.d, yN2 = ROW_S + NAN.d;
wall(YOU.x0, yN, 2025, yN + EXT); wall(2025, yN, 2825, yN + EXT, 'w'); wall(2825, yN, WIC.x1 + INT, yN + EXT);
wall(NAN.x0 - INT, yN2, 7910, yN2 + EXT); wall(7910, yN2, 8710, yN2 + EXT, 'w'); wall(8710, yN2, 13344, yN2 + EXT, 'e');
// 間仕切り：洋室｜WIC｜納戸（WICは通り抜け：西に500・東に490の開口）
wall(3680, ROW_S, 3780, 3370); wall(3680, 3870, 3780, yN);
wall(5850, ROW_S, 5950, 3450); wall(5850, 3940, 5950, yN2);
// 推定：WC・SC・玄関まわり
wall(9570, ROW_S, 9670, yN2, 'e'); wall(10930, ROW_S, 11030, yN2, 'e');
wall(13194, 850, 13344, yN2 + EXT, 'e');
wall(11745, 850, 12150, 950, 'e'); wall(13050, 850, 13344, 950, 'e'); wall(11745, 950, 11845, 1750, 'e');
// キッチン背面の壁（浴室側）・浴室・洗面所
wall(K.wall, 0, UB.x0, UB.d + INT);
wall(K.wall, UB.d, 8900, UB.d + INT); wall(9700, UB.d, 11845, UB.d + INT, 'e');
wall(UB.x1, 0, SEN.x0, 600); wall(UB.x1, 1400, SEN.x0, UB.d);
wall(10760, 0, 10910, 1750, 'e');

// ---- 設備・収納 [x0,y0,x1,y1, ラベル, 種類]  種類: 'fix' 'dash'(吊戸棚) 'solid' 'e'(推定) ----
const F = [
  [K.table[0], 0, K.table[1], K.len, 'カウンター\nH700', 'fix'],
  [K.body[0], 0, K.body[1], K.len, '', 'fix'],
  [4480, 100, 4990, 700, 'コンロ', 'fix2'], [4500, 1000, 4970, 1700, 'シンク', 'fix2'],
  [K.wall - 350, 865, K.wall, LDK_D - 1000, '吊戸棚\n床から1,630', 'dash'],
  [K.wall - 700, 0, K.wall, 865, '冷蔵庫\n置場', 'fix2'],
  [WIC.x0, ROW_S, WIC.x1, ROW_S + 350, '棚・ハンガー 奥行350', 'fix'],
  [WIC.x0, yN - 430, WIC.x0 + 1035, yN, '棚 奥行430', 'fix'], [WIC.x0 + 1035, yN - 430, WIC.x1, yN, '棚 奥行430', 'fix'],
  [SEN.x0, 0, SEN.x1, 550, '', 'fix'],
  [10010, UB.d - 640, 10710, UB.d, '洗濯機パン\n700×640', 'fix'],
  [10010, 0, 10760, 900, 'PS（推定）', 'solid'],
  [9670 + 330, ROW_S + 900, 9670 + 930, yN2, '', 'e'],
];

// ---- 部屋 ----
const R = [
  {n:'LDK', r:[0, 0, K.table[0], LDK_D], lx:1900, ly:1500, p2:[2450, 1000], dim:'窓〜カウンター 3,960 × 2,750'},
  {n:'キッチン', r:[K.table[0], 0, K.wall, LDK_D], lx:5300, ly:2300, dim:'', small:true},
  {n:'洋室', r:[YOU.x0, ROW_S, YOU.x1, yN], p2:[900, 3600], dim:'3,530 × 1,620'},
  {n:'WIC', r:[WIC.x0, ROW_S, WIC.x1, yN], dim:'2,070 × 1,620', ly:3620},
  {n:'納戸', r:[NAN.x0, ROW_S, NAN.x1, yN2], p2:[7000, 3400], dim:'3,620 × 1,645'},
  {n:'浴室', r:[UB.x0, 0, UB.x1, UB.d], dim:'', small:true, ly:1500},
  {n:'洗面所', r:[SEN.x0, 0, 10760, UB.d], lx:9250, ly:1350, dim:'W1,500 × 1,750'},
  {n:'廊下', r:[K.wall, UB.d + INT, 11845, LDK_D], dim:'幅 900', small:true, lx:8600},
  {n:'WC（推定）', r:[9670, ROW_S, 10930, yN2], small:true, est:true},
  {n:'SC（推定）', r:[11030, ROW_S, 13194, yN2], small:true, est:true},
  {n:'玄関（推定）', r:[11845, 950, 13194, LDK_D], small:true, est:true},
];
// コンセント（☆）の位置（概略）
const OUTLETS = [[500, 0], [0, 2550], [650, ROW_S], [3300, yN], [3600, 0], [3850, 0], [5000, LDK_D], [NAN.x0, 4200], [9300, ROW_S]];

// ---- 家具配置（2ページ目・たたき台） [x中心, y中心, 幅, 奥行, 回転°, 名前, 形] ----
const FUR = [
  [1800, 200, 1800, 400, 0, 'テレビ台 W1800', 'r'],
  [1565, 1775, 2430, 1850, 0, 'カウチソファ W2430', 'couch'],
  [1000, 1250, 1000, 500, 0, 'ローテーブル', 'r'],
  [3050, 1500, 600, 450, 90, 'サイドテーブル', 'r'],
  [330, 330, 450, 450, 0, 'モンステラ', 'c'], [200, 2550, 250, 250, 0, 'ランプ', 'c'],
  [3700, 600, 380, 380, 0, 'スツール', 'c'], [3700, 1200, 380, 380, 0, '', 'c'],
  [NAN.x1 - 1000, yN2 - 710, 2000, 1420, 0, 'ダブルベッド 1420×2000', 'r'],
  [2425, yN - 225, 1000, 450, 0, '大理石調テーブル', 'r'],
  [2425, yN - 820, 670, 670, 0, 'デスクチェア', 'c'],
];

// ================= 描画 =================
const XMIN = -2700, XMAX = 13900, YMIN = -1700, YMAX = 6300;
const sx = x => x - XMIN, sy = y => YMAX - y;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const n = v => Math.round(v).toLocaleString('en-US');
const rect = (x0, y0, x1, y1, cls, extra = '') => `<rect class="${cls}" x="${sx(Math.min(x0, x1))}" y="${sy(Math.max(y0, y1))}" width="${Math.abs(x1 - x0)}" height="${Math.abs(y1 - y0)}" ${extra}/>`;
const text = (x, y, s, cls) => String(s).split('\n').map((t, i, a) => `<text class="${cls}" x="${sx(x)}" y="${sy(y) + (i - (a.length - 1) / 2) * 150}">${esc(t)}</text>`).join('');

function walls(){
  return W.map(([x0, y0, x1, y1, k]) => {
    if (k === 'w'){
      const hor = (x1 - x0) > (y1 - y0);
      const line = hor ? `<line class="glass" x1="${sx(x0)}" y1="${sy((y0 + y1) / 2)}" x2="${sx(x1)}" y2="${sy((y0 + y1) / 2)}"/>` : `<line class="glass" x1="${sx((x0 + x1) / 2)}" y1="${sy(y0)}" x2="${sx((x0 + x1) / 2)}" y2="${sy(y1)}"/>`;
      return rect(x0, y0, x1, y1, 'win') + line;
    }
    return rect(x0, y0, x1, y1, k === 'e' ? 'wall-e' : 'wall');
  }).join('');
}
function rooms(labels, p2){
  let o = rect(-2140, -100, -EXT, yN, 'balc') + (labels ? text(-1145, 2200, 'バルコニー\n（推定）', 'rns') : '');
  for (const r of R){
    const [x0, y0, x1, y1] = r.r;
    o += rect(x0, y0, x1, y1, 'floor');
    if (!labels) continue;
    let lx = r.lx ?? (x0 + x1) / 2, ly = r.ly ?? (y0 + y1) / 2 + 120;
    if (p2 && r.p2) [lx, ly] = r.p2;
    o += text(lx, ly, r.n, (r.small ? 'rns' : 'rn') + (r.est ? ' est' : ''));
    if (r.dim && !p2) o += text(lx, ly - 330, r.dim, 'sm');
  }
  return o;
}
function fixtures(){
  let o = '';
  for (const [x0, y0, x1, y1, label, k] of F){
    o += rect(x0, y0, x1, y1, k === 'e' ? 'fix-e' : k);
    if (label) o += text((x0 + x1) / 2, (y0 + y1) / 2, label, 'sm');
  }
  // ユニットバス 内寸1,600×1,600（浴槽は南側）
  const cx = (UB.x0 + UB.x1) / 2, cy = UB.d / 2;
  o += rect(cx - 800, cy - 800, cx + 800, cy + 800, 'fix') + rect(cx - 760, cy - 780, cx + 760, cy - 50, 'fix2', 'rx="200"');
  o += text(cx, cy + 450, 'UB1616\n内寸1,600×1,600', 'sm');
  // 2連洗面ボウル（750＋750）、トイレ（推定）
  for (const k of [0.25, 0.75]) o += `<ellipse class="fix2" cx="${sx(SEN.x0 + 1500 * k)}" cy="${sy(280)}" rx="200" ry="150"/>`;
  o += text(SEN.x0 + 750, 700, '洗面台 750＋750', 'sm');
  o += `<ellipse class="fix-e" cx="${sx(10300)}" cy="${sy(yN2 - 650)}" rx="200" ry="280"/>` + rect(10080, yN2 - 230, 10520, yN2, 'fix-e');
  // 引き戸（開口に細線）
  o += `<line class="door" x1="${sx(1460)}" y1="${sy(LDK_D - 40)}" x2="${sx(3680)}" y2="${sy(LDK_D - 40)}"/>`;
  o += `<line class="door" x1="${sx(6160)}" y1="${sy(ROW_S + 40)}" x2="${sx(7640)}" y2="${sy(ROW_S + 40)}"/>`;
  return o;
}
function outlets(){
  return OUTLETS.map(([x, y]) => {
    const pts = [...Array(10)].map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 55 : 130; return `${sx(x) + r * Math.cos(a)},${sy(y) + r * Math.sin(a)}`; }).join(' ');
    return `<polygon class="outlet" points="${pts}"/>`;
  }).join('');
}
// 寸法線（est=true でグレー）
function dimH(xs, y, est, labels){
  let o = `<g class="dim${est ? ' est' : ''}">`;
  for (let i = 0; i < xs.length - 1; i++){
    o += `<line x1="${sx(xs[i])}" y1="${sy(y)}" x2="${sx(xs[i + 1])}" y2="${sy(y)}"/>`;
    o += `<text x="${(sx(xs[i]) + sx(xs[i + 1])) / 2}" y="${sy(y) - 60}">${labels?.[i] ?? n(xs[i + 1] - xs[i])}</text>`;
  }
  for (const x of xs) o += `<line x1="${sx(x)}" y1="${sy(y) - 100}" x2="${sx(x)}" y2="${sy(y) + 100}"/>`;
  return o + '</g>';
}
function dimV(ys, x, est, labels){
  let o = `<g class="dim${est ? ' est' : ''}">`;
  for (let i = 0; i < ys.length - 1; i++){
    const m = (sy(ys[i]) + sy(ys[i + 1])) / 2;
    o += `<line x1="${sx(x)}" y1="${sy(ys[i])}" x2="${sx(x)}" y2="${sy(ys[i + 1])}"/><text transform="translate(${sx(x) - 60},${m}) rotate(-90)">${labels?.[i] ?? n(ys[i + 1] - ys[i])}</text>`;
  }
  for (const y of ys) o += `<line x1="${sx(x) - 100}" y1="${sy(y)}" x2="${sx(x) + 100}" y2="${sy(y)}"/>`;
  return o + '</g>';
}
function dims(){
  return dimH([0, 3960, 4410, 5060, 6560], -600) + dimH([UB.x0, UB.x1], -600, true) + dimH([SEN.x0, SEN.x1], -600)
    + dimH([YOU.x0, YOU.x1, WIC.x0, WIC.x1, NAN.x0, NAN.x1], yN2 + 600, false, ['3,530', '', '2,070', '', '3,620'])
    + dimH([NAN.x1, 9670, 10930, 11030, 13194], yN2 + 600, true, ['', 'WC', '', 'SC'])
    + dimH([0, 1460, 3680], LDK_D + 450, false, ['壁 1,460', '開口 2,220']) + dimH([5950, 6160, 7640, 9570], LDK_D + 450, false, ['210', '開口 1,480', '壁 1,900'])
    + dimV([0, 385, 2325, 2750], -2400, false, ['385', '窓 1,940', '425']) + dimV([ROW_S, yN], -2400)
    + dimV([0, K.len, LDK_D], 6000, false, ['キッチン 1,805', '950']) + dimV([0, UB.d, UB.d + INT, LDK_D], 13650, false, ['1,750', '', '900']) + dimV([ROW_S, yN2], 13650);
}
function furniture(){
  return FUR.map(([x, y, w, d, rot, name, shape]) => {
    let s;
    if (shape === 'couch'){
      const dp = 940, cw = 930, e = w / 2 - cw;
      s = `<polygon class="fur" points="${[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[e,d/2],[e,d/2-dp],[-w/2,d/2-dp]].map(p => p.join(',')).join(' ')}"/><line class="fur2" x1="${-w/2}" y1="${-d/2 + 230}" x2="${w/2}" y2="${-d/2 + 230}"/>`;
      s = s.replace(/(-?\d+(\.\d+)?),(-?\d+(\.\d+)?)/g, (m, a, _, b) => `${a},${b}`);
    } else if (shape === 'c') s = `<circle class="fur" r="${w / 2}"/>`;
    else s = `<rect class="fur" x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" rx="20"/>`;
    // カウチ：背もたれ（北）を上に。SVGはY下向きなので、ローカル座標のyは「南向き」
    return `<g transform="translate(${sx(x)},${sy(y)}) rotate(${-rot})">${shape === 'couch' ? s.replace(/points="([^"]+)"/, (m, p) => `points="${p}"`) : s}</g>` + (name ? text(x, shape === 'couch' ? y + 450 : y, name, 'fl') : '');
  }).join('');
}

const SCALE = 50, VW = XMAX - XMIN, VH = YMAX - YMIN;
const css = `@page{size:A3 landscape;margin:12mm}
body{margin:0;font-family:"IPAGothic",sans-serif;color:#1d1d1d}
.pg{page-break-after:always;height:270mm;display:flex;flex-direction:column;gap:5mm}
header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:.6mm solid #1d1d1d;padding-bottom:3mm}
h1{font-size:7mm;margin:0 0 1.5mm}header p{margin:0;font-size:3.1mm;color:#444;max-width:270mm;line-height:1.55}
table{border-collapse:collapse;font-size:3.1mm}th,td{border:.25mm solid #999;padding:1mm 3mm;text-align:left;white-space:nowrap}th{background:#f1f1f1;font-weight:normal}
svg text{font-family:"IPAGothic",sans-serif;text-anchor:middle;dominant-baseline:middle}
.wall{fill:#262626}.wall-e{fill:#9a9a9a}.win{fill:#fff;stroke:#262626;stroke-width:15}.glass{stroke:#262626;stroke-width:12}
.floor{fill:#fff}.balc{fill:#eee;stroke:#bbb;stroke-width:10;stroke-dasharray:60 40}
.fix{fill:#fff;stroke:#666;stroke-width:14}.fix2{fill:none;stroke:#888;stroke-width:10}.dash{fill:none;stroke:#666;stroke-width:12;stroke-dasharray:70 45}
.solid{fill:#c8c8c8;stroke:#888;stroke-width:10}.fix-e{fill:none;stroke:#aaa;stroke-width:10;stroke-dasharray:40 30}
.door{stroke:#666;stroke-width:28}
.rn{font-size:250px;font-weight:bold}.rns{font-size:165px;font-weight:bold}.est{fill:#888}.sm{font-size:100px;fill:#444}
.outlet{fill:#d9662b;stroke:#8a3a10;stroke-width:8}
.dim line{stroke:#444;stroke-width:10}.dim text{font-size:115px;fill:#222}.dim.est line{stroke:#aaa;stroke-dasharray:40 30}.dim.est text{fill:#999}
.fur{fill:rgba(217,102,43,.12);stroke:#c4581f;stroke-width:16}.fur2{stroke:#c4581f;stroke-width:10}.fl{font-size:95px;fill:#8a3a10}
.legend{font-size:3mm;color:#444;display:flex;gap:8mm;align-items:center}.legend i{display:inline-block;width:8mm;height:2.2mm;margin-right:1.5mm;vertical-align:middle}`;
const scaleBar = `<g transform="translate(${sx(-2400)},${sy(-1350)})" class="dim">` + [0, 1, 2, 3].map(i => `<rect x="${i * 1000}" y="0" width="1000" height="110" fill="${i % 2 ? '#fff' : '#222'}" stroke="#222" stroke-width="12"/><text x="${(i + 1) * 1000}" y="-110">${i + 1}m</text>`).join('') + `<text x="0" y="-110">0</text></g>`;
const page = (title, note, body) => `<section class="pg"><header><div><h1>${title}</h1><p>${note}</p></div>
<table><tr><th>縮尺</th><td>1/50（A3）</td></tr><tr><th>作成日</th><td>2026年12月15日</td></tr><tr><th>単位</th><td>mm（内法）</td></tr><tr><th>天井高</th><td>2,450（納戸で実測）</td></tr></table></header>
<div class="legend"><span><i style="background:#262626"></i>実測した壁</span><span><i style="background:#9a9a9a"></i>推定の壁</span><span><i style="border-top:.5mm dashed #666;height:0"></i>吊戸棚</span><span><i style="background:#d9662b;width:2.2mm;border-radius:50%"></i>コンセント（位置は概略）</span></div>
<svg width="${VW / SCALE}mm" height="${VH / SCALE}mm" viewBox="0 0 ${VW} ${VH}">${body}${scaleBar}</svg></section>`;
const note1 = '手書きの実測寸法から作成。寸法は部屋の内法（壁の内側）。窓の壁は全長2,750・窓1,940・北側425で、南側は残りの385としています（実測メモの500とは115mmずれ）。WC・SC・玄関・PS・浴室の東西とバルコニーは未実測のため推定（グレー）。';
const note2 = '実測した間取りに、手持ちの家具を実寸で置いた配置のたたき台です。LDKの奥行が2,750のため、カウチ（奥行1,850）とテレビ台（奥行400）の間は約450になります。';
const base = rooms(true) + fixtures() + walls() + outlets();
const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>新居 平面図（実測）</title><style>${css}</style></head><body>
${page('新居 平面図（実測寸法）', note1, base + dims())}
${page('新居 平面図（家具配置のたたき台）', note2, rooms(true, true) + fixtures() + walls() + furniture() + dimV([0, LDK_D], -2400) + dimH([0, 3960], -600))}
</body></html>`;
fs.writeFileSync(OUT.replace(/\.pdf$/, '.html'), html);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent(html); await p.pdf({path:OUT, format:'A3', landscape:true, printBackground:true, preferCSSPageSize:true});
  await b.close(); console.log('ok', OUT);
})();
