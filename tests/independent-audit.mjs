import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
const base='http://127.0.0.1:4173/',api='https://qa.invalid';
const browser=await chromium.launch({headless:true});
const results=[];mkdirSync('audit-artifacts',{recursive:true});
const record=(id,pass,detail)=>{results.push({id,pass,detail});console.log(id+' '+(pass?'PASS':'FAIL')+' '+detail)};
const check=async(id,f)=>{try{await f();record(id,true,'verified')}catch(e){record(id,false,String(e.message).slice(0,350))}};
const assert=(v,m)=>{if(!v)throw Error(m)};
const valid={title:'감리 테스트',date:'2025-12-01',time:'19:00',place:'테스트 장소',host:'테스트',font:1,tc:0,sh:'shadow',fr:'gold',dd:'tag',fx:'none',bgm:'none',stk:[{k:'e',v:'🎉',x:.5,y:.5,s:.15,r:0}]};
async function newGuest({fail=false,malformed=false}={}){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 let writes=0,changed=false;
 await ctx.route('**/*',async r=>{
  const u=r.request().url();
  if(u===base+'config.js')return r.fulfill({contentType:'application/javascript',body:'window.NOLLEWA_CFG={url:"'+api+'",key:"test-public-key"};'});
  if(u.startsWith(api+'/rest/v1/rpc/')){
   const fn=u.split('/').pop(),args=r.request().postDataJSON()||{};
   if(fn==='get_party')return r.fulfill({json:{id:args.p_id,host_author:'same-host',data:malformed?{...valid,stk:{unexpected:true}}:changed?{...valid,title:'수정된 초대장'}:valid,rsvps:[],comments:[{id:'1',name:'QA',body:'test',author:'same-comment'}]}});
   if(fn==='set_rsvp'||fn==='add_comment'){writes++;return r.fulfill({status:fail?503:200,json:!fail});}
   return r.fulfill({json:null});
  }
  if(u.startsWith(base))return r.continue();return r.abort();
 });
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'?i=qa123456');await page.locator('#introgo').click({timeout:10000});await page.locator('#intro').waitFor({state:'detached'});
 return {ctx,page,errors,writes:()=>writes,change:()=>{changed=true}};
}
try{
 await check('UX-01 first-visit onboarding',async()=>{
  const ctx=await browser.newContext({viewport:{width:320,height:568},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>r.request().url()===base+'config.js'?r.fulfill({contentType:'application/javascript',body:'window.NOLLEWA_CFG={};'}):r.request().url().startsWith(base)?r.continue():r.abort());
  const page=await ctx.newPage();await page.goto(base);await page.locator('.como-intro').waitFor();assert((await page.locator('.ci-brand').textContent()).startsWith('꼬모'),'onboarding wordmark missing');assert((await page.locator('.ci-brand small').innerText()).replace(/\s/g,'')==='초대장은힙하게,모임은완벽하게','onboarding slogan differs');
  await page.locator('.ci-next').click();await page.locator('.ci-next').click();await page.locator('.ci-next').click();
  await page.locator('.como-intro').waitFor({state:'detached'});await page.locator('[data-occ-new="birthday"]').waitFor();await page.reload();await page.locator('[data-occ-new="birthday"]').waitFor();
  assert(await page.locator('.como-intro').count()===0,'onboarding repeated');await ctx.close()
 });
 await check('UX-02 random design preserves chosen stickers/frame/text',async()=>{
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await ctx.addInitScript(()=>localStorage.setItem('nw_onb','1'));
  await ctx.route('**/*',r=>r.request().url()===base+'config.js'?r.fulfill({contentType:'application/javascript',body:'window.NOLLEWA_CFG={};'}):r.request().url().startsWith(base)?r.continue():r.abort());
  const page=await ctx.newPage();await page.goto(base);await page.locator('[data-occ-new="xmas"]').click();
  await page.locator('#tools [data-t="bg"]').click();await page.locator('#opts h4').filter({hasText:'프레임'}).click();await page.locator('#opts [data-fr="gold"]').click();
  await page.locator('#tools [data-t="stk"]').click();await page.locator('#opts [data-adda]').first().click();
  await page.locator('#tools [data-t="tag"]').click();await page.locator('#opts [data-font="2"]').click();await page.locator('#opts [data-tc="3"]').click();
  const snapshot=()=>page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('nollewa9'));return JSON.stringify([s.stk,s.fr,s.font,s.tc])});
  const before=await snapshot();await page.locator('#opts .optx').click();await page.locator('#recbtn').click();const after=await snapshot();assert(before===after,'user design lost');await ctx.close()
 });
 await check('UX-03 past D-day and guest invitation',async()=>{const g=await newGuest();try{assert((await g.page.locator('#pst2').innerText()).includes('D+'),'past date not D+');assert((await g.page.locator('#top .logo').textContent()).startsWith('꼬모'),'guest logo missing');assert(await g.page.locator('#top [data-logo-home]').count()===0,'guest logo must not navigate away');assert(g.errors.length===0,g.errors.join(' '));await g.page.screenshot({path:'audit-artifacts/guest.png'})}finally{await g.ctx.close()}});
 await check('UX-04 first response consent and name',async()=>{const g=await newGuest();try{
  await g.page.locator('#gb-rsvp').click();await g.page.locator('#rsvp [data-r="yes"]').click();
  await g.page.locator('dialog button[value="cancel"]').click();assert(g.writes()===0,'write on decline');
  await g.page.locator('#rsvp [data-r="yes"]').click();await g.page.locator('dialog input').check();await g.page.locator('dialog button[value="agree"]').click();
  await g.page.locator('#nm').fill('QA');await g.page.locator('#nmok').click();await g.page.waitForTimeout(400);assert(g.writes()===1,'first RSVP did not send after name');
 }finally{await g.ctx.close()}});
 await check('UX-05 network failure has user-visible feedback',async()=>{const g=await newGuest({fail:true});try{
  await g.page.evaluate(()=>{localStorage.setItem('nw_terms_v1','yes');localStorage.setItem('nw_name','QA')});
  await g.page.locator('#gb-rsvp').click();await g.page.locator('#rsvp [data-r="yes"]').click();await g.page.waitForTimeout(500);
  assert(g.writes()===1,'request missing');const body=await g.page.locator('body').innerText();assert(/실패|못했|다시 시도|연결을 확인/.test(body),'RSVP 503 produced no user-facing failure/retry notice');
 }finally{await g.ctx.close()}});
 await check('UX-06 unblock invitation in one action',async()=>{const g=await newGuest();try{
  await g.page.locator('#gb-info').click();await g.page.locator('#report-party').click();await g.page.locator('#report-block').click();await g.page.waitForURL(base);
  await g.page.goto(base+'?i=qa123456');await g.page.locator('#unhide-party').click();
  await g.page.waitForTimeout(600);assert(await g.page.locator('#unblock-host').count()===0,'first unblock leaves same host blocked, requiring second action');
 }finally{await g.ctx.close()}});
 await check('UX-07 malformed reused design',async()=>{const g=await newGuest({malformed:true});try{
  await g.page.evaluate(()=>startFromDesign());await g.page.waitForTimeout(300);
  assert(g.errors.length===0,g.errors.join(' '));
 }finally{await g.ctx.close()}});
 await check('UX-08 updated guest design',async()=>{const g=await newGuest();try{g.change();await g.page.waitForFunction(()=>document.querySelector('#pst2').innerText.includes('수정된 초대장'),null,{timeout:30000});assert(g.errors.length===0,g.errors.join(' '))}finally{await g.ctx.close()}});
 await check('UX-09 offline handler and retry UI',async()=>{
  const {readFileSync}=await import('node:fs');const vm=await import('node:vm');const handlers={};let networkFails=true,networkCalls=0;
  const offline=new Response(readFileSync('offline.html','utf8'),{headers:{'Content-Type':'text/html'}});
  const sandbox={URL,Response,self:{registration:{scope:base},location:{origin:new URL(base).origin},addEventListener:(n,f)=>handlers[n]=f},fetch:async()=>{networkCalls++;if(networkFails)throw Error('offline');return new Response('online')},caches:{match:async u=>u===base+'offline.html'?offline.clone():undefined}};
  vm.runInNewContext(readFileSync('sw.js','utf8'),sandbox);
  const request=async(url,mode='navigate')=>{let result;handlers.fetch({request:{url,method:'GET',mode},respondWith:p=>{result=p}});return result?await result:null};
  const fallback=await request(base+'?source=twa');assert((await fallback.text()).includes('인터넷 연결을 확인해 주세요'),'missing offline fallback');
  const guest=await request(base+'?i=qa123456');assert((await guest.text()).includes('다시 시도'),'guest fallback missing');
  assert(await request(api+'/rest/v1/rpc/get_party')===null,'cross-origin data intercepted');
  networkFails=false;assert(await (await request(base+'?source=twa')).text()==='online','online recovery failed');
  const ctx=await browser.newContext({serviceWorkers:'block'});const p=await ctx.newPage();try{await p.goto(base+'offline.html');const retry=p.getByRole('button',{name:'다시 시도'});await retry.waitFor();const nav=p.waitForEvent('framenavigated');await retry.click();await nav;assert(await retry.isVisible(),'retry UI unavailable')}finally{await ctx.close()}
 });

}finally{
 await browser.close();writeFileSync('audit-artifacts/results.json',JSON.stringify(results,null,2));
 console.log('AUDIT RESULTS '+JSON.stringify(results));if(results.some(x=>!x.pass))process.exitCode=1;
}
