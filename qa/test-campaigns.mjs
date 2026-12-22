import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,campaign,publish,join,claim,testWallet,origin} from './campaigns/fixture.mjs';
import {validateCampaign,periodFor,sha,selectWinners,csvCell} from '../src/campaigns/model.mjs';
import {verifyAction,verifyPublicXIdentity,seal,unseal,capabilities} from '../src/campaigns/providers.mjs';
const local=(name,fn)=>test(name,async()=>{const h=harness();try{await fn(h);}finally{h.close();}});

local('owner auth, CSRF and draft visibility fail closed',async h=>{
  assert.equal((await h.request('/admin/campaigns')).status,401);
  assert.equal((await h.request('/admin/campaigns',{method:'POST',data:campaign(),admin:true,originHeader:'https://evil.test'})).status,403);
  assert.equal((await h.request('/admin/campaigns',{method:'POST',data:campaign(),admin:true})).status,201);
  assert.deepEqual((await h.request('/campaigns')).value.campaigns,[]);
  assert.equal((await h.request('/campaigns/house-invitation')).status,404);
});
test('validation rejects fake verification, dangerous links, duplicates and repeatable follows',()=>{
  assert.throws(()=>validateCampaign(campaign({actions:[{...campaign().actions[0],type:'instagram_follow',mode:'api'}]})));
  assert.throws(()=>validateCampaign(campaign({cover:'javascript:alert(1)'})));
  assert.throws(()=>validateCampaign(campaign({actions:[campaign().actions[0],campaign().actions[0]]})));
  assert.throws(()=>validateCampaign(campaign({actions:[{id:'follow',type:'x_follow',mode:'review',target:'https://x.com/bullenciagax',points:2,frequency:'daily'}]})));
});
local('missing integration credentials block automatic campaign publication',async h=>{
  const doc=campaign({actions:[{id:'follow',type:'x_follow',mode:'api',label:'Follow',target:'https://x.com/bullenciagax',targetId:'123',points:3,frequency:'once'}]});
  const r=await h.request('/admin/campaigns',{method:'POST',admin:true,data:doc});
  const p=await h.request(`/admin/campaigns/${r.value.id}/status`,{method:'POST',admin:true,data:{status:'live',revision:1}});
  assert.equal(p.status,409);assert.equal(p.value.error,'CONNECTION_REQUIRED');
});
local('published rules freeze; presentation edits and optimistic concurrency work',async h=>{
  const c=await publish(h);assert.match(c.commitment,/^[a-f0-9]{64}$/);
  assert.equal((await h.request(`/admin/campaigns/${c.id}`,{method:'PUT',admin:true,data:{...c,actions:[]}})).status,400);
  const changed=await h.request(`/admin/campaigns/${c.id}`,{method:'PUT',admin:true,data:{...c,prizes:[{name:'Changed',quantity:1}]}});assert.equal(changed.value.error,'RULES_LOCKED');
  const saved=await h.request(`/admin/campaigns/${c.id}`,{method:'PUT',admin:true,data:{...c,title:'Better title'}});assert.equal(saved.status,200);assert.equal(saved.value.revision,3);
  const stale=await h.request(`/admin/campaigns/${c.id}`,{method:'PUT',admin:true,data:{...c,title:'Old tab'}});assert.equal(stale.value.error,'EDIT_CONFLICT');
});
local('signature sign-in binds address, origin and nonce and is single use',async h=>{
  const w=testWallet();const challenge=await h.request('/wallet/challenge',{method:'POST',data:{wallet:w.address}});
  const bad=await h.request('/wallet/verify',{method:'POST',data:{id:challenge.value.id,signature:w.sign('wrong')}});assert.equal(bad.status,401);
  const proof={id:challenge.value.id,signature:w.sign(challenge.value.message)};
  const [a,b]=await Promise.all([h.request('/wallet/verify',{method:'POST',data:proof}),h.request('/wallet/verify',{method:'POST',data:proof})]);
  assert.deepEqual([a.status,b.status].sort(),[200,401]);
  const success=a.status===200?a:b;assert.match(success.response.headers.get('Set-Cookie'),/HttpOnly; Secure; SameSite=Lax/);
  const me=await h.request('/me',{cookie:success.cookie});assert.equal(me.value.accounts[0].subject,w.address);
});
local('consent required; concurrent repeated claims award once',async h=>{
  const c=await publish(h),u=await h.user();assert.equal((await claim(h,c,u,'free')).value.error,'JOIN_REQUIRED');
  const bad=await h.request(`/campaigns/${c.slug}/join`,{method:'POST',cookie:u.cookie,data:{accepted:true,revision:1}});assert.equal(bad.value.error,'RULES_REQUIRED');
  await join(h,c,u);const results=await Promise.all(Array.from({length:8},()=>claim(h,c,u,'free')));
  assert(results.every(r=>r.status===200));assert.equal(h.ledger.store.stats(c.id,u.id).points,1);
  assert.equal(h.ledger.store.one('SELECT count(*) n FROM entries').n,1);
});
local('review remains pending, is approved only by owner and cannot be double-awarded',async h=>{
  const c=await publish(h),u=await h.user();await join(h,c,u);const e=await claim(h,c,u,'creative');assert.equal(e.value.status,'pending');assert.equal(h.ledger.store.stats(c.id).points,0);
  const path=`/admin/campaigns/${c.id}/review`,data={entryId:e.value.id,status:'approved',note:'Reviewed original work'};
  assert.equal((await h.request(path,{method:'POST',cookie:u.cookie,data})).status,401);
  assert.equal((await h.request(path,{method:'POST',admin:true,data})).status,200);
  assert.equal((await h.request(path,{method:'POST',admin:true,data})).status,200);
  assert.equal(h.ledger.store.stats(c.id,u.id).points,10);
});
local('rejected evidence can be resubmitted without creating a second entry',async h=>{
  const c=await publish(h),u=await h.user();await join(h,c,u);const e=await claim(h,c,u,'creative');
  await h.request(`/admin/campaigns/${c.id}/review`,{method:'POST',admin:true,data:{entryId:e.value.id,status:'rejected',note:'Please include a public link'}});
  const res=await claim(h,c,u,'creative','https://example.com/new-proof');assert.equal(res.value.id,e.value.id);assert.equal(res.value.status,'pending');assert.equal(h.ledger.store.one('SELECT count(*) n FROM entries').n,1);
});
local('visits require a recorded outbound visit and never become social proofs',async h=>{
  const c=await publish(h),u=await h.user();await join(h,c,u);assert.equal((await claim(h,c,u,'visit')).value.error,'VISIT_FIRST');
  await h.request(`/campaigns/${c.slug}/actions/visit/visit`,{method:'POST',cookie:u.cookie,data:{}});assert.equal((await claim(h,c,u,'visit')).status,409);
  h.ledger.store.run('UPDATE visits SET started_at=?',Date.now()-6000);const r=await claim(h,c,u,'visit');assert.equal(r.value.points,2);
  assert.match(h.ledger.store.one('SELECT proof FROM entries').proof,/no follow/);
});
local('referral qualifies after reviewed work, not free entry, and reverses on revocation',async h=>{
  const c=await publish(h),a=await h.user('referrer'),b=await h.user('friend');const j=await join(h,c,a);await join(h,c,b,j.value.referralCode);await claim(h,c,b,'free');assert.equal(h.ledger.store.stats(c.id,a.id).points,0);
  const e=await claim(h,c,b,'creative');await h.request(`/admin/campaigns/${c.id}/review`,{method:'POST',admin:true,data:{entryId:e.value.id,status:'approved'}});assert.equal(h.ledger.store.stats(c.id,a.id).points,5);
  await h.request(`/admin/campaigns/${c.id}/review`,{method:'POST',admin:true,data:{entryId:e.value.id,status:'revoked',note:'Evidence was copied'}});assert.equal(h.ledger.store.stats(c.id,a.id).points,0);
});
local('closing stops new claims; pending reviews block draws; completed draws are replayable and immutable',async h=>{
  const c=await publish(h),u=await h.user(),v=await h.user();await join(h,c,u);await join(h,c,v);await claim(h,c,u,'free');await claim(h,c,v,'free');const pending=await claim(h,c,u,'creative');
  const close=await h.request(`/admin/campaigns/${c.id}/status`,{method:'POST',admin:true,data:{status:'closed',revision:c.revision}});assert.equal(close.status,200);
  assert.equal((await claim(h,c,v,'creative')).value.error,'CAMPAIGN_NOT_OPEN');
  const drawPath=`/admin/campaigns/${c.id}/draw`;assert.equal((await h.request(drawPath,{method:'POST',admin:true,data:{confirm:c.slug}})).value.error,'PENDING_REVIEWS');
  await h.request(`/admin/campaigns/${c.id}/review`,{method:'POST',admin:true,data:{entryId:pending.value.id,status:'approved'}});
  const d=await h.request(drawPath,{method:'POST',admin:true,data:{confirm:c.slug}});assert.equal(d.status,200);assert.equal(d.value.winners.length,2);
  assert.equal(await sha(d.value.seed),c.commitment);assert.equal(await sha(JSON.stringify(d.value.snapshot)),d.value.snapshotHash);
  const replay=await selectWinners(d.value.snapshot.rows,d.value.seed,d.value.snapshotHash,2,false);assert.deepEqual(replay.map(w=>w.participant),d.value.winners.map(w=>w.participant));
  assert.deepEqual((await h.request(drawPath,{method:'POST',admin:true,data:{confirm:c.slug}})).value,d.value);
  assert.equal((await h.request(`/admin/campaigns/${c.id}/review`,{method:'POST',admin:true,data:{entryId:pending.value.id,status:'revoked',note:'late'}})).value.error,'FROZEN');
  const publicDraw=await h.request(`/campaigns/${c.slug}/draw`);assert.deepEqual(publicDraw.value,d.value);assert(!JSON.stringify(d.value).includes('evidence'));
});
local('disqualified entrants and their referral rewards do not reach the draw',async h=>{
  const c=await publish(h),a=await h.user(),b=await h.user();const j=await join(h,c,a);await join(h,c,b,j.value.referralCode);const e=await claim(h,c,b,'creative');await h.request(`/admin/campaigns/${c.id}/review`,{method:'POST',admin:true,data:{entryId:e.value.id,status:'approved'}});
  await h.request(`/admin/campaigns/${c.id}/disqualify`,{method:'POST',admin:true,data:{userId:b.id,reason:'Duplicate entrant'}});
  assert.equal(h.ledger.store.stats(c.id).points,0);assert.equal((await claim(h,c,b,'free')).status,403);
});
test('daily periods respect campaign zone and daylight saving',()=>{const a={frequency:'daily'},doc={timeZone:'Europe/Warsaw'};assert.equal(periodFor(a,doc,Date.parse('2026-10-24T22:30:00Z')),'2026-10-25');assert.equal(periodFor(a,doc,Date.parse('2026-10-25T22:30:00Z')),'2026-10-25');assert.equal(periodFor(a,doc,Date.parse('2026-10-25T23:30:00Z')),'2026-10-26');});
test('CSV formula injection is neutralized',()=>{assert.equal(csvCell('=cmd()'),'"\'=cmd()"');assert.equal(csvCell('ordinary'),'"ordinary"');assert.equal(csvCell('a"b'),'"a""b"');});
test('X verification follows pagination and never treats a partial scan as complete',async()=>{
  let calls=0;const action={type:'x_follow',targetId:'99'},identity={provider:'x',subject:'1'};
  const verified=await verifyAction(action,identity,'test','',{},Date.now(),async()=>Response.json(++calls===1?{data:[{id:'2'}],meta:{next_token:'next'}}:{data:[{id:'99'}]}));assert.equal(verified.verified,true);assert.equal(calls,2);
  await assert.rejects(()=>verifyAction(action,identity,'test','',{},Date.now(),async()=>Response.json({data:[],meta:{next_token:'endless'}})),e=>e.code==='INCOMPLETE_CHECK');
  await assert.rejects(()=>verifyAction(action,identity,'test','',{},Date.now(),async()=>new Response('',{status:429})),e=>e.code==='PROVIDER_LIMIT');
});
test('X replies prove author, parent and the campaign window',async()=>{
  const a={type:'x_reply',targetId:'100',frequency:'once'},identity={provider:'x',subject:'9'},c=campaign();
  const good={data:{id:'200',author_id:'9',created_at:new Date().toISOString(),referenced_tweets:[{id:'100',type:'replied_to'}]}};
  assert.equal((await verifyAction(a,identity,'test','https://x.com/person/status/200',c,Date.now(),async()=>Response.json(good))).verified,true);
  const wrong=structuredClone(good);wrong.data.author_id='evil';assert.equal((await verifyAction(a,identity,'test','https://x.com/person/status/200',c,Date.now(),async()=>Response.json(wrong))).verified,false);
  await assert.rejects(()=>verifyAction(a,identity,'test','https://evil.test/status/200',c),e=>e.code==='POST_URL_REQUIRED');
});
test('Discord requires the right entrant and completed membership screening',async()=>{for(const [pending,expected] of [[true,false],[false,true]])assert.equal((await verifyAction({type:'discord_join',targetId:'123'},{provider:'discord',subject:'9'},'test','',{},Date.now(),async()=>Response.json({user:{id:'9'},pending}))).verified,expected);});
local('access tokens are encrypted and bound to provider, subject and entrant',async h=>{const encrypted=await seal({access:'synthetic-sensitive-access-token'},h.env,'x:1:entrant');assert(!encrypted.includes('synthetic'));assert.equal((await unseal(encrypted,h.env,'x:1:entrant')).access,'synthetic-sensitive-access-token');await assert.rejects(()=>unseal(encrypted,h.env,'x:1:other'));});
local('OAuth state is browser-bound and cannot be forged',async h=>{
  h.env.CAMPAIGNS_X_CLIENT_ID='synthetic-client';h.env.CAMPAIGNS_X_CLIENT_SECRET='synthetic-secret';
  const start=await h.request('/oauth/x/start',{method:'POST',data:{returnTo:'/campaigns/house-invitation'}});assert.equal(start.status,200);const u=new URL(start.value.url);assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert(!u.searchParams.get('scope').includes('write'));
  const cb=await h.request('/oauth/x/callback?state='+u.searchParams.get('state')+'&code=not-valid');assert.equal(cb.value.error,'OAUTH_STATE');
});
test('public X identity proof checks nonce, time and API-author identity',async()=>{
  const now=Date.now(),challenge={code:'house-one-use-test-code',createdAt:now-1000,expiresAt:now+60000},env={CAMPAIGNS_X_BEARER:'synthetic-only'};
  const proof={data:{id:'200',author_id:'9',text:'Verifying '+challenge.code,created_at:new Date(now).toISOString()},includes:{users:[{id:'9',username:'actual_author'}]}};
  const result=await verifyPublicXIdentity('https://x.com/fake_handle/status/200',challenge,env,async()=>Response.json(proof));assert.equal(result.subject,'9');assert.equal(result.label,'actual_author');
  proof.data.text='A different verification code';await assert.rejects(()=>verifyPublicXIdentity('https://x.com/any/status/200',challenge,env,async()=>Response.json(proof)),e=>e.code==='IDENTITY_NOT_VERIFIED');
  proof.data.text=challenge.code;proof.data.created_at=new Date(now-3600000).toISOString();await assert.rejects(()=>verifyPublicXIdentity('https://x.com/any/status/200',challenge,env,async()=>Response.json(proof)),e=>e.code==='IDENTITY_NOT_VERIFIED');
});
local('existing app token enables X checks but not private likes or direct OAuth',async h=>{
  h.env.CAMPAIGNS_X_BEARER='synthetic-only';assert.equal(capabilities(h.env).x.configured,true);assert.equal(capabilities(h.env).x.oauth,false);
  const c=await publish(h,campaign({actions:[{id:'follow',type:'x_follow',mode:'api',target:'https://x.com/bullenciagax',targetId:'123',points:3,frequency:'once'}]}));assert.equal(c.status,'live');
  const r=await h.request('/admin/campaigns',{method:'POST',admin:true,data:campaign({slug:'private-likes',actions:[{id:'like',type:'x_like',mode:'api',target:'https://x.com/bullenciagax/status/123',targetId:'123',points:3,frequency:'once'}]})});
  const p=await h.request(`/admin/campaigns/${r.value.id}/status`,{method:'POST',admin:true,data:{status:'live',revision:1}});assert.equal(p.value.error,'CONNECTION_REQUIRED');
  assert.equal((await h.request('/oauth/x/start',{method:'POST',data:{}})).value.error,'NOT_CONFIGURED');
});
local('wallet linking preserves existing entrant and refuses a wallet owned by another entrant',async h=>{
  const u=await h.user('existing-identity'),w=testWallet();let c=await h.request('/wallet/challenge',{method:'POST',cookie:u.cookie,data:{wallet:w.address}});
  let v=await h.request('/wallet/verify',{method:'POST',cookie:u.cookie,data:{id:c.value.id,signature:w.sign(c.value.message)}});assert.equal(v.status,200);assert.equal((await h.request('/me',{cookie:v.cookie})).value.user.id,u.id);
  const other=await h.user('other-identity');c=await h.request('/wallet/challenge',{method:'POST',cookie:other.cookie,data:{wallet:w.address}});v=await h.request('/wallet/verify',{method:'POST',cookie:other.cookie,data:{id:c.value.id,signature:w.sign(c.value.message)}});assert.equal(v.value.error,'IDENTITY_IN_USE');
});
local('template rules cannot be accidentally published',async h=>{const r=await h.request('/admin/campaigns',{method:'POST',admin:true,data:campaign({rules:'Draft — replace all campaign terms before publishing this invitation.'})});const p=await h.request(`/admin/campaigns/${r.value.id}/status`,{method:'POST',admin:true,data:{status:'live',revision:1}});assert.equal(p.value.error,'DRAFT_RULES');});

