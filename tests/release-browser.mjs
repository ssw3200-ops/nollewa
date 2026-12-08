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
}catch(e){console.error(e);process.exitCode=1}finally{await browser.close()}
