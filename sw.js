/* GGomo: cache static app shell only; never cache account or moderation pages. */
const CACHE='kkomo-v2';
const SHELL=['./','./index.html','./manifest.json','./icon/icon-192.png','./icon/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kkomo-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin)return;
 const shell=SHELL.some(p=>new URL(p,self.registration.scope).href===url.href);
 if(!shell)return;
 e.respondWith(fetch(req).then(async res=>{if(res.ok){const c=await caches.open(CACHE);await c.put(req,res.clone())}return res}).catch(async()=>await caches.match(req)||Response.error()));
});
