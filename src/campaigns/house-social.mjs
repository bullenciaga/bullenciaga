import {cutoffFor, fail, validateCampaign, randomToken, string} from './model.mjs';
import {providerJSON} from './providers.mjs';

export const HOUSE_X = '2118971614633037824';
export async function checkHouseX(env,fetcher=fetch){
  if(!env.CAMPAIGNS_X_BEARER)fail('NOT_CONFIGURED','House X access is unavailable.',503);
  const x=await providerJSON('https://api.x.com/2/users/by/username/bullenciagahq',{headers:{Authorization:'Bearer '+env.CAMPAIGNS_X_BEARER}},fetcher);
  if(x.errors?.length||x.data?.id!==HOUSE_X||x.data.username?.toLowerCase()!=='bullenciagahq')fail('INVALID_ACCOUNT','X did not confirm the expected House account.',409);
  return {ok:true,handle:'bullenciagahq',id:HOUSE_X};
}
const activity = {
  x_repost:['Repost on X','Repost the linked House post, then return to check it.'],
  x_quote:['Quote on X','Quote the linked post with an original comment, then return to verify your quote.'],
  x_reply:['Reply on X','Reply directly to the original post, then return to verify your reply.'],
  x_like:['Like on X','Like the linked post. Connect X to verify your like.']
};

// Only the connected campaign service can ask the bot to check a signed, short-lived receipt.
// Neither the user's Telegram session nor the bot token crosses this service boundary.
export async function houseBot(env,op,extra={}) {
  const unavailable=()=>fail('BOT_UNAVAILABLE','BULLENBOT cannot check membership right now. Please try again later.',503);
  if(!env.CONTROL_AUTH)return unavailable();
  let r,v;
  try {
    r=await env.CONTROL_AUTH.fetch(new Request('https://rpc-proxy.internal/rpc/campaigns/telegram',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...extra}),
      redirect:'manual',signal:AbortSignal.timeout(18000)
    }));
    v=await r.json();
  } catch{return unavailable();}
  if(r.status===400&&v?.invalid)fail('INVALID_CODE','Check your campaign code or request a new one.',409);
  if(!r.ok||!v?.ok||v.bot!=='bullenciagabot'||v.group!=='bullenciaga')return unavailable();
  if(op==='start'&&!/^gp_[A-Za-z0-9_-]{24}_[a-f0-9]{24}$/.test(v.ticket))return unavailable();
  if(op==='verify'){
    if(v.verified===false)fail('NOT_VERIFIED','Join the BULLENCIAGA group and check again.',409);
    if(v.verified!==true||!/^\d{1,16}$/.test(v.subject))return unavailable();
  }
  return v;
}

export async function startBotCheck(store,env,c,a,user,now) {
  store.rate('tg-start:'+user,5,now,600000);
  const {ticket}=await houseBot(env,'start');
  const id=randomToken(),expiresAt=now+600000;
  store.transaction(()=>{
    store.run("DELETE FROM challenges WHERE kind='tg-campaign' AND json_extract(doc,'$.user')=? AND json_extract(doc,'$.campaign')=? AND json_extract(doc,'$.action')=?",user,c.id,a.id);
    store.run('INSERT INTO challenges VALUES(?,?,?,?)',id,'tg-campaign',JSON.stringify({ticket,user,campaign:c.id,action:a.id,revision:c.revision}),expiresAt);
  });
  return {id,url:'https://t.me/bullenciagabot?start='+ticket,expiresAt};
}
export async function checkBot(store,env,c,a,user,data,now) {
  store.rate('tg-check:'+user,8,now,600000);
  const challenge=store.one("SELECT id,doc FROM challenges WHERE id=? AND kind='tg-campaign' AND expires_at>?",string(data.challenge||'',80,'challenge'),now);
  if(!challenge)fail('EXPIRED','Get a fresh campaign code from BULLENBOT.',409);
  const d=JSON.parse(challenge.doc);
  if(user!==d.user||d.campaign!==c.id||d.action!==a.id||d.revision!==c.revision)fail('WRONG_ACCOUNT','Request a code for this campaign and account.',403);
  const code=string(data.code||'',64,'campaign code');
  if(!/^[1-9]\d{0,15}\.[a-f0-9]{24}$/.test(code))fail('INVALID_CODE','Paste the campaign code from BULLENBOT.',409);
  const {subject}=await houseBot(env,'verify',{ticket:d.ticket,code});
  return {subject,challenge:challenge.id,proof:{method:'telegram-bot',target:'bullenciaga',checkedAt:now}};
}

