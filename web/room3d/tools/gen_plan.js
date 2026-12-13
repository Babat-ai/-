// 3Dモデル(index.html)の部屋・壁・設備データから、寸法入りの平面図(HTML/SVG)を作り、PDFに出力する
const fs = require('fs'), vm = require('vm');
const {chromium} = require('playwright');
const SRC = process.argv[2], OUT = process.argv[3];

// --- 1. index.html から寸法データの部分だけ取り出して実行 ---
const lines = fs.readFileSync(SRC, 'utf8').split('\n');
const start = lines.findIndex(l => l.startsWith('const S = '));
const end = lines.findIndex(l => l.startsWith('function xy('));
const code = lines.slice(start, end + 1).join('\n') + '\nthis.D = {S, CX, CY, T, rooms, walls, fixtures, CAT, SAMPLE: SAMPLE()};';
const ctx = {}; vm.createContext(ctx); vm.runInContext(code, ctx);
const {S, CX, CY, T, rooms, walls, fixtures, CAT, SAMPLE} = ctx.D;

const mm = v => v * S * 1000;                 // 図面ピクセル → 実寸mm
const X = x => mm(x), Y = y => mm(y - 5); // 図の原点（左上）。寸法線が入るよう余白をとる
const r10 = v => Math.round(v / 10) * 10;
const fmt = v => r10(v).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// --- 2. 図形パーツ ---
function wallsSvg(){
  let o = '';
  for (const w of walls){
    const [x1, y1, x2, y2, kind] = w, hor = y1 === y2, t = T * 1000;
    const x = Math.min(X(x1), X(x2)) - t / 2, y = Math.min(Y(y1), Y(y2)) - t / 2;
    const W = hor ? Math.abs(X(x2) - X(x1)) + t : t, H = hor ? t : Math.abs(Y(y2) - Y(y1)) + t;
    if (!kind) o += `<rect class="wall" x="${x}" y="${y}" width="${W}" height="${H}"/>`;
    else {
      o += `<rect class="win" x="${x}" y="${y}" width="${W}" height="${H}"/>`;
      if (hor) o += `<line class="glass" x1="${x}" y1="${y + H / 2}" x2="${x + W}" y2="${y + H / 2}"/>`;
      else o += `<line class="glass" x1="${x + W / 2}" y1="${y}" x2="${x + W / 2}" y2="${y + H}"/>`;
    }
  }
  return o;
}
function fixturesSvg(){
  let o = '';
  const rect = (x0, y0, x1, y1, cls = 'fix') => `<rect class="${cls}" x="${X(x0)}" y="${Y(y0)}" width="${X(x1) - X(x0)}" height="${Y(y1) - Y(y0)}"/>`;
  for (const f of fixtures){
    if (f[6]) continue;                       // 浮いている物（天板・レンジフード）は省略
    o += rect(f[0], f[1], f[2], f[3], f[4] > 3 ? 'solid' : 'fix');
  }
  o += rect(243, 155, 263, 220, 'fix');       // カウンター天板
  o += rect(266, 159, 283, 181, 'fix2') + rect(266, 195, 283, 216, 'fix2'); // シンク・コンロ
  o += `<text class="sm" x="${X(274.5)}" y="${Y(171)}">シンク</text><text class="sm" x="${X(274.5)}" y="${Y(206)}">IH/コンロ</text>`;
  o += `<text class="sm" x="${X(330.5)}" y="${Y(175)}">収納</text><text class="sm" x="${X(327)}" y="${Y(207)}">冷蔵庫</text>`;
  o += `<text class="rns" x="${X(436)}" y="${Y(180)}">洗面所</text>`;
  o += `<text class="sm" x="${X(476.5)}" y="${Y(173)}">洗濯機</text><text class="sm" x="${X(490)}" y="${Y(209)}">PS</text>`;
  // ユニットバス 内寸1600×1600
  const cx = (X(345) + X(408)) / 2, cy = (Y(157) + Y(222)) / 2;
  o += `<rect class="fix" x="${cx - 800}" y="${cy - 800}" width="1600" height="1600"/>`;
  o += `<rect class="fix2" x="${cx - 775}" y="${cy + 800 - 780}" width="1550" height="760" rx="200"/>`;
  o += `<text class="sm" x="${cx}" y="${cy - 300}">UB 1616</text><text class="sm" x="${cx}" y="${cy - 80}">内寸1,600×1,600</text>`;
  // 2連洗面台
  const vx0 = X(409), vx1 = X(463), vy1 = Y(222) - 60;
  o += `<rect class="fix" x="${vx0}" y="${vy1 - 550}" width="${vx1 - vx0}" height="550"/>`;
  for (const k of [0.25, 0.75]) o += `<ellipse class="fix2" cx="${vx0 + (vx1 - vx0) * k}" cy="${vy1 - 260}" rx="180" ry="140"/>`;
  // トイレ
  const tx = X(457.5), ty = Y(55) + 60;
  o += `<rect class="fix" x="${tx - 220}" y="${ty}" width="440" height="200"/><ellipse class="fix" cx="${tx}" cy="${ty + 470}" rx="190" ry="260"/>`;
  // 納戸の引き戸
  o += `<line class="door" x1="${X(338)}" y1="${Y(120) - 90}" x2="${X(371)}" y2="${Y(120) - 90}"/>`;
  return o;
}
function roomsSvg(labels){
  let o = '';
  for (const rm of rooms){
    const [x0, y0, x1, y1] = rm.r, out = rm.n.startsWith('バルコニー');
    o += `<rect class="${out ? 'balc' : 'floor'}" x="${X(x0)}" y="${Y(y0)}" width="${X(x1) - X(x0)}" height="${Y(y1) - Y(y0)}"/>`;
    if (!labels) continue;
    const iw = mm(x1 - x0) - T * 1000, id = mm(y1 - y0) - T * 1000, area = iw * id / 1e6;
    const name = rm.n.replace(/\s.*$/, ''), plan = (rm.n.match(/([\d.]+)帖/) || [])[1];
    let cx = (X(x0) + X(x1)) / 2, cy = (Y(y0) + Y(y1)) / 2;
    if (name === 'LDK') cx = X(170);
    if (['浴室', '洗面', 'PS'].includes(name)) continue;
    const big = mm(x1 - x0) > 1600;
    o += `<text class="${big ? 'rn' : 'rns'}" x="${cx}" y="${cy - (big ? 120 : 60)}">${esc(name)}</text>`;
    if (big && !out) o += `<text class="sm" x="${cx}" y="${cy + 130}">${area.toFixed(1)}㎡（約${(area / 1.62).toFixed(1)}帖${plan ? `／図面${plan}帖` : ''}）</text>`;
    if (big) o += `<text class="sm" x="${cx}" y="${cy + 330}">内法 ${fmt(iw)}×${fmt(id)}</text>`;
  }
  return o;
}
// 寸法線：pts（図面ピクセル座標の列）を芯々で連続表示
function dimH(xs, y, off){
  let o = `<g class="dim">`; const yy = Y(y) + off;
  for (let i = 0; i < xs.length - 1; i++){
    const a = X(xs[i]), b = X(xs[i + 1]);
    o += `<line x1="${a}" y1="${yy}" x2="${b}" y2="${yy}"/><text x="${(a + b) / 2}" y="${yy - 70}">${fmt(b - a)}</text>`;
  }
  for (const x of xs) o += `<line x1="${X(x)}" y1="${yy - 120}" x2="${X(x)}" y2="${yy + 120}"/><circle cx="${X(x)}" cy="${yy}" r="25"/>`;
  return o + '</g>';
}
function dimV(ys, x, off){
  let o = `<g class="dim">`; const xx = X(x) + off;
  for (let i = 0; i < ys.length - 1; i++){
    const a = Y(ys[i]), b = Y(ys[i + 1]);
    o += `<line x1="${xx}" y1="${a}" x2="${xx}" y2="${b}"/><text transform="translate(${xx - 70},${(a + b) / 2}) rotate(-90)">${fmt(b - a)}</text>`;
  }
  for (const y of ys) o += `<line x1="${xx - 120}" y1="${Y(y)}" x2="${xx + 120}" y2="${Y(y)}"/><circle cx="${xx}" cy="${Y(y)}" r="25"/>`;
  return o + '</g>';
}
function dimsSvg(){
  return dimH([92, 225, 305, 435, 480, 555], 55, -700) + dimH([92, 555], 55, -1300)
       + dimH([92, 243, 285, 345, 408, 470, 510], 222, 650) + dimH([92, 510], 222, 1250)
       + dimV([55, 120, 222], 22, -500) + dimV([55, 120, 157, 222], 555, 700);
}
// 家具（2ページ目）
function furnitureSvg(){
  let o = '';
  for (const it of SAMPLE){
    const def = CAT[it.k], w = it.w * 10, d = it.d * 10, x = it.x * 1000 + mm(CX), z = it.z * 1000 + mm(CY - 5);
    let shape;
    if (def.k === 'couch'){
      const sg = def.side, dp = Math.min(940, d), cw = Math.min(930, w * 0.45), e = sg * (w / 2 - cw);
      const p = sg > 0
        ? [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[e,d/2],[e,-d/2+dp],[-w/2,-d/2+dp]]
        : [[-w/2,-d/2],[w/2,-d/2],[w/2,-d/2+dp],[e,-d/2+dp],[e,d/2],[-w/2,d/2]];
      shape = `<polygon class="fur" points="${p.map(q => q.join(',')).join(' ')}"/><line class="fur2" x1="${-w/2}" y1="${-d/2+230}" x2="${w/2}" y2="${-d/2+230}"/>`;
    } else if (['plant', 'monstera', 'lamp'].includes(def.k)) shape = `<circle class="fur" r="${w / 2}"/>`;
    else shape = `<rect class="fur" x="${-w/2}" y="${-d/2}" width="${w}" height="${d}" rx="${def.k === 'rug' ? 0 : 20}"/>`;
    o += `<g transform="translate(${x},${z}) rotate(${-it.rot})">${shape}</g>`;
    const label = def.n.replace(/[（(].*$/, '');
    if (!['stool', 'low'].includes(def.k) || it === SAMPLE.find(s => s.k === it.k))
      o += `<text class="fl" x="${x}" y="${z + 40}">${esc(label)}</text>`;
  }
  return o;
}

// --- 3. ページ組み立て（A3横・縮尺1/50） ---
const SCALE = 50, W = mm(590), H = mm(290);
function page(title, body, note){
  const legend = `<g transform="translate(${X(22)},${H - 250})" class="dim"><text x="0" y="-160" style="text-anchor:start">0</text>`
    + [0, 1, 2, 3].map(i => `<rect x="${i * 1000}" y="0" width="1000" height="120" fill="${i % 2 ? '#fff' : '#222'}" stroke="#222" stroke-width="15"/><text x="${(i + 1) * 1000}" y="-160">${i + 1}m</text>`).join('') + '</g>';
  return `<section class="pg"><header><div><h1>${title}</h1><p>${note}</p></div>
  <table><tr><th>縮尺</th><td>1/50（A3）</td></tr><tr><th>作成日</th><td>2026年12月13日</td></tr><tr><th>単位</th><td>mm（壁芯）</td></tr></table></header>
  <svg width="${W / SCALE}mm" height="${H / SCALE}mm" viewBox="0 0 ${W} ${H}">${body}${legend}</svg></section>`;
}
const css = `@page{size:A3 landscape;margin:12mm}
body{margin:0;font-family:"IPAGothic",sans-serif;color:#1d1d1d}
.pg{page-break-after:always;height:270mm;display:flex;flex-direction:column;gap:6mm}
header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:.6mm solid #1d1d1d;padding-bottom:3mm}
h1{font-size:7mm;margin:0 0 1.5mm}header p{margin:0;font-size:3.2mm;color:#555;max-width:250mm;line-height:1.5}
table{border-collapse:collapse;font-size:3.2mm}th,td{border:.25mm solid #999;padding:1mm 3mm;text-align:left}th{background:#f1f1f1;font-weight:normal}
svg text{font-family:"IPAGothic",sans-serif;text-anchor:middle}
.wall{fill:#2b2b2b}.win{fill:#fff;stroke:#2b2b2b;stroke-width:15}.glass{stroke:#2b2b2b;stroke-width:12}
.floor{fill:#fff}.balc{fill:#ededed;stroke:#bbb;stroke-width:10}
.fix{fill:#fff;stroke:#777;stroke-width:14}.fix2{fill:none;stroke:#999;stroke-width:10}.solid{fill:#bdbdbd;stroke:#777;stroke-width:10}
.door{stroke:#777;stroke-width:30}
.rn{font-size:260px;font-weight:bold}.rns{font-size:170px;font-weight:bold}.sm{font-size:105px;fill:#444}
.dim line{stroke:#555;stroke-width:10}.dim circle{fill:#555}.dim text{font-size:120px;fill:#333}
.fur{fill:rgba(217,102,43,.12);stroke:#c4581f;stroke-width:16}.fur2{stroke:#c4581f;stroke-width:10}
.fl{font-size:95px;fill:#8a3a10}`;
const note1 = '販売図面（間取り図）から起こした推定図です。縮尺はユニットバス1616と各室の帖数から補正（1px＝30.2mm）。主要寸法の誤差は±3%程度、壁厚は120mmで統一しています。実測値で更新してください。';
const note2 = '3Dモデルのサンプル配置です（ブラウザ上で動かした配置は含みません）。家具は実寸の外形で表示しています。';
const base = roomsSvg(true) + fixturesSvg() + wallsSvg();
const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><style>${css}</style></head><body>
${page('新居 平面図（寸法入り）', base + dimsSvg(), note1)}
${page('新居 平面図（家具配置）', roomsSvg(false) + fixturesSvg() + wallsSvg() + furnitureSvg() + dimH([92, 345], 222, 650) + dimV([120, 222], 22, -500), note2)}
</body></html>`;
fs.writeFileSync(OUT.replace(/\.pdf$/, '.html'), html);

(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent(html); await p.pdf({path:OUT, format:'A3', landscape:true, printBackground:true, preferCSSPageSize:true});
  await b.close(); console.log('ok', OUT);
})();
