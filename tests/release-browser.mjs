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
 await page.evaluate(()=>{Object.assign(S,{title:'우리의 연말 파티',date:'2026-12-24',time:'19:00',place:'우리 집',host:'꼬모',msg:'올해 마지막 파티, 다 같이 만나!'});show(0)});
 await page.screenshot({path:'release-artifacts/02-editor.png',animations:'disabled'});
 await page.locator('#tools [data-t="bg"]').click();
 await page.locator('#opts:not([hidden])').waitFor();
 await page.screenshot({path:'release-artifacts/03-templates.png',animations:'disabled'});
 await page.evaluate(()=>show(1));
 await page.locator('#p1.on').waitFor();
 await page.screenshot({path:'release-artifacts/04-invitation.png',animations:'disabled'});
 await page.evaluate(()=>openGd('rsvp-h'));
 await page.screenshot({path:'release-artifacts/05-rsvp.png',animations:'disabled'});
 if(errors.length)throw Error(errors.join('\n'));
 await ctx.close();
}catch(e){console.error(e);process.exitCode=1}finally{await browser.close()}
