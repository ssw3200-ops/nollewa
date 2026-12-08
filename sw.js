/* GGomo: never serve cached invitations or authentication callbacks. */
const CACHE='kkomo-v3';
const FALLBACK=new URL('offline.html',self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.add(FALLBACK)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kkomo-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||r.mode!=='navigate'||u.origin!==self.location.origin||!u.href.startsWith(self.registration.scope))return;
 e.respondWith(fetch(r).catch(async()=>await caches.match(FALLBACK)||new Response('인터넷 연결을 확인해 주세요.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}})));
});
