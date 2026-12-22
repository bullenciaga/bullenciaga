import assert from 'node:assert/strict';

// Only for the in-memory dev server. Intercept the first popup request at context
// level too. A Playwright route attached to the opener alone does not cover it.
export async function checkHerdIntents(page,snap){
  const base=new URL(page.url()).origin;
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  let claims=0;
  page.on('request',req=>{if(req.url().endsWith('/claim'))claims++;});
  await page.context().route('https://x.com/**',r=>r.fulfill({contentType:'text/html',body:'Local composer fixture'}));
  await page.route('https://x.com/i/oauth2/authorize**',r=>{
    const params=new URL(r.request().url()).searchParams;
    assert.equal(params.get('redirect_uri'),base+'/campaigns/api/oauth/x/callback');
    return r.fulfill({status:302,headers:{location:params.get('redirect_uri')+'?code=fixture&state='+encodeURIComponent(params.get('state'))}});
  });
  const button=id=>page.locator('[data-expand=x-'+id+']');
  const link=id=>page.locator('[data-intent='+id+']');
  async function popup(id){
    const opened=page.waitForEvent('popup');
    await link(id).click();
    const win=await opened;await win.waitForURL('https://x.com/intent/**');
    assert.equal(win.url(),await link(id).getAttribute('href'));
    assert.equal(await win.evaluate(()=>window.opener===null),true);
    await win.close();
  }
  await page.setViewportSize({width:390,height:844});
  const share=new URL(await link('share').getAttribute('href'));
  assert.equal(share.searchParams.get('url'),'https://bullenciaga.com/campaigns/herd');
  assert.equal(await page.locator('.pass-meta [data-share-herd]').count(),1);
  await popup('share');
  for(const [id,path,key,value] of [
    ['like','like','tweet_id','987654321'],['repost','retweet','tweet_id','987654321'],
    ['follow','follow','user_id','2118971614633037824'],['reply','tweet','in_reply_to','987654321']
  ]){
    const url=new URL(await link('x_'+id).getAttribute('href'));
    assert.equal(url.origin+url.pathname,'https://x.com/intent/'+path);assert.equal(url.searchParams.get(key),value);
  }
  await button('reply').click();
  const fieldName=page.locator('[data-reply]');
  assert.equal(await link('x_reply').isVisible(),false);
  await fieldName.fill('#bullenciaga');
  assert.equal(await link('x_reply').isVisible(),false);
  await fieldName.fill('Ferdinand');
  const reply=new URL(await link('x_reply').getAttribute('href'));
  assert.equal(reply.searchParams.get('in_reply_to'),'987654321');
  assert.equal(reply.searchParams.get('text').trim().replace(/\s+/g,' '),'Ferdinand #bullenciaga');
  await popup('x_reply');
  await button('quote').click();
  assert.equal(await link('x_quote').isVisible(),false);
  await page.locator('[data-picks] label').filter({hasText:'#759'}).click();
  const caption='#759. ghosted my portfolio too. 🔥 & 🐂 #bullenciaga';
  await page.locator('[data-caption]').fill('Just my pick');
  assert.match(new URL(await link('x_quote').getAttribute('href')).searchParams.get('text'),/#bullenciaga$/);
  await page.locator('[data-caption]').fill('#bullenciaga');
  assert.equal(await link('x_quote').isVisible(),false);
  await page.locator('[data-caption]').fill(caption);
  const url=new URL(await link('x_quote').getAttribute('href'));
  assert.equal(url.searchParams.get('url'),'https://x.com/bullenciagahq/status/987654321');
  assert.equal(url.searchParams.get('text'),caption);
  await button('quote').evaluate(e=>e.scrollIntoView({block:'start'}));
  await snap('quote-phone');
  await page.setViewportSize({width:1440,height:940});
  await popup('x_quote');
  assert.equal(claims,0);
  await page.locator('[data-action-body=x-quote] [data-connect=x]').click();
  await page.waitForURL('**/herd?connection=success');
  await page.locator('[data-caption]').waitFor();
  assert.equal(await page.locator('[data-caption]').inputValue(),caption);
  assert.equal(await page.locator('[data-picks] input:checked').inputValue(),'759');
  assert.equal(claims,0);
  await page.locator('[data-claim=x-quote]').click();
  await button('quote').filter({hasText:'✓ 5'}).waitFor();
  await button('reply').click();
  await page.locator('[data-claim=x-reply]').click();
  const field=page.locator('[data-evidence=x-reply]');
  await field.waitFor();assert.ok(await field.evaluate(e=>document.activeElement===e));
  assert.match(await page.locator('[data-action-body=x-reply] [data-check-error]').innerText(),/Paste/);
  await page.setViewportSize({width:320,height:740});
  await field.evaluate(e=>e.scrollIntoView({block:'center'}));
  await snap('reply-link');
  await field.fill('https://x.com/test/status/10445?s=20');
  await page.locator('[data-claim=x-reply]').click();
  await button('reply').filter({hasText:'✓ 1'}).waitFor();
  assert.equal(claims,3);
  assert.equal(await page.locator('.stat-grid strong').first().textContent(),'6');
}

// A returning X account should reach its existing entries in one click. No new
// join, action verification, or social authorization happens on page load.
export async function checkHerdSignIn(page,snap){
  const base=new URL(page.url()).origin;
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.context().clearCookies();
  const writes=[];
  page.on('request',req=>{
    if(req.method()!=='GET')writes.push(new URL(req.url()).pathname);
  });
  const primary=page.locator('#join-x');
  await page.goto(base+'/campaigns/herd');
  for(const width of [1440,390,320]){
    const height=width===320?640:844;
    await page.setViewportSize({width,height});
    await primary.waitFor();
    await page.waitForFunction(mobile=>!!document.querySelector('.detail-copy #join-x')===mobile,width<=760);
    const rect=await primary.boundingBox();
    assert.ok(rect.y>=0&&rect.y+rect.height<height);
    assert.equal(await page.locator('.stat-grid').count(),0);
    await snap('guest-x-'+width);
  }
  await page.locator('#join-signin').click();
  assert.equal(await page.locator('.connect-stack button').first().getAttribute('data-oauth'),'x');
  assert.equal(await page.locator('.connect-stack [data-oauth=discord]').isVisible(),true);
  assert.equal(await page.locator('.connect-stack [data-wallet=phantom]').isVisible(),true);
  await page.locator('#account-dialog .dialog-close').click();
  assert.deepEqual(writes,[]);
  await page.route('https://x.com/i/oauth2/authorize**',route=>{
    const params=new URL(route.request().url()).searchParams;
    return route.fulfill({status:302,headers:{location:base+'/campaigns/api/oauth/x/callback?error=access_denied&state='+encodeURIComponent(params.get('state'))}});
  },{times:1});
  await primary.click();
  await page.getByText('Sign-in was cancelled.',{exact:true}).waitFor();
  await page.locator('[data-expand=x-reply]').click();
  await page.locator('[data-reply]').fill('Ferdinand');
  await primary.click();
  await page.locator('.stat-grid strong').first().waitFor();
  assert.equal(await page.locator('.stat-grid strong').first().innerText(),'6');
  // This account already earned its reply. The draft must not re-open a completed claim.
  assert.equal(await page.locator('[data-expand=x-reply]').getAttribute('aria-expanded'),'true');
  assert.equal(await page.locator('[data-claim=x-reply]').isDisabled(),true);
  assert.equal(await page.locator('[data-reply]').count(),0);
  assert.deepEqual(writes,['/campaigns/api/oauth/x/start','/campaigns/api/oauth/x/start']);
}
