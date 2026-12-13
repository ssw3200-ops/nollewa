import { chromium } from 'playwright';
import { mkdirSync, readFileSync, copyFileSync, statSync } from 'node:fs';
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
 for(const [width,height] of [[320,568],[390,844],[430,932],[1024,768]]){
  const {ctx,page,errors}=await newPage(width,height,1);
  const buttons=page.locator('.home-create-grid button');
  const wordmark=async()=>page.locator('#top .logo [data-logo-home]').evaluate(e=>({text:e.firstChild.textContent,tagline:e.querySelector('small').innerText,font:getComputedStyle(e).fontFamily,weight:getComputedStyle(e).fontWeight}));
  const homeBrand=await wordmark();
  if(homeBrand.text!=='꼬모'||homeBrand.tagline.replace(/\s/g,'')!=='초대장은힙하게,모임은완벽하게'||!homeBrand.font.includes('Black Han Sans'))throw Error('Home brand differs from Korean editor wordmark '+JSON.stringify(homeBrand));
  if(await page.locator('#ps').getAttribute('data-home-layout')!=='spacious')throw Error('Empty home should use spacious layout');
  await page.locator('#homeNav [data-home-page="my"]').click();
  if(await page.locator('#ps-h').textContent()!=='마이페이지')throw Error('My Page title missing');
  const rows=await page.locator('.profile-menu > button,.profile-menu > a').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
  if(rows.length!==5||rows.some((r,i)=>r.h<60||Math.abs(r.w-rows[0].w)>1||(i>0&&r.y-rows[i-1].y-rows[i-1].h<9)))throw Error('My Page rows crowded '+JSON.stringify(rows));
  await page.locator('#top [data-logo-home]').click();
  await page.locator('.home-create-grid').waitFor();
  if(await page.locator('#homeNav [data-home-page="home"]').getAttribute('aria-current')!=='page')throw Error('Logo failed to return home');
  if(width===390){await page.locator('#homeNav [data-home-page="my"]').click();await page.screenshot({path:'release-artifacts/my-page.png',animations:'disabled'});await page.locator('#top [data-logo-home]').click()}
  const labels=await buttons.allTextContents();
  if(JSON.stringify(labels)!==JSON.stringify(['생일','파티','여행','모임','연말','기념일']))throw Error('Unexpected home category order '+JSON.stringify(labels));
  const boxes=await buttons.evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
  if(boxes.length!==6||boxes.some((b,i)=>b.h<100||Math.abs(b.w-boxes[0].w)>1||Math.abs(b.h-boxes[0].h)>1||Math.abs(b.y-boxes[i<3?0:3].y)>1||Math.abs(b.x-boxes[i%3].x)>1)||boxes[3].y<=boxes[0].y)throw Error(width+'px invalid 3x2 layout '+JSON.stringify(boxes));
  const blank=await page.locator('[data-blank]').boundingBox();
  if(!blank||Math.abs(blank.w-(boxes[2].x+boxes[2].w-boxes[0].x))>1||blank.y<boxes[3].y+boxes[3].h)throw Error('Blank button layout invalid');
  if(await page.locator('.home-preview').count())throw Error('Home should not contain recommendations');
  await page.locator('[data-occ-new="xmas"]').click();
  await page.locator('#p0.on').waitFor();
  if(JSON.stringify(await wordmark())!==JSON.stringify(homeBrand))throw Error('Editor and home wordmark differ');
  const headerFits=await page.locator('#top').evaluate(el=>el.scrollWidth<=el.clientWidth+1);
  if(!headerFits)throw Error(width+'px header overflow');
  const tool=page.locator('#tools [data-t="bg"]');
  await tool.scrollIntoViewIfNeeded();
  const unobstructed=await tool.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!hit&&el.contains(hit)});
  if(!unobstructed)throw Error(width+'px template tool obstructed');
  await tool.click();await page.locator('#opts:not([hidden])').waitFor();
  if(await page.locator('#opts [data-bg-type],#opts input[type=search]').count())throw Error('Removed search or tabs still present');
  const headings=await page.locator('#opts > h4').allTextContents();
  if(JSON.stringify(headings.slice(0,4))!==JSON.stringify(['포토 배경','라이브 배경','기본 배경(색상)','프레임']))throw Error('Wrong background section order '+JSON.stringify(headings));
  for(const title of headings.slice(0,3)){if(await page.locator('#opts > h4').filter({hasText:title}).getAttribute('aria-expanded')!=='true')throw Error('Section not initially open: '+title)}
  await page.locator('#opts h4').filter({hasText:'기본 배경(색상)'}).scrollIntoViewIfNeeded();
  const sizes=await page.locator('#opts .sw.c').evaluateAll(els=>els.map(el=>({h:el.getBoundingClientRect().height,top:el.querySelector('b').getBoundingClientRect().top,label:el.querySelector('span').getBoundingClientRect().height})));
  if(sizes.length<2||sizes.some(x=>Math.abs(x.h-sizes[0].h)>0.5||Math.abs(x.top-sizes[0].top)>0.5||x.label!==32))throw Error('Color option heights differ '+JSON.stringify(sizes));
  if(errors.length)throw Error(errors.join('\n'));
  console.log(width+'px editor tool hit test passed');
  await ctx.close();
 }
 for(const [id,label] of [['birthday','생일'],['home','홈파티·집들이'],['travel','여행'],['drink','술자리·번개'],['formal','기념일·격식']]){
  const p=await newPage(390,844,1);
  await p.page.locator('[data-occ-new="'+id+'"]').click();
  await p.page.locator('#p0.on').waitFor();
  await p.page.locator('#tools [data-t="bg"]').click();
  const filter=await p.page.locator('[data-sheet=occ]').textContent();
  if(!filter.includes(label))throw Error('Wrong category filter '+id+': '+filter);
  if(p.errors.length)throw Error(p.errors.join('\n'));
  await p.ctx.close();
 }
 const home=await newPage(390,844,1);
 const hp=home.page;
 if(await hp.locator('.home-preview').count()!==0||await hp.getByText('추천 템플릿',{exact:false}).count())throw Error('Home recommendations still visible');
 await hp.locator('#homeNav [data-home-page="templates"]').click();
 if(!await hp.locator('.home-preview').count())throw Error('Template gallery missing');
 if(await hp.locator('#top .logo [data-logo-home]').count()!==1)throw Error('Template library must preserve the shared home logo');
 const cats=await hp.locator('.library-cats [data-home-cat]').allTextContents();
 if(JSON.stringify(cats)!==JSON.stringify(['생일','파티','여행','모임','연말','기념일']))throw Error('Home and template category labels differ');
 const homeCatalog=JSON.parse(readFileSync('templates.json','utf8'));
 const groups={birthday:['birthday'],home:['home'],travel:['travel'],drink:['drink','outdoor','cinema'],xmas:['xmas','newyear'],formal:['formal']};
 for(const [id,group] of Object.entries(groups)){await hp.locator('[data-home-cat="'+id+'"]').click();const expected=homeCatalog.templates.filter(t=>t.occ.some(o=>group.includes(o))),actual=await hp.locator('.home-preview').evaluateAll(els=>els.map(e=>+e.dataset.homeTpl));if(actual.length!==Math.min(expected.length,24)||actual.some(i=>!homeCatalog.templates[i]?.occ.some(o=>group.includes(o)))||Boolean(await hp.locator('.library-empty').count())!==!expected.length)throw Error('Wrong category results '+id)}
 await hp.locator('[data-home-cat="xmas"]').click();if(!await hp.locator('.home-preview').count())throw Error('Year-end templates missing');
 await hp.screenshot({path:'release-artifacts/template-library.png',animations:'disabled'});
 await hp.locator('[data-home-cat="all"]').click();
 await hp.locator('[data-fav]').first().click();await hp.reload();await hp.locator('#homeNav [data-home-page="templates"]').click();await hp.locator('[data-fav]').first().waitFor();
 if(await hp.locator('[data-fav]').first().getAttribute('aria-pressed')!=='true')throw Error('Favorite not persisted');
 await hp.locator('#homeNav [data-home-page="templates"]').click();await hp.locator('[data-favs-only]').click();
 if(await hp.locator('.home-preview').count()!==1)throw Error('Favorite filter failed');
 await hp.locator('#homeNav [data-home-page="home"]').click();await hp.locator('[data-blank]').click();await hp.locator('#p0.on').waitFor();
 if(!await hp.locator('#pst .bg').evaluate(el=>el.style.backgroundImage.includes('%23ffffff')))throw Error('Blank background not white');
 await hp.locator('[data-save]').click();await hp.locator('#top [data-logo-home]').click();await hp.locator('#ps.on #resume').waitFor();
 if(await hp.locator('#ps').getAttribute('data-home-layout')!=='resume')throw Error('Resume home should remain compact');
 await hp.locator('#resume').click();await hp.locator('#p0.on').waitFor();await hp.locator('[data-nav="s"]').click();await hp.locator('#homeNav [data-home-page="mine"]').click();await hp.locator('[data-draft]').first().waitFor();
 await hp.locator('#homeNav [data-home-page="my"]').click();await hp.locator('[data-home-block]').waitFor();await hp.locator('.profile-menu [data-home-page="mine"]').click();await hp.locator('[data-draft]').first().waitFor();await hp.locator('#homeNav [data-home-page="my"]').click();await hp.locator('[data-home-alert]').click();await hp.locator('#homeAlertMine').click();await hp.locator('[data-draft]').first().waitFor();
 const draft=hp.locator('[data-draft]').first();
 if(await draft.locator('.mine-thumb').count()!==1||!(await draft.innerText()).includes('보관한 초안')||!(await draft.innerText()).includes('이어서 꾸미기'))throw Error('Draft card missing preview or status');
 await hp.screenshot({path:'release-artifacts/invitation-library.png',animations:'disabled'});
 await draft.click();await hp.locator('#p0.on').waitFor();await hp.locator('#top [data-logo-home]').click();await hp.locator('#homeNav [data-home-page="mine"]').click();await hp.locator('[data-draft]').first().waitFor();
 const del=hp.locator('[data-del]').first();await del.focus();await del.click();await hp.locator('#undo').click();await hp.locator('[data-draft]').first().waitFor();
 if(home.errors.length)throw Error(home.errors.join('\n'));
 console.log('Home favorite/filter/blank/draft/profile/navigation passed');await home.ctx.close();
 // Real Christmas catalog: only today's photo and video backgrounds, no inset media.
 const christmas=await newPage(390,844,1),cp=christmas.page;
 const catalog=JSON.parse(readFileSync('templates.json','utf8'));
 const xmasAll=catalog.templates.filter(t=>t.occ.includes('xmas')),xmas=xmasAll.filter(t=>/^xmas_full_\d{2}$/.test(t.bg));
 if(xmas.length!==38||xmas.some(t=>t.color)||xmasAll.some(t=>!/^xmas_full_\d{2}$|^cc0_(?:christmas|newyear)_\d{2}$/.test(t.bg)||t.color))throw Error('Christmas catalog contains invalid background');
 if(catalog.photos.filter(p=>p.legacy).length!==38||new Set(xmas.map(t=>t.bg)).size!==38)throw Error('Christmas photo replacement mapping invalid');
 const clipsAll=catalog.videos.filter(t=>t.occ.includes('xmas')),clips=clipsAll.filter(t=>/^video\/xmas_full_live_\d{2}\.mp4$/.test(t.file));
 if(clips.length!==7||clipsAll.some(t=>!/^video\/(?:xmas_full_live|cc0_(?:christmas|newyear)_live)_\d{2}\.mp4$/.test(t.file)))throw Error('Christmas live background catalog invalid');
 await cp.locator('[data-occ-new="xmas"]').click();
 await cp.locator('#tools [data-t="bg"]').click();
 if(!(await cp.locator('#tcount').textContent()).includes(xmasAll.length+'개'))throw Error('Christmas editor photo count mismatch');
 if(await cp.locator('[data-video-bg]').count()!==clipsAll.length)throw Error('Christmas editor video count mismatch');
 const assets=await cp.evaluate(async paths=>Promise.all(paths.map(src=>new Promise(resolve=>{const im=new Image();im.onload=()=>resolve(src.includes('xmas_full_')?im.naturalWidth===800&&im.naturalHeight===1000:im.naturalWidth===1080&&im.naturalHeight===1920);im.onerror=()=>resolve(false);im.src=src}))),xmasAll.map(t=>'ph/'+t.bg+'.jpg'));
 if(assets.some(x=>!x))throw Error('Christmas photo missing or incorrect dimensions: '+xmasAll.filter((_,i)=>!assets[i]).map(t=>t.bg).join(', '));
 const xmasBg=await cp.locator('#pst .bg').evaluate(el=>({size:getComputedStyle(el).backgroundSize,w:el.offsetWidth,h:el.offsetHeight,url:el.style.backgroundImage}));
 if(xmasBg.size!=='cover'||Math.abs(xmasBg.w/xmasBg.h-.8)>.01||!xmasBg.url.includes('xmas_full_'))throw Error('Christmas cover layout invalid '+JSON.stringify(xmasBg));
 await cp.screenshot({path:'release-artifacts/christmas-full-photo.png',animations:'disabled'});
 await cp.locator('[data-video-bg]').first().click();
 await cp.locator('#pst video.main').waitFor();
 await cp.waitForFunction(()=>document.querySelector('#pst video.main')?.videoWidth===480);
 const videoFit=await cp.locator('#pst video.main').evaluate(el=>({w:el.style.width,h:el.style.height,left:el.style.left,top:el.style.top,blur:!!el.parentElement.querySelector('.blur')}));
 if(videoFit.w!=='100%'||videoFit.h!=='100%'||videoFit.left!=='0%'||videoFit.top!=='0%'||videoFit.blur)throw Error('Live background not full width/height '+JSON.stringify(videoFit));
 await cp.screenshot({path:'release-artifacts/christmas-full-live.png',animations:'disabled'});
 if(christmas.errors.length)throw Error(christmas.errors.join('\n'));
 await christmas.ctx.close();
 console.log('Christmas expanded catalog, original 38 photos and 7 live backgrounds, image dimensions and actual video full bleed verified');
 const vid=await newPage(390,844,1), vp=vid.page;
 const sampleVideo=Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAIvEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggIZ7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAgsAAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WI9SSqDa2c+wScgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QL68IA4JCwgSC6gSiagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WI9SSqDa2c+wRnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAwLjYwMDAwMDAwMAAfQ7Z18eeBAKO+gQAAgDADAJ0BKiAAKAAARwiFhYiFhIgCAgJ1qgP4A/oCB8bwKnBA/v7A6//xID6sdf/Ehf/pb3WTof/0pACjlYEAyACxAQAFEKwAGAAYWC/0AAiIAKOVgQGQALEBAAUQrAAYABhYL/QACIgAHFO7a5G7j7OBALeK94EB8YIBo/CBAw==','base64');
 await vp.route(base+'templates.json',route=>{const j=JSON.parse(readFileSync('templates.json','utf8'));j.videos=[{id:'qa-video',n:'QA video',file:'video/qa.webm'}];return route.fulfill({json:j})});
 await vp.route(base+'video/qa.webm',route=>route.fulfill({contentType:'video/webm',body:sampleVideo}));
 await vp.reload();await vp.locator('[data-occ-new="xmas"]').click();
 await vp.locator('#tools [data-t="bg"]').click();
 await vp.locator('#tgrid [data-tpl]').first().waitFor();
 const before=await vp.locator('#tcount').textContent();
 await vp.locator('[data-sheet=occ]').click();await vp.locator('#shb [data-occ=""]').click();
 const after=await vp.locator('#tcount').textContent();
 if(before===after||!after.includes('전체'))throw Error('Photo category filter failed');
 const ids=await vp.locator('#tgrid [data-tpl]').evaluateAll(els=>els.map(e=>+e.dataset.tpl));
 const library=JSON.parse(readFileSync('templates.json','utf8'));
 if(ids.some(i=>!library.templates[i].bg||library.templates[i].color))throw Error('Color templates in photo section');
 await vp.locator('[data-video-bg=qa-video]').click();
 await vp.locator('#pst video.main').waitFor();await vp.waitForFunction(()=>document.querySelector('#pst video.main')?.videoWidth===32);
 if(await vp.locator('#pst video.main').evaluate(el=>el.style.objectFit)!=='cover')throw Error('Catalog video not fixed cover');
 await vp.locator('#opts .optx').click();await vp.locator('#tools [data-t="ph"]').click();if(await vp.locator('#opts [data-mm],#opts [data-fit],#opts #rz').count())throw Error('Catalog video edit controls exposed');
 await vp.locator('#opts .optx').click();await vp.locator('#tools [data-t="bg"]').click();
 await vp.locator('#bgVideoFile').setInputFiles({name:'user-bg.webm',mimeType:'video/webm',buffer:sampleVideo});
 await vp.locator('#opts [data-mm=full]').waitFor();
 await vp.locator('#pst video.main').waitFor();await vp.waitForFunction(()=>document.querySelector('#pst video.main')?.videoWidth===32);
 if(vid.errors.length)throw Error(vid.errors.join('\n'));console.log('Photo filter, catalog video and uploaded video background passed');await vid.ctx.close();
 const {ctx,page,errors}=await newPage(360,640,3);
 await page.evaluate(()=>document.fonts.ready);
 const cta=await page.locator('[data-blank]').boundingBox(),nav=await page.locator('#homeNav').boundingBox();
 if(!cta||!nav||cta.y+cta.height>nav.y+1)throw Error('Compact home CTA below bottom navigation');
 await page.screenshot({path:'release-artifacts/01-home.png',animations:'disabled'});
 await page.locator('[data-occ-new="xmas"]').click();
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

 // Optional invitation details: offline preview and mocked online publishing.
 const opt=await newPage(390,844,1),op=opt.page;
 await op.locator('[data-occ-new="xmas"]').click();
 await op.locator('#p0 [data-go="1"]').click();await op.locator('#p1.on').waitFor();
 if(await op.locator('#pst2 h2,#pst2 .meta,#info > div').count())throw Error('Empty info should not render');
 await op.locator('#pvdock [data-go="0"]').click();
 await op.locator('#infobar').click();await op.locator('#i_addr').fill('서울 마포구 동교로 123');await op.locator('#infook').click();
 await op.locator('#p0 [data-go="1"]').click();await op.locator('#p1.on').waitFor();
 if(!(await op.locator('#info').innerText()).includes('서울 마포구 동교로 123')||await op.locator('#info a').count()!==1||await op.locator('#pst2 .meta').count())throw Error('Address-only invitation failed');
 if(opt.errors.length)throw Error(opt.errors.join('\n'));await opt.ctx.close();
 const pub=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 let payload=null;const testApi='https://ggomo-test.invalid';
 await pub.addInitScript(()=>{localStorage.setItem('nw_onb','1');localStorage.setItem('nw_terms_v1','yes')});
 await pub.route('**/*',async route=>{
  const u=route.request().url();
  if(u===base+'config.js')return route.fulfill({contentType:'text/javascript',body:'window.NOLLEWA_CFG={url:"'+testApi+'",key:"test-key"};'});
  if(u===testApi+'/auth/v1/settings')return route.fulfill({json:{external:{kakao:false}}});
  if(u.startsWith(testApi+'/rest/v1/')){
   const fn=u.split('/').pop();
   if(fn==='create_party'){payload=route.request().postDataJSON().p_data;return route.fulfill({json:{id:'optional-test',token:'mock-token'}})}
   if(fn==='get_party')return route.fulfill({json:{id:'optional-test',data:payload||{},rsvps:[],comments:[]}});
   return route.fulfill({json:null});
  }
  if(u.startsWith(testApi+'/storage/'))return route.fulfill({status:403});
  if(u.startsWith(base))return route.continue();
  return route.abort();
 });
 const pp=await pub.newPage();const pe=[];pp.on('pageerror',e=>pe.push(String(e)));
 await pp.goto(base);await pp.waitForFunction(()=>document.documentElement.classList.contains('nokakao'));await pp.locator('[data-occ-new="xmas"]').click();await pp.locator('#p0 [data-go="1"]').click();await pp.locator('#pvgo').click();await pp.locator('#p3.on').waitFor({timeout:20000});
 if(!payload||['title','date','time','place','addr','host','msg'].some(k=>payload[k]))throw Error('Empty information publish failed');
 await pp.goto(base+'?i=optional-test');await pp.locator('#p1.on').waitFor();
 if(await pp.locator('#pst2 h2,#pst2 .meta,#info > div').count()||await pp.locator('#report-party').count()!==1)throw Error('Empty guest invitation or reporting broken');
 if(pe.length)throw Error(pe.join('\n'));await pub.close();
 console.log('Optional info: blank preview, address-only map, empty publish and guest rendering passed (mock API).');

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
   if(fn==='get_party')return route.fulfill({json:{id:args.p_id,host_author:'test-host',data:args.p_id==='valid'?valid:args.p_id==='legacy'?{...valid,bgu:'ph/fireplace.jpg',media:null}:attack,rsvps:[],comments:[]}});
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
 await gp.goto(base+'?i=legacy');await gp.locator('#p1.on').waitFor();
 if(!(await gp.locator('#pst2 .bg').getAttribute('style')).includes('ph/xmas_full_01.jpg'))throw Error('Existing Christmas invitation background mapping failed');
 await gp.goto(base+'?i=malformed');await gp.locator('#p1.on').waitFor();
 if(!(await gp.locator('#pst2 h2').innerText()).includes(attack.title))throw Error('malformed invitation not rendered safely');
 if(await gp.locator('#pst2 [onerror],#pst2 [onmouseover],#pst2 [onclick]').count())throw Error('unsafe inline handler in invitation');
 if(await gp.locator('#pst2 .mbox').count())throw Error('untrusted media rendered');
 if(await gp.evaluate(()=>window.__unsafe===1))throw Error('untrusted script executed');
 if(ge.length)throw Error(ge.join('\n'));
 console.log('Valid design retained; malformed remote invitation rendered without script execution.');
 await gctx.addInitScript(()=>{localStorage.setItem('nw_onb','1');localStorage.setItem('nw_my',JSON.stringify({valid:'mock-token'}))});
 await gp.goto(base);await gp.locator('[data-occ-new="birthday"]').waitFor();await gp.locator('#homeNav [data-home-page="mine"]').click();
 const published=gp.locator('.mine-card[data-mine]').first();await published.waitFor();
 if(!(await published.innerText()).includes('공유 중')||!(await published.innerText()).includes(valid.title)||!(await published.innerText()).includes('2026.12.24')||await published.locator('.mine-thumb img').getAttribute('src')!==valid.media.u)throw Error('Shared invitation card missing preview, status or date');
 if(ge.length)throw Error(ge.join('\n'));
 await gctx.close();


 // External deletion page: isolated OAuth SDK stand-in, no real accounts.
 const dctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 let signedIn=false,failRequest=true,requests=0,claims=0,oauth=0;
 await dctx.addInitScript(()=>{localStorage.setItem('nw_onb','1');localStorage.setItem('nw_gt','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');localStorage.setItem('nw_my','{"example":"test-guest-edit-token"}')});
 await dctx.route('**/*',async route=>{
  const url=route.request().url();
  if(url===base+'config.js')return route.fulfill({contentType:'text/javascript',body:'window.NOLLEWA_CFG={url:"https://ggomo-test.invalid",key:"test-public-key"};'});
  if(url.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js@')){
   const stub=`window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:${signedIn?' {access_token:"test-token",user:{id:"test-user",user_metadata:{nickname:"Test"}}}':'null'}},error:null}),onAuthStateChange:()=>({}),signInWithOAuth:async({provider,options})=>{if(provider!=='kakao'||options.redirectTo!==location.origin+'/')throw Error('unexpected callback');await fetch('/test-oauth');location.href=options.redirectTo;return {error:null}}},rpc:async(name,args)=>{const r=await fetch('/test-delete',{method:'POST',body:JSON.stringify({name,args})});return r.ok?{data:true,error:null}:{data:null,error:new Error('test failure')}}})};`;
   return route.fulfill({contentType:'text/javascript',body:stub});
  }
  if(url===base+'test-oauth'){signedIn=true;oauth++;return route.fulfill({json:{ok:true}})}
  if(url===base+'test-delete'){
   const body=JSON.parse(route.request().postData());
   if(body.name!=='request_account_deletion_v2'||body.args.p_guest!=='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')throw Error('wrong request');
   requests++;return route.fulfill({status:failRequest?500:200,json:{}});
  }
  if(url.startsWith('https://ggomo-test.invalid/')){
   if(url.endsWith('/claim_party'))claims++;
   return route.fulfill({json:url.endsWith('/my_parties')?[]:null});
  }
  if(url.startsWith(base))return route.continue();
  return route.abort();
 });
 const dp=await dctx.newPage();const de=[];dp.on('pageerror',e=>de.push(String(e)));
 await dp.goto(base+'delete-account.html');
 await dp.locator('#delete-login').waitFor({state:'visible'});
 if(await dp.locator('#request').isVisible())throw Error('anonymous delete form visible');
 await dp.locator('#delete-login').click();
 await dp.waitForURL(base+'delete-account.html');
 await dp.locator('#request').waitFor({state:'visible'});
 if(oauth!==1||claims!==0)throw Error('delete OAuth flow unexpectedly claimed guest invitations');
 await dp.locator('#submit').click();if(requests!==0)throw Error('submitted without consent');
 await dp.locator('#agree').check();
 await dp.locator('#submit').click();
 await dp.waitForFunction(()=>document.querySelector('#status').textContent.includes('접수하지 못했습니다'));
 if(await dp.locator('#submit').isDisabled())throw Error('request failure cannot retry');
 failRequest=false;await dp.locator('#submit').click();
 await dp.waitForFunction(()=>document.querySelector('#status').textContent.includes('접수되었습니다'));
 if(await dp.locator('#request').isVisible()||requests!==2||de.length)throw Error('deletion request recovery failed '+de.join(' '));
 console.log('Deletion page OAuth return, no guest claim, consent, failure/retry and receipt passed (mock SDK).');
 await dctx.close();

 // Store listing graphic uses a screenshot of the actual app, not invented functionality.
 const icon=readFileSync('icon/icon-512.png');
 if(icon.toString('hex',0,8)!=='89504e470d0a1a0a'||icon.readUInt32BE(16)!==512||icon.readUInt32BE(20)!==512||icon.length>1024*1024)throw Error('Play icon dimensions/size invalid');
 copyFileSync('icon/icon-512.png','release-artifacts/play-icon-512.png');
 const screenshot=readFileSync('release-artifacts/04-invitation.png').toString('base64');
 const graphicPage=await browser.newPage({viewport:{width:1024,height:500},deviceScaleFactor:1});
 await graphicPage.goto(base);
 await graphicPage.setContent(`<!doctype html><html lang="ko"><meta charset="utf-8"><style>
 *{box-sizing:border-box}body{margin:0;width:1024px;height:500px;overflow:hidden;background:#fff5f3;font-family:"Noto Sans CJK KR",sans-serif;color:#2b2024}
 main{position:relative;width:100%;height:100%;overflow:hidden;background:radial-gradient(ellipse at 83% 20%,#ffb7ce 0,transparent 42%),linear-gradient(120deg,#fff5f3,#ffe4e9)}
 .copy{position:absolute;left:62px;top:80px;width:565px;z-index:2}
 .brand{font-size:25px;font-weight:800;color:#d62b61;letter-spacing:-1px;margin:0 0 22px}
 h1{font-size:49px;letter-spacing:-3px;line-height:1.35;margin:0 0 22px;font-weight:900}
 p.sub{font-size:22px;letter-spacing:-1px;color:#634753;margin:0;line-height:1.5}
 .device{position:absolute;right:68px;top:34px;width:259px;height:459px;background:white;border:7px solid #33262c;border-radius:27px;overflow:hidden;box-shadow:0 18px 42px #9c345b55;transform:rotate(5deg)}
 .device img{width:100%;height:100%;object-fit:cover}
 .label{position:absolute;left:62px;bottom:38px;color:#8e5366;font-size:15px;letter-spacing:.04em}
 </style><main><div class="copy"><div class="brand">꼬모 · GGomo</div><h1>초대장은 힙하게,<br>모임은 완벽하게.</h1><p class="sub">꾸미고 공유하고, 참석 응답까지 한 번에.</p></div><div class="device"><img src="data:image/png;base64,${screenshot}" alt="실제 꼬모 초대장 화면"></div><div class="label">친구 모임을 위한 초대장</div></main></html>`);
 await graphicPage.evaluate(()=>document.fonts.ready);
 await graphicPage.screenshot({path:'release-artifacts/play-feature-1024x500.jpg',type:'jpeg',quality:94});
 await graphicPage.close();
 console.log('Play icon and 1024x500 feature graphic created.');
}catch(e){console.error(e);process.exitCode=1}finally{await browser.close()}
