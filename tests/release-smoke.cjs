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
 const ev=async expression=>{const r=await cdp("Runtime.evaluate",{expression,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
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
 ok("320 px keeps Menu visible with multi-digit counters",await ev("document.querySelector('#more-open').getBoundingClientRect().right <= document.documentElement.clientWidth"));
 await ev("document.querySelector('#more-open').click();document.querySelector('#howto-open').click()");
 ok("Menu opens the help dialog",await ev("document.querySelector('#modal').open"));
 await key("Escape","Escape",27);
 await waitFor(()=>ev("!document.querySelector('#modal').open"));
 await waitFor(()=>ev("document.activeElement.id==='more-open'"));
 ok("help returns focus to the Menu button",true);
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
 await nav("guide.html","document.title.includes('CritterScript')");
 ok("guide uses current branding and explains reset",await ev("document.body.textContent.includes('Reset progress')"));
 ok("no uncaught browser exceptions",exceptions.length===0);
 console.log(total+" smoke checks passed");
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 if(ws)ws.close();
 if(server)await new Promise(r=>server.close(r));
 if(proc&&proc.exitCode===null&&proc.signalCode===null){proc.kill();await Promise.race([new Promise(r=>proc.once("exit",r)),delay(1000)]);}
 if(profile)fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:50});
});
