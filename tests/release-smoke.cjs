// Run with Node 22+ and installed Chrome: node tests/release-smoke.cjs.
// Uses an isolated Chrome profile and a loopback static server, no packages.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const root = path.resolve(__dirname,"..");
const chrome = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
let profile, proc, server, ws;
let total=0;
const ok=(desc,v)=>{assert(v,desc);console.log("PASS "+desc);total++;};
async function waitFor(fn){for(let i=0;i<120;i++){const v=await fn();if(v)return v;await delay(75);}throw Error("Timed out");}
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png"};
async function run(){
 profile=fs.mkdtempSync(path.join(os.tmpdir(),"critterscript-test-"));
 server=http.createServer((req,res)=>{
  const u=new URL(req.url,"http://localhost");
  const candidate=path.resolve(root,"."+decodeURIComponent(u.pathname));
  if(!candidate.startsWith(root+path.sep)||!fs.existsSync(candidate)||!fs.statSync(candidate).isFile()){res.writeHead(404).end();return;}
  res.setHeader("Content-Type",mime[path.extname(candidate)]||"application/octet-stream");
  fs.createReadStream(candidate).pipe(res);
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const site="http://127.0.0.1:"+server.address().port;
 proc=spawn(chrome,["--headless=new","--no-first-run","--disable-background-networking","--disable-sync","--disable-extensions","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
 let spawnError;proc.on("error",e=>spawnError=e);
 const port=await waitFor(()=>{if(spawnError)throw spawnError;try{return fs.readFileSync(path.join(profile,"DevToolsActivePort"),"utf8").split("\n")[0]}catch{return false}});
 const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
 ws=new WebSocket(pages.find(x=>x.type==="page").webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.addEventListener("open",r,{once:true});ws.addEventListener("error",j,{once:true});});
 let seq=0;const pending=new Map(),exceptions=[];
 ws.addEventListener("message",e=>{const msg=JSON.parse(e.data);if(msg.method==="Runtime.exceptionThrown")exceptions.push(msg.params.exceptionDetails.text);const cb=pending.get(msg.id);if(!cb)return;pending.delete(msg.id);msg.error?cb.j(Error(msg.error.message)):cb.r(msg.result)});
 const cdp=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,{r,j});ws.send(JSON.stringify({id,method,params}));});
 const ev=async (expression,awaitPromise=false)=>{const r=await cdp("Runtime.evaluate",{expression,awaitPromise,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
 const shot=async name=>{if(process.env.CRITTER_REVIEW_SHOTS){const out=process.env.CRITTER_REVIEW_SHOTS;fs.mkdirSync(out,{recursive:true});const r=await cdp("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(out,name+".png"),Buffer.from(r.data,"base64"));}};
 const width=async w=>cdp("Emulation.setDeviceMetricsOverride",{width:w,height:850,deviceScaleFactor:1,mobile:false});
 const key=async (k,code,number,modifiers=0)=>{for(const type of ["keyDown","keyUp"])await cdp("Input.dispatchKeyEvent",{type,key:k,code,windowsVirtualKeyCode:number,modifiers});};
 const nav=async (file,marker)=>{const target=site+"/"+file;await cdp("Page.navigate",{url:target});await waitFor(()=>ev("location.href === "+JSON.stringify(target)+" && document.readyState === 'complete' && ("+marker+")").catch(()=>false));};
 await cdp("Runtime.enable");
 await width(320);
 await nav("index.html","document.querySelector('#modal').open");
 ok("new-player dialog opens and has CritterScript branding",await ev("document.title.startsWith('CritterScript') && document.querySelector('#modal-title').textContent.includes('CritterScript')"));
 await key("Tab","Tab",9,8);
 ok("Shift+Tab wraps from Close to Let's play",await ev("document.activeElement.matches('#modal [data-close]')"));
 await key("Tab","Tab",9);
 ok("Tab wraps from Let's play to Close",await ev("document.activeElement.id === 'modal-x'"));
 await key("Escape","Escape",27);
 await waitFor(()=>ev("!document.querySelector('#modal').open && document.activeElement.id === 'more-open'"));
 ok("Escape closes welcome and restores focus",true);
 for(const w of [320,360,390,640]){
  await width(w);
  const data=await ev("(() => { const e=document.querySelector('#more-open'), r=e.getBoundingClientRect(), d=document.documentElement; return {left:r.left,right:r.right,width:d.clientWidth,scroll:d.scrollWidth};})()");
  ok(w+" px header Menu fits and document does not overflow",data.left>=0 && data.right<=data.width && data.scroll<=data.width);
 }
 await width(320);
 await ev("document.querySelector('#level').textContent='Level 15'; document.querySelector('#nb-count').textContent='27';");
 await waitFor(()=>ev("!!document.querySelector('.move-btn:not(:disabled)')"));
 await shot("mobile-arena");
 ok("mobile idle pets fit their arena columns",await ev("(() => {const inSide=(a,b)=>{let x=document.querySelector(a).getBoundingClientRect(),y=document.querySelector(b).getBoundingClientRect();return x.left>=y.left-1 && x.right<=y.right+1};return inSide('.ember-canvas','.side-ember') && inSide('.dew-scale','.side-dew');})()"));
 ok("320 px keeps Menu visible with multi-digit counters",await ev("document.querySelector('#more-open').getBoundingClientRect().right <= document.documentElement.clientWidth"));
 await ev("document.querySelector('#more-open').click();document.querySelector('#howto-open').click()");
 ok("Menu opens the help dialog",await ev("document.querySelector('#modal').open"));
 await key("Escape","Escape",27);
 await waitFor(()=>ev("!document.querySelector('#modal').open"));
 await waitFor(()=>ev("document.activeElement.id==='more-open'"));
 ok("help returns focus to the Menu button",true);
 await waitFor(()=>ev("snoot.state().intent && !Battle.isBusy() && !document.querySelector('.move-btn').disabled"));
 const beforeMove=await ev("document.querySelector('#battle-log').textContent");
 await key("1","Digit1",49);
 await waitFor(()=>ev("document.querySelector('#battle-log').textContent !== "+JSON.stringify(beforeMove)));
 ok("a number-key battle move still reaches the game",true);
 await cdp("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
 const touch=await ev("(() => {const r=document.querySelector('#more-open').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()");
 await cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[touch]});
 await cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
 await waitFor(()=>ev("!document.querySelector('#more').hidden"));
 ok("a touch tap at 320 px opens Menu",true);
 await ev("document.querySelector('#more-close').click()");
 const baseline=fs.readFileSync(path.join(root,"my-embersnoot.js"),"utf8");
 const prop=/\bname:\s*"[^"]+"/;
 assert(prop.test(baseline),"learner source has the expected name field");
 const nameEdit=n=>baseline.replace(prop,'name: "'+n+'"');
 const keyP="snoot-pets-progress-v1",keyC="snoot-code:my-embersnoot.js";
 const write=(k,v)=>ev("localStorage.setItem("+JSON.stringify(k)+","+JSON.stringify(v)+")");
 await write(keyC,nameEdit("Reset Fixture One"));
 await write(keyP,JSON.stringify({wins:2,losses:1,done:{rename:true},difficulty:"gentle",seenVersion:"round-7",howtoSeen:true}));
 await nav("index.html","document.querySelector('.pet-name').textContent === 'Reset Fixture One'");
 await ev("document.querySelector('#more-open').click();document.querySelector('#start-over').click()");
 ok("Reset asks for explicit confirmation and defaults to Cancel",await ev("document.querySelector('#modal').open && document.activeElement.id==='reset-cancel'"));
 await key("Escape","Escape",27);
 await waitFor(()=>ev("!document.querySelector('#modal').open"));
 await waitFor(()=>ev("document.activeElement.id==='start-over'"));
 ok("Cancel returns focus to the reset trigger",true);
 ok("Cancel preserves the saved record",await ev("JSON.parse(localStorage.getItem("+JSON.stringify(keyP)+")).wins===2"));
 await ev("if(document.querySelector('#more').hidden) document.querySelector('#more-open').click();document.querySelector('#start-over').click()");
 await ev("document.querySelector('#reset-confirm').click()");
 await waitFor(()=>ev("document.readyState==='complete' && !document.querySelector('#modal').open && document.querySelector('#level').textContent==='Level 0' && JSON.parse(localStorage.getItem("+JSON.stringify(keyP)+")).wins===0").catch(()=>false));
 ok("confirmed reset clears wins, quests and level without replay",await ev("Object.keys(JSON.parse(localStorage.getItem("+JSON.stringify(keyP)+")).done).length===0"));
 ok("confirmed reset preserves difficulty and edited code",await ev("JSON.parse(localStorage.getItem("+JSON.stringify(keyP)+")).difficulty==='gentle' && document.querySelector('.pet-name').textContent==='Reset Fixture One'"));
 await write(keyC,nameEdit("Reset Fixture Two"));
 await nav("index.html","document.querySelector('.pet-name').textContent === 'Reset Fixture Two'");
 ok("a different qualifying name can earn the quest",await ev("JSON.parse(localStorage.getItem("+JSON.stringify(keyP)+")).done.rename===true"));
 // Exercise the real editor, not just direct localStorage fixtures.
 const click=async id=>ev("document.getElementById("+JSON.stringify(id)+").click()");
 const fileValue=id=>ev("(() => {const e=document.querySelector('#ed-file');e.value="+JSON.stringify(id)+";e.dispatchEvent(new Event('change'));})()");
 const textValue=t=>ev("(() => {const e=document.querySelector('#ed-text');e.value="+JSON.stringify(t)+";e.dispatchEvent(new Event('input'));})()");
 const readyEditor=()=>waitFor(()=>ev("document.querySelector('#editor').open && !document.querySelector('#ed-text').disabled"));
 await click("more-open"); await click("menu-edit-btn"); await readyEditor();
 await shot("mobile-editor");
 ok("opening web editor unlocks its starter quest",await ev("JSON.parse(localStorage.getItem("+JSON.stringify(keyP)+")).done.vscode"));
 const running=await ev("document.querySelector('#ed-text').value");
 const draft=running+"\n// Unsaved fixture kept in this tab";
 await textValue(draft);
 await fileValue("my-lore.js"); await readyEditor();
 const lore=await ev("document.querySelector('#ed-text').value");
 await textValue(lore+"\n// Second tab-local draft");
 await fileValue("my-embersnoot.js"); await readyEditor();
 ok("per-file draft survives switching",await ev("document.querySelector('#ed-text').value === "+JSON.stringify(draft)));
 await key("Escape","Escape",27);
 await waitFor(()=>ev("!document.querySelector('#editor').open"));
 await click("more-open");await click("menu-edit-btn");await readyEditor();
 ok("draft survives closing and reopening editor",await ev("document.querySelector('#ed-text').value === "+JSON.stringify(draft)));
 const saveText=running.replace(prop,'name: "Editor Fixture"')+"\n// Keep a valid curly apostrophe: it’s intentional.";
 await textValue(saveText);
 await click("ed-save");
 await waitFor(()=>ev("document.querySelector('.pet-name').textContent === 'Editor Fixture'").catch(()=>false));
 ok("Save & run reloads gameplay and preserves Unicode text",await ev("localStorage.getItem("+JSON.stringify(keyC)+") === "+JSON.stringify(saveText)));
 await click("more-open");await click("menu-edit-btn");await readyEditor();await fileValue("my-lore.js");await readyEditor();
 ok("another file’s draft survives Save & run reload",await ev("document.querySelector('#ed-text').value.endsWith('// Second tab-local draft')"));
 await click("ed-undo");await readyEditor();
 ok("Undo my typing restores the running file",await ev("document.querySelector('#ed-text').value === "+JSON.stringify(lore)));
 await fileValue("my-embersnoot.js");await readyEditor();await click("ed-reset");await click("ed-reset-cancel");
 ok("per-file Restore can be canceled",await ev("localStorage.getItem("+JSON.stringify(keyC)+") !== null"));
 await click("ed-reset");await click("ed-reset-confirm");
 await waitFor(()=>ev("document.readyState === 'complete' && !document.querySelector('#editor').open"));
 ok("per-file Restore removes only its saved override",await ev("localStorage.getItem("+JSON.stringify(keyC)+") === null"));

 // A deliberately ordinary syntax mistake stays a learner error, not a broken game.
 await click("more-open"); await click("menu-edit-btn"); await readyEditor();
 const originalPet=await ev("document.querySelector('#ed-text').value");
 await textValue("const EMBERSNOOT = ;");
 await click("ed-save");
 await waitFor(()=>ev("!!document.querySelector('#checker.bad:not([hidden])')").catch(()=>false));
 ok("syntax error is shown with its file and Fix it action",await ev("document.querySelector('#checker').textContent.includes('my-embersnoot.js') && !!document.querySelector('#checker-edit')"));
 ok("safe defaults keep the arena available after a bad edit",await ev("document.querySelector('.pet-name').textContent==='Embersnoot' && document.querySelectorAll('.move-btn').length>0"));
 const expectedSyntaxErrors=exceptions.splice(0);
 ok("only the expected learner syntax error was caught",expectedSyntaxErrors.length===1);
 await click("checker-edit");await readyEditor();
 await textValue(originalPet);
 await click("ed-save");
 await waitFor(()=>ev("document.readyState==='complete' && !document.querySelector('#editor').open && !document.querySelector('#checker.bad')").catch(()=>false));
 ok("correcting and saving the file clears the error",true);
 // Seed only the required completed quests to reach the Notebook quiz.
 await ev("(() => {const k="+JSON.stringify(keyP)+", p=JSON.parse(localStorage.getItem(k));p.done={...p.done,win:true,peek:true};localStorage.setItem(k,JSON.stringify(p));})()");
 await nav("index.html","typeof snoot !== 'undefined'");
 // Notebook navigation, question feedback, and focus restoration.
 await click("notebook-open");
 const firstCard=await ev("document.querySelector('#nb-card h3').textContent");
 ok("Notebook is an accessible modal side panel",await ev("document.querySelector('#notebook').open && document.querySelector('#notebook-open').getAttribute('aria-expanded')==='true'"));
 await click("nb-next");
 ok("Notebook Next changes the card",await ev("document.querySelector('#nb-card h3').textContent !== "+JSON.stringify(firstCard)));
 await click("nb-back");
 ok("Notebook Back returns to the previous card",await ev("document.querySelector('#nb-card h3').textContent === "+JSON.stringify(firstCard)));
 await ev("document.querySelector('#nb-tabs .nb-tab').click()");
 await waitFor(()=>ev("document.querySelector('#nb-card h3')"));
 for(let i=0;i<12;i++){
   if(await ev("document.querySelector('.nb-option') || !document.querySelector('#notebook').open ? true : false"))break;
   await click("nb-next");
 }
 const question=await ev("(() => {const q=document.querySelector('#nb-tabs .nb-tab[aria-pressed=true]');return q?Array.from(document.querySelectorAll('#nb-tabs .nb-tab')).indexOf(q):-1;})()");
 ok("Notebook reaches its playable quiz",question===0 && await ev("document.querySelectorAll('.nb-option').length>1"));
 const right=await ev("NOTEBOOK_CHAPTERS[0].check.answer");
 await ev("document.querySelectorAll('.nb-option')["+(right===0?1:0)+"].click()");
 ok("Notebook wrong response gives feedback",await ev("document.querySelector('.nb-feedback.bad').textContent.includes('Not quite')"));
 await ev("document.querySelectorAll('.nb-option')["+right+"].click()");
 ok("Notebook right response persists confirmation",await ev("JSON.parse(localStorage.getItem("+JSON.stringify(keyP)+")).checks.how === true"));
 await key("Escape","Escape",27);
 await waitFor(()=>ev("!document.querySelector('#notebook').open && document.activeElement.id==='notebook-open'"));
 ok("Notebook Escape returns focus",true);
 await click("more-open");await ev("document.querySelector('[data-diff=fierce]').click()");
 ok("Fierce difficulty changes the radio state",await ev("document.querySelector('[data-diff=fierce]').getAttribute('aria-checked')==='true'"));
 await click("more-close");
 await click("sound-toggle");
 ok("Sound toggle mute persists immediately",await ev("localStorage.getItem('snoot-pets-sound')==='off' && document.querySelector('#sound-toggle').getAttribute('aria-pressed')==='false'"));
 await nav("index.html","typeof snoot !== 'undefined'");
 ok("Difficulty, mute and Notebook quiz survive a full reload",await ev("document.querySelector('[data-diff=fierce]').getAttribute('aria-checked')==='true' && document.querySelector('#sound-toggle').getAttribute('aria-pressed')==='false' && JSON.parse(localStorage.getItem("+JSON.stringify(keyP)+")).checks.how"));
 // The actual production synth, rendered into deterministic offline buffers.
 const soundSource=fs.readFileSync(path.join(root,"game-parts/sounds.js"),"utf8");
 const soundReport=await ev(`(async ()=>{const events=["spark","flare","charge","smoke","splash","hit","miss","shield","heal","sniff","win","lose"], report={};
   for(const name of events){
    const ctx=new OfflineAudioContext(1,48000,48000);
    const fakeStore={getItem:()=>null};
    const result=new Function("window","localStorage",${JSON.stringify(soundSource+"\nreturn Sound;")})({AudioContext:function(){return ctx}},fakeStore);
    result.play(name);
    const pcm=(await ctx.startRendering()).getChannelData(0);
    let p=0,sum=0;for(const sample of pcm){p=Math.max(p,Math.abs(sample));sum+=sample*sample}
    report[name]=[p,Math.sqrt(sum/pcm.length)];
   }return report;})()`,true);
 ok("all 12 Web Audio effects render non-silent with headroom",Object.values(soundReport).length===12 && Object.values(soundReport).every(([peak,rms])=>peak>.006&&peak<.85&&rms>.0008));
 console.log("Audio peak range", Math.min(...Object.values(soundReport).map(r=>r[0])).toFixed(3), "to", Math.max(...Object.values(soundReport).map(r=>r[0])).toFixed(3));
 await nav("guide.html","document.title.includes('CritterScript')");
 ok("guide uses current branding and explains reset",await ev("document.body.textContent.includes('Reset progress')"));
 const target=new URL("file://"+root+"/index.html").href;
 await cdp("Page.navigate",{url:target});
 await waitFor(()=>ev("location.protocol==='file:' && document.readyState==='complete' && typeof snoot !== 'undefined'").catch(()=>false));
 ok("opening index.html as a Mac file launches the game without the web editor",await ev("location.protocol==='file:' && document.querySelector('.pet-name').textContent.length>0 && !Editor.online"));
 ok("no uncaught browser exceptions",exceptions.length===0);
 console.log(total+" smoke checks passed");
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 if(ws)ws.close();
 if(server)await new Promise(r=>server.close(r));
 if(proc&&proc.exitCode===null&&proc.signalCode===null){proc.kill();await Promise.race([new Promise(r=>proc.once("exit",r)),delay(1000)]);}
 if(profile)fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:50});
});