// Existing prize order, point values, deadlines, rules and claims never change here.
export async function addPost(store,env,c,data,now,fetcher=fetch){
  const guard=(current,at)=>{
    if(!current.commitment||current.snapshot||!['live','paused'].includes(current.status)||cutoffFor(current)<=at)
      fail('NOT_EDITABLE','Only an unexpired published campaign can accept a new post.',409);
    if(data.revision!==current.revision)fail('EDIT_CONFLICT','Reload the updated campaign before adding a post.',409);
  };
  guard(c,now);
  if(!Object.hasOwn(activity,data.type)||Object.keys(data).some(k=>!['revision','type','target','points'].includes(k)))
    fail('INVALID_POST','Choose one supported X activity.');
  const post=housePostID(data.target,env);
  if(c.doc.actions.some(x=>x.type===data.type&&(x.targetId===post||x.target?.match(/\/status\/(\d+)/)?.[1]===post)))fail('DUPLICATE_POST','This post already has that activity.',409);
  const [label,instructions]=activity[data.type];
  const action={type:data.type,mode:'api',label,instructions,id:'post-'+randomToken().slice(0,20).toLowerCase(),target:'https://x.com/bullenciagahq/status/'+post,targetId:post,frequency:'once',points:data.points};
  const added=validateCampaign({...c.doc,actions:[...c.doc.actions,action]}).actions.at(-1);
  await lookupHousePost(post,env,fetcher);
  return store.transaction(()=>{
    const fresh=store.requireCampaign(c.id);const at=Date.now();guard(fresh,at);
    fresh.doc.actions.push({...added,addedAt:new Date(at).toISOString()});
    store.run('UPDATE campaigns SET doc=?,revision=revision+1,updated_at=? WHERE id=?',JSON.stringify(fresh.doc),at,c.id);
    store.log('owner','campaign.post-added',c.id,{post,type:added.type,points:added.points,revision:fresh.revision+1},at);
    return store.requireCampaign(c.id);
  });
}

function housePostID(value,env){
  const url=string(value,1200,'House post URL');
  const post=url.match(/^https:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:bullenciagahq|i(?:\/web)?)\/status\/(\d{1,25})\/?(?:[?#].*)?$/i)?.[1];
  if(!post)fail('INVALID_TARGET','Paste the original @bullenciagahq post link.');
  if(!env.CAMPAIGNS_X_BEARER||!env.CAMPAIGNS_X_CLIENT_ID||!env.CAMPAIGNS_X_CLIENT_SECRET||!env.CAMPAIGNS_TOKEN_KEY)fail('NOT_CONFIGURED','Connect the House X application first.',503);
  return post;
}
async function lookupHousePost(post,env,fetcher){
  const lookup=await providerJSON('https://api.x.com/2/tweets/'+post+'?tweet.fields=author_id,referenced_tweets,created_at',{headers:{Authorization:'Bearer '+env.CAMPAIGNS_X_BEARER}},fetcher);
  if(lookup.errors?.length||lookup.data?.id!==post||lookup.data?.author_id!==HOUSE_X||lookup.data.referenced_tweets?.some(t=>t.type==='retweeted'))
    fail('INVALID_POST','X could not confirm an original post by @bullenciagahq.',409);
  return lookup.data;
}

// Resolve all pre-priced activities together. The same operation works during a
// draft's publication or once after launch, without changing any existing claim.
export async function resolveLaunch(doc,url,env,fetcher=fetch){
  const waiting=doc.actions.filter(a=>a.mode==='launch');
  if(!waiting.length)fail('ALREADY_LINKED','There are no unlinked launch actions.',409);
  const post=housePostID(url,env);
  const target='https://x.com/bullenciagahq/status/'+post;
  const actions=doc.actions.map(a=>a.mode==='launch'?{...a,target,targetId:post,mode:'api'}:a);
  validateCampaign({...doc,actions});
  const source=await lookupHousePost(post,env,fetcher);
  if(!Number.isFinite(Date.parse(source.created_at))||Date.parse(source.created_at)>Date.now()+60000)
    fail('INVALID_POST','X did not return a valid post time. Please check the post and retry.',409);
  return {post,target,createdAt:new Date(source.created_at).toISOString(),ids:waiting.map(a=>a.id)};
}
export function attachLaunch(doc,launch){
  const ids=new Set(launch.ids);
  return {...doc,actions:doc.actions.map(a=>ids.has(a.id)?{...a,mode:'api',target:launch.target,targetId:launch.post,launchAt:launch.createdAt}:a)};
}