local('on display. points require a verified account from the configured service and award once',async h=>{
  const action={type:'ondisplay',id:'account',mode:'account',points:5,frequency:'once'};
  assert.throws(()=>validateCampaign(campaign({actions:[{...action,frequency:'daily'}]})));
  assert.throws(()=>validateCampaign(campaign({actions:[action,{...action,id:'second'}]})));
  h.env.CAMPAIGNS_AUTH_URL='https://abcdefghijklmnopqrst.supabase.co';
  h.env.CAMPAIGNS_AUTH_PUBLISHABLE_KEY='sb_publishable_test_key';
  const c=await publish(h,campaign({actions:[action]})),u=await h.user();
  await join(h,c,u);
  assert.equal((await claim(h,c,u,'account','claimed@example.test')).value.error,'ACCOUNT_REQUIRED');
  h.ledger.store.identify('email','abcdefghijklmnopqrst.supabase.co:12345678-1234-4234-8234-123456789012','t…@example.test',u.id);
  const result=await claim(h,c,u,'account');
  assert.equal(result.value.points,5);assert.equal(result.value.status,'approved');
  assert.equal((await claim(h,c,u,'account')).value.duplicate,true);
  const entry=h.ledger.store.one("SELECT evidence,proof FROM entries WHERE user_id=?",u.id);
  assert.equal(entry.evidence,'');assert.equal(JSON.parse(entry.proof).method,'verified-account');
});
local('placeholder prize blocks publication independently of rules',async h=>{
  const r=await h.request('/admin/campaigns',{method:'POST',admin:true,data:campaign({prizes:[{name:'Prize to be announced'}]})});
  assert.equal(r.status,201);
  const live=await h.request('/admin/campaigns/'+r.value.id+'/status',{method:'POST',admin:true,data:{status:'live',revision:1}});
  assert.equal(live.value.error,'PRIZE_REQUIRED');
  assert.equal((await h.request('/campaigns')).value.campaigns.length,0);
});
test('a pasted X like URL resolves one post, rejects repeats and incorrect IDs',()=>{
  const like={id:'post',type:'x_like',mode:'api',frequency:'once',target:'https://x.com/house/status/1234567890123456789?s=20',points:2};
  assert.equal(validateCampaign(campaign({actions:[like]})).actions[0].targetId,'1234567890123456789');
  assert.throws(()=>validateCampaign(campaign({actions:[like,{...like,id:'same',mode:'review'}]})));
  assert.throws(()=>validateCampaign(campaign({actions:[{...like,targetId:'123'}]})));
});

