// Read-only network checks against deployed GGomo. No real accounts, comments or uploads are created.
import vm from 'node:vm';
import assert from 'node:assert/strict';
const site='https://ssw3200-ops.github.io/nollewa/';
const expectedOrigin='https://hgngtiwutjygcpplbmgs.supabase.co';
const get=(url,opts={})=>fetch(url,{...opts,signal:AbortSignal.timeout(15000),redirect:'error'});
for(const [path,marker] of [['','꼬모'],['privacy.html','개인정보처리방침'],['terms.html','운영정책'],['delete-account.html','계정 및 데이터 삭제'],['moderation.html','신고 관리']]){
 const r=await get(site+path);
 assert.equal(r.status,200,path+' HTTP status');
 assert.ok((await r.text()).includes(marker),path+' missing content');
 console.log('Public URL OK: '+path);
}
const c=await get(site+'config.js');
assert.equal(c.status,200,'Config fetch');
const box={window:{}};
vm.runInNewContext(await c.text(),box,{timeout:500});
const cfg=box.window.NOLLEWA_CFG;
assert.equal(new URL(cfg.url).origin,expectedOrigin,'Unexpected API host');
const key=cfg.key;
const legacy=typeof key==='string'&&key.startsWith('eyJ');
const isAnon=legacy&&JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon';
assert.ok(typeof key==='string'&&(key.startsWith('sb_publishable_')||isAnon),'Expected only a public client key');
const headers={apikey:key,...(isAnon?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'};
const settings=await get(expectedOrigin+'/auth/v1/settings',{headers});
assert.equal(settings.status,200,'Auth settings HTTP status');
const authSettings=await settings.json();
assert.equal(authSettings.external?.kakao,true,'Kakao provider not enabled');
console.log('Kakao provider enabled.');
const authorize=new URL(expectedOrigin+'/auth/v1/authorize');
authorize.search=new URLSearchParams({provider:'kakao',redirect_to:site,scopes:'profile_nickname profile_image'}).toString();
const oauth=await get(authorize,{headers,redirect:'manual'});
assert.ok([302,303,307,308].includes(oauth.status),'OAuth redirect not returned: '+oauth.status);
const dest=new URL(oauth.headers.get('location'));
assert.equal(dest.protocol,'https:');
assert.equal(dest.hostname,'kauth.kakao.com','Unexpected OAuth destination');
assert.equal(dest.searchParams.get('redirect_uri'),expectedOrigin+'/auth/v1/callback','Unexpected provider callback');
console.log('Kakao OAuth authorization endpoint redirects to expected provider/callback; no login attempted.');
for(const table of ['parties','rsvps','comments','app_admins','account_deletion_requests','content_reports','party_media_history']){
 const response=await get(expectedOrigin+'/rest/v1/'+table+'?select=*&limit=0',{headers});
 assert.ok([401,403,404].includes(response.status),table+' direct table access not denied: '+response.status);
 console.log('Anonymous direct table read denied: '+table);
}
const request=(path,body)=>get(expectedOrigin+path,{method:'POST',headers,body:JSON.stringify(body)});
const r=await request('/rest/v1/rpc/get_party',{p_id:'ggomo-nonexistent-preflight-fca3a615'});
assert.equal(r.status,200,'Public invitation lookup unavailable');
assert.equal(await r.json(),null,'Unknown invitation should return null');
console.log('Public RPC lookup OK; nonexistent invitation not exposed.');
for(const [name,body] of [['pending_reports',{}],['hidden_reported_parties',{}],['request_account_deletion_v2',{p_guest:null}],['prepare_account_deletion',{p_user:'00000000-0000-0000-0000-000000000000'}]]){
 const res=await request('/rest/v1/rpc/'+name,body);
 assert.ok([401,403,404].includes(res.status),name+' allowed anonymous privileged access: '+res.status);
 console.log('Anonymous access denied: '+name);
}
const edge=await request('/functions/v1/account-cleanup',{action:'list'});
assert.ok([401,403].includes(edge.status),'Anonymous cleanup unexpectedly allowed: '+edge.status);
console.log('Edge function anonymous access denied.');
try{
 const dal=await get('https://ssw3200-ops.github.io/.well-known/assetlinks.json');
 console.log('TWA host-root DAL: HTTP '+dal.status+' (Play signing certificate must still be verified)');
}catch{console.log('TWA host-root DAL not verified; remains a release blocker.')}
