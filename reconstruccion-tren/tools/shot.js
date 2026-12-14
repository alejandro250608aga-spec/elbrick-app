// captura de una página de prueba: node tools/shot.js url out.png [w h]
const { chromium } = require('playwright');
(async()=>{const [url,out,w=1300,h=1100]=process.argv.slice(2);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:+w,height:+h}}); p.on('console',m=>console.log('console:',m.text())); p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(url); await p.waitForFunction(()=>document.title==='ok',{timeout:60000}).catch(e=>console.log('timeout'));
await p.screenshot({path:out}); await b.close();})();