const xReady=h=>Object.assign(h.env,{CAMPAIGNS_X_CLIENT_ID:'test-house',CAMPAIGNS_X_CLIENT_SECRET:'fixture',CAMPAIGNS_X_BEARER:'test-read'});
const houseFollow={type:'x_follow',id:'hq',mode:'api',points:5,target:'https://x.com/BULLENCIAGAHQ'};
test('House follow targets the verified HQ ID and a repost must match the connected user',async()=>{
  const a=validateCampaign(campaign({actions:[houseFollow]})).actions[0];
  assert.equal(a.targetId,'2118971614633037824');
  assert.throws(()=>validateCampaign(campaign({actions:[{...houseFollow,targetId:'123'}]})));
  const x={provider:'x',subject:'123'};
  const yes=await verifyAction(a,x,'scope',null,{},Date.now(),async url=>{
    assert.match(url,/users\/123\/following/);return Response.json({data:[{id:a.targetId}]});
  });
  assert.equal(yes.verified,true);
  for(const id of ['123','456']){
    const repost=await verifyAction({type:'x_repost',targetId:'789'},x,'token','',{},Date.now(),async url=>{
      assert.match(url,/tweets\/789\/retweeted_by/);return Response.json({data:[{id}]});
    });
    assert.equal(repost.verified,id==='123');
  }
});
local('published bonuses bind a real House post, preserve participants and reject duplicate and stale changes',async h=>{
  xReady(h);const c=await publish(h),u=await h.user();await join(h,c,u);await claim(h,c,u,'free');
  const current=()=>h.ledger.store.campaign(c.id),before=current();
  const postPath='/admin/campaigns/'+c.id+'/post';
  const base={revision:c.revision,points:3,type:'x_repost',target:'https://x.com/BULLENCIAGAHQ/status/2345678901234567890?s=20'};
  const add=delta=>h.request(postPath,{admin:true,method:'POST',data:{...base,...delta}});
  assert.equal((await h.request(postPath,{method:'POST',data:base})).status,401);
  assert.equal((await add({status:'live'})).status,400);
  assert.equal((await add({points:-1})).status,400);
  assert.equal((await add({target:'https://example.com/status/234'})).status,400);
  const old=globalThis.fetch;
  try{
    let author='223';
    globalThis.fetch=async url=>{
      assert.equal(new URL(url).pathname,'/2/tweets/2345678901234567890');
      return Response.json({data:{id:'2345678901234567890',author_id:author}});
    };
    assert.equal((await add({})).value.error,'INVALID_POST');
    author='2118971614633037824';
    const r=await add({});assert.equal(r.status,200,JSON.stringify(r.value));
    const updated=current(),bonus=updated.doc.actions.at(-1);
    assert.deepEqual(updated.doc.actions.slice(0,-1),before.doc.actions);
    assert.equal(bonus.type,'x_repost');assert.equal(bonus.mode,'api');assert.equal(bonus.points,3);assert.ok(bonus.addedAt);
    assert.equal(updated.seed,before.seed);assert.equal(updated.commitment,before.commitment);
    assert.equal(r.value.stats.points,1);assert.equal(r.value.stats.entrants,1);
    assert.equal((await add({})).value.error,'EDIT_CONFLICT');
    assert.equal((await add({revision:r.value.revision})).value.error,'DUPLICATE_POST');
    const q=await add({revision:r.value.revision,type:'x_quote'});assert.equal(q.status,200);
    const edit=await h.request('/admin/campaigns/'+c.id,{method:'PUT',admin:true,data:{...q.value,title:'A new title'}});
    assert.equal(edit.status,200,JSON.stringify(edit.value));
    assert.equal((await h.request('/admin/campaigns/'+c.id,{method:'PUT',admin:true,data:{...edit.value,actions:before.doc.actions}})).value.error,'RULES_LOCKED');
    await h.request('/admin/campaigns/'+c.id+'/status',{method:'POST',admin:true,data:{revision:edit.value.revision,status:'closed'}});
    assert.equal((await add({revision:edit.value.revision+1,type:'x_reply'})).value.error,'NOT_EDITABLE');
  }finally{globalThis.fetch=old;}
});
local('BULLENBOT claims require a bound receipt, current membership and unique identity',async h=>{
  const auth=h.env.CONTROL_AUTH.fetch;
  let ready=false,member=false;
  h.env.CONTROL_AUTH.fetch=async r=>{
    if(!r.url.endsWith('/campaigns/telegram'))return auth(r);
    const {op,ticket,code}=await r.json();
    if(!ready)return Response.json({}, {status:503});
    const details={ok:true,bot:'bullenciagabot',group:'bullenciaga'};
    if(op==='start')return Response.json({...details,ticket:'gp_'+'a'.repeat(24)+'_'+'b'.repeat(24)});
    if(op==='verify'){
      if(!ticket||code!=='345.'+'f'.repeat(24))return Response.json({invalid:true},{status:400});
      return Response.json({...details,verified:member,subject:'345'});
    }
    return Response.json(details);
  };
  const doc=campaign({actions:[{type:'telegram',mode:'bot',id:'house',points:3}]});
  const r=await h.request('/admin/campaigns',{method:'POST',admin:true,data:doc});
  const go=()=>h.request('/admin/campaigns/'+r.value.id+'/status',{method:'POST',admin:true,data:{revision:1,status:'live'}});
  assert.equal((await go()).value.error,'BOT_UNAVAILABLE');
  ready=true;const c=(await go()).value;
  const u=await h.user(),v=await h.user();await join(h,c,u);await join(h,c,v);
  const path='/campaigns/'+c.slug+'/actions/house/';
  const call=(who,op,data={})=>h.request(path+op,{method:'POST',data,cookie:who.cookie});
  const ch=await call(u,'challenge');assert.match(ch.value.url,/^https:\/\/t.me\/bullenciagabot\?start=gp_/);
  const data={challenge:ch.value.id,code:'345.'+'f'.repeat(24)};
  assert.equal((await call(v,'claim',data)).status,403);
  assert.equal((await call(u,'claim',{...data,code:'not a code'})).status,409);
  assert.equal((await call(u,'claim',data)).value.error,'NOT_VERIFIED');
  member=true;assert.equal((await call(u,'claim',data)).value.points,3);
  assert.equal((await call(u,'claim',data)).value.duplicate,true);
  assert.equal(h.ledger.store.one("SELECT count(*) n FROM challenges WHERE kind='tg-campaign'").n,0);
  const second=await call(v,'challenge');
  assert.equal((await call(v,'claim',{...data,challenge:second.value.id})).value.error,'IDENTITY_IN_USE');
  assert.equal(h.ledger.store.stats(c.id).points,3);
});
test('X user-context follows require the correct direction, never a request or reverse follow',async()=>{
  for(const relation of ['following','followed_by','follow_request_sent']){
    const result=await verifyAction({...houseFollow,targetId:'2118971614633037824'},{provider:'x',subject:'123',tokens:'yes'},'connected','',{},Date.now(),async url=>{
      assert.equal(new URL(url).searchParams.get('user.fields'),'connection_status');
      return Response.json({data:{id:'2118971614633037824',connection_status:[relation]}});
    });
    assert.equal(result.verified,relation==='following');
  }
});
test('X quotes require the submitted ID, correct parent, author and bonus window',async()=>{
  const now=Date.now(),act={type:'x_quote',targetId:'100',frequency:'once',addedAt:new Date(now-30000).toISOString()};
  const ok={id:'200',author_id:'9',created_at:new Date(now-2000).toISOString(),referenced_tweets:[{id:'100',type:'quoted'}]};
  const check=async changed=>(await verifyAction(act,{provider:'x',subject:'9'},'test','https://x.com/person/status/200',campaign(),now,async()=>Response.json({data:{...ok,...changed}}))).verified;
  assert.equal(await check({}),true);
  for(const bad of [{id:'300'},{author_id:'10'},{created_at:new Date(now-31000).toISOString()},{referenced_tweets:[{id:'200',type:'quoted'}]},{referenced_tweets:[{id:'100',type:'replied_to'}]}]){
    assert.equal(await check(bad),false);
  }
});

