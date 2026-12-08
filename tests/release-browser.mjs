import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const base='http://127.0.0.1:4173/';
mkdirSync('release-artifacts',{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const newPage=async(width,height,scale)=>{
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:scale,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await ctx.addInitScript(()=>localStorage.setItem('nw_onb','1'));
  await ctx.route('**/*',async route=>{
   const url=route.request().url();
   if(url===base+'config.js')return route.fulfill({contentType:'text/javascript',body:'window.NOLLEWA_CFG={};'});
   if(url.startsWith(base)||url.startsWith('https://fonts.googleapis.com/')||url.startsWith('https://fonts.gstatic.com/'))return route.continue();
   return route.abort();
  });
  const page=await ctx.newPage();const errors=[];page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(base,{waitUntil:'domcontentloaded'});await page.locator('[data-occ-new="birthday"]').waitFor();
  return {ctx,page,errors};
 };
 for(const [width,height] of [[320,568],[390,844],[430,932]]){
  const {ctx,page,errors}=await newPage(width,height,1);
  await page.locator('[data-occ-new="birthday"]').click();
  await page.locator('#p0.on').waitFor();
  const tool=page.locator('#tools [data-t="bg"]');
  await tool.scrollIntoViewIfNeeded();
  const unobstructed=await tool.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!hit&&el.contains(hit)});
  if(!unobstructed)throw Error(width+'px template tool obstructed');
  await tool.click();await page.locator('#opts:not([hidden])').waitFor();
  if(errors.length)throw Error(errors.join('\n'));
  console.log(width+'px editor tool hit test passed');
  await ctx.close();
 }
 const {ctx,page,errors}=await newPage(360,640,3);
 await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:'release-artifacts/01-home.png',animations:'disabled'});
 await page.locator('[data-occ-new="birthday"]').click();
 await page.locator('#p0.on').waitFor();
 await page.locator('#infobar').click();
 await page.locator('#i_title').fill('우리의 연말 파티');
 await page.locator('#i_date').fill('2026-12-24');
 await page.locator('#i_time').fill('19:00');
 await page.locator('#i_place').fill('우리 집');
 await page.locator('#i_host').fill('꼬모');
 await page.locator('#i_msg').fill('올해 마지막 파티, 다 같이 만나!');
 await page.locator('#infook').click();
 await page.locator('#sheet').waitFor({state:'hidden'});
 await page.screenshot({path:'release-artifacts/02-editor.png',animations:'disabled'});
 await page.locator('#tools [data-t="bg"]').click();
 await page.locator('#opts:not([hidden])').waitFor();
 await page.screenshot({path:'release-artifacts/03-templates.png',animations:'disabled'});
 await page.locator('#p0 [data-go="1"]').click();
 await page.locator('#p1.on').waitFor();
 await page.screenshot({path:'release-artifacts/04-invitation.png',animations:'disabled'});
 await page.locator('#gb-rsvp').click();
 await page.locator('#gdraw:not([hidden])').waitFor();
 await page.screenshot({path:'release-artifacts/05-rsvp.png',animations:'disabled'});
 if(errors.length)throw Error(errors.join('\n'));
 await ctx.close();

 // Simulate the real guest RPC without writing any public database records.
 const gctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const api='https://ggomo-test.invalid';
 const custom='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#123456"/></svg>');
 const valid={title:'검증용 정상 초대장',date:'2026-12-24',time:'19:00',place:'우리 집',host:'친구',cc:'#123456',bgu:custom,font:1,tc:2,fr:'gold',sh:'outline',fx:'none',bgm:'none',dd:'circle',stk:[{k:'e',v:'🎈',x:.5,y:.5,s:.15,r:0}],media:{t:'img',u:api+'/storage/v1/object/public/media/2026-12/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg',w:800,h:600}};
 const attack={title:'검증용 악성 초대장',date:{},time:[],font:999999,tc:-1,sh:'shadow" onmouseover="window.__unsafe=1',fr:'" onmouseover="window.__unsafe=1',dd:'" onclick="window.__unsafe=1',bgu:"x');\" onmouseover=\"window.__unsafe=1",media:{t:'img',u:'x" onerror="window.__unsafe=1',w:0,h:0},stk:[null,{k:'a',v:'constructor'},{k:'p',v:'__proto__'},{k:'t',v:'<img src=x onerror=window.__unsafe=1>',x:'bad',y:1,s:'1" onmouseover="window.__unsafe=1',r:'bad',c:999,f:999}]};
 await gctx.route('**/*',async route=>{
  const u=route.request().url();
  if(u===base+'config.js')return route.fulfill({contentType:'text/javascript',body:'window.NOLLEWA_CFG={url:"'+api+'",key:"test-publishable-key"};'});
  if(u.startsWith(api+'/rest/v1/')){
   const fn=u.split('/').pop(),args=route.request().postDataJSON()||{};
   if(fn==='get_party')return route.fulfill({json:{id:args.p_id,host_author:'test-host',data:args.p_id==='valid'?valid:attack,rsvps:[],comments:[]}});
   return route.fulfill({json:null});
  }
  if(u.startsWith(api+'/storage/'))return route.fulfill({status:404});
  if(u.startsWith(base))return route.continue();
  return route.abort();
 });
 const gp=await gctx.newPage();const ge=[];gp.on('pageerror',e=>ge.push(String(e)));
 await gp.goto(base+'?i=valid');await gp.locator('#p1.on').waitFor();
 if(!(await gp.locator('#pst2 h2').innerText()).includes(valid.title))throw Error('valid invitation did not render');
 if(await gp.locator('#pst2 .main').getAttribute('src')!==valid.media.u)throw Error('valid media rejected');
 if(!(await gp.locator('#pst2 .frame').getAttribute('class')).includes('fr-gold'))throw Error('valid frame lost');
 const bg=await gp.locator('#pst2 .bg').getAttribute('style');
 if(!bg.includes(encodeURIComponent('#123456')))throw Error('custom color lost');
 await gp.goto(base+'?i=malformed');await gp.locator('#p1.on').waitFor();
 if(!(await gp.locator('#pst2 h2').innerText()).includes(attack.title))throw Error('malformed invitation not rendered safely');
 if(await gp.locator('#pst2 [onerror],#pst2 [onmouseover],#pst2 [onclick]').count())throw Error('unsafe inline handler in invitation');
 if(await gp.locator('#pst2 .mbox').count())throw Error('untrusted media rendered');
 if(await gp.evaluate(()=>window.__unsafe===1))throw Error('untrusted script executed');
 if(ge.length)throw Error(ge.join('\n'));
 console.log('Valid design retained; malformed remote invitation rendered without script execution.');
 await gctx.close();
}catch(e){console.error(e);process.exitCode=1}finally{await browser.close()}
