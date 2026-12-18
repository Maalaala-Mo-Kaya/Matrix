// Usage: node shot.cjs <repoRoot> <htmlDir> <pageIndex...>   -> writes p<NN>.png next to the html
const path = require('path');
function loadPlaywright(root){
  for (const p of ['playwright-core','playwright',path.join(root,'frontend','node_modules','playwright-core'),path.join(root,'frontend','node_modules','playwright')]) {
    try { return require(p); } catch(e) {}
  }
  console.error('Playwright not found. Run `npm install` in frontend/ first.'); process.exit(2);
}
const { chromium } = loadPlaywright(process.argv[2]);
(async()=>{
  const S=process.argv[3]; const which=process.argv.slice(4).map(Number);
  const b=await chromium.launch({channel:'chrome',headless:true});
  for(const n of which){
    const pg=await b.newPage({viewport:{width:1600,height:1000}});
    const f=`${S}/p${String(n).padStart(2,'0')}.html`;
    await pg.goto('file:///'+f.replace(/\\/g,'/'));
    await pg.waitForSelector('#g svg',{timeout:60000});
    await pg.waitForTimeout(1500);
    const el=await pg.$('#g');
    await el.screenshot({path:`${S}/p${String(n).padStart(2,'0')}.png`});
    console.log('wrote', `${S}/p${String(n).padStart(2,'0')}.png`);
    await pg.close();
  }
  await b.close();
})();
