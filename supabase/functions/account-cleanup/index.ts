import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
const origin='https://ssw3200-ops.github.io';
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply(405,{error:'method'});
 try{
  const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return reply(401,{error:'authentication required'});
  const url=Deno.env.get('SUPABASE_URL')!, key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  if(!url||!key)return reply(503,{error:'server configuration'});
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await admin.auth.getUser(token);
  if(authError||!user)return reply(401,{error:'authentication required'});
  const {data:operator,error:operatorError}=await admin.from('app_admins').select('uid').eq('uid',user.id).maybeSingle();
  if(operatorError||!operator)return reply(403,{error:'administrator required'});
  const {action,user_id,confirm,party_id,path}=await req.json();
  if(action==='report_media_preview'||action==='report_media_remove'){
   if(typeof party_id!=='string'||!party_id||party_id.length>128)return reply(400,{error:'invalid invitation'});
   const getInventory=async()=>{const {data,error}=await admin.rpc('report_media_inventory',{p_id:party_id,p_origin:url.replace(/\/$/,'')});if(error)throw error;return data};
   const inv=await getInventory();
   if(action==='report_media_preview')return reply(200,{inventory:inv});
   if(typeof path!=='string'||confirm!==path||![...inv.owned,...inv.legacy].includes(path))return reply(409,{error:'manual review required or explicit confirmation missing'});
   const {error}=await admin.storage.from('media').remove([path]);if(error)throw error;
   const after=await getInventory();
   if([...after.owned,...after.legacy,...after.shared,...after.foreign].includes(path))return reply(409,{error:'file still present'});
   return reply(200,{removed:true,inventory:after});
  }
  if(action==='list'){
   const {data,error}=await admin.from('account_deletion_requests').select('user_id,requested_at,processing_at').order('requested_at').limit(100);
   if(error)throw error;return reply(200,{requests:data});
  }
  if(typeof user_id!=='string'||!uuid.test(user_id))return reply(400,{error:'invalid user'});
  const inventory=async()=>{const {data,error}=await admin.rpc('account_media_inventory',{p_user:user_id,p_origin:url.replace(/\/$/,'')});if(error)throw error;return data};
  if(action==='preview')return reply(200,{inventory:await inventory()});
  if(action==='account_media_remove_legacy'){
   if(user_id===user.id)return reply(409,{error:'another administrator must handle your own account'});
   if(typeof path!=='string'||confirm!==path)return reply(400,{error:'explicit confirmation required'});
   const before=await inventory();if(!before.legacy.includes(path))return reply(409,{error:'file ownership requires separate review'});
   const {error:prepareError}=await admin.rpc('prepare_account_deletion',{p_user:user_id});if(prepareError)throw prepareError;
   const current=await inventory();if(!current.legacy.includes(path))return reply(409,{error:'file ownership changed'});
   const {error}=await admin.storage.from('media').remove([path]);if(error)throw error;
   const after=await inventory();if([...after.owned,...after.legacy,...after.shared,...after.foreign].includes(path))return reply(409,{error:'file still present'});
   return reply(200,{removed:true,inventory:after});
  }
  if(action!=='execute'||confirm!==user_id)return reply(400,{error:'explicit confirmation required'});
  if(user_id===user.id)return reply(409,{error:'another administrator must handle your own account'});
  const {error:prepareError}=await admin.rpc('prepare_account_deletion',{p_user:user_id});if(prepareError)throw prepareError;
  const inv=await inventory();
  if(inv.legacy.length||inv.shared.length||inv.foreign.length||inv.other_buckets||inv.owned.length>1000)
   return reply(409,{error:'manual storage review required; no files or account deleted',inventory:inv});
  for(let i=0;i<inv.owned.length;i+=50){
   const {error}=await admin.storage.from('media').remove(inv.owned.slice(i,i+50));if(error)throw error;
  }
  const remaining=await inventory();
  if(remaining.owned.length||remaining.legacy.length||remaining.shared.length||remaining.foreign.length||remaining.other_buckets)
   return reply(409,{error:'storage not empty; retry after review',inventory:remaining});
  const {data:done,error:finalError}=await admin.rpc('finalize_account_data_deletion',{p_user:user_id});
  if(finalError||!done)throw finalError||Error('data deletion failed');
  const {error:deleteError}=await admin.auth.admin.deleteUser(user_id,false);
  if(deleteError)throw deleteError;
  return reply(200,{deleted:true});
 }catch(_error){return reply(500,{error:'operation incomplete; inspect server logs and retry safely'})}
});
