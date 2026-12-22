import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {checkHerdIntents,checkHerdSignIn} from './herd-flow.mjs';
import {ownerKey,testWallet,campaign} from './fixture.mjs';
import fs from 'node:fs/promises';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CAMPAIGN_PLAYWRIGHT||'playwright');
const base=process.env.CAMPAIGN_TEST_BASE||'http://127.0.0.1:8953',out=process.env.CAMPAIGN_SCREENSHOTS||'/tmp/campaign-social-screens';
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CAMPAIGN_CHROME||undefined});
try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(5000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const snap=async file=>{
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:out+'/'+file+'.png'});
  };
  await page.goto(base+'/campaigns/admin');await page.locator('#unlock input').fill(ownerKey);await page.locator('#unlock button').click();
  await page.locator('#check-hq').click();await page.getByText('HQ profile confirmed').waitFor();
  await page.locator('#check-bot').click();await page.getByText('Admin access confirmed').waitFor();
  await page.locator('.side-campaign').filter({hasText:'Social fixture'}).click();
  await page.locator('.post-bonus summary').click();await page.locator('#post-bonus [name=target]').fill('https://x.com/BullenciagaHQ/status/987654321?s=2');
  await page.locator('#post-bonus [name=points]').fill('4');await snap('bonus-phone');
  page.once('dialog',d=>d.accept());await page.locator('#post-bonus button').click();
  await page.getByText('Bonus added.',{exact:false}).waitFor();assert.equal(await page.locator('.editor-action').count(),3);
  assert.equal(await page.locator('.editor-action [name=points]').last().isDisabled(),true);
  await page.locator('[name=title]').fill('Updated headline');await page.locator('#campaign-form [type=submit]').click();
  await page.locator('.studio-title h1').filter({hasText:'Updated headline'}).waitFor();
  const wallet=testWallet();
  await page.exposeFunction('fixtureSign',t=>wallet.sign(t));
  await page.addInitScript(address=>{window.phantom={solana:{publicKey:{toString:()=>address},connect:async()=>{},signMessage:async bytes=>({signature:Uint8Array.from(atob((await window.fixtureSign(new TextDecoder().decode(bytes))).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))})}};},wallet.address);
  await page.goto(base+'/campaigns/social-test');await page.getByText('Repost on X',{exact:true}).waitFor();
  await page.locator('#join-signin').click();await page.getByRole('button',{name:'Sign in with phantom'}).click();
  await page.locator('#consent').check();await page.locator('#join-campaign').click();
  await page.getByText('You’re in. Choose your actions below.',{exact:false}).waitFor();
  await page.locator('[data-expand=tg]').click();await page.locator('[data-tgbot=tg]').click();
  await page.locator('[data-tgchat=tg]').waitFor();await page.reload();await page.locator('[data-tgchat=tg]').waitFor();
  assert.match(await page.locator('[data-tgchat=tg]').getAttribute('href'),/^https:\/\/t.me\/bullenciagabot\?start=gp_/);
  await page.locator('[data-tgcode=tg]').fill('345.'+'f'.repeat(24));await snap('member-phone');
  await page.locator('[data-claim=tg]').click();await page.getByText('Entries saved.').waitFor();
  assert.equal(await page.locator('.stat-grid strong').first().textContent(),'3');
  const admin=base+'/campaigns/api/admin/campaigns',headers={Origin:base,authorization:'Bearer '+ownerKey};
  const data=campaign({slug:'herd',minimumEntrants:25,referral:{enabled:false},prizes:[349,759,445].map(n=>({name:'HERD #'+n,quantity:1})),
    actions:[...['like','repost','quote','reply'].map((name,i)=>({id:'x-'+name,type:'x_'+name,mode:'launch',points:[2,3,5,1][i]})),
      {id:'x-follow',type:'x_follow',mode:'api',points:5,target:'https://x.com/bullenciagahq'}]});
  const draft=await page.request.post(admin,{headers,data});assert.equal(draft.status(),201,await draft.text());
  const {id,revision}=await draft.json();
  const launch=await page.request.post(admin+'/'+id+'/status',{headers,data:{revision,status:'live',launchURL:'https://x.com/bullenciagahq/status/987654321'}});
  assert.equal(launch.status(),200,await launch.text());
  await page.goto(base+'/campaigns/herd');await page.locator('#consent').check();await page.locator('#join-campaign').click();
  await page.getByText('You’re in. Choose your actions below.',{exact:false}).waitFor();
  await checkHerdIntents(page,snap);
  await checkHerdSignIn(page,snap);
  assert.deepEqual(errors,[]);console.log('Social flows passed, including HERD intents, X return, search and proof fallback · admin readiness, adding a post, locked claims, private Telegram handoff, reload and verified credit');
}finally{await browser.close();}