local('existing X, Discord and Telegram members earn once per action regardless of join date',async h=>{
  xReady(h);
  Object.assign(h.env,{CAMPAIGNS_DISCORD_CLIENT_ID:'fixture-client',CAMPAIGNS_DISCORD_CLIENT_SECRET:'fixture-secret'});
  const auth=h.env.CONTROL_AUTH.fetch;
  h.env.CONTROL_AUTH.fetch=async req=>{
    if(!req.url.endsWith('/campaigns/telegram'))return auth(req);
    return Response.json({ok:true,bot:'bullenciagabot',group:'bullenciaga',ticket:'gp_'+'a'.repeat(24)+'_'+'b'.repeat(24),verified:true,subject:'431'});
  };
  const u=await h.user();
  const accounts=[['x','231'],['discord','331'],['telegram','431']];
  for(const [provider,subject] of accounts){
    h.ledger.store.identify(provider,subject,'Existing user',u.id);
    if(provider==='telegram')continue;
    const tokens=await seal({application:h.env.CAMPAIGNS_X_CLIENT_ID,access:'fixture-only',expiresAt:Date.now()+3600000},h.env,provider+':'+subject+':'+u.id);
    h.ledger.store.run('UPDATE identities SET tokens=? WHERE provider=? AND subject=?',tokens,provider,subject);
  }
  const doc=await publish(h,campaign({actions:[houseFollow,{type:'discord_join',mode:'api',id:'discord',points:3,target:'https://discord.gg/example',targetId:'145'},{type:'telegram',mode:'bot',id:'tg',points:3}]}));
  await join(h,doc,u);
  const old=globalThis.fetch;
  try{
    globalThis.fetch=async url=>{
      if(url.includes('connection_status'))return Response.json({data:{id:'2118971614633037824',connection_status:['following']}});
      if(url.includes('guilds/145/member'))return Response.json({user:{id:'331'},joined_at:'2019-01-01T00:00:00Z',pending:false});
      throw Error('Unexpected request');
    };
    const ch=await h.request('/campaigns/'+doc.slug+'/actions/tg/challenge',{method:'POST',cookie:u.cookie,data:{}});
    for(const [id,points] of [['hq',5],['discord',3],['tg',3]]){
      const send=()=>h.request('/campaigns/'+doc.slug+'/actions/'+id+'/claim',{method:'POST',cookie:u.cookie,data:{challenge:ch.value.id,code:'431.'+'c'.repeat(24)}});
      assert.equal((await send()).value.points,points);
      assert.equal((await send()).value.duplicate,true);
    }
    assert.equal(h.ledger.store.stats(doc.id,u.id).points,11);
  }finally{globalThis.fetch=old;}
});

