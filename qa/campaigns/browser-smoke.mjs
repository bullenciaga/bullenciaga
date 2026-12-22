import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {ownerKey,testWallet} from './fixture.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CAMPAIGN_PLAYWRIGHT||'playwright');
const base=process.env.CAMPAIGN_TEST_BASE||'http://127.0.0.1:8839',out=process.env.CAMPAIGN_SCREENSHOTS||'/tmp/campaign-screens';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CAMPAIGN_CHROME||undefined});
try{
  const context=await browser.newContext({viewport:{width:1440,height:1050},deviceScaleFactor:1});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const capture=async name=>{await page.screenshot({path:`${out}/${name}.png`,fullPage:!name.includes('mobile')});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${name}: horizontal overflow`);};
  await page.goto(base+'/campaigns');await page.getByRole('heading',{name:'Campaigns',exact:true}).waitFor();await page.locator('.campaign-tile img').first().evaluate(img=>img.decode());await capture('public-desktop');
  await page.goto(base+'/campaigns/preview');await page.getByRole('heading',{name:'Take a Bull Home'}).waitFor();await page.locator('.prize-card img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
  assert.equal(await page.locator('.prize-card').count(),3);
  await page.getByRole('button',{name:'View HERD #349'}).click();
  await page.getByRole('heading',{name:'HERD #349'}).waitFor();
  await page.getByRole('button',{name:'Next →'}).click();await page.getByRole('heading',{name:'HERD #759'}).waitFor();
  await page.keyboard.press('ArrowRight');await page.getByRole('heading',{name:'HERD #445'}).waitFor();
  await page.keyboard.press('Escape');await page.locator('.prize-inspector').waitFor({state:'detached'});await capture('campaign-desktop');
  await page.setViewportSize({width:390,height:844});await capture('campaign-mobile');const writes=[];
  page.on('request',req=>{if(req.method()!=='GET'&&new URL(page.url()).pathname==='/campaigns/preview')writes.push(req.url());});
  const shared=new URL(await page.locator('[data-intent=share]').getAttribute('href'));
  assert.equal(shared.origin+shared.pathname,'https://x.com/intent/tweet');
  assert.equal(shared.searchParams.get('url'),'https://bullenciaga.com/campaigns/herd');
  assert.equal(await page.locator('[data-expand=question],[data-intent=x_quote],[data-intent=x_reply]').count(),0);
  await page.locator('[data-expand=x_quote]').click();
  for(const id of [349,759,445]){
    await page.locator('[data-picks] label').filter({hasText:'#'+id}).click();
    const text=await page.locator('[data-caption]').inputValue();
    assert.ok(text.includes('#'+id)&&text.includes('#giveaway'));
  }
  await page.locator('[data-caption]').fill('My own words #giveaway');
  assert.equal(await page.locator('#tried').textContent(),'0 / 30 points');
  for(const id of [349,445])await page.locator('[data-picks] label').filter({hasText:'#'+id}).click();
  assert.equal(await page.locator('[data-caption]').inputValue(),'My own words #giveaway');
  await capture('quote-mobile');
  await page.locator('#reset-demo').click();
  assert.equal(await page.locator('[data-picks] input:checked').count(),0);
  assert.equal(await page.locator('[data-caption]').inputValue(),'');
  for(const id of ['x_like','x_repost','x_quote','x_reply','x_follow','ondisplay','telegram','discord_join','youtube','visit']){
    await page.locator('[data-expand="'+id+'"]').click();await page.locator('[data-try="'+id+'"]').click();
  }
  assert.equal(await page.locator('#tried').textContent(),'30 / 30 points');
  await page.locator('#reset-demo').click();assert.equal(await page.locator('#tried').textContent(),'0 / 30 points');assert.deepEqual(writes,[]);
  await page.setViewportSize({width:1440,height:1050});await page.goto(base+'/campaigns/admin');await page.locator('input[name=key]').fill(ownerKey);await page.getByRole('button',{name:'Open the studio'}).click();await page.locator('#new-campaign').waitFor();await page.getByRole('heading',{name:'Campaign studio'}).waitFor();await capture('studio-overview');
  await page.getByRole('button',{name:'Use this template'}).first().click();await page.locator('input[name=title]').fill('Browser acceptance invitation');await page.locator('input[name=slug]').fill('browser-acceptance');
  const start=new Date(Date.now()-3600000);await page.locator('input[name=startsAt]').fill(new Date(start-start.getTimezoneOffset()*60000).toISOString().slice(0,16));
  await page.locator('textarea[name=rules]').fill('This is a local test only. Free participation. Only approved entries count. No real prizes are awarded. The fixture tests our full entry flow.');await page.locator('textarea[name=eligibility]').fill('Local automated browser test participants only.');await page.locator('textarea[name=privacy]').fill('Local fixture data stays in an in-memory SQLite database and is destroyed at shutdown.');
  await page.locator('[name=prize-name]').fill('Local fixture prize');
  await page.locator('#draft-preview').click();await page.getByText('Private draft · unsaved changes included').waitFor();
  await page.locator('#rules-dialog .dialog-close').click();
  await page.locator('#add-like').click();const last=page.locator('.editor-action').last();
  await last.locator('[name=target]').fill('https://x.com/house/status/123456789?ref=abc');
  assert.equal(await last.locator('[name=targetId]').inputValue(),'123456789');
  await last.locator('.remove-action').click();
  await capture('studio-builder');await page.getByRole('button',{name:'Save draft'}).click();await page.getByRole('button',{name:'Publish campaign'}).waitFor();await page.getByRole('button',{name:'Publish campaign'}).click();await page.getByRole('button',{name:'Pause entries'}).waitFor();
  await page.getByRole('button',{name:'Entry review',exact:true}).click();await page.getByRole('heading',{name:'All clear here.'}).waitFor();await capture('studio-review');
  // A generated fixture wallet exercises real challenge signing. No user wallet
  // or network transaction is involved.
  const wallet=testWallet();await page.exposeFunction('fixtureSign',text=>wallet.sign(text));
  await page.addInitScript(({address})=>{window.phantom={solana:{publicKey:{toString:()=>address},connect:async()=>{},signMessage:async bytes=>({signature:Uint8Array.from(atob((await window.fixtureSign(new TextDecoder().decode(bytes))).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))})}};},{address:wallet.address});
  await page.goto(base+'/campaigns/browser-acceptance');await page.getByRole('button',{name:'Sign in to take part'}).click();await page.getByRole('button',{name:'Sign in with phantom'}).click();await page.locator('#consent').waitFor();await page.locator('#consent').check();await page.getByRole('button',{name:'Join the campaign'}).click();await page.getByText('You’re in. Choose your actions below.').waitFor();
  await page.locator('[data-expand="free"]').click();await page.locator('[data-claim="free"]').click();await page.locator('[data-claim="free"]').waitFor();assert.equal(await page.locator('[data-claim="free"]').isDisabled(),true);
  await page.locator('[data-expand="ig"]').click();await page.locator('[data-evidence="ig"]').fill('Instagram @fixture-only; local manual proof for browser acceptance.');await page.locator('[data-claim="ig"]').click();await page.locator('[data-claim="ig"]').waitFor();assert.equal(await page.locator('[data-claim="ig"]').isDisabled(),true);await capture('participant-entered');
  await page.goto(base+'/campaigns/admin');await page.locator('input[name=key]').fill(ownerKey);await page.getByRole('button',{name:'Open the studio'}).click();await page.locator('.side-campaign').filter({hasText:'Browser acceptance invitation'}).click();await page.getByRole('button',{name:'Entry review',exact:true}).click();await page.getByRole('button',{name:'Approve',exact:true}).click();await page.getByRole('heading',{name:'All clear here.'}).waitFor();
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Campaign builder',exact:true}).click();await capture('studio-mobile');
  assert.deepEqual(errors,[]);console.log(JSON.stringify({ok:true,screenshots:out,browserErrors:errors,flows:['landing','detail','responsive','example-no-writes','owner-unlock','draft-create','publish','wallet-sign-in','rule-consent','free-entry','evidence-submission','owner-review']}));
}finally{await browser.close();}
