const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1000,height:700}});
const PK='/tmp/claude-0/s/114015178103/scratchpad/bl/pkg/package/examples/jsm/';
await p.route('**/build/three.module.js',r=>r.fulfill({path:'lib/three.module.js',contentType:'text/javascript'}));
await p.route('**/objects/Reflector.js',r=>r.fulfill({path:'lib/Reflector.js',contentType:'text/javascript'}));await p.route('**/OrbitControls.js',r=>r.fulfill({path:'lib/Orbit.js',contentType:'text/javascript'}));
await p.route('**/exporters/GLTFExporter.js',r=>r.fulfill({path:PK+'exporters/GLTFExporter.js',contentType:'text/javascript'}));
await p.route('**/utils/TextureUtils.js',r=>r.fulfill({path:PK+'utils/TextureUtils.js',contentType:'text/javascript'}));
await p.route('**/fonts.g*/**',r=>r.abort());
await p.route('**/room3d/index.html',r=>r.fulfill({contentType:'text/html',body:fs.readFileSync('/home/user/-/web/room3d/index.html','utf8').replace('renderer.setAnimationLoop','window.__t={scene,THREE,items,furnG,floorG,wallG,rooms};renderer.setAnimationLoop')}));
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('file:///home/user/-/web/room3d/index.html');await p.waitForTimeout(2500);
await p.click('[data-h="2.45"]');await p.waitForTimeout(500);
const b64=await p.evaluate(async()=>{
  const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');
  const {scene,THREE,items,furnG,floorG,wallG,rooms}=window.__t;
  const root=new THREE.Group();
  // 床：部屋ごとに名前をつける（文字ラベルは除く）
  let fi=0;
  for(const m of [...floorG.children]){ if(m.material.isMeshBasicMaterial) continue;
    const name=fi<rooms.length?rooms[fi].n:'敷居'; m.name='floor_'+fi+'_'+(fi<rooms.length?['ldk','you','wic','nan','wc','sc','rou','gen','ub','sen','balc'][fi]:'door'); fi++; root.add(m.clone()); }
  let wi=0; for(const m of wallG.children){ const c=m.clone(); c.name=(m.material.transparent&&m.material.opacity<0.5?'glass_':'wall_')+(wi++); root.add(c); }
  for(const g of furnG.children){ const it=items.find(i=>i.id===g.userData.id); const c=g.clone(true); c.name='furn_'+it.k+'_'+it.id; let j=0; c.traverse(o=>{ if(o.isMesh) o.name=c.name+'_'+(j++); }); root.add(c); }
  root.updateMatrixWorld(true);
  const ex=new GLTFExporter();
  const buf=await ex.parseAsync(root,{binary:true});
  let s=''; const u=new Uint8Array(buf); for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode(...u.subarray(i,i+32768)); return btoa(s);
});
fs.writeFileSync('bl/house.glb',Buffer.from(b64,'base64'));
console.log('bytes',Buffer.from(b64,'base64').length,errs);await b.close();})();