test('X search and pasted URLs require the same author, exact reference and time, including extended entry',async()=>{
  const now=Date.now(),identity={provider:'x',subject:'9',label:'@guest_1'};
  const terms={...campaign(),startsAt:new Date(now-3000).toISOString(),endsAt:null};
  for(const [type,reference,operator] of [['x_reply','replied_to','in_reply_to_tweet_id'],['x_quote','quoted','quotes_of_tweet_id']]){
    const a={type,targetId:'100',frequency:'once',launchAt:new Date(now-60000).toISOString()};
    const post={id:'200',author_id:'9',created_at:new Date(now-5000).toISOString(),referenced_tweets:[{id:'100',type:reference}]};
    const run=(evidence,fetcher,doc=terms)=>verifyAction(a,identity,'test',evidence,doc,now,fetcher);
    const url='https://mobile.twitter.com/guest_1/status/200?s=20';
    let calls=0;
    const auto=await run('',async request=>{
      calls++;const u=new URL(request);
      assert.equal(u.pathname,'/2/tweets/search/recent');assert.equal(u.searchParams.get('max_results'),'10');
      assert.equal(u.searchParams.get('query'),'from:guest_1 '+operator+':100 -is:retweet');
      return Response.json({data:[{...post,author_id:'8'},post]});
    });
    assert.equal(calls,1);assert.equal(auto.key,'x:200');assert.equal(auto.verified,true);
    const direct=await run(url,async request=>{
      assert.equal(new URL(request).pathname,'/2/tweets/200');return Response.json({data:post});
    });
    assert.equal(direct.key,auto.key);
    for(const override of [{id:'100'},{author_id:'3'},{referenced_tweets:[]},{referenced_tweets:[{type:reference,id:'101'}]},
      {referenced_tweets:[{type:reference==='quoted'?'replied_to':'quoted',id:'100'}]},
      {referenced_tweets:[...post.referenced_tweets,{type:'retweeted',id:'100'}]},
      {created_at:new Date(now-70000).toISOString()},{created_at:new Date(now+80000).toISOString()}]){
      const other={...post,...override};
      await assert.rejects(run('',async()=>Response.json({data:[other]})),e=>e.code==='POST_URL_REQUIRED');
      assert.equal((await run(url,async()=>Response.json({data:other}))).verified,false);
    }
    const closed={...terms,endsAt:post.created_at};
    assert.equal((await run(url,async()=>Response.json({data:post}),closed)).verified,false);
    for(const response of [Response.json({data:[]}),Response.json({data:[post],errors:[{}]}),new Response('',{status:403}),new Response('',{status:429})])
      await assert.rejects(run('',async()=>response),e=>e.code==='POST_URL_REQUIRED');
    await assert.rejects(run('',async()=>new Response('',{status:401})),e=>e.code==='RECONNECT');
    for(const bad of ['https://x.com.evil.test/a/status/200','https://x.com@evil.test/a/status/200','https://x.com/home','http://x.com/a/status/200']){
      let sent=false;
      await assert.rejects(run(bad,async()=>{sent=true;}),e=>e.code==='POST_URL_REQUIRED');
      assert.equal(sent,false);
    }
  }
});

