const { chromium } = require('playwright');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; require('fs').mkdirSync(OUT, { recursive: true });
const FAKE=require('fs').readFileSync('/home/claude/cloud/tests/fake-supabase.js','utf8');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1366,height:820}});
 await ctx.addInitScript(FAKE);
 const p=await ctx.newPage(); const err=[]; p.on('pageerror',e=>err.push('PAGEERR '+e.message)); p.on('console',m=>{if(m.type()==='error')err.push('CONSOLE '+m.text())});
 p.on('dialog',d=>{err.push('DIALOG '+d.message());d.dismiss()});
 await p.goto('http://localhost:8090/'); await p.waitForSelector('#uvod-kreni'); await p.waitForTimeout(1200);
 await p.screenshot({path:OUT+'01-uvod.png'});
 await p.click('#uvod-kreni'); await p.waitForSelector('.lg-card');
 await p.screenshot({path:OUT+'02-prijava.png'});
 await p.click('.lg-tabs >> text=Nova agencija');
 await p.fill('#lg_a','Zlatibor Property Management'); await p.fill('#lg_i','Saša Jakovljević'); await p.fill('#lg_m','sasa@zpm.rs'); await p.fill('#lg_p','lozinka123'); await p.fill('#lg_p2','lozinka123');
 await p.click('button:has-text("Registruj se")');
 await p.waitForSelector('.adm', {timeout:30000}).catch(async e=>{await p.screenshot({path:OUT+'XX-t1.png'});console.log('STANJE',await p.evaluate(()=>JSON.stringify(Cloud._stanje())+' | '+document.body.innerText.slice(0,400)),err);throw e});
 await p.screenshot({path:OUT+'03-prazno.png'});
 await p.click('nav >> text=Podešavanja'); await p.waitForSelector('#cz-sis-b'); await p.waitForTimeout(800);
 await p.screenshot({path:OUT+'04-podesavanja.png',fullPage:true});
 await p.evaluate(()=>Cloud.uvozDemo()); await p.click('#mok');
 try{await p.waitForFunction(()=>window.__rp7.S.apts.length===30&&Cloud._stanje().base>1000,{timeout:20000});}catch(e){await p.screenshot({path:OUT+'XX-greska.png'});console.log('stanje',await p.evaluate(()=>JSON.stringify({a:__rp7.S.apts.length,c:Cloud._stanje()})));console.log(err);throw e}
 await p.waitForTimeout(800);
 const st=await p.evaluate(()=>({apts:__rp7.S.apts.length,b:__rp7.S.bookings.length,owners:__rp7.S.owners.length,stmts:__rp7.S.statements.length,c:Cloud._stanje()}));
 console.log('posle uvoza', JSON.stringify(st));
 const views=['pregled','kalendar','rezervacije','vlasnici','apartmani','finansije','cenovnik','clean','recepcija','smart','dokumentacija','podesavanja'];
 for(const v of views){ await p.evaluate(v=>{closeM&&closeM();go(v)},v); await p.waitForTimeout(500); await p.screenshot({path:OUT+`10-${v}.png`}); }
 console.log('greske:', err.length?err.slice(0,15):'nema');
 await b.close();
})().catch(async e=>{console.error('TEST PAO',e.message);process.exit(1)});
