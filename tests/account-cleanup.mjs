// Isolated tests of the deployed handler source; never use real accounts or secrets.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const uid='11111111-1111-4111-8111-111111111111',operator='22222222-2222-4222-8222-222222222222';
let handler, state;
const empty=()=>({owned:[],legacy:[],shared:[],foreign:[],other_buckets:0});
const reset=(extra={})=>state={valid:true,admin:true,inventory:empty(),reportInventory:empty(),events:[],...extra};
const ok=data=>({data,error:null}),bad=()=>({data:null,error:new Error('test failure')});
globalThis.Deno={env:{get:()=> 'test-only'},serve:h=>{handler=h}};
globalThis.__mockCreateClient=()=>({
 auth:{getUser:async()=>state.valid?ok({user:{id:operator}}):{data:{user:null},error:new Error('invalid')},
 admin:{deleteUser:async id=>{state.events.push(['auth-delete',id]);return state.authFail?bad():ok({})}}},
 from:table=>({select:()=>({eq:()=>({maybeSingle:async()=>ok(state.admin?{uid:operator}:null)}),order:()=>({limit:async()=>ok([])})})}),
 rpc:async(name,args)=>{state.events.push([name,args]);if(name==='prepare_account_deletion')return state.prepareFail?bad():ok({});
 if(name==='finalize_account_data_deletion')return state.finalFail?bad():ok(true);
 if(name==='account_media_inventory')return ok(structuredClone(state.inventory));
 if(name==='report_media_inventory')return ok(structuredClone(state.reportInventory));
 return bad()},
 storage:{from:()=>({remove:async paths=>{state.events.push(['remove',paths]);if(state.removeFail)return bad();
 if(!state.stuck)for(const inv of [state.inventory,state.reportInventory])for(const k of ['owned','legacy'])inv[k]=inv[k].filter(p=>!paths.includes(p));
 return ok([])}})}
});
const src=readFileSync('supabase/functions/account-cleanup/index.ts','utf8').replace("import { createClient } from 'npm:@supabase/supabase-js@2.45.4';","const createClient=globalThis.__mockCreateClient;");
await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64'));
const req=async(body,token='mock',method='POST')=>{
 const r=await handler(new Request('https://test.invalid',{method,headers:token?{Authorization:'Bearer '+token}: {},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
 return {status:r.status,body:r.status===204?null:await r.json()}
};
const has=name=>state.events.some(e=>e[0]===name);
const execute=(body={})=>req({action:'execute',user_id:uid,confirm:uid,...body});
reset();assert.equal((await req({},null,'OPTIONS')).status,204);assert.equal((await req({},null,'GET')).status,405);
assert.equal((await req({},null)).status,401);assert.equal(state.events.length,0);
reset({valid:false});assert.equal((await execute()).status,401);assert.equal(state.events.length,0);
reset({admin:false});assert.equal((await execute()).status,403);assert.equal(state.events.length,0);
reset();assert.equal((await execute({confirm:'wrong'})).status,400);assert.equal(state.events.length,0);
assert.equal((await execute({user_id:operator,confirm:operator})).status,409);assert.equal(state.events.length,0);
reset({prepareFail:true});assert.equal((await execute()).status,500);assert.equal(has('remove'),false);assert.equal(has('auth-delete'),false);
for(const key of ['legacy','shared','foreign','other_buckets']){
 reset({inventory:{...empty(),[key]:key==='other_buckets'?1:['x']}});
 assert.equal((await execute()).status,409,key);assert.equal(has('remove'),false);assert.equal(has('auth-delete'),false)
}
reset({inventory:{...empty(),owned:['a']},removeFail:true});assert.equal((await execute()).status,500);assert.equal(has('finalize_account_data_deletion'),false);
reset({inventory:{...empty(),owned:['a']},stuck:true});assert.equal((await execute()).status,409);assert.equal(has('auth-delete'),false);
reset({finalFail:true});assert.equal((await execute()).status,500);assert.equal(has('auth-delete'),false);
reset({authFail:true});assert.equal((await execute()).status,500);assert.equal(has('finalize_account_data_deletion'),true);
reset({inventory:{...empty(),owned:Array.from({length:51},(_,i)=>'test-'+i)}});
assert.deepEqual(await execute(),{status:200,body:{deleted:true}});
assert.deepEqual(state.events.filter(e=>e[0]==='remove').map(e=>e[1].length),[50,1]);
assert.ok(state.events.findIndex(e=>e[0]==='finalize_account_data_deletion')<state.events.findIndex(e=>e[0]==='auth-delete'));
reset({reportInventory:{...empty(),shared:['shared.jpg'],legacy:['legacy.jpg']}});
assert.equal((await req({action:'report_media_remove',party_id:'test',path:'shared.jpg',confirm:'shared.jpg'})).status,409);
assert.equal(has('remove'),false);
assert.equal((await req({action:'report_media_remove',party_id:'test',path:'legacy.jpg',confirm:'wrong'})).status,409);
assert.equal(has('remove'),false);
assert.equal((await req({action:'report_media_remove',party_id:'test',path:'legacy.jpg',confirm:'legacy.jpg'})).status,200);
reset({inventory:{...empty(),legacy:['legacy.jpg']}});
assert.equal((await req({action:'account_media_remove_legacy',user_id:uid,path:'legacy.jpg',confirm:'legacy.jpg'})).status,200);
assert.equal(has('auth-delete'),false);
console.log('Account cleanup handler: authorization, explicit confirmation, protected media, partial failure, retry preconditions, batch deletion and report media checks passed (isolated mocks).');