const launchSteps=['x_like','x_repost','x_quote','x_reply'].map((type,i)=>({id:type,type,mode:'launch',points:[2,3,5,1][i],frequency:'once'}));
const launchURL='https://x.com/BullenciagaHQ/status/987654321?ref=mobile';
function simulatePost(t){
  const created=new Date(Date.now()-120000).toISOString();
  const old=globalThis.fetch;
  globalThis.fetch=async (url,options)=>{
    assert.equal(options.redirect,'manual');
    if(url.includes('/tweets/987654321?'))return Response.json({data:{id:'987654321',created_at:created,author_id:t.author||'2118971614633037824'}});
    if(url.includes('/tweets/987654321/retweeted_by'))return Response.json({data:[{id:'333'}]});
    if(url.includes('/users/333/liked_tweets'))return Response.json({data:[{id:'987654321'}]});
    if(url.includes('/tweets/search/recent?'))return Response.json({data:[{id:'445',author_id:'333',created_at:new Date(Date.parse(created)+10000).toISOString(),referenced_tweets:[{type:'replied_to',id:'987654321'}]}]});
    if(url.includes('/tweets/444?'))return Response.json({data:{id:'444',author_id:'333',created_at:new Date(Date.parse(created)+10000).toISOString(),referenced_tweets:[{type:'quoted',id:'987654321'}]}});
    throw Error('Unexpected request');
  };
  return ()=>{globalThis.fetch=old;};
}
local('one verified URL activates four actions on publication, protects the draft and counts early quotes and replies once',async h=>{
  xReady(h);
  const x={author:'100'};const restore=simulatePost(x);
  try{
    const future=Date.now()+864000000;
    const c=campaign({startsAt:new Date(future),endsAt:new Date(future+14*86400000),actions:launchSteps});
    const draft=(await h.request('/admin/campaigns',{admin:true,method:'POST',data:c})).value;
    const go=url=>h.request('/admin/campaigns/'+draft.id+'/status',{admin:true,method:'POST',data:{revision:1,status:'live',launchURL:url,startNow:true}});
    assert.equal((await go(launchURL)).value.error,'INVALID_POST');
    assert.equal((await go('https://x.com/other/status/987654321')).value.error,'INVALID_TARGET');
    assert.equal(h.ledger.store.campaign(draft.id).status,'draft');
    assert.equal(h.ledger.store.campaign(draft.id).revision,1);
    x.author='2118971614633037824';
    const result=await go(launchURL);
    assert.equal(result.status,200);const published=result.value;
    assert.ok(Date.parse(published.startsAt)<=Date.now());
    assert.equal(Date.parse(published.endsAt)-Date.parse(published.startsAt),14*86400000);
    assert.equal(published.actions.filter(a=>a.mode==='api'&&a.targetId==='987654321').length,4);
    const u=await h.user();
    h.ledger.store.identify('x','333','test',u.id);
    const tokens=await seal({application:h.env.CAMPAIGNS_X_CLIENT_ID,access:'fixture-only',expiresAt:Date.now()+3600000},h.env,'x:333:'+u.id);
    h.ledger.store.run("UPDATE identities SET tokens=? WHERE provider='x' AND user_id=?",tokens,u.id);
    await join(h,published,u);
    for(const a of launchSteps){
      const send=()=>claim(h,published,u,a.id,a.type==='x_quote'?'https://x.com/guest/status/444?s=20':'');
      const first=await send();assert.equal(first.value.points,a.points,JSON.stringify(first.value));
      assert.equal((await send()).value.duplicate,true);
    }
    assert.equal(h.ledger.store.stats(draft.id,u.id).points,11);
    for(const [action,post] of [['x_quote','444'],['x_reply','445']]){
      const row=h.ledger.store.one('SELECT evidence,proof_key FROM entries WHERE campaign_id=? AND action_id=?',draft.id,action);
      assert.equal(row.evidence,'https://x.com/i/status/'+post);assert.equal(row.proof_key,'x:'+post);
    }
    const edit=await h.request('/admin/campaigns/'+draft.id,{admin:true,method:'PUT',data:{...published,description:'New introduction'}});
    assert.equal(edit.status,200,JSON.stringify(edit.value));
  }finally{restore();}
});
local('unbound post steps cannot be claimed, then one attachment preserves other entries and cannot be replaced',async h=>{
  xReady(h);const restore=simulatePost({});
  try{
    const c=await publish(h,campaign({actions:[{type:'free',id:'free',mode:'automatic',points:1},...launchSteps]}));
    const u=await h.user();await join(h,c,u);
    assert.equal((await claim(h,c,u,'free')).value.points,1);
    for(const a of launchSteps)assert.equal((await claim(h,c,u,a.id)).value.error,'AWAITING_POST');
    const attach=(revision,admin=true)=>h.request('/admin/campaigns/'+c.id+'/launch-post',{method:'POST',data:{target:launchURL,revision},admin});
    assert.equal((await attach(c.revision,false)).status,401);
    const r=await attach(c.revision);assert.equal(r.status,200);
    assert.equal(r.value.commitment,c.commitment);assert.equal(r.value.stats.points,1);
    assert.equal(r.value.actions.filter(a=>a.targetId==='987654321').length,4);
    assert.equal((await attach(c.revision)).value.error,'EDIT_CONFLICT');
    assert.equal((await attach(r.value.revision)).value.error,'ALREADY_LINKED');
  }finally{restore();}
});
test('launch action validation refuses fake targets, repeated bonuses and non-channel YouTube visits',()=>{
  const plan=(...actions)=>validateCampaign(campaign({actions}));
  assert.throws(()=>plan({...launchSteps[1],target:launchURL}));
  assert.throws(()=>plan({...launchSteps[2],frequency:'daily'}));
  assert.throws(()=>plan(launchSteps[0],{...launchSteps[0],id:'second'}));
  const yt={id:'video',type:'youtube',mode:'visit',points:2,target:'https://www.youtube.com/@bullenciagafilms'};
  assert.equal(plan(yt).actions[0].target,yt.target);
  for(const target of ['https://youtube.com/watch?v=12','https://youtube.com/@house?sub_confirmation=1','https://other.example/@house'])assert.throws(()=>plan({...yt,target}));
});
test('HERD cards are rendered for direct GET requests, with private data and owner routes excluded',async()=>{
  const {campaignsGateway}=await import('../src/campaigns-gateway.mjs');
  const {readFile}=await import('node:fs/promises');
  const base='https://bullenciaga.com/campaigns/';
  const source=await readFile(new URL('../site/campaigns/index.html',import.meta.url),'utf8');
  const env={ASSETS:{fetch:async r=>new Response(r.method==='HEAD'?null:source,{headers:{'Content-Type':'text/html','ETag':'ignore'}})}};
  for(const slug of ['herd','herd/','herd?ref=campaign']){
    const r=await campaignsGateway(new Request(base+slug,{headers:{'User-Agent':'Twitterbot/1.0'}}),env);
    assert.equal(r.status,200);assert.equal(r.headers.get('ETag'),null);
    const html=await r.text();
    for(const tag of ['og:url','og:image','og:title','twitter:card','twitter:image','twitter:description'])assert.equal(html.split('"'+tag+'"').length,2);
    assert.match(html,/summary_large_image/);assert.match(html,/Take a Bull Home/);
    assert.match(html,/content="https:\/\/bullenciaga.com\/campaigns\/herd"/);
    assert.ok(!html.includes('?ref='));
  }
  for(const slug of ['admin','preview','unrelated','']){
    const r=await campaignsGateway(new Request(base+slug),env);
    assert.ok(!(await r.text()).includes('take-a-bull-home-v1'));
  }
});

const timed=(name,fn)=>local(name,async h=>{
  const real=Date.now;
  let now=real();
  Date.now=()=>now;
  try{
    const c=await publish(h,campaign({minimumEntrants:25,prizes:[{name:'Test',quantity:3}]}));
    const deadline=Date.parse(c.endsAt);
    async function add(approved=true){
      const u=await h.user();
      assert.equal((await join(h,c,u)).status,200);
      if(approved)assert.equal((await claim(h,c,u,'free')).value.points,1);
      return u;
    }
    const admin=(part,data)=>h.request('/admin/campaigns/'+c.id+'/'+part,{method:'POST',data,admin:true});
    const read=async()=>(await h.request('/campaigns/'+c.slug)).value;
    const draw=()=>admin('draw',{confirm:c.slug});
    const seed=async count=>{const users=[];while(count--)users.push(await add());return users;};
    await fn({h,c,add,admin,seed,read,draw,deadline,at:x=>{now=x;}});
  }finally{Date.now=real;}
});
timed('25 distinct approved entrants before the deadline close on schedule, never earlier',async({c,seed,admin,read,deadline,at,draw})=>{
  await seed(25);
  const a=await read();
  assert.equal(a.window.qualified,25);assert.equal(a.window.phase,'scheduled');assert.equal(a.window.closesAt,c.endsAt);
  assert.equal((await admin('status',{revision:c.revision,status:'closed'})).value.error,'WINDOW_ACTIVE');
  at(deadline-1);assert.equal((await draw()).value.error,'WINDOW_ACTIVE');
  at(deadline);
  assert.equal((await read()).status,'closed');
  const r=await draw();assert.equal(r.status,200);assert.equal(r.value.winners.length,3);
  assert.equal(new Set(r.value.winners.map(w=>w.participant)).size,3);
  assert.equal(r.value.snapshot.minimum,25);
  assert.deepEqual((await draw()).value,r.value);
});
timed('the 25th person starts one persistent 24-hour window after a missed deadline',async({h,c,seed,admin,read,deadline,at,draw,add})=>{
  const users=await seed(24);
  const more=await claim(h,c,users[0],'creative');
  await admin('review',{entryId:more.value.id,status:'approved'});
  const extra=await add(false);
  h.ledger.store.run('UPDATE sessions SET expires_at=? WHERE user_id=?',deadline+3*86400000,extra.id);
  assert.equal((await read()).stats.points,34);
  assert.equal((await read()).window.qualified,24);
  at(deadline);
  let page=await read();assert.equal(page.status,'live');assert.equal(page.window.phase,'extended');assert.equal(page.window.closesAt,null);
  assert.equal((await admin('status',{revision:c.revision,status:'closed'})).value.error,'WINDOW_ACTIVE');
  assert.equal((await draw()).value.error,'WINDOW_ACTIVE');
  at(deadline+7200000);
  const stamp=Date.now(),end=stamp+86400000;
  const results=await Promise.all([claim(h,c,extra,'free'),claim(h,c,extra,'free')]);
  assert.equal(results.filter(x=>x.value.duplicate).length,1);
  page=await read();
  assert.equal(page.window.qualified,25);assert.equal(page.window.phase,'final');
  assert.equal(Date.parse(page.window.reachedAt),stamp);assert.equal(Date.parse(page.window.closesAt),end);
  assert.equal(page.endsAt,c.endsAt);
  at(end-1);await add();assert.equal((await read()).window.qualified,26);
  assert.equal(Date.parse((await read()).window.closesAt),end);
  assert.equal((await draw()).value.error,'WINDOW_ACTIVE');
  at(end);assert.equal((await read()).status,'closed');
  assert.equal((await claim(h,c,extra,'creative')).value.error,'CAMPAIGN_NOT_OPEN');
  assert.equal((await join(h,c,await h.user())).value.error,'CAMPAIGN_NOT_OPEN');
  const r=await draw();assert.equal(r.value.snapshot.rows.length,26);assert.equal(r.value.snapshot.closedAt,new Date(end).toISOString());
  assert.equal(h.ledger.store.all("SELECT * FROM audit WHERE operation='minimum.reached'").length,1);
});
timed('manual approval qualifies a pending member. Revocation and exclusion cannot leave an invalid draw',async({h,c,seed,admin,read,deadline,at,draw,add})=>{
  const users=await seed(24),u=await add(false);
  const pending=await claim(h,c,u,'creative');
  at(deadline+500);
  assert.equal((await read()).window.phase,'extended');
  await admin('review',{entryId:pending.value.id,status:'approved'});
  assert.equal((await read()).window.phase,'final');
  at(deadline+1000);
  await admin('review',{entryId:pending.value.id,status:'revoked',note:'test'});
  assert.equal((await read()).window.phase,'extended');
  at(deadline+1500);await add();
  const end=Date.parse((await read()).window.closesAt);
  assert.equal(end,deadline+1500+86400000);at(end);
  assert.equal((await read()).status,'closed');
  await admin('disqualify',{userId:users[0].id,reason:'test exclusion'});
  assert.equal((await read()).window.qualified,24);
  assert.equal((await read()).window.phase,'extended');
  assert.equal((await draw()).value.error,'WINDOW_ACTIVE');
  at(end+1);await add();
  assert.equal(Date.parse((await read()).window.closesAt),end+1+86400000);
});
timed('a paused extension can resume beyond the original deadline and does not reset the clock',async({h,c,seed,admin,read,deadline,at,add})=>{
  await seed(24);at(deadline+1);
  const pause=await admin('status',{status:'paused',revision:c.revision});
  assert.equal(pause.value.status,'paused');
  const u=await h.user();
  assert.equal((await join(h,pause.value,u)).value.error,'CAMPAIGN_NOT_OPEN');
  const resume=await admin('status',{status:'live',revision:pause.value.revision});
  assert.equal(resume.value.window.phase,'extended');
  await join(h,resume.value,u);
  await claim(h,c,u,'free');
  assert.equal((await read()).window.phase,'final');
});
local('verified prize channels are campaign-bound, hidden from public proof and visible to owner only for drawn winners',async h=>{
  xReady(h);
  const c=await publish(h,campaign({winnerContact:true})),store=h.ledger.store;
  const contacts='/admin/campaigns/'+c.id+'/winner-contacts';
  const user=await h.user();
  const enroll=(u,channel)=>h.request('/campaigns/'+c.slug+'/join',{method:'POST',data:{accepted:true,revision:c.revision,contactChannel:channel,contact:'unverified@example.test'},cookie:u.cookie});
  assert.equal((await enroll(user,'x')).value.error,'CONTACT_REQUIRED');
  assert.equal((await enroll(user,'email')).value.error,'CONTACT_REQUIRED');
  const {offerEmail}=await import('../src/campaigns/prize-contact.mjs');
  store.identify('email','fixture-identity','m…@example.test',user.id);
  await offerEmail(store,h.env,c.slug,user.id,'member@example.test');
  assert.equal((await enroll(user,'email')).status,200);
  assert.equal(store.one("SELECT count(*) n FROM challenges WHERE kind='contact'").n,0);
  const x=await h.user();store.identify('x','1234','member_x',x.id);
  assert.equal((await enroll(x,'x')).status,200);
  await claim(h,c,user,'free');await claim(h,c,x,'free');
  assert.equal((await h.request(contacts)).status,401);
  assert.equal((await h.request(contacts,{admin:true})).status,409);
  assert.ok(store.all('SELECT contact FROM members').every(m=>!m.contact));
  assert.ok(!JSON.stringify(store.all('SELECT * FROM winner_contacts')).includes('member@example.test'));
  await h.request('/admin/campaigns/'+c.id+'/status',{admin:true,method:'POST',data:{revision:c.revision,status:'closed'}});
  const result=await h.request('/admin/campaigns/'+c.id+'/draw',{admin:true,method:'POST',data:{confirm:c.slug}});
  assert.equal(result.status,200);
  assert.doesNotMatch(JSON.stringify(result.value),/member_x|example.test/);
  const winners=(await h.request(contacts,{admin:true})).value.contacts;
  assert.deepEqual(winners.map(x=>x.address).sort(),['@member_x','member@example.test']);
  assert.equal((await h.request('/campaigns/'+c.slug+'/winner-contacts',{cookie:x.cookie})).status,404);
});
local('published thresholds and the winner channel requirement cannot be removed by omission',async h=>{
  xReady(h);
  const c=await publish(h,campaign({minimumEntrants:25,winnerContact:true}));
  for(const key of ['minimumEntrants','winnerContact']){
    const edit={...c};delete edit[key];
    const response=await h.request('/admin/campaigns/'+c.id,{method:'PUT',admin:true,data:edit});
    assert.equal(response.value.error,'RULES_LOCKED');
  }
  assert.throws(()=>validateCampaign(campaign({minimumEntrants:1})));
  assert.throws(()=>validateCampaign(campaign({minimumEntrants:23.5})));
});

test('HERD requires a standalone hashtag and written text on either verification path',async()=>{
  const now=Date.now(),cutover=now-30000;
  const terms=campaign({slug:'herd',tagChangedAt:cutover}),who={provider:'x',subject:'333',label:'guest'};
  for(const [type,reference] of [['x_reply','replied_to'],['x_quote','quoted']]){
    const a={type,targetId:'100',frequency:'once'};
    const post=(text,ts=now)=>({id:'202',text,author_id:who.subject,referenced_tweets:[{id:'100',type:reference}],created_at:new Date(ts).toISOString()});
    const verify=(p,search=false)=>verifyAction(a,who,'fixture',search?'':'https://x.com/guest/status/202',terms,now,async url=>{
      assert.ok(new URL(url).searchParams.get('tweet.fields').split(',').includes('text'));
      return Response.json({data:search?[p]:p});
    });
    for(const search of [true,false]){
      for(const value of [undefined,'#bullenciaga','Only plain text','Name #giveaway','Name #bullenciagahq',
        '#bullenciaga_name Park','not#bullenciaga real','#bullenciaga #349 🐂!!','#bullenciaga @user #more 123',
        '#bullenciaga $BULLEN @test_123 https://t.co/abc','#bullenciaga bullenciaga.com',
        'here https://example.com/#bullenciaga','@test #bullenciaga #giveaway','Name #bullenciagaé']){
        await assert.rejects(verify(post(value),search),e=>e.code==='POST_TEXT_REQUIRED',String(value));
      }
      for(const value of ['#Bullenciaga Sir Loin','Satoshi. #BULLENCIAGA!','牛 #bullenciaga','Żubr #bullenciaga','@test My pick #349 #bullenciaga https://t.co/abc']){
        assert.equal((await verify(post(value),search)).verified,true);
      }
      assert.equal((await verify(post('Already posted #giveaway',cutover-1000),search)).verified,true);
      await assert.rejects(verify(post('New #giveaway',cutover),search),e=>e.code==='POST_TEXT_REQUIRED');
      await assert.rejects(verify(post('#giveaway',cutover-500),search),e=>e.code==='POST_TEXT_REQUIRED');
    }
    const result=await verifyAction(a,who,'fixture','',terms,now,async()=>Response.json({data:[post('#bullenciaga'),{...post('Name #bullenciaga'),id:'203'}]}));
    assert.equal(result.key,'x:203');
    assert.equal((await verify({...post('Name #bullenciaga'),author_id:'444'})).verified,false);
  }
});

local('HERD tester stays active privately but is excluded from all totals, the threshold, referrals, and the draw',async h=>{
  const original=Date.now;
  let now=original();Date.now=()=>now;
  try{
    const c=await publish(h,campaign({slug:'herd',minimumEntrants:3,prizes:[{name:'Test',quantity:3}]}));
    const s=h.ledger.store,owner=await h.user('House');
    s.identify('x','2118971614633037824','changedHandle',owner.id);
    const visitor=await h.user('Viewer');
    s.identify('x','789','BULLENCIAGAHQ',visitor.id);
    const root='/admin/campaigns/'+c.id,roster=()=>h.request(root+'/qualified',{admin:true});
    const j=await join(h,c,visitor);
    const test=await join(h,c,owner,j.value.referralCode);
    assert.equal(test.status,200);
    assert.equal((await claim(h,c,owner,'free')).value.points,1);
    const review=await claim(h,c,owner,'creative');
    assert.equal(review.value.status,'pending');
    const me=(await h.request('/campaigns/herd/me',{cookie:owner.cookie})).value;
    assert.equal(me.testMode,true);assert.equal(me.stats.points,1);
    assert.equal((await h.request('/campaigns/herd/me',{cookie:visitor.cookie})).value.testMode,false);
    assert.equal(s.stats(c.id).actions,0);assert.equal(s.stats(c.id).entrants,1);
    assert.equal(s.stats(c.id).pending,0);assert.equal(s.stats(c.id).points,0);
    assert.equal((await h.request(root+'/qualified',{cookie:visitor.cookie})).status,401);
    assert.equal((await h.request('/campaigns/herd/qualified',{cookie:owner.cookie})).status,404);
    assert.equal((await roster()).value.testing,true);
    const q=await h.user();await join(h,c,q,test.value.referralCode);
    await claim(h,c,visitor,'free');
    const work=await claim(h,c,q,'creative');
    const admin=(path,data)=>h.request(root+'/'+path,{admin:true,method:'POST',data});
    assert.equal((await admin('review',{entryId:work.value.id,status:'approved'})).status,200);
    assert.equal(s.stats(c.id,owner.id).points,1);
    s.referral(s.requireCampaign(c.id),owner.id,now);
    assert.equal(s.stats(c.id,visitor.id).points,1);
    const current=(await roster()).value;
    assert.equal(current.total,2);assert.equal(current.points,11);
    assert.equal(current.people[1].handle,'BULLENCIAGAHQ');
    assert.equal(current.people.some(p=>p.user_id===owner.id),false);
    assert.equal(s.requireCampaign(c.id).window.reachedAt,null);
    const last=await h.user();await join(h,c,last);await claim(h,c,last,'free');
    assert.equal(s.requireCampaign(c.id).window.qualified,3);
    const eligible=(await roster()).value;
    assert.equal(eligible.points,12);assert.equal(eligible.people.length,3);
    now=Date.parse(c.endsAt)+1000;
    const drawn=await admin('draw',{confirm:'herd'});
    assert.equal(drawn.status,200,JSON.stringify(drawn.value));
    assert.equal(drawn.value.snapshot.rows.length,3);
    assert.equal(drawn.value.winners.some(w=>w.participant===owner.id),false);
    assert.ok(!JSON.stringify(drawn.value).includes('changedHandle'));
    assert.equal(s.stats(c.id,owner.id).points,1);
  }finally{Date.now=original;}
});

local('upgrading a live HERD preserves older posts and claims. Repeated House tests never save a proof or change points',async h=>{
  xReady(h);
  const {CampaignStore}=await import('../src/campaigns/store.mjs');
  const current=await publish(h,campaign({slug:'herd',rules:'Original published terms. Use your own words and include #giveaway in a reply to the House.',actions:[
    {type:'x_reply',mode:'api',id:'reply',points:1,target:'https://x.com/bullenciagahq/status/987654321',instructions:'Reply with #giveaway.'}
  ]}));
  let store=h.ledger.store;
  const tester=await h.user('Test'),other=await h.user('Other'),late=await h.user('Late');
  for(const [u,subject] of [[tester,'2118971614633037824'],[other,'123'],[late,'456']]){
    store.identify('x',subject,'guest'+subject.slice(-3),u.id);
    assert.equal((await join(h,current,u)).status,200);
  }
  // Existing published campaign with a historical claim and no upgrade marker.
  store.run("DELETE FROM audit WHERE subject=? AND operation='herd.post-policy'",current.id);
  store.run("INSERT INTO entries(id,campaign_id,user_id,action_id,period,status,points,evidence,proof,created_at,updated_at) VALUES(?,?,?,'reply','once','approved',1,'','{}',?,?)",'old',current.id,other.id,Date.now()-4000,Date.now()-4000);
  const before=store.one("SELECT * FROM entries WHERE id='old'");
  const reopen=()=>{store=h.ledger.store=new CampaignStore(store.sql,store.transaction);};
  reopen();
  const live=(await h.request('/campaigns/herd')).value;
  assert.equal(live.status,'live');assert.equal(live.revision,current.revision);assert.equal(live.commitment,current.commitment);
  assert.match(live.rules,/#bullenciaga/);assert.match(live.rules,/#giveaway/);
  assert.equal(live.actions[0].instructions,'Reply with #bullenciaga.');
  assert.ok(live.postPolicy.changedAt>0);
  assert.ok((await h.request('/admin/campaigns/'+current.id,{admin:true})).value.rules.includes('#giveaway'));
  reopen();
  assert.equal((await h.request('/campaigns/herd')).value.postPolicy.changedAt,live.postPolicy.changedAt);
  assert.equal(store.one("SELECT count(*) n FROM audit WHERE subject=? AND operation='herd.post-policy'",current.id).n,1);
  assert.equal((await claim(h,current,other,'reply','')).value.duplicate,true);
  assert.deepEqual(store.one("SELECT * FROM entries WHERE id='old'"),before);
  const oldFetch=globalThis.fetch;
  let author='2118971614633037824',text='Ferdinand #bullenciaga',ts=live.postPolicy.changedAt+100;
  const send=(u,testOnly)=>h.request('/campaigns/herd/actions/reply/claim',{cookie:u.cookie,method:'POST',data:{testOnly,evidence:'https://x.com/i/status/302'}});
  globalThis.fetch=async()=>Response.json({data:{id:'302',text,author_id:author,created_at:new Date(ts).toISOString(),referenced_tweets:[{type:'replied_to',id:'987654321'}]}});
  try{
    assert.equal((await send(late,true)).status,403);
    for(let i=0;i<2;i++)assert.deepEqual((await send(tester,true)).value,{testOnly:true,verified:true});
    assert.equal(store.stats(current.id,tester.id).points,0);
    text='#bullenciaga';assert.equal((await send(tester,true)).value.error,'POST_TEXT_REQUIRED');
    author='456';text='Old tag #giveaway';assert.equal((await send(late,false)).value.error,'POST_TEXT_REQUIRED');
    assert.equal(store.stats(current.id).points,1);
    ts=live.postPolicy.changedAt-3000;
    assert.equal((await send(late,false)).value.points,1);
    assert.equal(store.stats(current.id).points,2);
  }finally{globalThis.fetch=oldFetch;}
});
